/* ─── RECOVERY STORE (IndexedDB) ────────────────────────────────────────────
   What this browser must remember so no text is lost. The documents
   themselves stay in Drive / the local folder; this only holds:

   - drafts: text of notes that could not be saved yet. Written while typing,
     deleted by the next successful save, put back when the note is opened
     again after a crash or reload (see openDoc / openLocalNote).
   - syncRecords: what a Drive file and its local copy looked like when a bulk
     sync last made them equal, so the next one can tell which side changed
     (see bulkDecision in js/sync.js). */

const WINDOW_ID = crypto.randomUUID(); // tells this window's drafts and messages from other windows'
const WINDOW_LOCK_PREFIX = "andysnote-window-";

function recoveryOpenDb() {
  if (recoveryDbPromise) return recoveryDbPromise;
  recoveryDbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(RECOVERY_DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(DRAFT_STORE, { keyPath: "key" });
      req.result.createObjectStore(SYNC_RECORD_STORE, { keyPath: "key" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return recoveryDbPromise;
}

async function recoveryRun(store, mode, action) {
  const db = await recoveryOpenDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = action(tx.objectStore(store));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/* Held for as long as this window lives, so other windows can tell whether
   the owner of a draft is still working on it. */
function initRecovery() {
  if (navigator.locks) navigator.locks.request(WINDOW_LOCK_PREFIX + WINDOW_ID, () => new Promise(() => {}));
}

async function isWindowAlive(windowId) {
  if (!navigator.locks) return false;
  const { held } = await navigator.locks.query();
  return held.some((lock) => lock.name === WINDOW_LOCK_PREFIX + windowId);
}

/* A name for one document that stays the same across reloads and windows.
   Real-folder notes get a new id every session, so they go by path. */
function docKey(mode, id) {
  if (mode === "drive") return "drive:" + id;
  const node = localNotes.find((n) => n.id === id);
  return "local:" + (node && node.handle ? localNodePath(node) : id);
}

/* ─── DRAFTS ─── */
function scheduleDraft() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(storeDraft, 500);
}

async function storeDraft() {
  clearTimeout(draftTimer);
  const draft = currentDraft();
  if (!draft) return;
  const key = docKey(storageMode, currentFileId);
  if (draftKey && draftKey !== key) deleteDraft(draftKey); // the note was renamed
  draftKey = key;
  try {
    await recoveryRun(DRAFT_STORE, "readwrite", (s) => s.put({ key, windowId: WINDOW_ID, ...draft }));
  } catch (e) {
    console.error("storeDraft failed", e);
  }
}

/* The draft left behind for this document, or null. One that belongs to
   another window still open is not a leftover. */
async function findDraft(key) {
  try {
    const draft = await recoveryRun(DRAFT_STORE, "readonly", (s) => s.get(key));
    if (!draft) return null;
    if (draft.windowId !== WINDOW_ID && (await isWindowAlive(draft.windowId))) return null;
    return { text: draft.text, title: draft.title, base: draft.base };
  } catch (e) {
    console.error("findDraft failed", e);
    return null;
  }
}

function deleteDraft(key) {
  return recoveryRun(DRAFT_STORE, "readwrite", (s) => s.delete(key)).catch((e) => console.error("deleteDraft failed", e));
}

/* The open document is saved (or its edits were given up). A rename may have
   changed its key since the draft was written, so both are removed. */
function forgetOpenDraft() {
  clearTimeout(draftTimer);
  deleteDraft(docKey(storageMode, currentFileId));
  if (draftKey) deleteDraft(draftKey);
  draftKey = null;
}

/* ─── BULK SYNC RECORDS ─── { key, hash, md5 } */
function syncRecordKey(driveId, localNode) {
  return driveId + "|" + docKey("local", localNode.id);
}

function getSyncRecord(key) {
  return recoveryRun(SYNC_RECORD_STORE, "readonly", (s) => s.get(key));
}

function putSyncRecord(key, hash, md5) {
  return recoveryRun(SYNC_RECORD_STORE, "readwrite", (s) => s.put({ key, hash, md5 }));
}

/* Paths mean different files once another local folder is connected. */
function clearSyncRecords() {
  return recoveryRun(SYNC_RECORD_STORE, "readwrite", (s) => s.clear());
}
