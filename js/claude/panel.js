/* ─── CLAUDE PANEL ──────────────────────────────────────────────────────────
   The side-panel UI. Claude never edits anything by itself: an answer only
   reaches a document through the Apply / Save as new note buttons here, which
   go through the editor's and storage's own functions. Answers are drawn by
   the editor's renderLine, which only makes text nodes — never HTML. */

const CLAUDE_EDIT_PROMPTS = {
  spelling: "선택한 글의 맞춤법과 띄어쓰기만 고쳐라. 고친 글만 출력하고 설명이나 따옴표를 붙이지 마라.",
  polish: "선택한 글의 뜻과 문체를 지키면서 문장을 자연스럽게 다듬어라. 다듬은 글만 출력하고 설명이나 따옴표를 붙이지 마라.",
  summary: "선택한 글을 짧게 요약해라.",
  continue: "선택한 글 바로 다음에 이어질 글을 같은 문체로 써라. 이어지는 글만 출력하고 설명을 붙이지 마라.",
};
const CLAUDE_DRAFT_PROMPT =
  "아래 주제로 새 노트의 초안을 Markdown으로 써라. 첫 줄은 '# 제목' 형식이고 그 아래는 본문이다. 다른 설명은 붙이지 마라.\n\n주제: ";
const CLAUDE_KNOWN_ERRORS = [
  "offline", "token", "origin", "busy", "too_large",
  "no_folder", "not_found", "folder_read", "drive_signin", "local_disconnected",
  "too_many_notes", "copy_failed", "instructions_too_long",
];

/* Computers only: phones and tablets never show or run any of this. */
function isClaudeDevice() {
  return window.matchMedia(CLAUDE_DEVICE_QUERY).matches;
}

function initClaudePanel() {
  if (!isClaudeDevice()) return;
  document.addEventListener("selectionchange", rememberClaudeSelection);
  document.getElementById("claude-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      claudeAsk();
    }
  });
  refreshClaudeAvailability();
}

function openClaudeHelp() {
  document.getElementById("claude-help-overlay").classList.add("open");
}

function closeClaudeHelp() {
  document.getElementById("claude-help-overlay").classList.remove("open");
}

function closeClaudeHelpOutside(e) {
  if (e.target === document.getElementById("claude-help-overlay")) closeClaudeHelp();
}

/* Shows or hides the topbar button to match the setting. */
function refreshClaudeAvailability() {
  const on = isClaudeDevice() && getSetting("claude.enabled");
  document.getElementById("btn-claude").classList.toggle("hidden", !on);
  if (!on) closeClaudePanel();
}

function toggleClaudePanel() {
  if (!document.getElementById("claude-panel").classList.contains("hidden")) {
    closeClaudePanel();
    return;
  }
  document.getElementById("claude-panel").classList.remove("hidden");
  claudeCheckConnection();
}

function closeClaudePanel() {
  document.getElementById("claude-panel").classList.add("hidden");
}

async function claudeCheckConnection() {
  const status = document.getElementById("claude-status");
  status.textContent = t("claude.checking");
  try {
    const { protocol } = await (await claudeBridgeFetch("/health")).json();
    if (protocol !== CLAUDE_BRIDGE_PROTOCOL) throw new Error("not_found");
    claudeRenderStatus();
  } catch (e) {
    status.textContent = claudeErrorText(e);
  }
}

function claudeRenderStatus() {
  const folder = getSetting("claude.folder");
  const choice = (name) => t(`claude.${name}.${getSetting("claude." + name) || "default"}`);
  const lines = [`${t("claude.model")}: ${choice("model")} / ${t("claude.effort")}: ${choice("effort")}`];
  if (folder) lines.push(t("claude.folder") + ": " + folder.label);
  if (folder && claudeHasInstructions) lines.push(t("claude.usingInstructions"));
  lines.push(t(folder ? "claude.connected" : "claude.error.no_folder"));
  document.getElementById("claude-status").textContent = lines.join("\n");
}

/* Extra items for a folder's right-click menu (js/contextmenu.js). Empty
   unless the assistant is on, so phones keep their menus unchanged. */
function claudeFolderMenuItems(source, id, name) {
  if (!isClaudeDevice() || !getSetting("claude.enabled")) return [];
  const current = getSetting("claude.folder");
  const chosen = current && current.source === source && current.id === id;
  const label = t("claude." + source) + (name ? ": " + name : "");
  return [
    null,
    {
      label: (chosen ? "✓ " : "") + t("claude.useFolder"),
      onClick: () => claudeUseFolder({ source, id, label }),
    },
  ];
}

/* The local folder was switched (js/local.js), so a local choice is stale. */
function claudeForgetLocalFolder() {
  const folder = getSetting("claude.folder");
  if (!folder || folder.source !== "local") return;
  setSetting("claude.folder", null);
  claudeResetChat();
}

/* A different folder starts a new conversation. */
function claudeUseFolder(folder) {
  setSetting("claude.folder", folder);
  claudeResetChat();
  document.getElementById("claude-panel").classList.remove("hidden");
  claudeCheckConnection();
}

function claudeErrorText(e) {
  return CLAUDE_KNOWN_ERRORS.includes(e.message)
    ? t("claude.error." + e.message)
    : t("claude.error.other") + " " + e.message;
}

/* ─── Document / selection context ─── */

function claudeDocKey() {
  return currentFileId ? storageMode + ":" + currentFileId : null;
}

/* Clicking into the panel clears the rich editor's selection, so the last
   one made inside the editor is kept. */
function rememberClaudeSelection() {
  if (!getSetting("claude.enabled")) return;
  const selection = editorGetSelection();
  if (selection) claudeSelection = { ...selection, docKey: claudeDocKey() };
}

/* The document is only resent when it changed since the last message of the
   same conversation, so long chapters don't use up quota every turn. */
function claudeDocumentBlock(snapshot, title, text) {
  if (!snapshot || (claudeSessionId && snapshot === claudeSentSnapshot)) return "";
  return (
    "지금 열려 있는 문서:\n<document title=" +
    JSON.stringify(title) +
    ">\n" + text + "\n</document>\n\n"
  );
}

/* ─── Actions ─── */

function claudeAsk() {
  const question = claudeTakeInput();
  if (!question) return;
  claudeRun(question, question);
}

function claudeEdit(kind) {
  const selection = claudeSelection;
  if (!selection || selection.docKey !== claudeDocKey()) {
    claudeAddMessage("notice", t("claude.selectFirst"));
    return;
  }
  const request = CLAUDE_EDIT_PROMPTS[kind] + "\n<selection>\n" + selection.text + "\n</selection>";
  claudeRun(t("claude." + kind) + ":\n" + selection.text, request, (answer, box) => {
    if (kind === "summary") return;
    claudeAddApply(box, () => claudeApply(kind, selection, answer));
  });
}

function claudeDraft() {
  const topic = claudeTakeInput();
  if (!topic) {
    claudeAddMessage("notice", t("claude.draftNeedsTopic"));
    return;
  }
  claudeRun(t("claude.draft") + ": " + topic, CLAUDE_DRAFT_PROMPT + topic, (answer, box) => {
    claudeAddAction(box, t("claude.saveDraft"), () => claudeSaveDraft(topic, answer));
  });
}

/* Replaces the selection (or inserts after it) only if the same document is
   open and the original text is still exactly there. Returns success. */
function claudeApply(kind, selection, answer) {
  const replacement = kind === "continue" ? selection.text + "\n\n" + answer : answer;
  const applied =
    selection.docKey === claudeDocKey() &&
    editorReplaceRange(selection.start, selection.end, selection.text, replacement);
  suggestCancel(); // an applied edit is not typing (js/claude/suggest.js)
  if (applied) claudeSelection = null;
  else claudeAddMessage("notice", t("claude.applyRefused"));
  return applied;
}

async function claudeSaveDraft(topic, answer) {
  const match = answer.trim().match(/^#\s+(.+)\n?([\s\S]*)$/);
  const title = match ? match[1].trim() : topic.slice(0, 40);
  const body = match ? match[2].trim() : answer.trim();
  const toDrive = currentFileId ? storageMode === "drive" : !isLocalFirst() && !!driveAccessToken;
  try {
    if (toDrive) {
      if (!driveAccessToken || !andysNoteRootId) throw new Error(t("claude.noStorage"));
      const parent = currentFileId ? findParentOf(currentFileId, driveTree) : null;
      const name = buildStoredName(title, ".md", new Date());
      const node = await createDriveFile(name, parent ? parent.id : andysNoteRootId, body);
      renderSidebar(currentSearchValue());
      await openDoc(node);
    } else {
      if (localFsSupported && !localFsConnected) throw new Error(t("claude.noStorage"));
      const open = localNotes.find((n) => n.id === currentFileId);
      await createLocalNote(open ? open.parentId : null, ".md", title, body);
    }
    switchView("library");
    return true;
  } catch (e) {
    claudeAddMessage("notice", t("claude.saveFailed") + " " + e.message);
    return false;
  }
}

function claudeStop() {
  if (claudeAbort) claudeAbort.abort();
}

function claudeNewChat() {
  claudeResetChat();
  claudeCheckConnection();
}

function claudeResetChat() {
  claudeStop();
  claudeSessionId = null;
  claudeSentSnapshot = null;
  claudeHasInstructions = false;
  document.getElementById("claude-messages").textContent = "";
}

/* ─── Running one request ─── */

/* render draws the answer, also while it is still streaming in. */
async function claudeRun(shown, request, onDone, render = claudeRenderAnswer) {
  if (claudeAbort) return;
  claudeAddMessage("user", shown);
  const box = claudeAddMessage("answer", t("claude.thinking"));
  const body = box.firstChild;
  const abort = new AbortController();
  claudeAbort = abort;
  claudeSetBusy(true);
  try {
    const chosen = getSetting("claude.folder");
    if (!chosen) throw new Error("no_folder");
    const { key: folder, hasInstructions } = await claudeSyncNotes(chosen, abort.signal, (sent, total) => {
      body.textContent = t("claude.copying") + " " + sent + "/" + total;
    });
    claudeHasInstructions = hasInstructions;
    claudeRenderStatus();
    body.textContent = t("claude.thinking");
    const key = claudeDocKey();
    const text = editorGetText();
    const title = document.getElementById("doc-title").value;
    const snapshot = key && [key, title, text].join("\n");
    const prompt = claudeDocumentBlock(snapshot, title, text) + request;
    const result = await claudeSend(prompt, claudeSessionId, folder, abort.signal, (text) => {
      if (text) render(body, text);
      else body.textContent = t("claude.thinking");
      claudeScrollToEnd();
    });
    if (abort.signal.aborted) throw new DOMException("", "AbortError");
    claudeSessionId = result.sessionId;
    if (snapshot) claudeSentSnapshot = snapshot;
    render(body, result.text);
    if (onDone && result.text.trim()) onDone(result.text.trim(), box);
  } catch (e) {
    box.classList.add("error");
    body.textContent = e.name === "AbortError" ? t("claude.stopped") : claudeErrorText(e);
  } finally {
    if (claudeAbort === abort) claudeAbort = null;
    claudeSetBusy(false);
    claudeScrollToEnd();
  }
}

/* ─── DOM helpers ─── */

function claudeTakeInput() {
  const input = document.getElementById("claude-input");
  const text = input.value.trim();
  if (claudeAbort) return "";
  input.value = "";
  return text;
}

function claudeAddMessage(kind, text) {
  const box = document.createElement("div");
  box.className = "claude-message " + kind;
  const body = document.createElement("div");
  body.className = "claude-message-text";
  body.textContent = text;
  box.appendChild(body);
  document.getElementById("claude-messages").appendChild(box);
  claudeScrollToEnd();
  return box;
}

/* Shows Markdown the way the editor does; lines inside a code fence stay raw. */
function claudeRenderAnswer(body, text) {
  body.textContent = "";
  let inCode = false;
  for (const line of text.split("\n")) {
    const isFence = line.startsWith("```");
    if (inCode && !isFence) {
      const raw = document.createElement("div");
      raw.className = "md-block claude-code";
      raw.textContent = line || " ";
      body.appendChild(raw);
      continue;
    }
    if (isFence) inCode = !inCode;
    body.appendChild(renderLine(line, false).frag);
  }
}

/* onClick returns true when done; the button then can't be used twice. */
function claudeAddAction(box, label, onClick) {
  const button = document.createElement("button");
  button.className = "btn btn-accent";
  button.textContent = label;
  button.onclick = async () => {
    button.disabled = true;
    if (await onClick()) button.textContent = t("claude.done");
    else button.disabled = false;
  };
  box.appendChild(button);
  return button;
}

/* Apply, plus a Dismiss button that takes both buttons away. */
function claudeAddApply(box, onApply) {
  const dismiss = document.createElement("button");
  const apply = claudeAddAction(box, t("claude.apply"), () => {
    const applied = onApply();
    if (applied) dismiss.remove();
    return applied;
  });
  dismiss.className = "btn btn-ghost";
  dismiss.textContent = t("claude.dismiss");
  dismiss.onclick = () => {
    apply.remove();
    dismiss.remove();
  };
  box.appendChild(dismiss);
}

function claudeScrollToEnd() {
  const list = document.getElementById("claude-messages");
  list.scrollTop = list.scrollHeight;
}

function claudeSetBusy(busy) {
  document.getElementById("claude-stop").classList.toggle("hidden", !busy);
  document.querySelectorAll(".claude-run").forEach((b) => (b.disabled = busy));
}
