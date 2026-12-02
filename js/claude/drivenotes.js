/* ─── CLAUDE: DRIVE NOTES ───────────────────────────────────────────────────
   Hands the notes of one Drive folder to the bridge as a read-only copy, so
   Claude can search them. Only note text is sent — never Google credentials.
   Drive is listed fresh every time, so edits made on a phone are included;
   only notes that changed since the last call are downloaded again. */

const CLAUDE_DRIVE_ROOT = "root"; // saved instead of an id for the whole AndysNote folder
const CLAUDE_DRIVE_PARALLEL = 6;

async function claudeListDriveNotes(folderId, path = "") {
  const files = [];
  for (const item of await driveListChildren(folderId)) {
    if (item.id === plannerFolderId) continue; // reserved planner folder, not documents
    if (item.mimeType === FOLDER_MIME) {
      files.push(...(await claudeListDriveNotes(item.id, path + item.name + "/")));
    } else if (isDriveDocName(item.name)) {
      files.push({ id: item.id, path: path + item.name, version: item.modifiedTime });
    }
  }
  return files;
}

async function claudeSyncDriveNotes(folder, signal, onProgress) {
  if (!driveAccessToken || !andysNoteRootId) throw new Error("drive_signin");
  await flushDriveSave();
  const folderId = folder === CLAUDE_DRIVE_ROOT ? andysNoteRootId : folder;
  let files;
  try {
    files = await claudeListDriveNotes(folderId);
  } catch (e) {
    throw new Error("drive_read");
  }
  signal.throwIfAborted();
  const res = await claudeBridgeFetch("/notes", {
    method: "POST",
    body: JSON.stringify({ folderId, files }),
    signal,
  });
  const queue = (await res.json()).missing;
  const total = queue.length;
  let sent = 0;
  const worker = async () => {
    while (queue.length) {
      signal.throwIfAborted();
      const id = queue.pop();
      let text;
      try {
        text = await driveGetFileText(id);
      } catch (e) {
        throw new Error("drive_read");
      }
      await claudeBridgeFetch("/note", {
        method: "POST",
        body: JSON.stringify({ folderId, id, text }),
        signal,
      });
      onProgress(++sent, total);
    }
  };
  await Promise.all(Array.from({ length: CLAUDE_DRIVE_PARALLEL }, worker));
  return folderId;
}
