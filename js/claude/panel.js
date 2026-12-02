/* ─── CLAUDE PANEL ──────────────────────────────────────────────────────────
   The side-panel UI. Claude never edits anything by itself: an answer only
   reaches a document through the Apply / Save as new note buttons here, which
   go through the editor's and storage's own functions. Answers are always
   rendered with textContent, never as HTML. */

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
  "no_folder", "folder_too_wide", "picker_open", "picker_failed", "not_found",
  "drive_signin", "drive_read", "too_many_notes", "copy_failed",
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
  claudeRenderFolderSelect();
  claudeCheckConnection();
  claudeLoadDriveFolders();
}

function closeClaudePanel() {
  document.getElementById("claude-panel").classList.add("hidden");
}

async function claudeCheckConnection() {
  const status = document.getElementById("claude-status");
  status.textContent = t("claude.checking");
  try {
    await claudeShowFolder(await claudeBridgeFetch("/health"));
  } catch (e) {
    status.textContent = claudeErrorText(e);
  }
}

async function claudeShowFolder(res) {
  claudePcFolder = (await res.json()).folder;
  claudeRenderFolderSelect();
  const ready = getSetting("claude.driveFolder") || claudePcFolder;
  document.getElementById("claude-status").textContent = ready
    ? t("claude.connected")
    : t("claude.error.no_folder");
}

/* Drive folders come first; "pc" is the PC folder in use and "pick" opens the
   bridge's own folder window (the app never sends a PC path). */
function claudeRenderFolderSelect() {
  const sel = document.getElementById("claude-folder");
  const drive = getSetting("claude.driveFolder");
  const addOption = (value, label) => {
    const opt = document.createElement("option");
    opt.value = value;
    opt.textContent = label;
    sel.appendChild(opt);
  };
  if (driveAccessToken) populateDriveFolderSelect(sel, "");
  else sel.innerHTML = "";
  for (const opt of sel.options) opt.textContent = t("claude.drive") + ": " + opt.textContent;
  if (driveAccessToken) {
    addOption(CLAUDE_DRIVE_ROOT, t("claude.driveAll"));
    sel.prepend(sel.lastChild);
  }
  if (drive && ![...sel.options].some((opt) => opt.value === drive)) {
    addOption(drive, t(driveAccessToken ? "claude.driveSelected" : "claude.driveNeedsSignin"));
  }
  if (claudePcFolder) addOption("pc", t("claude.pc") + ": " + claudePcFolder);
  addOption("pick", t("claude.pickPc"));
  if (!drive && !claudePcFolder) {
    addOption("", t("claude.chooseFolder"));
    sel.prepend(sel.lastChild);
  }
  sel.value = drive || (claudePcFolder ? "pc" : "");
}

/* Folders nobody has opened yet aren't in driveTree until it is fully loaded. */
async function claudeLoadDriveFolders() {
  if (!driveAccessToken || driveTreeFullyLoaded) return;
  await loadEntireTree();
  claudeRenderFolderSelect();
}

/* A different folder starts a new conversation. */
async function claudeChooseFolder(value) {
  const status = document.getElementById("claude-status");
  try {
    if (value === "pick") {
      status.textContent = t("claude.choosingFolder");
      const res = await claudeBridgeFetch("/folder", { method: "POST" });
      const picked = await res.clone().json();
      if (picked.chosen) setSetting("claude.driveFolder", "");
      await claudeShowFolder(res);
      if (picked.chosen) claudeResetChat();
      return;
    }
    setSetting("claude.driveFolder", value === "pc" ? "" : value);
    claudeResetChat();
    await claudeCheckConnection();
  } catch (e) {
    claudeRenderFolderSelect();
    status.textContent = claudeErrorText(e);
  }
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
    claudeAddAction(box, t("claude.apply"), () => claudeApply(kind, selection, answer));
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
      const id = await createDriveFile(name, parent ? parent.id : andysNoteRootId, body);
      renderSidebar(currentSearchValue());
      await openDoc(findNodeById(id, driveTree));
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
  document.getElementById("claude-messages").textContent = "";
}

/* ─── Running one request ─── */

async function claudeRun(shown, request, onDone) {
  if (claudeAbort) return;
  claudeAddMessage("user", shown);
  const box = claudeAddMessage("answer", t("claude.thinking"));
  const body = box.firstChild;
  const abort = new AbortController();
  claudeAbort = abort;
  claudeSetBusy(true);
  try {
    const drive = getSetting("claude.driveFolder");
    const driveFolder = drive
      ? await claudeSyncDriveNotes(drive, abort.signal, (sent, total) => {
          body.textContent = t("claude.copying") + " " + sent + "/" + total;
        })
      : null;
    body.textContent = t("claude.thinking");
    const key = claudeDocKey();
    const text = editorGetText();
    const title = document.getElementById("doc-title").value;
    const snapshot = key && [key, title, text].join("\n");
    const prompt = claudeDocumentBlock(snapshot, title, text) + request;
    const result = await claudeSend(prompt, claudeSessionId, driveFolder, abort.signal, (text) => {
      body.textContent = text || t("claude.thinking");
      claudeScrollToEnd();
    });
    if (abort.signal.aborted) throw new DOMException("", "AbortError");
    claudeSessionId = result.sessionId;
    if (snapshot) claudeSentSnapshot = snapshot;
    body.textContent = result.text;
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
}

function claudeScrollToEnd() {
  const list = document.getElementById("claude-messages");
  list.scrollTop = list.scrollHeight;
}

function claudeSetBusy(busy) {
  document.getElementById("claude-stop").classList.toggle("hidden", !busy);
  document.querySelectorAll(".claude-run").forEach((b) => (b.disabled = busy));
}
