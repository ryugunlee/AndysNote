/* ─── DOCUMENT CONFLICTS ────────────────────────────────────────────────────
   Keeps the open note from silently overwriting a version saved elsewhere:
   another device, another window, or another program.

   docBase is the stored version the edits in the editor started from:
     { text, version, claim }
       version  Drive's md5Checksum, so an unchanged file isn't downloaded again
       claim    Drive only: the random mark of whoever last chose to keep
                writing here (an appProperties value, invisible to the user)
   null means the note hasn't loaded, and then it must never be saved.

   Before each save the stored version is read again (docReadyToSave). If it is
   neither docBase nor what is about to be written, the user is asked. Choosing
   "mine" or "theirs" also claims the note: every other device or window that
   has it open locks itself (lockDoc) once it sees the new claim — at once for
   windows of this browser, within DOC_CHECK_MS or on its next save elsewhere.
   Local files have no place for a claim, so only this browser's windows lock.

   This file decides; reading and writing stay in js/drive.js and js/local.js. */

const docChannel = "BroadcastChannel" in window ? new BroadcastChannel("andysnote-docs") : null;

function initDocConflicts() {
  if (docChannel) {
    docChannel.onmessage = ({ data }) => {
      if (!currentFileId || data.key !== docKey(storageMode, currentFileId)) return;
      if (data.claimed) lockDoc();
      else checkOpenDoc();
    };
  }
  setInterval(checkOpenDoc, DOC_CHECK_MS);
}

/* Saves, conflict questions and file moves run strictly one after another: an
   older text must never land after a newer one. Never wait for this queue from
   inside a queued action. */
function queueDocSave(action) {
  const result = docSaveQueue.then(action);
  docSaveQueue = result.catch(() => {});
  return result;
}

function broadcastDoc(claimed) {
  if (docChannel) docChannel.postMessage({ key: docKey(storageMode, currentFileId), claimed });
}

/* { deleted: true } or { text, version, claim, name, modifiedTime, parentId } */
function readStoredDoc() {
  return storageMode === "drive"
    ? driveReadStored(currentFileId, docBase)
    : localReadStored(currentFileId);
}

function isClaimedElsewhere(stored) {
  return docBase.claim !== undefined && stored.claim !== undefined && stored.claim !== docBase.claim;
}

/* ─── BEFORE A SAVE ─── true = go ahead and write what the editor holds. */
async function docReadyToSave() {
  const id = currentFileId;
  const stored = await readStoredDoc();
  if (currentFileId !== id || !docBase) return false;
  if (!stored.deleted) {
    if (isClaimedElsewhere(stored)) {
      lockDoc();
      return false;
    }
    if (stored.text === docBase.text || stored.text === editorGetText()) {
      docBase = stored;
      return true;
    }
  }
  return settleConflict(stored);
}

/* ─── WHILE A NOTE IS OPEN ─── Picks up versions saved elsewhere. With unsaved
   edits here nothing is touched: the next save asks. */
function checkOpenDoc() {
  if (document.hidden) return Promise.resolve();
  return queueDocSave(async () => {
    if (!currentFileId || !docBase || docLocked) return;
    if (storageMode === "drive" && !driveAccessToken) return;
    const id = currentFileId;
    let stored;
    try {
      stored = await readStoredDoc();
    } catch (e) {
      return; // offline: the next check or save finds out
    }
    if (currentFileId !== id || !docBase) return;
    if (stored.deleted) {
      if (!docEdited) setSyncStatus("error", t("conflict.deletedStatus"));
      return;
    }
    if (isClaimedElsewhere(stored)) {
      lockDoc();
    } else if (stored.text === docBase.text) {
      docBase = stored;
    } else if (!docEdited) {
      adoptStored(stored);
      setSyncStatus("saved", t("conflict.loadedNewer") + " · " + formatTime(new Date()));
    }
  });
}

/* Puts the stored version into the editor in place of what was there. */
function adoptStored(stored) {
  const wrap = document.querySelector(".editor-wrap");
  const scrollTop = wrap.scrollTop;
  const preview = isRichPreviewActive();
  forgetOpenDraft();
  docBase = stored;
  driveDirty = localDirty = docEdited = false;
  unlockDoc();
  editorOpen(stored.text, { rich: isRichMarkdownActive(), toolbar: isToolbarVisible() });
  if (preview) setRichPreviewMode(true);
  wrap.scrollTop = scrollTop;
  if (storageMode === "drive") driveStoredAdopted(currentFileId, stored);
  else localStoredAdopted(currentFileId, stored);
}

/* ─── CLAIM / LOCK ─── */
async function claimDoc(stored) {
  const claim = storageMode === "drive" ? await driveClaimDoc(currentFileId) : undefined;
  broadcastDoc(true);
  return { ...stored, claim };
}

/* Someone else chose to keep writing this note. Unsaved text stays on screen
   and in the draft store until the user decides. */
function lockDoc() {
  if (docLocked) return;
  storeDraft();
  docLocked = true;
  clearTimeout(driveSaveTimer);
  clearTimeout(localSaveTimer);
  driveSaveTimer = localSaveTimer = null;
  editorSetLocked(true);
  document.getElementById("doc-title").readOnly = true;
  document.getElementById("doc-lock-notice").hidden = false;
  setSyncStatus("error", t("conflict.lockedStatus"));
}

function unlockDoc() {
  docLocked = false;
  document.getElementById("doc-title").readOnly = false;
  document.getElementById("doc-lock-notice").hidden = true;
}

/* "Continue here" on a locked note: start from the newest version and lock the
   other side instead. Unsaved text here is asked about first. */
function takeOverDoc() {
  return queueDocSave(async () => {
    if (!docLocked) return;
    try {
      const stored = await readStoredDoc();
      if (stored.deleted || (docEdited && stored.text !== editorGetText())) {
        if (!(await settleConflict(stored))) return;
        unlockDoc();
        editorSetLocked(false);
        if (storageMode === "drive") await saveToDriveOnce();
        else await saveLocalOnce();
      } else {
        adoptStored(await claimDoc(stored));
        setSyncStatus("saved", t("sync.opened") + " · " + formatTime(new Date()));
      }
    } catch (e) {
      console.error("takeOverDoc failed", e);
      setSyncStatus("error", t("sync.openFailed"));
    }
  });
}

/* ─── ASKING ─── Returns true if the editor's text should now be written. */
async function settleConflict(stored) {
  const id = currentFileId;
  const choice = await askConflict(stored);
  if (currentFileId !== id) return false;
  if (choice === "mine") {
    docBase = await claimDoc(stored);
    return true;
  }
  if (choice === "both") {
    const title = document.getElementById("doc-title").value.trim() || t("editor.titlePlaceholder");
    const copyTitle = stored.deleted ? title : title + " " + t("conflict.copySuffix");
    if (storageMode === "drive") await driveMoveOpenDocToCopy(copyTitle, stored);
    else await localMoveOpenDocToCopy(copyTitle, stored);
    setSyncStatus("saved", t("conflict.copySaved") + " · " + formatTime(new Date()));
    return false;
  }
  if (stored.deleted) {
    forgetOpenDraft();
    closeOpenDoc();
  } else {
    adoptStored(await claimDoc(stored));
    setSyncStatus("saved", t("conflict.loadedNewer") + " · " + formatTime(new Date()));
  }
  return false;
}

/* The editor goes on with the copy just created, without interrupting it. */
function continueInCopy(id, node, base) {
  forgetOpenDraft();
  const tab = activeTab();
  if (tab) {
    tab.id = id;
    tab.node = node;
  }
  currentFileId = id;
  docBase = base;
  driveDirty = localDirty = docEdited = false;
  unlockDoc();
  editorSetLocked(false);
}

/* "mine" | "theirs" | "both". A note deleted elsewhere has nothing to
   overwrite, so there the choice is a new note or letting it go. */
function askConflict(stored) {
  // Leaving the editor first ends an unfinished Korean syllable, and stops
  // keys still being typed from pressing a button.
  if (document.activeElement) document.activeElement.blur();
  const overlay = document.getElementById("conflict-overlay");
  const deleted = !!stored.deleted;
  const count = (text) => t("conflict.chars").replace("{n}", text.length.toLocaleString());
  document.getElementById("conflict-desc").textContent = t(deleted ? "conflict.deletedDesc" : "conflict.desc");
  document.getElementById("conflict-mine-info").textContent = count(editorGetText());
  document.getElementById("conflict-mine-text").value = editorGetText();
  document.getElementById("conflict-theirs-box").hidden = deleted;
  if (!deleted) {
    const time = stored.modifiedTime ? new Date(stored.modifiedTime).toLocaleString(localeTag()) + " · " : "";
    document.getElementById("conflict-theirs-info").textContent = time + count(stored.text);
    document.getElementById("conflict-theirs-text").value = stored.text;
  }
  const mine = document.getElementById("conflict-use-mine");
  const theirs = document.getElementById("conflict-use-theirs");
  const both = document.getElementById("conflict-keep-both");
  mine.hidden = deleted;
  theirs.textContent = t(deleted ? "conflict.letGo" : "conflict.useTheirs");
  both.textContent = t(deleted ? "conflict.saveAsNew" : "conflict.keepBoth");
  overlay.classList.add("open");
  return new Promise((resolve) => {
    const choose = (choice) => () => {
      overlay.classList.remove("open");
      resolve(choice);
    };
    mine.onclick = choose("mine");
    theirs.onclick = choose("theirs");
    both.onclick = choose("both");
  });
}

/* ─── AFTER A SAVE ─── */
function docSaved(titles, text) {
  if (isOpenDocSavedAs(currentFileId, titles, text)) {
    driveDirty = localDirty = docEdited = false;
    forgetOpenDraft();
  } else {
    scheduleDraft(); // typed on meanwhile: the draft must follow the new docBase
  }
  setSyncStatus("saved", t("sync.saved") + " · " + formatTime(new Date()));
}

/* ─── LEAVING THE APP ─── Phones may end a hidden app without warning, so
   everything pending goes out as soon as the app is hidden. */
function hasUnsavedText() {
  return docEdited || openTabs.some((tab) => tab.draft) || plannerDirtyMonths.size > 0;
}

function saveBeforeLeaving() {
  storeDraft();
  flushDriveSave();
  flushLocalSave();
  flushPlannerSave();
}

function initLeaveGuard() {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) saveBeforeLeaving();
    else checkOpenDoc();
  });
  window.addEventListener("beforeunload", (e) => {
    if (!hasUnsavedText()) return;
    saveBeforeLeaving();
    e.preventDefault();
  });
}
