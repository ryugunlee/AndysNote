/* ─── LOCAL REPOSITORY ─────────────────────────────────────────────────────
   Two implementations share one public API (createLocalNote, createLocalFolder,
   deleteLocalNote, renameLocalNote, openLocalNote, scheduleLocalSave,
   flushLocalSave, saveLocalNow, localReadStored, importLocalNote,
   onImportInputChange,
   renderLocalNotes, toggleLocalFolder, getLocalRootNodes, getLocalChildren,
   countLocalDocs) so no other file needs to know or care which one is active:

   - Real filesystem (localFsSupported && localFsConnected): notes_local is a
     real "AndysNote" folder on disk, picked via the File System Access API
     (connectLocalFolder/reconnectLocalFolder). Real .txt/.md files and real
     subfolders, read/written directly — this is now the primary backend.
   - IndexedDB fallback (browsers without File System Access support, e.g.
     Firefox/Safari): the original implementation, kept verbatim as the
     `*Idb` functions below. Notes never touch the real OS filesystem here;
     `localNotes` is loaded from/persisted to IndexedDB directly.

   `localNotes` stays a FLAT parentId-linked array in BOTH cases (not a
   nested tree like Drive) — js/calendar.js iterates it directly, and doing
   it this way means calendar.js, sidebar.js, editor.js, auth.js, drive.js
   and modal.js need zero changes for this backend swap. Real-FS nodes carry
   two extra internal fields IndexedDB nodes don't need: `handle` (the live
   FileSystemFileHandle/FileSystemDirectoryHandle) and `name`/`ext` (the
   actual on-disk filename, since it encodes the created date — see below).

   Created-date filename encoding: neither the File System Access API nor
   the Drive API expose a real, user-editable "created on" date, so both
   backends encode it in the saved name itself ("제목_20260707.txt" — see
   js/config.js: formatCreatedSuffix/parseCreatedFromName/buildStoredName).
   Real-FS notes always go through this; IndexedDB-fallback notes don't
   need it (they were never real files to begin with, so `createdTime` is
   just stored as a plain field like before). */

/* ─── ID + IndexedDB helpers (also the fallback backend's storage) ─── */
function genLocalId() {
  return "local-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
}

function openLocalDb() {
  if (localDbPromise) return localDbPromise;
  localDbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(LOCAL_DB_NAME, LOCAL_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(LOCAL_STORE)) {
        db.createObjectStore(LOCAL_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(LOCAL_HANDLES_STORE)) {
        db.createObjectStore(LOCAL_HANDLES_STORE, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return localDbPromise;
}

function localDbGetAll() {
  return openLocalDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(LOCAL_STORE, "readonly");
        const req = tx.objectStore(LOCAL_STORE).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      }),
  );
}

function localDbGet(id) {
  return openLocalDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(LOCAL_STORE, "readonly");
        const req = tx.objectStore(LOCAL_STORE).get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      }),
  );
}

function localDbPut(note) {
  return openLocalDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(LOCAL_STORE, "readwrite");
        const req = tx.objectStore(LOCAL_STORE).put(note);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }),
  );
}

function localDbDelete(id) {
  return openLocalDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(LOCAL_STORE, "readwrite");
        const req = tx.objectStore(LOCAL_STORE).delete(id);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      }),
  );
}

/* Small key-value helpers for the handles store (root directory handle +
   the one-time migration marker). */
function localHandleGet(key) {
  return openLocalDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(LOCAL_HANDLES_STORE, "readonly");
        const req = tx.objectStore(LOCAL_HANDLES_STORE).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      }),
  ).catch(() => null);
}

function localHandlePut(key, value) {
  return openLocalDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(LOCAL_HANDLES_STORE, "readwrite");
        const req = tx.objectStore(LOCAL_HANDLES_STORE).put({ key, ...value });
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      }),
  ).catch(() => {});
}

/* ═══════════════════════════════════════════════════════════════════════
   PUBLIC API — branches to real-FS or IndexedDB-fallback internals.
   ═══════════════════════════════════════════════════════════════════════ */

async function initLocalNotes() {
  if (localFsSupported) {
    const saved = await localHandleGet("root");
    if (saved && saved.handle) {
      localRootHandle = saved.handle;
      const perm = await localRootHandle.queryPermission({ mode: "readwrite" }).catch(() => "denied");
      if (perm === "granted") {
        try {
          await connectToRootHandle(localRootHandle, /*isNewConnection*/ false);
        } catch (e) {
          console.error("initLocalNotes: saved folder unreadable", e);
          forgetLocalRootHandle("local.folderMissing");
        }
        return;
      }
      // Permission needs a user gesture to re-grant — show a reconnect prompt.
      localFsConnected = false;
      renderLocalNotes(currentSearchValue());
      return;
    }
    // No stored handle yet — show the "connect a folder" prompt.
    localFsConnected = false;
    renderLocalNotes(currentSearchValue());
    return;
  }
  await initLocalNotesIdb();
}

async function initLocalNotesIdb() {
  localNotes = await localDbGetAll();
  renderLocalNotes(currentSearchValue());
}

/* Created from the shared create modal (js/modal.js: createItem), like Drive
   docs — the parent folder is opened so the new item is visible. */
async function createLocalNote(parentId = null, ext = ".txt", title, body = "") {
  if (parentId) localExpandedFolders.add(parentId);
  const note = await addLocalNote(parentId, ext, title, body);
  if (!note) return;
  renderLocalNotes(currentSearchValue());
  openLocalNote(note.id);
}

/* Creates the note without opening it. */
function addLocalNote(parentId, ext, title, body, created = new Date()) {
  if (localFsSupported && localFsConnected) return addLocalNoteFs(parentId, ext, title, body, created);
  return addLocalNoteIdb(parentId, ext, title, body, created);
}

async function addLocalNoteIdb(parentId, ext, title, body, created) {
  const note = {
    id: genLocalId(),
    type: "note",
    parentId: parentId,
    title: title || t("editor.titlePlaceholder"),
    body,
    createdTime: created.toISOString(),
    modifiedTime: new Date().toISOString(),
    ext,
  };
  await localDbPut(note);
  localNotes.push(note);
  return note;
}

async function createLocalFolder(parentId = null, title) {
  if (parentId) localExpandedFolders.add(parentId);
  if (localFsSupported && localFsConnected) return createLocalFolderFs(parentId, title);
  return createLocalFolderIdb(parentId, title);
}

async function createLocalFolderIdb(parentId, title) {
  const now = new Date().toISOString();
  const folder = {
    id: genLocalId(),
    type: "folder",
    parentId: parentId,
    title: title || t("local.newFolderDefaultName"),
    createdTime: now,
    modifiedTime: now,
  };
  await localDbPut(folder);
  localNotes.push(folder);
  renderLocalNotes(currentSearchValue());
}

/* Deletes, renames and moves wait for a running save (queueDocSave), so a
   file is never replaced and written at the same time. */
async function deleteLocalNote(id) {
  return queueDocSave(() =>
    localFsSupported && localFsConnected ? deleteLocalNoteFs(id) : deleteLocalNoteIdb(id),
  );
}

async function deleteLocalNoteIdb(id) {
  // If it's a folder, recursively delete children first
  const children = localNotes.filter((n) => n.parentId === id);
  for (const child of children) {
    await deleteLocalNoteIdb(child.id);
  }
  await localDbDelete(id);
  deleteDraft(docKey("local", id));
  localNotes = localNotes.filter((n) => n.id !== id);
  removeTabs((tab) => tab.mode === "local" && tab.id === id);
  if (currentFileId === id) {
    showEmptyState();
  }
  renderLocalNotes(currentSearchValue());
}

async function renameLocalNote(id, newTitle, newCreatedDate) {
  return queueDocSave(() =>
    localFsSupported && localFsConnected
      ? renameLocalNoteFs(id, newTitle, newCreatedDate)
      : renameLocalNoteIdb(id, newTitle, newCreatedDate),
  );
}

async function renameLocalNoteIdb(id, newTitle, newCreatedDate) {
  const note = localNotes.find((n) => n.id === id);
  if (!note) return;
  if (newTitle) note.title = newTitle;
  if (newCreatedDate) note.createdTime = newCreatedDate.toISOString();
  note.modifiedTime = new Date().toISOString();
  await localDbPut(note);
  if (id === currentFileId && storageMode === "local") document.getElementById("doc-title").value = note.title;
  renderLocalNotes(currentSearchValue());
}

/* Drag-and-drop move within the local tree (reparent only, no sibling
   reordering — see js/sidebar.js's isLocalDescendant for cycle checks). */
async function moveLocalNode(id, newParentId) {
  return queueDocSave(() =>
    localFsSupported && localFsConnected ? moveLocalNodeFs(id, newParentId) : moveLocalNodeIdb(id, newParentId),
  );
}

async function moveLocalNodeIdb(id, newParentId) {
  const node = localNotes.find((n) => n.id === id);
  if (!node || node.parentId === newParentId) return;
  node.parentId = newParentId;
  node.modifiedTime = new Date().toISOString();
  await localDbPut(node);
  renderLocalNotes(currentSearchValue());
}

/* ─── OPEN LOCAL NOTE ─── */
async function openLocalNote(id, newTab = false) {
  await flushDriveSave();
  await flushLocalSave();
  const note = localNotes.find((n) => n.id === id);
  if (!note) return;
  tabsLeaveCurrent();
  tabsEnter("local", id, newTab);
  storageMode = "local";
  currentFileId = id;
  const token = resetOpenDocState();

  document.getElementById("empty-state").classList.add("hidden");
  document.getElementById("writing-panel").classList.remove("hidden");
  renderSidebar(currentSearchValue());
  renderLocalNotes(currentSearchValue());
  renderLocalDocHeader(note);

  // .md local notes now get the same live Markdown editor as Drive .md docs
  // (file-extension based, matching js/editor.js's openDoc) — only .txt
  // stays plain. Older IndexedDB-fallback notes have no `ext` field and
  // stay plain-text.
  const richMarkdown = note.ext === ".md";
  const editorOpts = { rich: richMarkdown, toolbar: richMarkdown };
  if (await openFromDraft(editorOpts, token)) return;
  if (token !== docOpenToken) return;

  // Always read again: other programs may have changed the file.
  let stored;
  try {
    stored = await localReadStored(id);
  } catch (e) {
    console.error("openLocalNote error", e);
  }
  if (token !== docOpenToken) return;
  if (!stored || stored.deleted) {
    if (stored) setSyncStatus("error", t("conflict.deletedStatus"));
    else setSyncStatus("error", t("sync.openFailed") + " · " + formatTime(new Date()), true);
    return;
  }
  docBase = stored;
  note.body = stored.text;
  editorOpen(stored.text, editorOpts);
  setSyncStatus("saved", t("sync.opened") + " · " + formatTime(new Date()));
  updateWordCount();
  tabsRestoreScroll();
}

/* Title, folder and dates of the open local note. */
function renderLocalDocHeader(note) {
  document.getElementById("doc-title").value = note.title || t("editor.titlePlaceholder");
  autoResize(document.getElementById("doc-title"));

  const parent = note.parentId
    ? localNotes.find((n) => n.id === note.parentId)
    : null;
  document.getElementById("meta-folder-name").textContent = parent
    ? parent.title
    : "notes_local";

  const created = note.createdTime ? new Date(note.createdTime) : null;
  renderCreatedDateChip(created, async (newDate) => {
    await renameLocalNote(note.id, null, newDate);
  });
  renderModifiedDate(note.modifiedTime);
}

/* The stored version of a note, for js/conflict.js (same shape as
   driveReadStored; local notes have no version or claim). */
async function localReadStored(id) {
  const note = localNotes.find((n) => n.id === id);
  if (!note) return { deleted: true };
  if (!note.handle) {
    const record = await localDbGet(id);
    return record ? { text: record.body || "", modifiedTime: record.modifiedTime } : { deleted: true };
  }
  try {
    const file = await note.handle.getFile();
    return {
      text: decodeNoteBytes(await file.arrayBuffer()),
      modifiedTime: new Date(file.lastModified).toISOString(),
    };
  } catch (e) {
    if (e.name === "NotFoundError") return { deleted: true };
    throw e;
  }
}

/* js/conflict.js put the stored version into the editor. */
function localStoredAdopted(id, stored) {
  const note = localNotes.find((n) => n.id === id);
  note.body = stored.text;
  note.modifiedTime = stored.modifiedTime;
  renderLocalDocHeader(note);
  renderLocalNotes(currentSearchValue());
}

/* Saves the editor's text as a new note next to the original and goes on
   writing there. */
async function localMoveOpenDocToCopy(title, stored) {
  const original = localNotes.find((n) => n.id === currentFileId);
  const text = editorGetText();
  const ext = isRichMarkdownActive() ? ".md" : ".txt";
  const created = original ? new Date(original.createdTime) : new Date();
  let copy;
  try {
    copy = await addLocalNote(original ? original.parentId : null, ext, title, text, created);
  } catch (e) {
    if (e.name !== "NotFoundError") throw e;
    copy = await addLocalNote(null, ext, title, text, created); // the folder was deleted too
  }
  continueInCopy(copy.id, null, { text });
  if (stored.deleted) localNotes = localNotes.filter((n) => n !== original);
  renderLocalDocHeader(copy);
  renderLocalNotes(currentSearchValue());
}

/* ─── SAVE ─── */
function scheduleLocalSave() {
  if (storageMode !== "local" || !currentFileId) return;
  docEdited = true;
  scheduleDraft();
  if (!getSetting("behavior.autoSave")) return;
  localDirty = true;
  if (localSaveTimer) clearTimeout(localSaveTimer);
  setSyncStatus("saving", t("sync.saving"));
  localSaveTimer = setTimeout(() => {
    saveLocalNow();
  }, 1200);
}

async function flushLocalSave() {
  if (localSaveTimer) {
    clearTimeout(localSaveTimer);
    localSaveTimer = null;
  }
  if (localDirty) await saveLocalNow();
  else await docSaveQueue; // a save or conflict question may still be running
}

function saveLocalNow() {
  return queueDocSave(saveLocalOnce);
}

async function saveLocalOnce() {
  if (storageMode !== "local" || !currentFileId || !docBase || docLocked) return;
  try {
    let note = localNotes.find((n) => n.id === currentFileId);
    const typedTitle = () => document.getElementById("doc-title").value.trim() || t("editor.titlePlaceholder");
    if (!note || editorGetText() !== docBase.text || typedTitle() !== note.title) {
      if (!(await docReadyToSave())) return;
      note = localNotes.find((n) => n.id === currentFileId);
    }
    const id = currentFileId;
    const title = typedTitle();
    const text = editorGetText();
    if (localFsSupported && localFsConnected) await writeLocalNoteFs(note, title, text);
    else await writeLocalNoteIdb(note, title, text);
    if (currentFileId !== id) return;
    docBase = { text };
    broadcastDoc(false);
    docSaved([title, note.title], text);
    renderLocalNotes(currentSearchValue());
  } catch (e) {
    console.error("saveLocalNow error", e);
    setSyncStatus("error", t("sync.saveFailed") + " · " + formatTime(new Date()), true);
  }
}

async function writeLocalNoteIdb(note, title, text) {
  if (note.title === title && text === docBase.text) return;
  note.title = title;
  note.body = text;
  note.modifiedTime = new Date().toISOString();
  await localDbPut(note);
}

/* ─── IMPORT ─── (export lives in js/editor.js: exportCurrentDoc — it works
   for Drive docs too) */
function importLocalNote() {
  document.getElementById("local-import-input").click();
}

async function onImportInputChange(input) {
  const file = input.files[0];
  if (!file) return;
  input.value = "";
  const extMatch = file.name.match(DOC_EXT_REGEX);
  const ext = extMatch ? extMatch[0].toLowerCase() : ".txt";
  const title = file.name.replace(DOC_EXT_REGEX, "") || t("local.importedTitle");
  try {
    await createLocalNote(null, ext, title, decodeNoteBytes(await file.arrayBuffer()));
  } catch (e) {
    console.error("importLocalNote failed", e);
    setSyncStatus("error", t("sync.createFailed") + " · " + formatTime(new Date()));
  }
}

/* ─── LOCAL SIDEBAR RENDERING ─── */
/* Same rule as the Drive tree (js/sidebar.js: renderFolderNode): only
   document titles match — a folder shows when something inside it does. */
function localSubtreeMatches(node, q) {
  if (!q) return true;
  if (node.type !== "folder") return (node.title || "").toLowerCase().includes(q);
  return getLocalChildren(node.id).some((child) => localSubtreeMatches(child, q));
}

function renderLocalNotes(filter = "") {
  renderTabs(); // a rename shows in the tab too
  const list = document.getElementById("local-list");
  if (!list) return;

  if (localFsSupported && !localFsConnected) {
    list.innerHTML = "";
    renderLocalConnectPrompt(list);
    return;
  }

  const q = (filter || "").trim().toLowerCase();
  list.innerHTML = "";

  if (!localFsSupported) {
    const notice = document.createElement("div");
    notice.style.cssText =
      "padding:8px 8px 4px;color:var(--text-muted);font-size:max(11px, var(--ui-min-font));line-height:1.5;";
    notice.textContent = t("local.fallbackNotice");
    list.appendChild(notice);
  }

  const roots = getLocalRootNodes();
  if (roots.length === 0) {
    const empty = document.createElement("div");
    empty.style.cssText =
      "padding:10px 8px 12px;color:var(--text-muted);font-size:max(12px, var(--ui-min-font));line-height:1.6;";
    empty.textContent = q ? t("sidebar.noMatchingLocalNotes") : t("sidebar.noLocalNotesYet");
    list.appendChild(empty);
    return;
  }

  renderLocalNodes(roots, list, q);
}

/* Sorted by stored name like the Drive tree (Drive lists with orderBy:"name"
   — folders and files mixed). Fallback notes have no `name`, so their title. */
function renderLocalNodes(nodes, container, q) {
  const sorted = nodes.slice().sort((a, b) => (a.name || a.title || "").localeCompare(b.name || b.title || ""));
  for (const node of sorted) {
    if (node.type === "folder") renderLocalFolderNode(node, container, q);
    else if (node.type === "note") renderLocalNoteRow(node, container, q);
  }
}

function renderLocalFolderNode(node, container, q) {
  if (!localSubtreeMatches(node, q)) return;

  const isOpen = localExpandedFolders.has(node.id) || !!q;
  const folderEl = document.createElement("div");
  folderEl.className = "folder" + (isOpen ? " open" : "");
  folderEl.dataset.id = node.id;

  folderEl.innerHTML = `
    <div class="folder-header" onclick="toggleLocalFolder('${node.id}')">
      <svg class="folder-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="9 18 15 12 9 6"></polyline>
      </svg>
      ${folderIcon(isOpen)}
      <span class="folder-name">${escHtml(node.title || t("local.newFolderDefaultName"))}</span>
      <span class="folder-count">${countLocalDocs(node.id)}</span>
    </div>
    <div class="folder-items"></div>
  `;

  const header = folderEl.querySelector(".folder-header");
  wireDragSource(header, "local", node.id);
  wireDragTarget(header, "local", node.id);
  header.addEventListener("contextmenu", (e) =>
    localFolderContextMenu(e, node, header.querySelector(".folder-name")),
  );

  const items = folderEl.querySelector(".folder-items");
  if (isOpen) {
    renderLocalNodes(getLocalChildren(node.id), items, q);
    items.appendChild(newDocButton(() => openLocalModal(node.id, "doc")));
  }
  container.appendChild(folderEl);
}

function renderLocalNoteRow(node, container, q) {
  const title = node.title || t("editor.titlePlaceholder");
  if (q && !title.toLowerCase().includes(q)) return;

  const item = document.createElement("div");
  item.className =
    "doc-item" + (storageMode === "local" && node.id === currentFileId ? " active" : "");
  item.dataset.id = node.id;
  item.onclick = () => {
    openLocalNote(node.id);
    if (isMobileViewport()) closeSidebarMobile();
  };
  wireDragSource(item, "local", node.id);
  item.innerHTML = `
    ${fileIcon(hasFileContent(node))}
    <span class="doc-name">${escHtml(title)}</span>
  `;
  item.addEventListener("contextmenu", (e) =>
    localFileContextMenu(e, node, item.querySelector(".doc-name")),
  );
  container.appendChild(item);
}

function toggleLocalFolder(folderId) {
  if (localExpandedFolders.has(folderId)) localExpandedFolders.delete(folderId);
  else localExpandedFolders.add(folderId);
  renderLocalNotes(currentSearchValue());
}

/* Lets dropping on empty sidebar space (not on any folder row) move/copy an
   item to the local tree's top level (parentId null). Wired once at
   startup — #local-list itself persists across renderLocalNotes() calls,
   only its innerHTML changes. Uses wireDragTarget from js/sidebar.js, shared
   by both sidebar panels. */
function initLocalDragDrop() {
  const list = document.getElementById("local-list");
  wireDragTarget(list, "local", null);
}

/* Right-clicking empty space in the local tree (not on any row) offers
   root-level create actions — mirrors initSidebarContextMenu in
   js/sidebar.js for the Drive tree. */
function initLocalContextMenu() {
  document.getElementById("local-list").addEventListener("contextmenu", localRootContextMenu);
}

/* ─── SIDEBAR HELPERS (local tree rendering) ─── */
function getLocalRootNodes() {
  return localNotes.filter((n) => n.parentId === null);
}

function getLocalChildren(parentId) {
  return localNotes.filter((n) => n.parentId === parentId);
}

/* Returns true if `candidateId` is `ancestorId` itself or sits somewhere in
   its subtree (walking up candidateId's parentId chain) — blocks dropping a
   folder into its own descendant. */
function isLocalDescendant(candidateId, ancestorId) {
  if (candidateId === ancestorId) return true;
  let cur = localNotes.find((n) => n.id === candidateId);
  while (cur && cur.parentId !== null) {
    if (cur.parentId === ancestorId) return true;
    cur = localNotes.find((n) => n.id === cur.parentId);
  }
  return false;
}

/* Local counterpart of js/drive.js's populateDriveFolderSelect — fills the
   create modal's parent-folder picker with local folders, indented by depth. */
function populateLocalFolderSelect(sel, rootOptionHtml) {
  sel.innerHTML = rootOptionHtml;
  appendLocalFolderOptions(sel);
}

/* One <option> per local folder (value = its "local-…" id), indented by
   depth — also used by the calendar's folder filter (js/calendar.js). */
function appendLocalFolderOptions(container) {
  function addOptions(parentId, prefix) {
    const folders = getLocalChildren(parentId)
      .filter((n) => n.type === "folder")
      .sort((a, b) => (a.title || "").localeCompare(b.title || ""));
    for (const f of folders) {
      const opt = document.createElement("option");
      opt.value = f.id;
      opt.textContent = prefix + f.title;
      container.appendChild(opt);
      addOptions(f.id, prefix + "  ");
    }
  }
  addOptions(null, "");
}

function countLocalDocs(parentId) {
  const children = getLocalChildren(parentId);
  let count = 0;
  for (const c of children) {
    if (c.type === "note") count++;
    if (c.type === "folder") count += countLocalDocs(c.id);
  }
  return count;
}

/* ─── FOLDER PRINT ───
   Right-click "Print folder" (js/contextmenu.js: localFolderContextMenu)
   walks the whole subtree collecting notes, lazily reading real-FS bodies
   the same way openLocalNote does, then hands the list to js/editor.js's
   printFolderDocs to lay out and print. */
async function collectLocalFolderDocs(folderNode) {
  const noteNodes = [];
  const walk = (parentId, folderName) => {
    for (const child of getLocalChildren(parentId)) {
      if (child.type === "folder") walk(child.id, child.title);
      else noteNodes.push({ node: child, folderName });
    }
  };
  walk(folderNode.id, folderNode.title);

  return Promise.all(
    noteNodes.map(async ({ node, folderName }) => {
      const body = await readLocalNodeBody(node);
      return {
        title: node.title || t("editor.titlePlaceholder"),
        folderName,
        created: node.createdTime ? new Date(node.createdTime) : null,
        modified: node.modifiedTime ? new Date(node.modifiedTime) : null,
        text: body,
        rich: node.ext === ".md",
      };
    }),
  );
}

async function printLocalFolder(folderNode) {
  setSyncStatus("saving", t("sync.printingFolder"));
  try {
    const docs = await collectLocalFolderDocs(folderNode);
    printFolderDocs(docs);
  } catch (e) {
    console.error("printLocalFolder error", e);
    setSyncStatus("error", t("sync.openFailed"));
  }
}

/* ═══════════════════════════════════════════════════════════════════════
   REAL-FILESYSTEM BACKEND (File System Access API)
   ═══════════════════════════════════════════════════════════════════════ */

function renderLocalConnectPrompt(list) {
  const wrap = document.createElement("div");
  wrap.style.cssText = "padding:10px 8px 12px;";
  const msg = document.createElement("div");
  msg.style.cssText = "color:var(--text-muted);font-size:max(12px, var(--ui-min-font));line-height:1.6;margin-bottom:8px;";
  msg.textContent = localRootHandle ? t("local.reconnectPrompt") : t("local.connectPrompt");
  const btn = document.createElement("button");
  btn.className = "btn btn-accent";
  btn.style.cssText = "font-size:max(12px, var(--ui-min-font));padding:5px 10px;";
  btn.textContent = localRootHandle ? t("local.reconnectButton") : t("local.connectButton");
  btn.onclick = () => (localRootHandle ? reconnectLocalFolder() : connectLocalFolder());
  wrap.appendChild(msg);
  wrap.appendChild(btn);
  if (localRootHandle) {
    // Chrome 122+ offers "Allow on every visit" in this re-grant prompt —
    // choosing it is the only way a web app can stay connected across visits.
    const hint = document.createElement("div");
    hint.style.cssText = "color:var(--text-muted);font-size:max(11px, var(--ui-min-font));line-height:1.5;margin-top:8px;";
    hint.textContent = t("local.reconnectHint");
    wrap.appendChild(hint);
  }
  list.appendChild(wrap);
}

/* Drops the in-memory handle (the stored one is replaced on the next
   successful connect) so the prompt switches to "Connect folder" — used when
   the saved handle can't be re-granted or its folder no longer exists. */
function forgetLocalRootHandle(messageKey) {
  localRootHandle = null;
  localFsConnected = false;
  plannerResetDataCaches(); // the planner can't keep writing into a folder we no longer have
  renderLocalNotes(currentSearchValue());
  setSyncStatus("error", t(messageKey));
}

async function connectLocalFolder() {
  try {
    const parentHandle = await window.showDirectoryPicker({
      id: "andysnote-local",
      mode: "readwrite",
      startIn: "documents",
    });
    const rootHandle = await parentHandle.getDirectoryHandle(ANDYSNOTE_ROOT_NAME, { create: true });
    await localHandlePut("root", { handle: rootHandle });
    localRootHandle = rootHandle;
    await clearSyncRecords();
    await connectToRootHandle(rootHandle, /*isNewConnection*/ true);
  } catch (e) {
    if (e.name !== "AbortError") {
      console.error("connectLocalFolder failed", e);
      setSyncStatus("error", t("local.connectFailed"), true);
    }
  }
}

/* Settings: switch to another folder on this PC. The old folder's files are
   left alone. Everything still pending for the old folder is saved there
   first, and the open note is closed, so nothing can be written into a
   same-named file in the new folder. */
async function changeLocalFolder() {
  if (bulkSyncInProgress) {
    setSyncStatus("error", t("local.changeBusy"));
    return;
  }
  if (!localRootHandle) return connectLocalFolder();
  let rootHandle;
  try {
    const parentHandle = await window.showDirectoryPicker({
      id: "andysnote-local",
      mode: "readwrite",
      startIn: "documents",
    });
    rootHandle = await parentHandle.getDirectoryHandle(ANDYSNOTE_ROOT_NAME, { create: true });
    if (await localRootHandle.isSameEntry(rootHandle)) {
      if (localFsConnected) setSyncStatus("saved", t("local.changeSame"));
      else await reconnectLocalFolder();
      return;
    }
  } catch (e) {
    if (e.name !== "AbortError") {
      console.error("changeLocalFolder failed", e);
      setSyncStatus("error", t("local.connectFailed"));
    }
    return;
  }

  if (openTabs.some((tab) => tab.mode === "local" && tab.draft)) {
    setSyncStatus("error", t("local.changeUnsaved"));
    return;
  }
  const noteOpen = storageMode === "local" && currentFileId;
  if (noteOpen && localFsConnected) {
    await flushLocalSave();
    if (docEdited) await saveLocalNow();
    if (docEdited) {
      setSyncStatus("error", t("local.changeUnsaved"));
      return;
    }
  }
  await flushPlannerSave();
  if (plannerDirtyMonths.size) {
    setSyncStatus("error", t("local.changeUnsaved"));
    return;
  }
  plannerResetDataCaches();
  if (noteOpen) showEmptyState();
  removeTabs((tab) => tab.mode === "local");
  clearTimeout(localSaveTimer);
  localSaveTimer = null;
  localDirty = false;
  // Ids are kept by path across rescans, so the old list must not be there.
  localNotes = [];
  localExpandedFolders.clear();
  if (calScopeFolderId && !findNodeById(calScopeFolderId, driveTree)) calScopeFolderId = null;
  driveNewerChecked = false;
  driveNewerCandidates = [];
  dismissDriveNewerNotice();
  claudeForgetLocalFolder();

  localRootHandle = rootHandle;
  try {
    await localHandlePut("root", { handle: rootHandle });
    await clearSyncRecords();
    await connectToRootHandle(rootHandle, /*isNewConnection*/ true);
    renderCalendar();
    setSyncStatus("saved", t("local.changeDone"));
  } catch (e) {
    console.error("changeLocalFolder failed", e);
    forgetLocalRootHandle("local.connectFailed");
  }
}

async function reconnectLocalFolder() {
  if (!localRootHandle) return connectLocalFolder();
  const perm = await localRootHandle.requestPermission({ mode: "readwrite" }).catch(() => "denied");
  if (perm !== "granted") {
    forgetLocalRootHandle("local.reconnectDenied");
    return;
  }
  try {
    await connectToRootHandle(localRootHandle, /*isNewConnection*/ false);
  } catch (e) {
    console.error("reconnectLocalFolder failed", e);
    forgetLocalRootHandle("local.folderMissing");
  }
}

async function connectToRootHandle(rootHandle, isNewConnection) {
  localFsConnected = true;
  if (isNewConnection) {
    await migrateIdbToFolder(rootHandle);
  }
  await rescanLocalFolder();
  if (isLocalFirst()) await plannerSwitchBackend(); // browser storage -> the folder's Calendar/
  maybeCheckDriveNewer();
}

/* "Folder/Sub/name.txt" — a real-FS node's position on disk. */
function localNodePath(node) {
  const parts = [];
  for (let n = node; n; n = n.parentId ? localNotes.find((p) => p.id === n.parentId) : null) {
    parts.unshift(n.name || n.title);
  }
  return parts.join("/");
}

function localChildPath(parentId, name) {
  const parent = parentId ? localNotes.find((n) => n.id === parentId) : null;
  return parent ? localNodePath(parent) + "/" + name : name;
}

/* Re-reads the whole folder but keeps every existing node's id (matched by
   path), so expanded folders and the open note survive. When a folder was
   just renamed/moved, pass its old and new path so its subtree keeps its
   ids under the new location too. */
async function rescanLocalFolder(movedFrom, movedTo) {
  if (!localRootHandle) return;
  const idByPath = new Map(localNotes.map((n) => [localNodePath(n), n.id]));
  if (movedFrom) {
    for (const [path, id] of [...idByPath]) {
      if (path === movedFrom || path.startsWith(movedFrom + "/")) {
        idByPath.set(movedTo + path.slice(movedFrom.length), id);
      }
    }
  }
  localNotes = await walkLocalFolder(localRootHandle, null, "", idByPath);
  renderLocalNotes(currentSearchValue());
}

/* Recursively lists one real directory's contents into flat `localNotes`
   entries. Bodies are NOT read here (lazy — only on open), so this stays
   fast even for large folders. */
async function walkLocalFolder(dirHandle, parentId, parentPath = "", idByPath = new Map()) {
  const nodes = [];
  for await (const [name, handle] of dirHandle.entries()) {
    // The planner's reserved folder (see plannerFsDir in js/planner.js) is
    // app data, not documents — keep it out of the tree, like on Drive.
    if (parentId === null && handle.kind === "directory" && name === PLANNER_FOLDER_NAME) continue;
    const path = parentPath ? parentPath + "/" + name : name;
    if (handle.kind === "directory") {
      const now = new Date().toISOString();
      const folderId = idByPath.get(path) || genLocalId();
      nodes.push({
        id: folderId,
        type: "folder",
        parentId,
        title: name,
        name,
        createdTime: now,
        modifiedTime: now,
        handle,
        ext: null,
      });
      const children = await walkLocalFolder(handle, folderId, path, idByPath);
      nodes.push(...children);
    } else if (handle.kind === "file" && isDriveDocName(name)) {
      const file = await handle.getFile();
      const { cleanTitle, createdDate } = parseCreatedFromName(name);
      const extMatch = name.match(DOC_EXT_REGEX);
      const ext = extMatch ? extMatch[0].toLowerCase() : ".txt";
      nodes.push({
        id: idByPath.get(path) || genLocalId(),
        type: "note",
        parentId,
        title: cleanTitle,
        name,
        body: undefined, // lazily loaded on open
        size: file.size,
        createdTime: (createdDate || new Date(file.lastModified)).toISOString(),
        modifiedTime: new Date(file.lastModified).toISOString(),
        handle,
        ext,
      });
    }
  }
  return nodes;
}

function resolveParentDirHandle(parentId) {
  if (parentId === null || parentId === undefined) return localRootHandle;
  const parent = localNotes.find((n) => n.id === parentId);
  return parent ? parent.handle : null;
}

/* Tries "title", then "title (2)", "title (3)", ... until an unused name is
   found in `dir` — used for both file and folder creation so two same-day
   "Untitled" notes (identical filename otherwise) don't silently collide. */
async function uniqueLocalName(dir, baseTitle, buildName, excludeName) {
  let n = 0;
  while (true) {
    const candidateTitle = n === 0 ? baseTitle : `${baseTitle} (${n + 1})`;
    const name = buildName(candidateTitle);
    if (name === excludeName) return { name, title: candidateTitle };
    const existsAsFile = await dir.getFileHandle(name).then(() => true).catch(() => false);
    const existsAsDir = existsAsFile
      ? true
      : await dir.getDirectoryHandle(name).then(() => true).catch(() => false);
    if (!existsAsFile && !existsAsDir) return { name, title: candidateTitle };
    n++;
  }
}

async function addLocalNoteFs(parentId, ext, presetTitle, presetBody, created) {
  const dir = resolveParentDirHandle(parentId);
  if (!dir) return;
  const baseTitle = presetTitle || t("editor.titlePlaceholder");
  const { name, title } = await uniqueLocalName(dir, baseTitle, (t) => buildStoredName(t, ext, created));
  const handle = await dir.getFileHandle(name, { create: true });
  const writable = await handle.createWritable();
  await writable.write(presetBody || "");
  await writable.close();
  const node = {
    id: genLocalId(),
    type: "note",
    parentId,
    title,
    name,
    body: presetBody || "",
    createdTime: created.toISOString(),
    modifiedTime: new Date().toISOString(),
    handle,
    ext,
  };
  localNotes.push(node);
  return node;
}

async function createLocalFolderFs(parentId, presetTitle) {
  const dir = resolveParentDirHandle(parentId);
  if (!dir) return;
  const baseTitle = presetTitle || t("local.newFolderDefaultName");
  const { name, title } = await uniqueLocalName(dir, baseTitle, (t) => t);
  const handle = await dir.getDirectoryHandle(name, { create: true });
  const now = new Date().toISOString();
  const folder = {
    id: genLocalId(),
    type: "folder",
    parentId,
    title,
    name,
    createdTime: now,
    modifiedTime: now,
    handle,
    ext: null,
  };
  localNotes.push(folder);
  renderLocalNotes(currentSearchValue());
}

async function deleteLocalNoteFs(id) {
  const node = localNotes.find((n) => n.id === id);
  if (!node) return;
  const parentDir = resolveParentDirHandle(node.parentId);
  try {
    if (node.type === "folder") {
      await parentDir.removeEntry(node.name, { recursive: true });
    } else {
      await parentDir.removeEntry(node.name);
    }
  } catch (e) {
    if (e.name !== "NotFoundError") throw e; // already gone is fine; anything else still exists
  }

  const idsToRemove = new Set([id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const n of localNotes) {
      if (idsToRemove.has(n.parentId) && !idsToRemove.has(n.id)) {
        idsToRemove.add(n.id);
        changed = true;
      }
    }
  }
  idsToRemove.forEach((nodeId) => deleteDraft(docKey("local", nodeId)));
  localNotes = localNotes.filter((n) => !idsToRemove.has(n.id));
  removeTabs((tab) => tab.mode === "local" && idsToRemove.has(tab.id));
  if (idsToRemove.has(currentFileId)) {
    currentFileId = null;
    showEmptyState();
  }
  renderLocalNotes(currentSearchValue());
}

/* Recursively copies every real file/folder from src into (already-created)
   dest — the core of "rename a folder", since File System Access has no
   native move/rename. */
async function copyLocalFolderContents(srcDirHandle, destDirHandle) {
  for await (const [name, handle] of srcDirHandle.entries()) {
    if (handle.kind === "directory") {
      const newSubDir = await destDirHandle.getDirectoryHandle(name, { create: true });
      await copyLocalFolderContents(handle, newSubDir);
    } else {
      const file = await handle.getFile();
      const newFileHandle = await destDirHandle.getFileHandle(name, { create: true });
      const writable = await newFileHandle.createWritable();
      await writable.write(file); // byte for byte: folders may hold images too
      await writable.close();
    }
  }
}

/* Shared rename core for both files and folders — always rebuilds the full
   on-disk name via buildStoredName(), whether the title changed, the
   created date changed, or (for the date-edit flow) both stay the same for
   one and change for the other. Used by renameLocalNoteFs (title edits),
   the created-date chip's edit callback, and file/folder creation dedup. */
async function renameLocalNoteFs(id, newTitle, newCreatedDate) {
  const node = localNotes.find((n) => n.id === id);
  if (!node) return;
  const finalTitle = newTitle !== undefined && newTitle !== null ? newTitle : node.title;
  const finalDate = newCreatedDate || new Date(node.createdTime);
  const parentDir = resolveParentDirHandle(node.parentId);
  if (!parentDir) return;

  if (node.type === "folder") {
    const { name: newName } = await uniqueLocalName(parentDir, finalTitle, (t) => t, node.name);
    const oldPath = localNodePath(node);
    if (newName !== node.name) {
      const newDirHandle = await parentDir.getDirectoryHandle(newName, { create: true });
      await copyLocalFolderContents(node.handle, newDirHandle);
      await parentDir.removeEntry(node.name, { recursive: true });
    }
    // Folder contents (and their handles) are cheapest to refresh via a full
    // rescan rather than surgically patching every descendant's handle.
    await rescanLocalFolder(oldPath, localChildPath(node.parentId, newName));
    return;
  }

  const { name: newName, title: dedupedTitle } = await uniqueLocalName(
    parentDir,
    finalTitle,
    (t) => buildStoredName(t, node.ext, finalDate),
    node.name,
  );
  if (newName === node.name) return;

  // The file as it is on disk; unsaved edits follow with the next save.
  const file = await node.handle.getFile();
  const newHandle = await parentDir.getFileHandle(newName, { create: true });
  const writable = await newHandle.createWritable();
  await writable.write(file);
  await writable.close();
  await parentDir.removeEntry(node.name);

  node.handle = newHandle;
  node.name = newName;
  node.title = dedupedTitle;
  node.createdTime = finalDate.toISOString();

  if (id === currentFileId) {
    document.getElementById("doc-title").value = dedupedTitle;
  }
  renderLocalNotes(currentSearchValue());
}

/* Drag-and-drop move within the real filesystem — same "copy into new
   location, then remove the original" approach as renameLocalNoteFs's
   folder branch, since File System Access has no native move either. */
async function moveLocalNodeFs(id, newParentId) {
  const node = localNotes.find((n) => n.id === id);
  if (!node || node.parentId === newParentId) return;
  const oldParentDir = resolveParentDirHandle(node.parentId);
  const newParentDir = resolveParentDirHandle(newParentId);
  if (!oldParentDir || !newParentDir) return;

  if (node.type === "folder") {
    const { name: newName } = await uniqueLocalName(newParentDir, node.title, (t) => t);
    const oldPath = localNodePath(node);
    const newDirHandle = await newParentDir.getDirectoryHandle(newName, { create: true });
    await copyLocalFolderContents(node.handle, newDirHandle);
    await oldParentDir.removeEntry(node.name, { recursive: true });
    // Same as renameLocalNoteFs's folder branch: cheapest to refresh every
    // descendant handle via a full rescan rather than patching them by hand.
    await rescanLocalFolder(oldPath, localChildPath(newParentId, newName));
    return;
  }

  const { name: newName } = await uniqueLocalName(
    newParentDir,
    node.title,
    (t) => buildStoredName(t, node.ext, new Date(node.createdTime)),
  );
  // The file as it is on disk; unsaved edits follow with the next save.
  const file = await node.handle.getFile();
  const newHandle = await newParentDir.getFileHandle(newName, { create: true });
  const writable = await newHandle.createWritable();
  await writable.write(file);
  await writable.close();
  await oldParentDir.removeEntry(node.name);

  node.handle = newHandle;
  node.name = newName;
  node.parentId = newParentId;
  renderLocalNotes(currentSearchValue());
}

async function writeLocalNoteFs(note, title, text) {
  if (note.title !== title) await renameLocalNoteFs(note.id, title);
  if (text === docBase.text) return;
  const writable = await note.handle.createWritable();
  await writable.write(text);
  await writable.close();
  note.body = text;
  note.modifiedTime = new Date().toISOString();
}

/* One-time IndexedDB -> real folder export, run right after a fresh
   connect (never re-runs once the "migrated" marker is set — a partial
   failure just means it can retry on the next connect, since already-
   written files are simply overwritten again, not duplicated). */
async function migrateIdbToFolder(rootHandle) {
  const marker = await localHandleGet("migrated");
  if (marker && marker.done) return;

  const old = await localDbGetAll().catch(() => []);
  if (!old.length) {
    await localHandlePut("migrated", { done: true });
    return;
  }

  setSyncStatus("saving", t("local.migrating"));
  const idToDirHandle = new Map(); // old IndexedDB id -> new real directory handle
  const byParent = new Map();
  for (const n of old) {
    if (!byParent.has(n.parentId)) byParent.set(n.parentId, []);
    byParent.get(n.parentId).push(n);
  }

  async function migrateLevel(parentOldId, destDirHandle) {
    for (const n of byParent.get(parentOldId) || []) {
      try {
        if (n.type === "folder") {
          const { name } = await uniqueLocalName(destDirHandle, n.title, (t) => t);
          const dirHandle = await destDirHandle.getDirectoryHandle(name, { create: true });
          idToDirHandle.set(n.id, dirHandle);
          await migrateLevel(n.id, dirHandle);
        } else {
          const created = n.createdTime ? new Date(n.createdTime) : new Date();
          const { name } = await uniqueLocalName(destDirHandle, n.title, (t) =>
            buildStoredName(t, n.ext === ".md" ? ".md" : ".txt", created),
          );
          const fileHandle = await destDirHandle.getFileHandle(name, { create: true });
          const writable = await fileHandle.createWritable();
          await writable.write(n.body || "");
          await writable.close();
        }
      } catch (e) {
        console.error("migrateIdbToFolder item failed (continuing)", n, e);
      }
    }
  }

  await migrateLevel(null, rootHandle);
  await localHandlePut("migrated", { done: true });
  setSyncStatus("saved", t("local.migrateDone"));
  // Old IndexedDB copy is deliberately kept (not cleared) as a safety net.
}
