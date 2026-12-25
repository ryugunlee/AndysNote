/* ─── CLAUDE: NOTES FOLDER ──────────────────────────────────────────────────
   Hands the notes of the chosen sidebar folder to the bridge as a read-only
   copy, so Claude can search them. Only note text is sent — never Google
   credentials. Only notes that changed since the last call are sent again.

   A note titled "지침" directly inside that folder becomes Claude's
   instructions; the bridge puts it in the system prompt.

   The chosen folder is getSetting("claude.folder"):
     { source: "drive", id, label }  id "" = the whole AndysNote folder
     { source: "local", id, label }  id is the folder's path, "" = everything */

const CLAUDE_NOTES_PARALLEL = 6;
const CLAUDE_INSTRUCTIONS_TITLE = "지침";

/* Each note: { id, path, version, read() } */
async function claudeListDriveNotes(folderId, path = "", subfolders = true) {
  const files = [];
  for (const item of await driveListChildren(folderId)) {
    if (item.id === plannerFolderId) continue; // reserved planner folder, not documents
    if (item.mimeType === FOLDER_MIME) {
      if (subfolders) files.push(...(await claudeListDriveNotes(item.id, path + item.name + "/")));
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
      read: () => readLocalNodeBody(note),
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

/* .txt wins when both 지침.txt and 지침.md exist. */
function claudeFindInstructions(files) {
  return files
    .filter((f) => !f.path.includes("/"))
    .filter((f) => parseCreatedFromName(f.path).cleanTitle.normalize("NFC").trim() === CLAUDE_INSTRUCTIONS_TITLE)
    .sort((a, b) => /\.md$/i.test(a.path) - /\.md$/i.test(b.path))[0];
}

/* The instructions' text alone, without handing over the folder ("" = none).
   Used for next-sentence suggestions, which must be quick. */
async function claudeReadInstructions(folder) {
  if (folder.source === "drive" && (!driveAccessToken || !andysNoteRootId)) throw new Error("drive_signin");
  if (folder.source === "local" && localFsSupported && !localFsConnected) throw new Error("local_disconnected");
  try {
    const files =
      folder.source === "drive"
        ? await claudeListDriveNotes(folder.id || andysNoteRootId, "", false)
        : await claudeListLocalNotes(folder.id);
    const note = claudeFindInstructions(files);
    return note ? (await note.read()).trim() : "";
  } catch (e) {
    throw new Error("folder_read");
  }
}

/* Brings the bridge's copy up to date. Returns the key to chat with and
   whether the folder has instructions. */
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
  const instructions = claudeFindInstructions(files);
  const res = await claudeBridgeFetch("/notes", {
    method: "POST",
    body: JSON.stringify({
      folder: key,
      instructions: instructions ? instructions.id : null,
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
  return { key, hasInstructions: !!instructions };
}
