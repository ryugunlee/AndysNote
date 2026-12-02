/* ─── CLAUDE: NOTES FOLDER ──────────────────────────────────────────────────
   Hands the notes of the chosen sidebar folder to the bridge as a read-only
   copy, so Claude can search them. Only note text is sent — never Google
   credentials. Only notes that changed since the last call are sent again.

   The chosen folder is getSetting("claude.folder"):
     { source: "drive", id, label }  id "" = the whole AndysNote folder
     { source: "local", id, label }  id is the folder's path, "" = everything */

const CLAUDE_NOTES_PARALLEL = 6;

/* Each note: { id, path, version, read() } */
async function claudeListDriveNotes(folderId, path = "") {
  const files = [];
  for (const item of await driveListChildren(folderId)) {
    if (item.id === plannerFolderId) continue; // reserved planner folder, not documents
    if (item.mimeType === FOLDER_MIME) {
      files.push(...(await claudeListDriveNotes(item.id, path + item.name + "/")));
    } else if (isDriveDocName(item.name)) {
      files.push({
        id: item.id,
        path: path + item.name,
        version: item.modifiedTime,
        read: () => driveGetFileText(item.id),
      });
    }
  }
  return files;
}

async function claudeListLocalNotes(folderPath) {
  const prefix = folderPath ? folderPath + "/" : "";
  const exists = localNotes.some((n) => n.type === "folder" && localNodePath(n) === folderPath);
  if (folderPath && !exists) throw new Error("folder not found");
  const files = [];
  for (const note of localNotes) {
    const path = localNodePath(note);
    if (note.type === "folder" || !path.startsWith(prefix)) continue;
    const name = path.slice(prefix.length);
    const file = note.handle ? await note.handle.getFile() : null;
    files.push({
      id: note.id,
      path: isDriveDocName(name) ? name : name + (note.ext || ".txt"),
      version: file ? String(file.lastModified) : note.modifiedTime,
      read: async () => (file ? file.text() : note.body),
    });
  }
  return files;
}

async function claudeListNotes(folder) {
  if (folder.source === "drive") {
    if (!driveAccessToken || !andysNoteRootId) throw new Error("drive_signin");
    await flushDriveSave();
    return claudeListDriveNotes(folder.id || andysNoteRootId);
  }
  if (localFsSupported && !localFsConnected) throw new Error("local_disconnected");
  await flushLocalSave();
  return claudeListLocalNotes(folder.id);
}

/* Brings the bridge's copy up to date. Returns the key to chat with. */
async function claudeSyncNotes(folder, signal, onProgress) {
  const key = folder.source + ":" + folder.id;
  let files;
  try {
    files = await claudeListNotes(folder);
  } catch (e) {
    if (["drive_signin", "local_disconnected"].includes(e.message)) throw e;
    throw new Error("folder_read");
  }
  signal.throwIfAborted();
  const res = await claudeBridgeFetch("/notes", {
    method: "POST",
    body: JSON.stringify({
      folder: key,
      files: files.map(({ id, path, version }) => ({ id, path, version })),
    }),
    signal,
  });
  const missing = new Set((await res.json()).missing);
  const queue = files.filter((f) => missing.has(f.id));
  const total = queue.length;
  let sent = 0;
  const worker = async () => {
    while (queue.length) {
      signal.throwIfAborted();
      const note = queue.pop();
      let text;
      try {
        text = await note.read();
      } catch (e) {
        throw new Error("folder_read");
      }
      await claudeBridgeFetch("/note", {
        method: "POST",
        body: JSON.stringify({ folder: key, id: note.id, text }),
        signal,
      });
      onProgress(++sent, total);
    }
  };
  await Promise.all(Array.from({ length: CLAUDE_NOTES_PARALLEL }, worker));
  return key;
}
