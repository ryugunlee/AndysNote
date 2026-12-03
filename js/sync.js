/* ─── BULK SYNC (Drive <-> local, one-shot, same-name-overwrites) ──────────
   Orchestrates the two backends (js/drive.js primitives, js/local.js
   primitives) into a one-time bulk copy in either direction — "드라이브로
   보내기" (local -> Drive) and "드라이브에서 가져오기" (Drive -> local).
   Neither drive.js nor local.js is touched structurally; this file only
   walks both trees and calls their existing primitives. See docs plan for
   the full design rationale.

   Scope (confirmed with the user): additive + overwrite-on-name-collision
   only. Items that exist only in the destination are never touched or
   deleted — this is not a mirror/dedup sync. */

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

/* The open note may just have been overwritten — show the new text. */
async function reopenAfterBulkSync(mode) {
  if (!currentFileId || storageMode !== mode) return;
  if (mode === "local") return openLocalNote(currentFileId);
  const node = findNodeById(currentFileId, driveTree);
  if (node) await openDoc(node);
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
    // Folders not loaded yet would look empty, and every note in them would be
    // created a second time instead of overwritten.
    await loadEntireTree();
    if (!driveTreeFullyLoaded) throw new Error("Drive tree incomplete");
    await pushNodesToDrive(getLocalRootNodes(), andysNoteRootId);
    await reopenAfterBulkSync("drive");
    renderSidebar(currentSearchValue());
    setSyncStatus("saved", t("sync.pushDone") + " · " + formatTime(new Date()));
  } catch (e) {
    console.error("syncPushToDrive failed", e);
    setSyncStatus("error", t("sync.pushFailed"), true);
  } finally {
    bulkSyncInProgress = false;
  }
}

async function pushNodesToDrive(localChildren, driveParentId) {
  for (const node of localChildren) {
    try {
      if (node.type === "folder") {
        const driveFolderId = await findOrCreateDriveFolder(node.title, driveParentId);
        await pushNodesToDrive(getLocalChildren(node.id), driveFolderId);
      } else {
        const name = node.name || buildStoredName(node.title, node.ext || ".txt", new Date(node.createdTime));
        const body = await readLocalNodeBody(node);
        const existing = findDriveChildByName(driveParentId, name);
        if (existing) {
          await drivePatch(existing.id, body);
          existing.modifiedTime = new Date().toISOString();
          cachePutDoc(existing.id, body, existing.modifiedTime);
        } else await createDriveFile(name, driveParentId, body);
      }
    } catch (e) {
      console.error("pushNodesToDrive item failed (continuing)", node, e);
    }
  }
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
    await loadEntireTree();
    await pullNodesToLocal(driveTree, null);
    await reopenAfterBulkSync("local");
    renderLocalNotes(currentSearchValue());
    setSyncStatus("saved", t("sync.pullDone") + " · " + formatTime(new Date()));
  } catch (e) {
    console.error("syncPullFromDrive failed", e);
    setSyncStatus("error", t("sync.pullFailed"), true);
  } finally {
    bulkSyncInProgress = false;
  }
}

async function pullNodesToLocal(driveChildren, localParentId) {
  for (const node of driveChildren) {
    try {
      if (node.mimeType === FOLDER_MIME) {
        const localFolderId = await findOrCreateLocalFolder(node.name, localParentId);
        await pullNodesToLocal(node.children, localFolderId);
      } else if (isDriveDocName(node.name)) {
        const text = await driveGetFileText(node.id);
        await writeLocalFileOverwrite(node.name, localParentId, text);
      }
    } catch (e) {
      console.error("pullNodesToLocal item failed (continuing)", node, e);
    }
  }
}

/* ─── STARTUP CHECK: Drive newer than the local folder ─────────────────────
   Only when the default storage is local and BOTH sides are ready (signed in
   + real folder connected) — whichever finishes second triggers it, once per
   session. A Drive doc counts as "newer" when it's missing locally, or when
   Drive's modifiedTime is later AND the text actually differs (a later
   timestamp alone happens every time a local note is pushed to Drive).
   Pulling never overwrites a local file edited after the check ran. */

async function maybeCheckDriveNewer() {
  if (driveNewerChecked || !isLocalFirst()) return;
  if (!driveAccessToken || !andysNoteRootId || !localFsConnected) return;
  driveNewerChecked = true;
  try {
    await loadEntireTree();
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
    const text = await driveGetFileText(node.id);
    if (local && text === (await readLocalNodeBody(local))) continue;
    driveNewerCandidates.push({ path, name: node.name, text, driveModified: node.modifiedTime });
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
  await flushLocalSave();
  const openNode = storageMode === "local" ? localNotes.find((n) => n.id === currentFileId) : null;
  let pulled = 0;
  try {
    for (const c of driveNewerCandidates) {
      let parentId = null;
      for (const folderName of c.path) parentId = await findOrCreateLocalFolder(folderName, parentId);
      const local = getLocalChildren(parentId).find((n) => n.type === "note" && n.name === c.name);
      if (local && new Date(local.modifiedTime) > new Date(c.driveModified)) continue;
      await writeLocalFileOverwrite(c.name, parentId, c.text);
      pulled++;
    }
    driveNewerCandidates = [];
    renderLocalNotes(currentSearchValue());
    if (openNode && storageMode === "local" && currentFileId === openNode.id) await openLocalNote(openNode.id);
    setSyncStatus("saved", t("sync.driveNewerPulled").replace("{n}", pulled) + " · " + formatTime(new Date()));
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
    await pushNodesToDrive([node], targetDriveParentId);
    // Expand the destination so the copy is actually visible — otherwise a
    // copy into a collapsed folder looks like nothing happened, and unlike a
    // same-tree move there's no item disappearing elsewhere to hint it worked.
    if (targetDriveParentId !== andysNoteRootId) expandedFolders.add(targetDriveParentId);
    renderSidebar(currentSearchValue());
    setSyncStatus("saved", t("sync.saved") + " · " + formatTime(new Date()));
  } catch (e) {
    console.error("copyLocalNodeToDrive failed", e);
    setSyncStatus("error", t("sync.saveFailed"), true);
  }
}

async function copyDriveNodeToLocal(node, targetLocalParentId) {
  try {
    // Folders can still have unloaded (lazy) subfolders — load the whole
    // subtree first so the recursive copy below doesn't miss anything.
    await deepLoadNodes([node]);
    await pullNodesToLocal([node], targetLocalParentId);
    if (targetLocalParentId !== null) localExpandedFolders.add(targetLocalParentId);
    renderLocalNotes(currentSearchValue());
    setSyncStatus("saved", t("sync.saved") + " · " + formatTime(new Date()));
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

function findDriveChildByName(parentId, name) {
  return getDriveChildrenArray(parentId).find((n) => n.name === name) || null;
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
    modifiedTime: new Date().toISOString(),
    children: [],
    loaded: true,
  };
  insertIntoTree(node, parentId);
  syncFolderCache(parentId);
  cachePutDoc(created.id, body, node.modifiedTime);
  return node.id;
}

/* ─── Local-side helpers (find-or-create/overwrite; works for both the
   real-FS backend and the IndexedDB fallback — see js/local.js's own
   dual-backend comment for why the branch has to happen per-call rather
   than once). ─── */
async function readLocalNodeBody(node) {
  if (node.body !== undefined) return node.body;
  if (node.handle) return node.handle.getFile().then((f) => f.text());
  return "";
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
async function writeLocalFileOverwrite(driveName, parentId, body) {
  const { cleanTitle, createdDate } = parseCreatedFromName(driveName);
  const now = new Date();

  if (localFsSupported && localFsConnected) {
    const existing = getLocalChildren(parentId).find((n) => n.type === "note" && n.name === driveName);
    if (existing) {
      const writable = await existing.handle.createWritable();
      await writable.write(body);
      await writable.close();
      existing.body = body;
      existing.modifiedTime = now.toISOString();
      return;
    }
    const dir = resolveParentDirHandle(parentId);
    const extMatch = driveName.match(DOC_EXT_REGEX);
    const ext = extMatch ? extMatch[0].toLowerCase() : ".txt";
    const handle = await dir.getFileHandle(driveName, { create: true });
    const writable = await handle.createWritable();
    await writable.write(body);
    await writable.close();
    localNotes.push({
      id: genLocalId(),
      type: "note",
      parentId,
      title: cleanTitle,
      name: driveName,
      body,
      createdTime: (createdDate || now).toISOString(),
      modifiedTime: now.toISOString(),
      handle,
      ext,
    });
    return;
  }

  const existing = getLocalChildren(parentId).find((n) => n.type === "note" && n.title === cleanTitle);
  if (existing) {
    existing.body = body;
    existing.modifiedTime = now.toISOString();
    await localDbPut(existing);
    return;
  }
  const note = {
    id: genLocalId(),
    type: "note",
    parentId,
    title: cleanTitle,
    body,
    createdTime: (createdDate || now).toISOString(),
    modifiedTime: now.toISOString(),
  };
  await localDbPut(note);
  localNotes.push(note);
}
