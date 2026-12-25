/* ─── EDITOR ADAPTER ────────────────────────────────────────────────────────
   Thin adapter layer. Keeps all old function signatures so the rest of
   the app (sidebar.js, local.js, app.js, etc.) does not need to change.
   Internally delegates to the new modular engine in js/editor/.

   Old API          →  New Engine
   openDoc(node)    →  editorOpen(text)   (after Drive fetch)
   setDocBody(text) →  editorSetText(text)
   onBodyInput()    →  no-op (engine handles it)
   onTitleInput()   →  autoResize + schedule save
   getBodyText()    →  editorGetText()
   updateWordCount() →  unchanged
   autoResize()     →  unchanged
   updateMeta()     →  unchanged
   showEmptyState() →  unchanged
   saveDoc()        →  unchanged (delegates to drive.js/local.js) */

/* ─── OPEN DOC ─── */
async function openDoc(node, newTab = false) {
  if (!driveAccessToken) {
    setSyncStatus("error", t("sync.needSignIn"));
    return;
  }
  await flushDriveSave();
  await flushLocalSave();
  tabsLeaveCurrent();
  tabsEnter("drive", node.id, newTab, node);
  storageMode = "drive";
  currentFileId = node.id;
  const token = resetOpenDocState();

  document.getElementById("empty-state").classList.add("hidden");
  document.getElementById("writing-panel").classList.remove("hidden");

  renderSidebar(currentSearchValue());
  renderLocalNotes(currentSearchValue()); // drop the previous local row's highlight
  renderDriveDocHeader(node);

  // Only .md docs get the live Markdown renderer + formatting toolbar;
  // .txt docs stay plain text, matching PRINCIPLE.md's storage rules.
  const richMarkdown = /\.md$/i.test(node.name);
  const editorOpts = { rich: richMarkdown, toolbar: richMarkdown };

  if (await openFromDraft(editorOpts, token)) return;
  if (token !== docOpenToken) return;

  setSyncStatus("saving", t("sync.opening"));
  const cached = await cacheGetDoc(node.id);
  if (token !== docOpenToken) return;

  try {
    if (cached && typeof cached.text === "string") {
      // Shown at once; checkOpenDoc then swaps in a newer version, if any.
      docBase = { text: cached.text, version: cached.version };
      editorOpen(cached.text, editorOpts);
      tabsRestoreScroll();
      setSyncStatus("saved", t("sync.opened") + " \u00b7 " + formatTime(new Date()));
      await checkOpenDoc();
    } else {
      const stored = await driveReadStored(node.id, null);
      if (token !== docOpenToken) return;
      if (stored.deleted) {
        setSyncStatus("error", t("conflict.deletedStatus"));
        return;
      }
      docBase = stored;
      cachePutDoc(node.id, stored.text, stored.version);
      editorOpen(stored.text, editorOpts);
      tabsRestoreScroll();
      setSyncStatus("saved", t("sync.opened") + " \u00b7 " + formatTime(new Date()));
    }
  } catch (e) {
    if (token !== docOpenToken) return;
    console.error("openDoc error", e);
    setSyncStatus("error", t("sync.openFailed") + " \u00b7 " + formatTime(new Date()), true);
  }

  updateWordCount();
  autoResize(document.getElementById("doc-title"));
}

/* Title, folder and dates of the open Drive document. */
function renderDriveDocHeader(node) {
  const parsedName = parseCreatedFromName(node.name);
  document.getElementById("doc-title").value = parsedName.cleanTitle;
  autoResize(document.getElementById("doc-title"));

  const parentNode = findParentOf(node.id, driveTree);
  document.getElementById("meta-folder-name").textContent = parentNode
    ? parentNode.name
    : ANDYSNOTE_ROOT_NAME;

  const created = parsedName.createdDate || (node.createdTime ? new Date(node.createdTime) : null);
  renderCreatedDateChip(created, async (newDate) => {
    await renameDriveEntryName(findNodeById(node.id, driveTree) || node, { createdDate: newDate });
    renderSidebar(currentSearchValue());
  });
  renderModifiedDate(node.modifiedTime);
}

function renderModifiedDate(modifiedTime) {
  document.getElementById("meta-modified-val").textContent = modifiedTime
    ? new Date(modifiedTime).toLocaleDateString(localeTag(), {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "—";
}

/* ─── OPENING (shared by openDoc/openLocalNote) ─── */

/* Nothing is loaded yet, so nothing may be saved. Returns this open's token. */
function resetOpenDocState() {
  driveDirty = localDirty = docEdited = false;
  docBase = null;
  draftKey = null;
  unlockDoc();
  return ++docOpenToken;
}

/* Unsaved text comes before the stored version: from the tab, or left behind
   by a crash. Until then the editor is empty and takes no input. */
async function openFromDraft(editorOpts, token) {
  let restored = tabsRestoreDraft(editorOpts, "tabs.unsaved");
  if (!restored) {
    editorOpen("", { ...editorOpts, locked: true });
    const draft = await findDraft(docKey(storageMode, currentFileId));
    if (token !== docOpenToken) return true;
    if (draft) {
      activeTab().draft = draft;
      restored = tabsRestoreDraft(editorOpts, "tabs.recovered");
    }
  }
  if (!restored) return false;
  autoResize(document.getElementById("doc-title"));
  tabsRestoreScroll();
  renderTabs();
  return true;
}

function closeOpenDoc() {
  const tab = activeTab();
  if (tab) openTabs.splice(openTabs.indexOf(tab), 1);
  showEmptyState();
  renderSidebar(currentSearchValue());
  renderLocalNotes(currentSearchValue());
}

/* ─── SET BODY ─── */
function setDocBody(text) {
  editorSetText(text || "");
  setBodyEmptyClass(text);
}

function setBodyEmptyClass(text) {
  const isEmpty = !(text || "").trim();
  for (const id of ["doc-body", "doc-body-rich"]) {
    const el = document.getElementById(id);
    if (el) el.classList.toggle("empty", isEmpty);
  }
}

/* ─── INPUT HANDLERS ───
   The new engine owns the contenteditable surface, so these are no-ops
   or thin wrappers. */
function onBodyInput() {
  if (typeof editorSyncFromView === "function") {
    editorSyncFromView();
  }
}

function onTitleInput() {
  autoResize(document.getElementById("doc-title"));
  updateMeta();
  if (storageMode === "local" && currentFileId) scheduleLocalSave();
  else if (storageMode === "drive" && currentFileId) scheduleDriveSave();
  renderTabs();
}

/* Whether the open doc is still exactly what a finished save wrote. False if
   the user switched notes or kept typing while the save was running. */
function isOpenDocSavedAs(id, titles, text) {
  const title = document.getElementById("doc-title").value.trim() || t("editor.titlePlaceholder");
  return currentFileId === id && titles.includes(title) && editorGetText() === text;
}

/* ─── PRINT ───
   Rebuilds the doc(s) being printed into #print-area (index.html's @media
   print rules) via renderLine — the same renderer the live view uses —
   instead of cloning the live #doc-body-rich DOM, since the currently
   focused line there can still be showing raw, unrendered Markdown syntax
   (see js/editor/engine.js's "the focused line is never rebuilt" rule).
   buildPrintDocBlock renders one note (title + folder/created/modified meta
   row + divider + body) matching the editor's own .editor-meta chip row;
   printCurrentDoc uses it for the open doc, printFolderDocs (called from
   js/drive.js/local.js's folder-print gathering) for every note in a
   folder. */
function buildPrintDocBlock(title, meta, text, rich) {
  const doc = document.createElement("div");
  doc.className = "print-doc";

  const titleEl = document.createElement("div");
  titleEl.className = "print-doc-title";
  titleEl.textContent = title || t("editor.titlePlaceholder");
  doc.appendChild(titleEl);

  const metaEl = document.createElement("div");
  metaEl.className = "print-doc-meta";
  for (const [label, value] of meta) {
    if (!value) continue;
    const item = document.createElement("span");
    item.className = "print-doc-meta-item";
    item.textContent = `${label}: ${value}`;
    metaEl.appendChild(item);
  }
  doc.appendChild(metaEl);

  doc.appendChild(document.createElement("hr")).className = "print-doc-divider";

  const bodyEl = document.createElement("div");
  bodyEl.className = "print-doc-body";
  if (rich) {
    for (const line of (text || "").split("\n")) {
      bodyEl.appendChild(renderLine(line, false).frag);
    }
  } else {
    bodyEl.textContent = text || "";
  }
  doc.appendChild(bodyEl);

  return doc;
}

function formatPrintDate(date) {
  return date
    ? date.toLocaleDateString(localeTag(), { month: "short", day: "numeric", year: "numeric" })
    : "";
}

/* Saves the open document (Drive or local) as a file on this computer —
   what's in the editor right now, with the document's own extension so .md
   stays Markdown. */
async function exportCurrentDoc() {
  if (!currentFileId) return;
  let ext = ".txt";
  if (storageMode === "local") {
    const note = localNotes.find((n) => n.id === currentFileId);
    if (note && note.ext === ".md") ext = ".md";
  } else {
    const node = findNodeById(currentFileId, driveTree);
    const m = node && node.name.match(DOC_EXT_REGEX);
    if (m && m[0].toLowerCase() === ".md") ext = ".md";
  }
  const mime = ext === ".md" ? "text/markdown" : "text/plain";
  const title = document.getElementById("doc-title").value.trim() || t("editor.titlePlaceholder");
  const blob = new Blob([editorGetText()], { type: mime });
  const filename = title + ext;

  if (window.showSaveFilePicker) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: filename,
        types: [{ description: t("local.textFileDescription"), accept: { [mime]: [ext] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return;
    } catch (e) {
      if (e.name === "AbortError") return;
      console.error("showSaveFilePicker failed", e);
    }
  }

  // Fallback: download
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

function printCurrentDoc() {
  if (!currentFileId) return;

  const title = document.getElementById("doc-title").value.trim() || t("editor.titlePlaceholder");
  // Reuses the already-rendered meta chips (js/editor.js openDoc / js/local.js
  // openLocalNote both keep these in sync with the open doc) instead of
  // re-deriving folder/created/modified here.
  const folder = document.getElementById("meta-folder-name").textContent;
  const created = document.getElementById("meta-date-val").textContent;
  const modified = document.getElementById("meta-modified-val").textContent;
  const meta = [
    [t("editor.metaFolder"), folder && folder !== "—" ? folder : ""],
    [t("editor.metaCreated"), created && created !== "—" ? created : ""],
    [t("editor.metaModified"), modified && modified !== "—" ? modified : ""],
  ];

  const printArea = document.getElementById("print-area");
  printArea.innerHTML = "";
  printArea.appendChild(buildPrintDocBlock(title, meta, editorGetText(), isRichMarkdownActive()));

  window.print();
}

/* Prints every note under a folder as one multi-page job, one .print-doc per
   note (CSS page-breaks between them). `docs` is gathered by
   js/drive.js/local.js — each entry is
   { title, folderName, created: Date|null, modified: Date|null, text, rich }.
   Gathering stays with Storage (Drive/local know how to walk their own
   trees and fetch file bodies); this function only knows how to lay a list
   of already-fetched docs out for printing. */
function printFolderDocs(docs) {
  if (!docs.length) {
    setSyncStatus("error", t("sync.printFolderEmpty"));
    return;
  }

  const printArea = document.getElementById("print-area");
  printArea.innerHTML = "";
  for (const doc of docs) {
    const meta = [
      [t("editor.metaFolder"), doc.folderName || ""],
      [t("editor.metaCreated"), formatPrintDate(doc.created)],
      [t("editor.metaModified"), formatPrintDate(doc.modified)],
    ];
    printArea.appendChild(buildPrintDocBlock(doc.title, meta, doc.text, doc.rich));
  }

  window.print();
}

/* ─── UTILITIES ─── */
function updateWordCount() {
  const text = (editorGetText() || "").trim();
  const count = text ? text.split(/\s+/).length : 0;
  document.getElementById("word-count").textContent = tWordCount(count);

  setBodyEmptyClass(text);
}

function autoResize(el) {
  // See js/editor/engine.js's autoResizePlainBody for why: shrinking to
  // "auto" before measuring can clamp .editor-wrap's scrollTop down.
  const wrap = el.closest(".editor-wrap");
  const scrollTop = wrap ? wrap.scrollTop : 0;
  el.style.height = "auto";
  el.style.height = el.scrollHeight + "px";
  if (wrap) wrap.scrollTop = scrollTop;
}

function updateMeta() {
  autoResize(document.getElementById("doc-title"));
}

function showEmptyState() {
  document.getElementById("empty-state").classList.remove("hidden");
  document.getElementById("writing-panel").classList.add("hidden");
  currentFileId = null;
  clearTimeout(driveSaveTimer);
  clearTimeout(localSaveTimer);
  driveSaveTimer = localSaveTimer = null;
  clearTimeout(draftTimer);
  resetOpenDocState();
  renderTabs();
}

/* ─── CREATED-DATE CHIP (editable, shared by openDoc/openLocalNote) ───────
   Neither backend's real created-date is something we can just overwrite
   as metadata (Drive's createdTime is server-managed; local files have no
   creation-time field at all) — both encode it in the saved filename
   instead (js/config.js: buildStoredName et al). Clicking the chip swaps
   its text for a native <input type="date">; committing it calls back into
   whichever backend is open so it can rename the underlying file/Drive doc
   to match, then re-renders the chip from the confirmed result. */
function renderCreatedDateChip(date, onDateChange) {
  const chip = document.getElementById("meta-date");
  const val = document.getElementById("meta-date-val");
  val.textContent = date
    ? date.toLocaleDateString(localeTag(), { month: "short", day: "numeric", year: "numeric" })
    : "—";
  chip.onclick = () => beginEditCreatedDate(date, onDateChange);
}

function isoDateOnly(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function beginEditCreatedDate(currentDate, onDateChange) {
  const val = document.getElementById("meta-date-val");
  if (!val || val.tagName === "INPUT") return; // already editing

  const input = document.createElement("input");
  input.type = "date";
  input.className = "meta-date-edit";
  if (currentDate) input.value = isoDateOnly(currentDate);

  val.replaceWith(input);
  input.focus();

  let settled = false;
  const restore = (displayDate) => {
    if (settled) return;
    settled = true;
    // Swap a fresh <span id="meta-date-val"> back in (rather than reusing
    // the <input>, whose .textContent wouldn't render) so
    // renderCreatedDateChip's getElementById lookup finds a real span again.
    const span = document.createElement("span");
    span.id = "meta-date-val";
    input.replaceWith(span);
    renderCreatedDateChip(displayDate, onDateChange);
  };

  input.addEventListener("blur", async () => {
    const picked = input.value ? new Date(input.value + "T00:00:00") : null;
    if (!picked || (currentDate && isoDateOnly(picked) === isoDateOnly(currentDate))) {
      restore(currentDate);
      return;
    }
    try {
      await onDateChange(picked);
      restore(picked);
    } catch (e) {
      console.error("created-date edit failed", e);
      restore(currentDate);
    }
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") input.blur();
    if (e.key === "Escape") {
      input.value = currentDate ? isoDateOnly(currentDate) : "";
      input.blur();
    }
  });
}
