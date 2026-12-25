/* ─── IN-MEMORY TREE (Drive is source of truth) ─── */
// Node: { id, name, mimeType, createdTime, modifiedTime, children: [] }
let driveTree = []; // top-level children of AndysNote/
let andysNoteRootId = null; // Drive folder ID of "AndysNote/"
let expandedFolders = new Set(); // which folder IDs are open in sidebar
let currentFileId = null; // Drive file ID of the open document
let calDate = new Date();
let calViewMode = "month"; // "month" | "day" — "day" drills into a single date's full entry list
let calSelectedDay = null; // { year, month, day } when calViewMode === "day"
let calScopeFolderId = null; // Drive folder ID to limit the calendar to, or null for everything
let driveSaveTimer = null;
let docEdited = false; // true when the open doc differs from its last save, even with autosave off
let openTabs = []; // [{ mode, id, node, scroll, draft }] — see js/tabs.js
let driveDirty = false; // true when the open Drive doc has unsaved edits

/* ─── CONFLICTS / RECOVERY (js/conflict.js, js/recovery.js) ─── */
let docBase = null; // { text, version, claim } stored version the open doc's edits started from; null = not loaded, never save
let docLocked = false; // true while another device or window has taken over the open doc
let docOpenToken = 0; // bumped on every open, so a slow load can't replace a newer one
let docSaveQueue = Promise.resolve(); // tail of queueDocSave()
let draftTimer = null; // debounce timer for storeDraft()
let draftKey = null; // key the open doc's draft was last stored under
let recoveryDbPromise = null; // cached IndexedDB connection for the recovery store

/* ─── OAUTH ─── */
let driveAccessToken = null;
let driveSessionId = null; // opaque id issued by the auth Worker; stands in for the refresh_token the browser never sees
let driveTokenRefreshPromise = null; // in-flight Worker /refresh call, so concurrent 401s share one renewal instead of racing
let oauthPendingState = null; // CSRF state for the sign-in popup currently in flight, or null

/* ─── STORAGE MODE / LOCAL (BROWSER) NOTES ─── */
let storageMode = "drive"; // backend of the currently-open doc: "drive" | "local"
let localSaveTimer = null; // debounce timer for local autosave
let localDirty = false; // true when the open Local doc has unsaved edits
let searchDebounceTimer = null; // debounce timer for the sidebar search box
let localNotes = []; // flat, parentId-linked: [{id,type,parentId,title,body,createdTime,modifiedTime}]
                      // (real-FS backend adds a live `handle` + `ext` per node; local.js's
                      // IndexedDB fallback leaves those undefined)
let localDbPromise = null; // cached IndexedDB connection promise
let localExpandedFolders = new Set(); // which notes_local folder IDs are open

/* ─── LOCAL REAL-FILESYSTEM BACKEND (js/local.js) ─── */
let localFsSupported = typeof window !== "undefined" && !!window.showDirectoryPicker;
let localRootHandle = null; // live FileSystemDirectoryHandle for the connected AndysNote/ folder
let localFsConnected = false; // true once localRootHandle is loaded/granted and the folder has been scanned

/* ─── SETTINGS (single app-wide global state; logic lives in settings.js) ─── */
let appSettings = null; // one settings object: { ui, font, behavior, security } — mutate only via setSetting()
let settingsActiveTab = "library"; // which settings-panel tab is open: "library" | "fonts" | "calendar" | ...

/* ─── APP LOCK (4-digit PIN gate; logic lives in js/lock.js) ─────────────
   Gates entry into a Google-signed-in session only (see requireAppLock() in
   js/lock.js) — local-only mode is never gated. */
let appLockPendingResolve = null; // resolver for the in-flight requireAppLock() promise, or null when no gate is active
let appLockRecoveryArmed = false; // true only right after "forgot PIN" sign-out; the next successful sign-in clears the PIN instead of asking for it

/* ─── BULK SYNC (js/sync.js — Drive <-> local one-shot copy) ─── */
let modalTarget = "drive"; // "drive" | "local" — which tree the open create modal creates in (js/modal.js)
let bulkSyncInProgress = false; // guards against double-clicking push/pull
let driveNewerChecked = false; // startup "Drive is newer than the local folder" check runs once per session
let driveNewerCandidates = []; // [{ path, node }] found by that check, pulled on demand

/* ─── CLAUDE PANEL (js/claude/panel.js) ─── */
let claudeSessionId = null; // Claude Code conversation id, or null for a new chat
let claudeHasInstructions = false; // the chosen folder had a 지침 note at the last message
let claudeAbort = null; // AbortController of the request in flight, or null
let claudeSelection = null; // { start, end, text, docKey } last selection made inside the editor
let claudeSentSnapshot = null; // document state Claude already has in this conversation

/* ─── CLAUDE NEXT-SENTENCE SUGGESTIONS (js/claude/suggest.js) ─── */
let claudeSuggestion = null; // the one shown or being asked for, or null
let claudeSuggestTimer = null; // waits for typing to stop
let claudeSuggestComposing = false; // true while the IME is composing (Hangul)
let claudeSuggestWanted = false; // asked for while composing; starts when that ends
let claudeSuggestPausedUntil = 0; // no automatic suggestions before this time (after an error)
let claudeSuggestError = ""; // last message shown, so automatic errors don't repeat
let claudeSuggestInstructions = null; // { key, text, at } last read 지침 note

/* ─── DRIVE CACHE (IndexedDB performance layer) ─── */
let driveCacheDbPromise = null; // cached IndexedDB connection for the Drive cache
let driveTreeFullyLoaded = false; // true once every Drive subtree has been loaded
let driveFullLoadPromise = null; // in-flight loadEntireTree() promise (dedupe)
let folderLoadPromises = {}; // in-flight ensureFolderLoaded() promises by folderId

/* ─── PLANNER (js/planner.js — day-view 10-minute planner) ───────────────────
   Activity names are per-day (each day gets its own {labels, slots} entry in
   plannerMonthCache); plannerLastLabels is only the "recent names" seed
   cloned into a brand-new day, never a live shared mapping. */
let plannerBackendKind = null; // "drive" | "fs" | "idb" — see plannerBackend() in planner.js; null = decide on next use
let plannerFolderId = null; // Drive ID of "AndysNote/Calendar/" (also the sidebar-hide filter key)
let plannerFolderResolvePromise = null; // in-flight resolvePlannerFolderId() promise (dedupe)
let plannerDbPromise = null; // cached IndexedDB connection for the offline planner store
let plannerLastLabels = null; // {c1:"",...,c5:""} seed for new days once loaded; null = not loaded yet
let plannerColorIds = null; // ["c1",...] active palette ids, user-extendable via the legend's + button; null = not loaded yet
let plannerColorPercents = null; // {c1:22,...} color-mix % per id (see applyPlannerColorVars in planner.js); null = not loaded yet
let plannerLastLabelsFileId = null; // Drive file ID of lastLabels.json, or null if not created yet
let plannerLastLabelsSaveTimer = null;
let plannerCurrentDayLabels = null; // {c1..c5} labels object for the day view currently rendered
let plannerMonthCache = {}; // "YYYY-MM" -> { fileId, data, dirty }
                             // (plus base: the data as last loaded/saved, for merging)
                             // data: {"YYYY-MM-DD": {labels:{c1..c5}, slots:{"HH:MM":"c1"}}}
let plannerDirtyMonths = new Set(); // monthKeys with unsaved paint/name changes
let plannerSaveTimer = null;
let plannerSaveQueue = Promise.resolve(); // planner saves run one after another
let plannerActiveColorId = "c1";
let plannerEraseMode = false;
let plannerIsPainting = false;
let plannerPaintValue = null; // "c1".."c5" or null (eraser) — fixed once per drag gesture
let plannerLastPaintedSlot = null; // dedupe re-entering the same cell during a drag
let plannerCurrentDayKey = null; // "YYYY-MM-DD" of the day view currently being rendered (stale-response guard)
let plannerStatsToken = 0; // bumped on every renderPlannerStats() call (stale-response guard for the summary view)

