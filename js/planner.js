/* ─── PLANNER (day-view 10-minute highlighter grid) ───────────────────────
   Owns everything about the calendar's per-day planner: grid rendering,
   drag-to-paint interaction, the day's activity-name legend, the
   month/year/week summary views, and its own storage layer.

   Activity names are PER DAY, not global: the 5 color slots (c1..c5) are a
   fixed palette (paint tool identity + theme-derived color only), but what
   each slot means ("운동", "코딩", ...) is decided fresh for every day and
   stored alongside that day's painted slots. A brand-new day is only ever
   *seeded* with the most-recently-typed set of names (plannerLastLabels) so
   there's something sensible to look at when you open the grid — editing
   that seed never rewrites any past day, and editing a past day never
   rewrites the seed for days after it beyond updating what "recent" means.
   See plannerEnsureDayEntry()/plannerRenameDayColor() for exactly where
   that seed gets cloned vs. written through.

   Storage has three backends, picked by plannerBackend():
     - Drive (default storage = Drive, signed in) -> "AndysNote/Calendar/"
       (lastLabels.json + one YYYY-MM.json per month). Only the low-level
       primitives from js/drive.js (driveGet/drivePost/drivePatch/
       driveGetFileText) are used here — never sync.js's tree-mutating
       helpers or drive.js's driveTree/cache plumbing, so this reserved
       folder never leaks into the sidebar's document tree (see
       resolvePlannerFolderId()).
     - Local folder (default storage = local, real folder connected) -> the
       same files inside the connected local "AndysNote/Calendar/".
     - Otherwise -> browser IndexedDB ("andysnote-planner"), same shape.
   Every other function in this file (rendering, painting, stats) is
   backend-agnostic; only the plannerDrive-/plannerFs-/plannerIdb-prefixed
   functions below (plus loadPlannerLastLabels/loadPlannerMonth and the
   save functions, which pick between them) know which backend is active. */

/* ─── STORAGE: IndexedDB (offline / signed-out backend) ─── */
function plannerOpenDb() {
  if (plannerDbPromise) return plannerDbPromise;
  plannerDbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(PLANNER_DB_NAME, PLANNER_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PLANNER_MONTHS_STORE))
        db.createObjectStore(PLANNER_MONTHS_STORE, { keyPath: "monthKey" });
      if (!db.objectStoreNames.contains(PLANNER_META_STORE))
        db.createObjectStore(PLANNER_META_STORE, { keyPath: "key" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return plannerDbPromise;
}

function plannerIdbGet(store, key) {
  return plannerOpenDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(store, "readonly");
        const req = tx.objectStore(store).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      }),
  );
}

function plannerIdbPut(store, value) {
  return plannerOpenDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(store, "readwrite");
        tx.objectStore(store).put(value);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

async function plannerIdbLoadLastLabels() {
  const rec = await plannerIdbGet(PLANNER_META_STORE, "lastLabels");
  return {
    labels: rec && rec.labels ? rec.labels : null,
    colorIds: rec && Array.isArray(rec.colorIds) ? rec.colorIds : null,
    colorPercents: rec && rec.colorPercents ? rec.colorPercents : null,
    fileId: null,
  };
}
async function plannerIdbSaveLastLabels(labels, colorIds, colorPercents) {
  await plannerIdbPut(PLANNER_META_STORE, { key: "lastLabels", labels, colorIds, colorPercents });
}
async function plannerIdbLoadMonth(monthKey) {
  const rec = await plannerIdbGet(PLANNER_MONTHS_STORE, monthKey);
  return { data: (rec && rec.data) || {}, fileId: null };
}
async function plannerIdbSaveMonth(monthKey, data) {
  await plannerIdbPut(PLANNER_MONTHS_STORE, { monthKey, data });
}

/* ─── STORAGE: Google Drive (signed-in backend) ─── */

/* Find-or-create "AndysNote/Calendar/". Mirrors findOrCreateAndysNoteRoot()'s
   search pattern (drive.js) and ensureFolderLoaded()'s in-flight-promise
   dedupe (drive.js) so a rapid double call never creates the folder twice.
   Deliberately never touches driveTree/insertIntoTree/syncFolderCache —
   this folder must stay invisible to the sidebar's document tree (see the
   plannerFolderId filters in sidebar.js/drive.js/calendar.js). */
async function resolvePlannerFolderId() {
  if (plannerFolderId) return plannerFolderId;
  if (!driveAccessToken || !andysNoteRootId) return null;
  if (plannerFolderResolvePromise) return plannerFolderResolvePromise;
  plannerFolderResolvePromise = (async () => {
    try {
      const r = await driveGet("https://www.googleapis.com/drive/v3/files", {
        q: `name='${PLANNER_FOLDER_NAME}' and mimeType='${FOLDER_MIME}' and '${andysNoteRootId}' in parents and trashed=false`,
        fields: "files(id,name)",
        pageSize: 1,
      });
      if (r.files && r.files.length) {
        plannerFolderId = r.files[0].id;
      } else {
        const created = await drivePost("https://www.googleapis.com/drive/v3/files", {
          name: PLANNER_FOLDER_NAME,
          mimeType: FOLDER_MIME,
          parents: [andysNoteRootId],
        });
        plannerFolderId = created.id;
      }
      // The folder may have already been pulled into driveTree by the root's
      // own shallow listing (initDriveFilesystem) before we got here — now
      // that plannerFolderId is known, re-render so the hide-filters apply.
      renderSidebar(currentSearchValue());
      populateModalFolders();
    } catch (e) {
      console.error("resolvePlannerFolderId failed", e);
    } finally {
      plannerFolderResolvePromise = null;
    }
    return plannerFolderId;
  })();
  return plannerFolderResolvePromise;
}

async function plannerDriveFindFile(name) {
  const folderId = await resolvePlannerFolderId();
  if (!folderId) throw new Error("planner folder unavailable"); // not the same as "no file yet"
  const r = await driveGet("https://www.googleapis.com/drive/v3/files", {
    q: `name='${name}' and '${folderId}' in parents and trashed=false`,
    fields: "files(id,name)",
    orderBy: "createdTime",
    pageSize: 1,
  });
  return (r.files && r.files[0]) || null;
}

async function plannerDriveCreateFile(name, text) {
  const folderId = await resolvePlannerFolderId();
  const created = await drivePost(
    "https://www.googleapis.com/upload/drive/v3/files",
    { name, mimeType: "application/json", parents: [folderId] },
    text,
  );
  return created.id;
}

/* Shared by the Drive and local-folder backends — both store the same
   lastLabels.json shape. */
function plannerParseLastLabels(parsed, fileId) {
  return {
    labels: parsed.labels && typeof parsed.labels === "object" ? parsed.labels : null,
    colorIds: Array.isArray(parsed.colorIds) ? parsed.colorIds : null,
    colorPercents: parsed.colorPercents && typeof parsed.colorPercents === "object" ? parsed.colorPercents : null,
    fileId,
  };
}

async function plannerDriveLoadLastLabels() {
  const file = await plannerDriveFindFile("lastLabels.json");
  if (!file) return { labels: null, colorIds: null, colorPercents: null, fileId: null };
  const parsed = JSON.parse((await driveGetFileText(file.id)) || "{}");
  return plannerParseLastLabels(parsed, file.id);
}

async function plannerDriveSaveLastLabels(labels, colorIds, colorPercents) {
  const text = JSON.stringify({ labels, colorIds, colorPercents }, null, 2);
  if (plannerLastLabelsFileId) await drivePatch(plannerLastLabelsFileId, text);
  else plannerLastLabelsFileId = await plannerDriveCreateFile("lastLabels.json", text);
}

async function plannerDriveLoadMonth(monthKey) {
  const file = await plannerDriveFindFile(monthKey + ".json");
  if (!file) return { data: {}, fileId: null };
  const data = JSON.parse((await driveGetFileText(file.id)) || "{}");
  return { data, fileId: file.id };
}

async function plannerDriveSaveMonth(monthKey, entry, data) {
  const text = JSON.stringify(data, null, 2);
  if (entry.fileId) await drivePatch(entry.fileId, text);
  else entry.fileId = await plannerDriveCreateFile(monthKey + ".json", text);
}

/* ─── STORAGE: local folder (default storage = local + real folder connected) ───
   Same files as the Drive backend — "AndysNote/Calendar/lastLabels.json" and
   one YYYY-MM.json per month — written into the connected local folder. That
   Calendar folder is hidden from the local tree (see walkLocalFolder). */
async function plannerFsDir() {
  return localRootHandle.getDirectoryHandle(PLANNER_FOLDER_NAME, { create: true });
}

async function plannerFsRead(name) {
  const dir = await plannerFsDir();
  const handle = await dir.getFileHandle(name).catch(() => null);
  if (!handle) return null;
  return JSON.parse((await (await handle.getFile()).text()) || "{}");
}

async function plannerFsWrite(name, obj) {
  const dir = await plannerFsDir();
  const handle = await dir.getFileHandle(name, { create: true });
  const writable = await handle.createWritable();
  await writable.write(JSON.stringify(obj, null, 2));
  await writable.close();
}

async function plannerFsLoadLastLabels() {
  return plannerParseLastLabels((await plannerFsRead("lastLabels.json")) || {}, null);
}

async function plannerFsSaveLastLabels(labels, colorIds, colorPercents) {
  await plannerFsWrite("lastLabels.json", { labels, colorIds, colorPercents });
}

async function plannerFsLoadMonth(monthKey) {
  return { data: (await plannerFsRead(monthKey + ".json")) || {}, fileId: null };
}

async function plannerFsSaveMonth(monthKey, data) {
  await plannerFsWrite(monthKey + ".json", data);
}

/* "drive" | "fs" | "idb". Decided once and kept until plannerResetCaches(),
   so a flush that runs right before a backend switch (sign-out, folder
   connect, default-storage change) still writes to the store its cached
   data came from. */
function plannerBackend() {
  if (!plannerBackendKind) {
    if (isLocalFirst()) plannerBackendKind = localFsConnected ? "fs" : "idb";
    else plannerBackendKind = driveAccessToken ? "drive" : "idb";
  }
  return plannerBackendKind;
}

/* Called when the default storage setting or the local folder connection
   changes — flush under the old backend, then let the next load pick the new one. */
async function plannerSwitchBackend() {
  await flushPlannerSave();
  plannerResetDataCaches();
}

function defaultPlannerLabels() {
  const obj = {};
  for (const id of plannerColorIds || PLANNER_COLOR_IDS) obj[id] = "";
  return obj;
}

/* Evenly spreads `ids` across [PLANNER_COLOR_MIN_PERCENT, PLANNER_COLOR_MAX_PERCENT] —
   reproduces the original 22/38/54/70/86 split for the default 5-color palette, and
   is the fallback whenever a saved record has colorIds but no matching percents. */
function defaultPlannerColorPercents(ids) {
  const min = PLANNER_COLOR_MIN_PERCENT;
  const max = PLANNER_COLOR_MAX_PERCENT;
  const obj = {};
  ids.forEach((id, i) => {
    obj[id] = ids.length <= 1 ? Math.round((min + max) / 2) : Math.round(min + ((max - min) * i) / (ids.length - 1));
  });
  return obj;
}

/* Where a NEW color's tone comes from: the midpoint of the widest currently-unused
   gap in [PLANNER_COLOR_MIN_PERCENT, PLANNER_COLOR_MAX_PERCENT]. Never moves an
   existing color's percent (so already-painted days never change color), and always
   picks the tone most distinguishable from every color that exists so far. */
function plannerLargestGapMidpoint(percents) {
  const min = PLANNER_COLOR_MIN_PERCENT;
  const max = PLANNER_COLOR_MAX_PERCENT;
  const sorted = [min, ...percents.slice().sort((a, b) => a - b), max];
  let bestGap = -1;
  let bestMid = Math.round((min + max) / 2);
  for (let i = 0; i < sorted.length - 1; i++) {
    const gap = sorted[i + 1] - sorted[i];
    if (gap > bestGap) {
      bestGap = gap;
      bestMid = Math.round((sorted[i] + sorted[i + 1]) / 2);
    }
  }
  return bestMid;
}

/* Generates the theme-adaptive --planner-cN color-mix() variables for every color
   currently in the palette and (re)injects them as a single <style> override — the
   count is user-extendable (plannerAddColor), so these can no longer live as a fixed
   block in index.html the way the original 5 did. */
function applyPlannerColorVars() {
  if (!plannerColorPercents) return;
  let css = "";
  for (const id in plannerColorPercents) {
    css += "--planner-" + id + ": color-mix(in srgb, var(--planner-anchor-b) " + plannerColorPercents[id] + "%, var(--planner-anchor-a));";
  }
  let styleEl = document.getElementById("planner-dynamic-colors");
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = "planner-dynamic-colors";
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = ":root{" + css + "}";
}

function plannerNextColorId(existingIds) {
  let n = 1;
  while (existingIds.includes("c" + n)) n++;
  return "c" + n;
}

/* Adds one color to the global palette (legend "+" button) — extends the current
   day's labels and, if this day already has a persisted entry, saves the new blank
   slot into it too. Existing colors' ids/tones/data are never touched. */
function plannerAddColor() {
  if (!plannerColorIds || !plannerColorPercents || !plannerCurrentDayKey) return;
  const newId = plannerNextColorId(plannerColorIds);
  const pct = plannerLargestGapMidpoint(Object.values(plannerColorPercents));

  plannerColorIds = plannerColorIds.concat(newId).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  plannerColorPercents = Object.assign({}, plannerColorPercents, { [newId]: pct });

  if (plannerLastLabels) plannerLastLabels[newId] = "";
  if (plannerCurrentDayLabels) plannerCurrentDayLabels[newId] = "";

  const dayKey = plannerCurrentDayKey;
  const monthEntry = plannerMonthCache[dayKey.slice(0, 7)];
  if (monthEntry && monthEntry.data[dayKey]) {
    monthEntry.dirty = true;
    schedulePlannerSave(dayKey.slice(0, 7));
  }
  schedulePlannerLastLabelsSave();
  applyPlannerColorVars();

  const [y, m, d] = dayKey.split("-").map(Number);
  renderPlanner(y, m - 1, d);
}

/* ─── STORAGE: backend-agnostic layer (everything below calls only these) ─── */

/* The "recent names" seed — not a real day's data, just what gets cloned
   into a brand-new day so the legend isn't blank on first open. */
async function loadPlannerLastLabels() {
  if (plannerLastLabels) return plannerLastLabels;
  const loaded = await plannerReadLastLabels();
  plannerColorIds = loaded.colorIds && loaded.colorIds.length ? loaded.colorIds : PLANNER_COLOR_IDS.slice();
  plannerColorPercents = loaded.colorPercents || defaultPlannerColorPercents(plannerColorIds);
  plannerLastLabels = loaded.labels || defaultPlannerLabels();
  plannerLastLabelsFileId = loaded.fileId;
  applyPlannerColorVars();
  return plannerLastLabels;
}

function plannerReadLastLabels() {
  const backend = plannerBackend();
  if (backend === "drive") return plannerDriveLoadLastLabels();
  if (backend === "fs") return plannerFsLoadLastLabels();
  return plannerIdbLoadLastLabels();
}

function schedulePlannerLastLabelsSave() {
  clearTimeout(plannerLastLabelsSaveTimer);
  plannerLastLabelsSaveTimer = setTimeout(async () => {
    try {
      // Colors added on another device meanwhile must survive this save.
      const stored = await plannerReadLastLabels();
      plannerLastLabelsFileId = stored.fileId;
      plannerColorIds = Array.from(new Set([...plannerColorIds, ...(stored.colorIds || [])])).sort(
        (a, b) => Number(a.slice(1)) - Number(b.slice(1)),
      );
      plannerColorPercents = Object.assign({}, stored.colorPercents, plannerColorPercents);
      const backend = plannerBackend();
      if (backend === "drive") await plannerDriveSaveLastLabels(plannerLastLabels, plannerColorIds, plannerColorPercents);
      else if (backend === "fs") await plannerFsSaveLastLabels(plannerLastLabels, plannerColorIds, plannerColorPercents);
      else await plannerIdbSaveLastLabels(plannerLastLabels, plannerColorIds, plannerColorPercents);
    } catch (e) {
      console.error("savePlannerLastLabels failed", e);
    }
  }, 1200);
}

function plannerMonthKeyOf(year, month) {
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

function plannerDayKey(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

async function loadPlannerMonth(year, month) {
  const monthKey = plannerMonthKeyOf(year, month);
  if (plannerMonthCache[monthKey]) return plannerMonthCache[monthKey];
  // A failed load throws instead of looking like an empty month: painting on
  // that would later overwrite the real one.
  const loaded = await plannerReadMonth(monthKey);
  if (plannerMonthCache[monthKey]) return plannerMonthCache[monthKey]; // loaded twice at once
  const entry = { fileId: loaded.fileId, data: loaded.data, base: structuredClone(loaded.data), dirty: false };
  plannerMonthCache[monthKey] = entry;
  return entry;
}

function plannerReadMonth(monthKey) {
  const backend = plannerBackend();
  if (backend === "drive") return plannerDriveLoadMonth(monthKey);
  if (backend === "fs") return plannerFsLoadMonth(monthKey);
  return plannerIdbLoadMonth(monthKey);
}

/* ─── MERGING ─── A month file holds every day, so two devices painting
   different days write the same file. Each save therefore re-reads the file
   and changes only the slots and names changed here since `base`, the data as
   this device last loaded or saved it. */
function plannerMergeValues(base = {}, mine = {}, stored = {}) {
  const merged = Object.assign({}, stored);
  for (const key of new Set([...Object.keys(base), ...Object.keys(mine)])) {
    if ((mine[key] || "") === (base[key] || "")) continue;
    if (mine[key]) merged[key] = mine[key];
    else delete merged[key];
  }
  return merged;
}

function plannerMergeMonth(base, mine, stored) {
  const merged = {};
  for (const dayKey of new Set([...Object.keys(stored), ...Object.keys(mine)])) {
    const [b, m, s] = [base[dayKey] || {}, mine[dayKey] || {}, stored[dayKey] || {}];
    merged[dayKey] = {
      labels: plannerMergeValues(b.labels, m.labels, s.labels),
      slots: plannerMergeValues(b.slots, m.slots, s.slots),
    };
  }
  return merged;
}

async function plannerSaveMonth(monthKey, entry) {
  const stored = await plannerReadMonth(monthKey);
  entry.fileId = stored.fileId;
  const mine = structuredClone(entry.data);
  const merged = plannerMergeMonth(entry.base, mine, stored.data);

  const backend = plannerBackend();
  if (backend === "drive") await plannerDriveSaveMonth(monthKey, entry, merged);
  else if (backend === "fs") await plannerFsSaveMonth(monthKey, merged);
  else await plannerIdbSaveMonth(monthKey, merged);

  // Keep what was painted while the save was running.
  entry.data = plannerMergeMonth(mine, entry.data, merged);
  entry.base = merged;
  const openDay = plannerCurrentDayKey && plannerMonthCache[plannerCurrentDayKey.slice(0, 7)] === entry
    ? entry.data[plannerCurrentDayKey]
    : null;
  if (openDay) plannerCurrentDayLabels = openDay.labels;
}

/* Creates monthEntry.data[dayKey] the first time a day is actually touched
   (painted or renamed) — seeded from whatever labels are currently showing
   (plannerCurrentDayLabels: either a real day's own labels, or a fresh
   clone of the "recent" seed for a day that had none yet). Days that are
   only ever *opened*, never edited, stay absent — same sparse-storage
   principle as the old flat slot map. */
function plannerEnsureDayEntry(monthEntry, dayKey) {
  if (!monthEntry.data[dayKey]) {
    monthEntry.data[dayKey] = { labels: Object.assign({}, plannerCurrentDayLabels), slots: {} };
  }
  return monthEntry.data[dayKey];
}

function schedulePlannerSave(monthKey) {
  plannerDirtyMonths.add(monthKey);
  clearTimeout(plannerSaveTimer);
  plannerSaveTimer = setTimeout(flushPlannerSave, 1800);
}

/* Flushes every dirty month. Called both by the debounce timer and by
   calBackToMonth()/handleSignoutClick() before those tear down state that a
   delayed timer would otherwise write against (same rationale as
   flushDriveSave() in drive.js). */
function flushPlannerSave() {
  clearTimeout(plannerSaveTimer);
  plannerSaveTimer = null;
  plannerSaveQueue = plannerSaveQueue.then(savePlannerMonths);
  return plannerSaveQueue;
}

async function savePlannerMonths() {
  const keys = Array.from(plannerDirtyMonths);
  plannerDirtyMonths.clear();
  for (const monthKey of keys) {
    const entry = plannerMonthCache[monthKey];
    if (!entry) continue;
    try {
      await plannerSaveMonth(monthKey, entry);
      entry.dirty = false;
    } catch (e) {
      console.error("flushPlannerSave failed for", monthKey, e);
      plannerDirtyMonths.add(monthKey);
      setSyncStatus("error", t("planner.saveFailed"));
      clearTimeout(plannerSaveTimer);
      plannerSaveTimer = setTimeout(flushPlannerSave, 15000);
    }
  }
}

/* Sign in / sign out: the Drive session changed, so the Drive Calendar
   folder id goes too, along with every data cache. Called from auth.js. */
function plannerResetCaches() {
  plannerFolderId = null;
  plannerFolderResolvePromise = null;
  plannerResetDataCaches();
}

/* Any backend switch invalidates the in-memory data — plannerMonthCache/
   plannerLastLabels now point at a different store entirely. Keeps
   plannerFolderId, which the Drive sidebar still needs to hide Calendar/. */
function plannerResetDataCaches() {
  plannerBackendKind = null;
  plannerLastLabels = null;
  plannerColorIds = null;
  plannerColorPercents = null;
  plannerLastLabelsFileId = null;
  clearTimeout(plannerLastLabelsSaveTimer);
  plannerCurrentDayLabels = null;
  plannerMonthCache = {};
  plannerDirtyMonths.clear();
  clearTimeout(plannerSaveTimer);
  plannerSaveTimer = null;
}

/* A day "has content" once it carries a painted slot or a non-blank name —
   an entry that only exists because plannerEnsureDayEntry() cloned the seed
   but nothing was actually typed/painted yet does not count. */
function plannerDayEntryHasContent(dayEntry) {
  if (!dayEntry) return false;
  if (dayEntry.slots && Object.keys(dayEntry.slots).length) return true;
  if (dayEntry.labels) {
    for (const id of plannerColorIds || PLANNER_COLOR_IDS) if ((dayEntry.labels[id] || "").trim()) return true;
  }
  return false;
}

/* ─── LOCAL IMPORT (signed-in day with no Drive record yet, but a local
   IndexedDB record from before signing in / while signed out) ─── */
async function plannerLocalDayHasData(dayKey) {
  if (plannerBackend() === "idb") return false; // already on the browser-storage backend
  const monthKey = dayKey.slice(0, 7);
  const rec = await plannerIdbGet(PLANNER_MONTHS_STORE, monthKey).catch(() => null);
  return plannerDayEntryHasContent(rec && rec.data && rec.data[dayKey]);
}

async function plannerImportFromLocal(year, month, day) {
  const dayKey = plannerDayKey(year, month, day);
  const monthKey = dayKey.slice(0, 7);
  try {
    const rec = await plannerIdbGet(PLANNER_MONTHS_STORE, monthKey).catch(() => null);
    const localDay = rec && rec.data && rec.data[dayKey];
    if (!plannerDayEntryHasContent(localDay)) return;
    const entry = await loadPlannerMonth(year, month);
    entry.data[dayKey] = {
      labels: Object.assign({}, localDay.labels),
      slots: Object.assign({}, localDay.slots),
    };
    entry.dirty = true;
    schedulePlannerSave(monthKey);
    renderPlanner(year, month, day);
  } catch (e) {
    console.error("plannerImportFromLocal failed", e);
  }
}

/* ─── DURATION FORMATTING ─── */
function formatPlannerDuration(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const hUnit = t("planner.hoursShort");
  const mUnit = t("planner.minutesShort");
  if (!h) return m + mUnit;
  if (!m) return h + hUnit;
  return h + hUnit + " " + m + mUnit;
}

function plannerUnnamedLabel(colorId) {
  return t("planner.colorUnnamed") + " " + colorId.slice(1);
}

/* The label to show for a color slot in the CURRENTLY OPEN day (legend,
   grid tooltips) — falls back to "Unnamed N" rather than ever showing a
   blank string. */
function plannerLabelFor(colorId) {
  const name = plannerCurrentDayLabels && plannerCurrentDayLabels[colorId];
  return name || plannerUnnamedLabel(colorId);
}

function plannerDayTotalMinutes(dayData, colorId) {
  if (!dayData) return 0;
  let n = 0;
  for (const slot in dayData) if (dayData[slot] === colorId) n++;
  return n * PLANNER_SLOT_MINUTES;
}

/* ─── RENDERING (day view) ─── */
const PLANNER_ERASER_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="4.9" y1="4.9" x2="19.1" y2="19.1"/></svg>';
const PLANNER_ADD_COLOR_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';

function plannerSlotKeyOf(h, m) {
  return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
}

/* A painted cell's border is drawn ONLY on sides that face an unpainted
   neighbor (or the grid edge) — so a contiguous block of painted cells gets
   one clean outline around its outside, not a grid of lines through its
   inside, even where two different colors sit side by side. Colors already
   distinguish those internal seams; the border's only job is "painted vs.
   not". Shared by the full-grid build (buildPlannerDom) and the
   single-cell live update (plannerPaintCell) so both stay in sync. */
function plannerCellInlineStyle(dayData, h, m, colorId) {
  if (!colorId) return "";
  const top = h === 0 || !dayData[plannerSlotKeyOf(h - 1, m)];
  const bottom = h === 23 || !dayData[plannerSlotKeyOf(h + 1, m)];
  const left = m === 0 || !dayData[plannerSlotKeyOf(h, m - PLANNER_SLOT_MINUTES)];
  const right = m === 60 - PLANNER_SLOT_MINUTES || !dayData[plannerSlotKeyOf(h, m + PLANNER_SLOT_MINUTES)];
  return (
    "background:var(--planner-" + colorId + ");" +
    "border-top-color:" + (top ? "var(--text)" : "transparent") + ";" +
    "border-bottom-color:" + (bottom ? "var(--text)" : "transparent") + ";" +
    "border-left-color:" + (left ? "var(--text)" : "transparent") + ";" +
    "border-right-color:" + (right ? "var(--text)" : "transparent") + ";"
  );
}

async function renderPlanner(year, month, day) {
  const container = document.getElementById("planner-panel");
  if (!container) return;
  const dayKey = plannerDayKey(year, month, day);
  plannerCurrentDayKey = dayKey;

  container.innerHTML =
    '<div class="planner-loading">' + escapeHtml(t("planner.loading")) + "</div>";

  let lastLabels, monthEntry;
  try {
    [lastLabels, monthEntry] = await Promise.all([loadPlannerLastLabels(), loadPlannerMonth(year, month)]);
  } catch (e) {
    console.error("renderPlanner load failed", e);
    if (plannerCurrentDayKey === dayKey) showPlannerLoadError(container, () => renderPlanner(year, month, day));
    return;
  }
  if (plannerCurrentDayKey !== dayKey) return; // navigated to another day while loading

  const existingDayEntry = monthEntry.data[dayKey];
  // A day that already has an entry edits that entry's labels object
  // directly (so renames persist); a fresh day gets a throwaway clone of
  // the "recent" seed until it's actually touched (see plannerEnsureDayEntry).
  plannerCurrentDayLabels = existingDayEntry ? existingDayEntry.labels : Object.assign({}, lastLabels);

  const showImport = await plannerLocalDayHasData(dayKey);
  if (plannerCurrentDayKey !== dayKey) return; // guard again after the second await

  buildPlannerDom(container, monthEntry, dayKey, year, month, day, showImport);
  scrollPlannerToDefault();
}

function showPlannerLoadError(container, onRetry) {
  container.innerHTML = '<div class="planner-loading">' + escapeHtml(t("planner.loadFailed")) + "</div>";
  const retry = document.createElement("button");
  retry.className = "btn btn-ghost";
  retry.textContent = t("sync.retry");
  retry.onclick = onRetry;
  container.appendChild(retry);
}

function buildPlannerDom(container, monthEntry, dayKey, year, month, day, showImport) {
  const dayData = (monthEntry.data[dayKey] && monthEntry.data[dayKey].slots) || {};

  let header = '<div class="planner-header">';
  header +=
    '<button type="button" class="planner-eraser-btn' +
    (plannerEraseMode ? " active" : "") +
    '" title="' +
    escapeHtml(t("planner.eraser")) +
    '" onclick="plannerSelectEraser()">' +
    PLANNER_ERASER_SVG +
    "</button>";
  if (showImport) {
    header +=
      '<button type="button" class="planner-import-btn" onclick="plannerImportFromLocal(' +
      year +
      "," +
      month +
      "," +
      day +
      ')">' +
      escapeHtml(t("planner.importFromLocal")) +
      "</button>";
  }
  header += "</div>";

  let grid = '<div class="planner-grid" id="planner-grid">';
  for (let h = 0; h < 24; h++) {
    const hh = String(h).padStart(2, "0");
    grid += '<div class="planner-row" id="planner-row-' + hh + '">';
    grid += '<div class="planner-row-label">' + hh + ":00</div>";
    for (let m = 0; m < 60; m += PLANNER_SLOT_MINUTES) {
      const slot = plannerSlotKeyOf(h, m);
      const colorId = dayData[slot];
      const tooltip = colorId ? slot + " · " + plannerLabelFor(colorId) : slot;
      const style = plannerCellInlineStyle(dayData, h, m, colorId);
      grid +=
        '<div class="planner-cell' +
        (colorId ? " painted " + colorId : "") +
        '"' +
        (style ? ' style="' + style + '"' : "") +
        ' data-slot="' +
        slot +
        '" title="' +
        escapeHtml(tooltip) +
        '"></div>';
    }
    grid += "</div>";
  }
  grid += "</div>";

  let legend = '<div class="planner-legend">';
  for (const id of plannerColorIds || PLANNER_COLOR_IDS) {
    const name = plannerCurrentDayLabels[id] || "";
    legend +=
      '<div class="planner-legend-row">' +
      '<span class="planner-legend-swatch ' +
      id +
      (plannerActiveColorId === id && !plannerEraseMode ? " active" : "") +
      '" style="background:var(--planner-' +
      id +
      ')" title="' +
      escapeHtml(plannerLabelFor(id)) +
      "\" onclick=\"plannerSelectColor('" +
      id +
      '\')"></span>' +
      '<input type="text" class="planner-legend-name" value="' +
      escapeHtml(name) +
      '" placeholder="' +
      escapeHtml(plannerUnnamedLabel(id)) +
      "\" oninput=\"plannerRenameDayColor('" +
      id +
      "', this.value)\">" +
      '<span class="planner-legend-total" id="planner-total-' +
      id +
      '">' +
      escapeHtml(formatPlannerDuration(plannerDayTotalMinutes(dayData, id))) +
      "</span>" +
      "</div>";
  }
  legend +=
    '<button type="button" class="planner-legend-add" title="' +
    escapeHtml(t("planner.addColor")) +
    '" onclick="plannerAddColor()">' +
    PLANNER_ADD_COLOR_SVG +
    "</button>";
  legend += "</div>";

  container.innerHTML =
    header +
    '<div class="planner-body">' +
    '<div class="planner-grid-scroll" id="planner-grid-scroll">' +
    grid +
    "</div>" +
    legend +
    "</div>";

  attachPlannerPointerHandlers(document.getElementById("planner-grid"));
}

function plannerSelectColor(id) {
  plannerActiveColorId = id;
  plannerEraseMode = false;
  refreshPlannerToolbarActive();
}

function plannerSelectEraser() {
  plannerEraseMode = true;
  refreshPlannerToolbarActive();
}

function refreshPlannerToolbarActive() {
  document.querySelectorAll(".planner-legend-swatch").forEach((el) => {
    el.classList.toggle("active", !plannerEraseMode && el.classList.contains(plannerActiveColorId));
  });
  const eraserBtn = document.querySelector(".planner-eraser-btn");
  if (eraserBtn) eraserBtn.classList.toggle("active", plannerEraseMode);
}

/* Updates swatch tooltips live as the user types a name, without a full
   renderPlanner() re-render — a full innerHTML rebuild would drop the name
   <input>'s focus/caret mid-keystroke. */
function refreshPlannerLegendLabels() {
  for (const id of plannerColorIds || PLANNER_COLOR_IDS) {
    const swatch = document.querySelector(".planner-legend-swatch." + id);
    if (swatch) swatch.title = plannerLabelFor(id);
  }
}

function plannerRenameDayColor(colorId, name) {
  const dayKey = plannerCurrentDayKey;
  if (!dayKey) return;
  const monthKey = dayKey.slice(0, 7);
  const monthEntry = plannerMonthCache[monthKey];
  if (!monthEntry) return;

  const dayEntry = plannerEnsureDayEntry(monthEntry, dayKey);
  dayEntry.labels[colorId] = name;
  plannerCurrentDayLabels = dayEntry.labels; // now the real, persisted object
  monthEntry.dirty = true;
  schedulePlannerSave(monthKey);

  // Seed the NEXT untouched day with whatever was just typed — past days
  // are never rewritten by this, only what a brand-new day starts with.
  if (plannerLastLabels) {
    plannerLastLabels[colorId] = name;
    schedulePlannerLastLabelsSave();
  }

  refreshPlannerLegendLabels();
}

function scrollPlannerToDefault() {
  const scrollEl = document.getElementById("planner-grid-scroll");
  const row = document.getElementById("planner-row-05");
  if (!scrollEl || !row) return;
  scrollEl.scrollTop = row.offsetTop;
}

/* ─── DRAG PAINTING (Pointer Events — mouse, touch, and pen alike) ─── */
function attachPlannerPointerHandlers(gridEl) {
  if (!gridEl) return;
  gridEl.addEventListener("pointerdown", plannerOnPointerDown);
}

function plannerOnPointerDown(e) {
  const cell = e.target.closest(".planner-cell");
  if (!cell) return;
  e.preventDefault();
  plannerIsPainting = true;
  plannerPaintValue = plannerEraseMode ? null : plannerActiveColorId;
  plannerLastPaintedSlot = null;
  plannerPaintCell(cell);
  // Listen on window, not the grid: a fast drag can carry the pointer
  // outside the grid element briefly, and a pointerleave there would
  // otherwise cut the gesture short mid-stroke.
  window.addEventListener("pointermove", plannerOnPointerMove);
  window.addEventListener("pointerup", plannerOnPointerUp);
  window.addEventListener("pointercancel", plannerOnPointerUp);
}

function plannerOnPointerMove(e) {
  if (!plannerIsPainting) return;
  const el = document.elementFromPoint(e.clientX, e.clientY);
  const cell = el && el.closest && el.closest(".planner-cell");
  if (!cell || cell.dataset.slot === plannerLastPaintedSlot) return;
  plannerPaintCell(cell);
}

function plannerOnPointerUp() {
  if (!plannerIsPainting) return;
  plannerIsPainting = false;
  plannerPaintValue = null;
  plannerLastPaintedSlot = null;
  window.removeEventListener("pointermove", plannerOnPointerMove);
  window.removeEventListener("pointerup", plannerOnPointerUp);
  window.removeEventListener("pointercancel", plannerOnPointerUp);
}

function plannerPaintCell(cell) {
  const slot = cell.dataset.slot;
  plannerLastPaintedSlot = slot;

  const dayKey = plannerCurrentDayKey;
  if (!dayKey) return;
  const monthKey = dayKey.slice(0, 7);
  const monthEntry = plannerMonthCache[monthKey];
  if (!monthEntry) return;

  let dayData;
  if (plannerPaintValue) {
    const dayEntry = plannerEnsureDayEntry(monthEntry, dayKey);
    dayEntry.slots[slot] = plannerPaintValue;
    dayData = dayEntry.slots;
  } else if (monthEntry.data[dayKey]) {
    dayData = monthEntry.data[dayKey].slots;
    delete dayData[slot];
    // Deliberately NOT deleting the day entry when its slots empty out —
    // the user may have typed names for this day without painting
    // anything (yet), and erasing the last cell must not silently drop them.
  } else {
    dayData = {};
  }
  monthEntry.dirty = true;

  const [hStr, mStr] = slot.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  cell.className = "planner-cell" + (plannerPaintValue ? " painted " + plannerPaintValue : "");
  cell.style.cssText = plannerCellInlineStyle(dayData, h, m, plannerPaintValue);
  cell.title = plannerPaintValue ? slot + " · " + plannerLabelFor(plannerPaintValue) : slot;
  plannerRefreshNeighborBorders(dayData, h, m);

  plannerRefreshTotals(dayData);
  schedulePlannerSave(monthKey);
}

/* Painting/erasing one cell can change which SIDES of its already-painted
   neighbors count as an "outer" edge (see plannerCellInlineStyle) — e.g.
   painting a cell right below an existing one joins them, so that cell's
   bottom border must drop out. Only touches neighbors that are themselves
   painted; an unpainted neighbor has no border state to recompute. */
function plannerRefreshNeighborBorders(dayData, h, m) {
  const neighbors = [
    [h - 1, m],
    [h + 1, m],
    [h, m - PLANNER_SLOT_MINUTES],
    [h, m + PLANNER_SLOT_MINUTES],
  ];
  for (const [nh, nm] of neighbors) {
    if (nh < 0 || nh > 23 || nm < 0 || nm > 60 - PLANNER_SLOT_MINUTES) continue;
    const nColorId = dayData[plannerSlotKeyOf(nh, nm)];
    if (!nColorId) continue;
    const el = document.querySelector('.planner-cell[data-slot="' + plannerSlotKeyOf(nh, nm) + '"]');
    if (el) el.style.cssText = plannerCellInlineStyle(dayData, nh, nm, nColorId);
  }
}

function plannerRefreshTotals(dayData) {
  for (const id of plannerColorIds || PLANNER_COLOR_IDS) {
    const el = document.getElementById("planner-total-" + id);
    if (el) el.textContent = formatPlannerDuration(plannerDayTotalMinutes(dayData, id));
  }
}

/* ─── MONTH / YEAR / WEEK SUMMARY ───────────────────────────────────────
   Aggregation groups by ACTIVITY NAME, not by color slot — the whole point
   of per-day-independent naming is that "운동" on one day and "운동" on
   another (even painted with different color slots) count as the same
   activity, while a slot left unnamed on a given day buckets separately as
   "Unnamed N" (N = that slot's position, 1..5) rather than being merged
   with every other unnamed slot across every day. */
function plannerDayKeysInMonth(year, month) {
  const days = new Date(year, month + 1, 0).getDate();
  const keys = [];
  for (let d = 1; d <= days; d++) keys.push(plannerDayKey(year, month, d));
  return keys;
}

function plannerDayKeysInYear(year) {
  const keys = [];
  for (let m = 0; m < 12; m++) keys.push(...plannerDayKeysInMonth(year, m));
  return keys;
}

/* One row per Sun-Sat week the month's grid spans (5 or 6, matching
   renderCalendar()'s own trailing/leading-day math) — each week's day list
   always has exactly 7 entries and freely spills into the previous/next
   month, per the "그 주 전체를 가져와" requirement. */
function plannerMonthWeekRanges(year, month) {
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalWeeks = Math.ceil((firstDay + daysInMonth) / 7);
  const ranges = [];
  for (let w = 0; w < totalWeeks; w++) {
    const start = new Date(year, month, 1 - firstDay + w * 7);
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      days.push(plannerDayKey(d.getFullYear(), d.getMonth(), d.getDate()));
    }
    ranges.push({ start, days });
  }
  return ranges;
}

function plannerWeekRangeLabel(range, weekIndex) {
  const end = new Date(range.start.getFullYear(), range.start.getMonth(), range.start.getDate() + 6);
  const fmt = (d) => d.toLocaleDateString(localeTag(), { month: "short", day: "numeric" });
  return tWeekLabel(weekIndex + 1) + " · " + fmt(range.start) + " – " + fmt(end);
}

/* Loads only the distinct months the given day keys touch, then sums
   painted-slot minutes per activity name (falling back to "Unnamed N" for
   slots with no name), sorted most-time-first. */
async function computePlannerStatsForDays(dayKeys) {
  const byMonth = {};
  for (const dk of dayKeys) {
    const mk = dk.slice(0, 7);
    (byMonth[mk] || (byMonth[mk] = [])).push(dk);
  }

  const totals = new Map(); // key -> { name, minutes }
  for (const mk of Object.keys(byMonth)) {
    const [y, m] = mk.split("-").map(Number);
    const monthEntry = await loadPlannerMonth(y, m - 1);
    for (const dk of byMonth[mk]) {
      const dayEntry = monthEntry.data[dk];
      if (!dayEntry) continue;
      const labels = dayEntry.labels || {};
      const slots = dayEntry.slots || {};
      for (const slot in slots) {
        const colorId = slots[slot];
        const name = (labels[colorId] || "").trim();
        const key = name || "unnamed:" + colorId;
        const displayName = name || plannerUnnamedLabel(colorId);
        if (!totals.has(key)) totals.set(key, { name: displayName, minutes: 0 });
        totals.get(key).minutes += PLANNER_SLOT_MINUTES;
      }
    }
  }

  return Array.from(totals.values()).sort((a, b) => b.minutes - a.minutes);
}

function buildPlannerWeekButtons(ranges, activeWeekIndex) {
  let html =
    '<button type="button" class="cal-stats-week-btn' +
    (activeWeekIndex == null ? " active" : "") +
    '" onclick="renderPlannerStats(\'month\')">' +
    escapeHtml(t("cal.statsWeekAll")) +
    "</button>";
  ranges.forEach((r, i) => {
    html +=
      '<button type="button" class="cal-stats-week-btn' +
      (activeWeekIndex === i ? " active" : "") +
      "\" onclick=\"renderPlannerStats('month', " +
      i +
      ')">' +
      escapeHtml(tWeekLabel(i + 1)) +
      "</button>";
  });
  return html;
}

function renderPlannerStatsRows(stats) {
  const listEl = document.getElementById("cal-stats-list");
  if (!listEl) return;

  const hasAny = stats.some((s) => s.minutes > 0);
  if (!hasAny) {
    listEl.innerHTML = '<div class="cal-day-view-empty">' + escapeHtml(t("cal.statsEmpty")) + "</div>";
    return;
  }

  const maxMinutes = Math.max(1, ...stats.map((s) => s.minutes));
  let html = "";
  for (const s of stats) {
    const pct = Math.round((s.minutes / maxMinutes) * 100);
    html +=
      '<div class="cal-stats-row">' +
      '<span class="cal-stats-name">' +
      escapeHtml(s.name) +
      "</span>" +
      '<span class="cal-stats-bar-track"><span class="cal-stats-bar" style="width:' +
      pct +
      '%"></span></span>' +
      '<span class="cal-stats-time">' +
      escapeHtml(formatPlannerDuration(s.minutes)) +
      "</span>" +
      "</div>";
  }
  listEl.innerHTML = html;
}

/* Renders into #cal-stats-title/#cal-stats-weeks/#cal-stats-list — the
   view-toggling itself (hiding cal-grid, showing cal-stats-view) is
   calendar.js's job (calShowStatsView), same split as
   renderDayView() -> renderPlanner(). scope is "month" or "year"; weekIndex
   (0-based) narrows a "month" scope down to one Sun-Sat week and is what
   the week-button row (rendered here, month scope only) drives. */
async function renderPlannerStats(scope, weekIndex) {
  const year = calDate.getFullYear();
  const month = calDate.getMonth();
  const titleEl = document.getElementById("cal-stats-title");
  const weeksEl = document.getElementById("cal-stats-weeks");
  const listEl = document.getElementById("cal-stats-list");
  if (!titleEl || !listEl || !weeksEl) return;

  let dayKeys;
  if (scope === "year") {
    titleEl.textContent = String(year);
    weeksEl.innerHTML = "";
    dayKeys = plannerDayKeysInYear(year);
  } else {
    const ranges = plannerMonthWeekRanges(year, month);
    const idx = typeof weekIndex === "number" ? weekIndex : null;
    if (idx === null) {
      titleEl.textContent = `${t("cal.months")[month]} ${year}`;
      dayKeys = plannerDayKeysInMonth(year, month);
    } else {
      titleEl.textContent = plannerWeekRangeLabel(ranges[idx], idx);
      dayKeys = ranges[idx].days;
    }
    weeksEl.innerHTML = buildPlannerWeekButtons(ranges, idx);
  }

  listEl.innerHTML = '<div class="planner-loading">' + escapeHtml(t("planner.loading")) + "</div>";
  const token = ++plannerStatsToken;
  let stats;
  try {
    stats = await computePlannerStatsForDays(dayKeys);
  } catch (e) {
    console.error("renderPlannerStats load failed", e);
    if (token === plannerStatsToken) showPlannerLoadError(listEl, () => renderPlannerStats(scope, weekIndex));
    return;
  }
  if (token !== plannerStatsToken) return; // a newer stats request superseded this one

  renderPlannerStatsRows(stats);
}
