/* ─── CLAUDE: NEXT SENTENCE ─────────────────────────────────────────────────
   Suggests the next sentence as gray text after the caret. The document only
   changes when the writer presses Tab.

   getSetting("claude.suggest"):
     "off"
     "manual"  only on Ctrl+Enter
     "auto"    also when typing stops for a moment

   Ctrl+Enter again on a shown suggestion asks for a different one. A
   suggestion belongs to one exact text and caret position; any change to
   either drops it. While Hangul is being composed nothing is asked. */

const SUGGEST_DELAY_MS = 1000;
const SUGGEST_BEFORE_CHARS = 6000;
const SUGGEST_AFTER_CHARS = 1000;
const SUGGEST_RETRY_MS = 60000; // automatic suggestions rest this long after an error
const SUGGEST_INSTRUCTIONS_MS = 60000; // how long the 지침 note is reused before rereading it

function initClaudeSuggest() {
  if (!isClaudeDevice()) return;
  document.addEventListener("keydown", suggestOnKeyDown, true); // before the editor and Escape handlers
  document.addEventListener("input", (e) => {
    if (!isSuggestTarget(e.target)) return;
    suggestCancel();
    if (!e.isComposing) suggestSchedule();
  });
  document.addEventListener("compositionstart", () => {
    claudeSuggestComposing = true;
  });
  document.addEventListener("compositionend", (e) => {
    const wanted = claudeSuggestWanted;
    claudeSuggestComposing = claudeSuggestWanted = false;
    if (!isSuggestTarget(e.target)) return;
    if (wanted) suggestStart(true);
    else suggestSchedule();
  });
  document.addEventListener("selectionchange", () => {
    if (claudeSuggestion && !suggestIsCurrent()) suggestCancel();
  });
  document.addEventListener("focusout", (e) => {
    if (isSuggestTarget(e.target)) suggestCancel();
  });
}

function isSuggestTarget(el) {
  return el.id === "doc-body" || el.id === "doc-body-rich";
}

function suggestMode() {
  return getSetting("claude.enabled") ? getSetting("claude.suggest") : "off";
}

function suggestOnKeyDown(e) {
  if (!isSuggestTarget(e.target) || suggestMode() === "off") return;
  const modifier = e.ctrlKey || e.metaKey || e.altKey || e.shiftKey;
  const enter = e.code === "Enter" || e.code === "NumpadEnter";

  if (enter && e.ctrlKey && !e.altKey && !e.shiftKey) {
    suggestTakeKey(e);
    if (claudeSuggestComposing) claudeSuggestWanted = true;
    else if (!e.repeat) suggestStart(true);
    return;
  }
  // The .md editor handles Enter itself, so no input event follows.
  if (enter && !modifier) {
    suggestCancel();
    suggestSchedule();
    return;
  }
  if (!claudeSuggestion || !claudeSuggestion.shown || modifier || e.isComposing) return;
  if (e.key === "Escape") {
    suggestTakeKey(e);
    suggestCancel();
  } else if (e.key === "Tab" && suggestIsCurrent()) {
    suggestTakeKey(e);
    if (claudeSuggestion.done) suggestAccept();
    else claudeSuggestion.acceptWhenDone = true;
  }
}

function suggestTakeKey(e) {
  e.preventDefault();
  e.stopPropagation();
}

function suggestSchedule() {
  clearTimeout(claudeSuggestTimer);
  if (suggestMode() !== "auto" || Date.now() < claudeSuggestPausedUntil) return;
  claudeSuggestTimer = setTimeout(() => {
    if (!claudeSuggestComposing) suggestStart(false);
  }, SUGGEST_DELAY_MS);
}

/* Drops the current suggestion, the request behind it and any planned one. */
function suggestCancel() {
  clearTimeout(claudeSuggestTimer);
  if (!claudeSuggestion) return;
  claudeSuggestion.abort.abort();
  claudeSuggestion = null;
  editorClearGhost();
}

function suggestIsCurrent() {
  const caret = editorGetCaretContext();
  return (
    !!claudeSuggestion &&
    !!caret &&
    claudeSuggestion.docKey === claudeDocKey() &&
    claudeSuggestion.before === caret.before &&
    claudeSuggestion.after === caret.after
  );
}

async function suggestStart(manual) {
  const rejected = [];
  if (suggestIsCurrent()) {
    rejected.push(...claudeSuggestion.rejected);
    if (claudeSuggestion.answer) rejected.push(claudeSuggestion.answer.trim());
  }
  suggestCancel();
  const caret = editorGetCaretContext();
  if (!caret || !caret.before.trim() || !/^(\r?\n|$)/.test(caret.after)) {
    if (manual) suggestNotify(t("claude.suggestAtEnd"), true);
    return;
  }
  const suggestion = {
    ...caret,
    docKey: claudeDocKey(),
    rejected,
    answer: "",
    shown: manual,
    done: false,
    acceptWhenDone: false,
    abort: new AbortController(),
  };
  claudeSuggestion = suggestion;
  if (manual) editorShowGhost(" …");

  const show = (raw) => {
    const answer = suggestClean(caret.before, raw);
    if (claudeSuggestion !== suggestion || !answer) return;
    suggestion.answer = answer;
    suggestion.shown = true;
    editorShowGhost(answer);
  };
  try {
    const instructions = await suggestInstructions();
    if (claudeSuggestion !== suggestion) return;
    const request = {
      title: document.getElementById("doc-title").value,
      before: caret.before.slice(-SUGGEST_BEFORE_CHARS),
      after: caret.after.slice(0, SUGGEST_AFTER_CHARS),
      instructions,
      rejected,
    };
    show(await claudeSuggest(request, suggestion.abort.signal, show));
    if (claudeSuggestion !== suggestion) return;
    suggestion.done = true;
    claudeSuggestError = "";
    if (!suggestion.answer) suggestCancel();
    else if (suggestion.acceptWhenDone) suggestAccept();
  } catch (e) {
    if (claudeSuggestion !== suggestion) return; // cancelled by typing, moving or Escape
    suggestCancel();
    claudeSuggestPausedUntil = Date.now() + SUGGEST_RETRY_MS;
    suggestNotify(claudeErrorText(e), manual);
  }
}

function suggestAccept() {
  const { before, answer } = claudeSuggestion;
  suggestCancel();
  editorReplaceRange(before.length, before.length, "", answer);
  suggestCancel(); // the insertion itself must not ask for the next sentence
}

/* One paragraph, joined to the text before the caret with the right spacing. */
function suggestClean(before, raw) {
  const line = (raw.split("\n").find((l) => l.trim()) || "").trimEnd();
  const text = line.trimStart();
  if (!text || /\s$/.test(before)) return text;
  if (/[.!?…,]$/.test(before) && !/^["'”’」』)]/.test(text)) return " " + text;
  return line;
}

/* The 지침 note of the chosen folder, or "" without one. */
async function suggestInstructions() {
  const folder = getSetting("claude.folder");
  if (!folder) return "";
  const key = folder.source + ":" + folder.id;
  const saved = claudeSuggestInstructions;
  if (saved && saved.key === key && Date.now() - saved.at < SUGGEST_INSTRUCTIONS_MS) return saved.text;
  const text = await claudeReadInstructions(folder);
  claudeSuggestInstructions = { key, text, at: Date.now() };
  return text;
}

/* Messages go to the Claude panel. Only a key press opens it; automatic
   suggestions leave one message and don't disturb the writing. */
function suggestNotify(message, open) {
  if (open) {
    document.getElementById("claude-panel").classList.remove("hidden");
    claudeCheckConnection();
  } else if (message === claudeSuggestError) return;
  claudeSuggestError = message;
  claudeAddMessage("notice", message);
}
