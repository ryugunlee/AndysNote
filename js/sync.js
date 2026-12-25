/* ─── BULK SYNC (Drive <-> local, one-shot) ─────────────────────────────────
   Orchestrates the two backends (js/drive.js primitives, js/local.js
   primitives) into a one-time bulk copy in either direction — "드라이브로
   보내기" (local -> Drive) and "드라이브에서 가져오기" (Drive -> local).
   Neither drive.js nor local.js is touched structurally; this file only
   walks both trees and calls their existing primitives.

   Scope (confirmed with the user): additive only. Items that exist only in
   the destination are never touched or deleted. A same-named note is
   overwritten when the copy is newer or adds to it, and left alone when that
   would bring back an old version or drop text (see bulkDecision). */

/* Both sides must be reachable first: without the real folder, notes would go
   into browser storage the user can't see. Runs on a click, so it may show
   the folder permission prompt. */
async function bulkSyncReady() {
  if (bulkSyncInProgress) return false;
  if (!driveAccessToken || !andysNoteRootId) {
    setSyncStatus("error", t("sync.needSignIn"));
    return false;
  }
  if (localFsSupported && !localFsConnected) {
    await reconnectLocalFolder();
    if (!localFsConnected) {
      setSyncStatus("error", t("sync.needFolder"));
      return false;
    }
  }
  return !bulkSyncInProgress;
}

/* ─── OVERWRITE OR NOT ─── */

async function bulkTextHash(text) {
  const bytes = new TextEncoder().encode(text.replace(/\r\n/g, "\n"));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/* Whether every line of `part` is still in `whole`, in order. A line counts as
   still there when only words were added to it (its last word may have been
   finished: "안녕하" -> "안녕하세요"). */
function containsAllText(whole, part) {
  const lines = (text) =>
    text.normalize("NFC").split(/\r?\n/).map((line) => line.split(/\s+/).filter(Boolean)).filter((words) => words.length);
  const lineContains = (words, wanted) => {
    let i = 0;
    for (const word of words) {
      const isLast = i === wanted.length - 1;
      if (word === wanted[i] || (isLast && word.startsWith(wanted[i]))) i++;
      if (i === wanted.length) return true;
    }
    return false;
  };
  const wanted = lines(part);
  let i = 0;
  for (const words of lines(whole)) {
    if (i < wanted.length && lineContains(words, wanted[i])) i++;
  }
  return i === wanted.length;
}

/* `record` is what both sides held after the last sync, if there was one.
     "same"       nothing to do
     "overwrite"  only the source changed, or it holds everything the
                  destination has plus more
     "older"      the source is the old version: leave the destination
     "both"       each side has text the other lacks: leave it, tell the user */
async function bulkDecision(source, destination, record) {
  const [sourceHash, destinationHash] = await Promise.all([bulkTextHash(source), bulkTextHash(destination)]);
  if (sourceHash === destinationHash) return "same";
  if (!source.trim()) return "older"; // never empty a note
  if (record && record.hash === destinationHash) return "overwrite";
  if (record && record.hash === sourceHash) return "older";
  if (containsAllText(source, destination)) return "overwrite";
  if (containsAllText(destination, source)) return "older";
  return "both";
}

/* What happened to the notes that weren't simply copied. `ask`: a single
   dragged note, where the user can decide on the spot. */
function newBulkReport(ask = false) {
  return { ask, older: 0, skipped: [], failed: [] };
}

function bulkMayOverwrite(decision, name, report) {
  if (decision === "overwrite") return true;
  if (report.ask) return confirm(t("sync.confirmOverwrite").replace("{name}", name));
  if (decision === "older") report.older++;
  else report.skipped.push(name);
  return false;
}

function showBulkReport(report, doneText) {
  const older = report.older ? " · " + t("sync.keptNewer").replace("{n}", report.older) : "";
  setSyncStatus(report.failed.length ? "error" : "saved", doneText + older + " · " + formatTime(new Date()));
  const list = (names) => names.slice(0, 10).join("\n") + (names.length > 10 ? "\n…" : "");
  const parts = [];
  if (report.skipped.length)
    parts.push(t("sync.skippedList").replace("{n}", report.skipped.length) + "\n" + list(report.skipped));
  if (report.failed.length)
    parts.push(t("sync.failedList").replace("{n}", report.failed.length) + "\n" + list(report.failed));
  if (parts.length) alert(parts.join("\n\n"));
}

/* ─── PUSH: local -> Drive ─── */
async function syncPushToDrive() {
  if (!(await bulkSyncReady())) return;
  if (!confirm(t("sync.confirmPush"))) return;

  bulkSyncInProgress = true;
  setSyncStatus("saving", t("sync.pushing"));
  try {
    await flushLocalSave();
    await flushDriveSave();
    // Folders not listed (or listed long ago) would look empty, and notes in
    // them would be created a second time instead of matched by name.
    await reloadEntireTree();
    await rescanLocalFolder();
    const report = newBulkReport();
    await pushNodesToDrive(getLocalRootNodes(), andysNoteRootId, report);
    await checkOpenDoc();
    renderSidebar(currentSearchValue());
    showBulkReport(report, t("sync.pushDone"));
  } catch (e) {
    console.error("syncPushToDrive failed", e);
    setSyncStatus("error", t("sync.pushFailed"));
  } finally {
    bulkSyncInProgress = false;
  }
}

async function pushNodesToDrive(localChildren, driveParentId, report) {
  for (const node of localChildren) {
    try {
      if (node.type === "folder") {
        const driveFolderId = await findOrCreateDriveFolder(node.title, driveParentId);
        await pushNodesToDrive(getLocalChildren(node.id), driveFolderId, report);
      } else {
        await pushNoteToDrive(node, driveParentId, report);
      }
    } catch (e) {
      console.error("pushNodesToDrive item failed (continuing)", node, e);
      report.failed.push(node.title);
    }
  }
}

async function pushNoteToDrive(node, driveParentId, report) {
  const name = node.name || buildStoredName(node.title, node.ext || ".txt", new Date(node.createdTime));
  const body = await readLocalNodeBody(node);
  const hash = await bulkTextHash(body);
  const matches = getDriveChildrenArray(driveParentId).filter((n) => n.name === name && n.mimeType !== FOLDER_MIME);
  if (!matches.length) {
    const created = await createDriveFile(name, driveParentId, body);
    await putSyncRecord(syncRecordKey(created.id, node), hash, created.md5Checksum);
    return;
  }
  if (matches.length > 1) {
    report.skipped.push(node.title); // Drive allows equal names: no telling which one is meant
    return;
  }
  const existing = matches[0];
  const key = syncRecordKey(existing.id, node);
  const record = await getSyncRecord(key);
  if (record && record.hash === hash && record.md5 === existing.md5Checksum) return;

  const decision = await bulkDecision(body, await driveGetFileText(existing.id), record);
  if (decision !== "same") {
    if (!bulkMayOverwrite(decision, node.title, report)) return;
    const saved = await drivePatch(existing.id, body);
    existing.modifiedTime = saved.modifiedTime;
    existing.md5Checksum = saved.md5Checksum;
    cachePutDoc(existing.id, body, saved.md5Checksum);
  }
  await putSyncRecord(key, hash, existing.md5Checksum);
}

/* ─── PULL: Drive -> local ─── */
async function syncPullFromDrive() {
  if (!(await bulkSyncReady())) return;
  if (!confirm(t("sync.confirmPull"))) return;

  bulkSyncInProgress = true;
  setSyncStatus("saving", t("sync.pulling"));
  try {
    await flushLocalSave();
    await flushDriveSave();
    await reloadEntireTree();
    await rescanLocalFolder();
    const report = newBulkReport();
    const documents = driveTree.filter((n) => !(n.mimeType === FOLDER_MIME && n.name === PLANNER_FOLDER_NAME));
    await pullNodesToLocal(documents, null, report);
    await checkOpenDoc();
    renderLocalNotes(currentSearchValue());
    showBulkReport(report, t("sync.pullDone"));
  } catch (e) {
    console.error("syncPullFromDrive failed", e);
    setSyncStatus("error", t("sync.pullFailed"));
  } finally {
    bulkSyncInProgress = false;
  }
}

async function pullNodesToLocal(driveChildren, localParentId, report) {
  const seen = new Set();
  for (const node of driveChildren) {
    try {
      if (node.mimeType === FOLDER_MIME) {
        const localFolderId = await findOrCreateLocalFolder(node.name, localParentId);
        await pullNodesToLocal(node.children, localFolderId, report);
      } else if (isDriveDocName(node.name)) {
        // Drive allows equal names in one folder, a real folder doesn't.
        if (seen.has(node.name)) report.skipped.push(parseCreatedFromName(node.name).cleanTitle);
        else await pullNoteToLocal(node, localParentId, report);
        seen.add(node.name);
      }
    } catch (e) {
      console.error("pullNodesToLocal item failed (continuing)", node, e);
      report.failed.push(parseCreatedFromName(node.name).cleanTitle);
    }
  }
}

/* Returns whether the local note now holds Drive's text because of this call. */
async function pullNoteToLocal(node, localParentId, report) {
  let local = await findLocalNote(node.name, localParentId);
  const localText = local && (await readLocalNodeBody(local));
  if (local) {
    const record = await getSyncRecord(syncRecordKey(node.id, local));
    if (record && record.md5 === node.md5Checksum && record.hash === (await bulkTextHash(localText))) return false;
  }
  const text = await driveGetFileText(node.id);
  let decision = "overwrite";
  if (local) {
    decision = await bulkDecision(text, localText, await getSyncRecord(syncRecordKey(node.id, local)));
    if (decision === "overwrite" || (decision !== "same" && bulkMayOverwrite(decision, local.title, report))) {
      await writeLocalNodeBody(local, text);
    } else if (decision !== "same") {
      return false;
    }
  } else {
    local = await addPulledNote(node.name, localParentId, text);
  }
  await putSyncRecord(syncRecordKey(node.id, local), await bulkTextHash(text), node.md5Checksum);
  return decision !== "same";
}

/* ─── STARTUP CHECK: Drive newer than the local folder ─────────────────────
   Only when the default storage is local and BOTH sides are ready (signed in
   + real folder connected) — whichever finishes second triggers it, once per
   session. A Drive doc counts as "newer" when it's missing locally, or when
   Drive's modifiedTime is later AND the text actually differs (a later
   timestamp alone happens every time a local note is pushed to Drive).
   Pulling follows the same overwrite rules as the bulk sync above. */

async function maybeCheckDriveNewer() {
  if (driveNewerChecked || !isLocalFirst()) return;
  if (!driveAccessToken || !andysNoteRootId || !localFsConnected) return;
  driveNewerChecked = true;
  try {
    await loadEntireTree();
    if (!driveTreeFullyLoaded) return;
    driveNewerCandidates = [];
    await collectDriveNewer(driveTree, [], null);
    if (driveNewerCandidates.length) showDriveNewerNotice(driveNewerCandidates.length);
  } catch (e) {
    console.error("maybeCheckDriveNewer failed", e);
  }
}

/* `localParentId` is the matching local folder's id, or undefined once a
   Drive folder has no local counterpart (everything below is then missing). */
async function collectDriveNewer(driveChildren, path, localParentId) {
  for (const node of driveChildren) {
    if (node.mimeType === FOLDER_MIME) {
      if (path.length === 0 && node.name === PLANNER_FOLDER_NAME) continue;
      const localFolder =
        localParentId === undefined
          ? null
          : getLocalChildren(localParentId).find((n) => n.type === "folder" && n.title === node.name);
      await collectDriveNewer(node.children, [...path, node.name], localFolder ? localFolder.id : undefined);
      continue;
    }
    if (!isDriveDocName(node.name)) continue;
    const local =
      localParentId === undefined
        ? null
        : getLocalChildren(localParentId).find((n) => n.type === "note" && n.name === node.name);
    if (local && new Date(node.modifiedTime) <= new Date(local.modifiedTime)) continue;
    if (local) {
      const record = await getSyncRecord(syncRecordKey(node.id, local));
      if (record && record.md5 === node.md5Checksum) continue; // Drive hasn't changed since the last sync
      const decision = await bulkDecision(await driveGetFileText(node.id), await readLocalNodeBody(local), record);
      if (decision === "same" || decision === "older") continue;
    }
    driveNewerCandidates.push({ path, node });
  }
}

function showDriveNewerNotice(count) {
  const el = document.getElementById("sync-notice");
  document.getElementById("sync-notice-text").textContent = t("sync.driveNewerNotice").replace("{n}", count);
  el.hidden = false;
}

function dismissDriveNewerNotice() {
  document.getElementById("sync-notice").hidden = true;
}

async function pullDriveNewer() {
  dismissDriveNewerNotice();
  if (bulkSyncInProgress) return;
  bulkSyncInProgress = true;
  setSyncStatus("saving", t("sync.pulling"));
  let pulled = 0;
  const report = newBulkReport();
  try {
    await flushLocalSave();
    for (const { path, node } of driveNewerCandidates) {
      let parentId = null;
      for (const folderName of path) parentId = await findOrCreateLocalFolder(folderName, parentId);
      if (await pullNoteToLocal(node, parentId, report)) pulled++;
    }
    driveNewerCandidates = [];
    await checkOpenDoc();
    renderLocalNotes(currentSearchValue());
    showBulkReport(report, t("sync.driveNewerPulled").replace("{n}", pulled));
  } catch (e) {
    console.error("pullDriveNewer failed", e);
    setSyncStatus("error", t("sync.pullFailed"));
  } finally {
    bulkSyncInProgress = false;
  }
}

/* ─── DRAG-AND-DROP CROSS-STORAGE COPY ──────────────────────────────────────
   Moving an item between the local tree and the Drive tree isn't a real
   "move" (they're different storage backends), so a drag across the sidebar's
   two panels always copies instead — see js/sidebar.js's handleTreeDrop. Both
   wrappers just reuse the bulk-sync primitives above on a single-item array,
   so folders still copy recursively for free. */
async function copyLocalNodeToDrive(node, targetDriveParentId) {
  try {
    await flushLocalSave();
    // Names are matched against what is in the target now, not when last listed.
    if (node.type === "note") await reloadFolder(targetDriveParentId);
    else await reloadEntireTree();
    const report = newBulkReport(node.type === "note");
    await pushNodesToDrive([node], targetDriveParentId, report);
    await checkOpenDoc();
    // Expand the destination so the copy is actually visible — otherwise a
    // copy into a collapsed folder looks like nothing happened, and unlike a
    // same-tree move there's no item disappearing elsewhere to hint it worked.
    if (targetDriveParentId !== andysNoteRootId) expandedFolders.add(targetDriveParentId);
    renderSidebar(currentSearchValue());
    showBulkReport(report, t("sync.copyDone"));
  } catch (e) {
    console.error("copyLocalNodeToDrive failed", e);
    setSyncStatus("error", t("sync.saveFailed"), true);
  }
}

async function copyDriveNodeToLocal(node, targetLocalParentId) {
  try {
    await flushDriveSave();
    await flushLocalSave();
    // Folders can still have unloaded (lazy) subfolders, and a listed note may
    // have changed since — list again so the copy below doesn't miss anything.
    const parent = findParentOf(node.id, driveTree);
    if (node.mimeType === FOLDER_MIME) await reloadEntireTree();
    else await reloadFolder(parent ? parent.id : andysNoteRootId);
    node = findNodeById(node.id, driveTree);
    if (!node) throw new Error("deleted on Drive");
    const report = newBulkReport(node.mimeType !== FOLDER_MIME);
    await pullNodesToLocal([node], targetLocalParentId, report);
    await checkOpenDoc();
    if (targetLocalParentId !== null) localExpandedFolders.add(targetLocalParentId);
    renderLocalNotes(currentSearchValue());
    showBulkReport(report, t("sync.copyDone"));
  } catch (e) {
    console.error("copyDriveNodeToLocal failed", e);
    setSyncStatus("error", t("sync.saveFailed"), true);
  }
}

/* ─── Drive-side helpers (tree lookup + create, mirroring modal.js:createItem) ─── */
function getDriveChildrenArray(parentId) {
  if (parentId === andysNoteRootId) return driveTree;
  function find(nodes) {
    for (const n of nodes) {
      if (n.id === parentId) return n.children;
      if (n.mimeType === FOLDER_MIME) {
        const found = find(n.children);
        if (found) return found;
      }
    }
    return null;
  }
  return find(driveTree) || [];
}

async function findOrCreateDriveFolder(name, parentId) {
  const existing = getDriveChildrenArray(parentId).find(
    (n) => n.mimeType === FOLDER_MIME && n.name === name,
  );
  if (existing) return existing.id;
  const created = await drivePost("https://www.googleapis.com/drive/v3/files", {
    name,
    mimeType: FOLDER_MIME,
    parents: [parentId],
  });
  const node = {
    id: created.id,
    name,
    mimeType: FOLDER_MIME,
    createdTime: new Date().toISOString(),
    modifiedTime: new Date().toISOString(),
    children: [],
    loaded: true,
  };
  insertIntoTree(node, parentId);
  syncFolderCache(parentId);
  return node.id;
}

async function createDriveFile(name, parentId, body) {
  const extMatch = name.match(DOC_EXT_REGEX);
  const mimeType = extMatch && extMatch[0].toLowerCase() === ".md" ? MARKDOWN_MIME : FILE_MIME;
  const created = await drivePost(
    "https://www.googleapis.com/upload/drive/v3/files",
    { name, mimeType, parents: [parentId] },
    body,
  );
  const node = {
    id: created.id,
    name,
    mimeType,
    createdTime: new Date().toISOString(),
    modifiedTime: created.modifiedTime,
    md5Checksum: created.md5Checksum,
    size: body.length,
    children: [],
    loaded: true,
  };
  insertIntoTree(node, parentId);
  syncFolderCache(parentId);
  cachePutDoc(created.id, body, created.md5Checksum);
  return node;
}

/* ─── Local-side helpers (find-or-create/overwrite; works for both the
   real-FS backend and the IndexedDB fallback — see js/local.js's own
   dual-backend comment for why the branch has to happen per-call rather
   than once). ─── */
async function readLocalNodeBody(node) {
  if (!node.handle) return node.body || "";
  // Always from disk: other programs may have changed it since it was opened.
  const file = await node.handle.getFile();
  return decodeNoteBytes(await file.arrayBuffer());
}

async function findOrCreateLocalFolder(name, parentId) {
  const existing = getLocalChildren(parentId).find((n) => n.type === "folder" && n.title === name);
  if (existing) return existing.id;

  const now = new Date().toISOString();
  if (localFsSupported && localFsConnected) {
    const dir = resolveParentDirHandle(parentId);
    const handle = await dir.getDirectoryHandle(name, { create: true });
    const node = {
      id: genLocalId(),
      type: "folder",
      parentId,
      title: name,
      name,
      createdTime: now,
      modifiedTime: now,
      handle,
      ext: null,
    };
    localNotes.push(node);
    return node.id;
  }

  const folder = { id: genLocalId(), type: "folder", parentId, title: name, createdTime: now, modifiedTime: now };
  await localDbPut(folder);
  localNotes.push(folder);
  return folder.id;
}

/* Drive's stored name always carries the title+created-date encoding (see
   js/config.js: parseCreatedFromName) regardless of which local backend
   receives it — the real-FS backend keeps that same encoding in its own
   filename, but the IndexedDB fallback has no filename concept at all, so
   it's decoded back into plain title/createdTime fields instead. */
async function findLocalNote(driveName, parentId) {
  const siblings = getLocalChildren(parentId).filter((n) => n.type === "note");
  if (!localFsSupported || !localFsConnected) {
    const { cleanTitle } = parseCreatedFromName(driveName);
    return siblings.find((n) => n.title === cleanTitle) || null;
  }
  const listed = siblings.find((n) => n.name === driveName);
  if (listed) return listed;
  // A file made since the last scan, or one whose name only differs in case
  // (the same file on Windows), must not be mistaken for a free name.
  try {
    const handle = await resolveParentDirHandle(parentId).getFileHandle(driveName);
    const file = await handle.getFile();
    return addLocalFileNode(driveName, parentId, handle, new Date(file.lastModified));
  } catch (e) {
    if (e.name === "NotFoundError") return null;
    throw e;
  }
}

async function writeLocalNodeBody(node, body) {
  if (node.handle) {
    const writable = await node.handle.createWritable();
    await writable.write(body);
    await writable.close();
  }
  node.body = body;
  node.modifiedTime = new Date().toISOString();
  if (!node.handle) await localDbPut(node);
}

async function addPulledNote(driveName, parentId, body) {
  const now = new Date();
  if (localFsSupported && localFsConnected) {
    const handle = await resolveParentDirHandle(parentId).getFileHandle(driveName, { create: true });
    const node = addLocalFileNode(driveName, parentId, handle, now);
    await writeLocalNodeBody(node, body);
    return node;
  }
  const { cleanTitle, createdDate } = parseCreatedFromName(driveName);
  const note = {
    id: genLocalId(),
    type: "note",
    parentId,
    title: cleanTitle,
    body,
    createdTime: (createdDate || now).toISOString(),
    modifiedTime: now.toISOString(),
    ext: /\.md$/i.test(driveName) ? ".md" : ".txt",
  };
  await localDbPut(note);
  localNotes.push(note);
  return note;
}

function addLocalFileNode(name, parentId, handle, modified) {
  const { cleanTitle, createdDate } = parseCreatedFromName(name);
  const node = {
    id: genLocalId(),
    type: "note",
    parentId,
    title: cleanTitle,
    name,
    createdTime: (createdDate || modified).toISOString(),
    modifiedTime: modified.toISOString(),
    handle,
    ext: name.match(DOC_EXT_REGEX)[0].toLowerCase(),
  };
  localNotes.push(node);
  return node;
}
