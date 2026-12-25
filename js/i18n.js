/* ─── I18N ──────────────────────────────────────────────────────────────
   App-UI translation only — never touches user-written note content,
   document titles, or identifiers like "AndysNote" / "notes_local" (those
   are names, not copy). Language lives in appSettings.ui.language ("en" |
   "ko"), same place theme/fonts live, and is applied the same way: a
   central refresh function called from applySettings() at boot and from
   setSetting() whenever the language field itself changes (see
   settings.js). Adding a language means adding one more key to each entry
   below; adding a new translatable string means adding a key to both. */

const I18N = {
  en: {
    "nav.library": "Library",
    "nav.calendar": "Calendar",
    "topbar.settings": "Settings",
    "sync.local": "Local only",
    "sync.signInFailed": "Sign-in failed",
    "sync.connecting": "Connecting...",
    "sync.opening": "Opening...",
    "sync.opened": "Opened",
    "sync.openFailed": "Open failed",
    "sync.loading": "Loading...",
    "sync.loadedFromCache": "Loaded from cache",
    "sync.loaded": "Loaded",
    "sync.loadFailed": "Load failed",
    "sync.saving": "Saving...",
    "sync.saved": "Saved",
    "sync.saveFailed": "Save failed",
    "sync.creating": "Creating...",
    "sync.folderCreated": "Folder created",
    "sync.createFailed": "Create failed",
    "sync.retry": "Retry",
    "sync.needSignIn": "Sign in with Google first",
    "sync.needFolder": "Connect a local folder first",
    "sync.toDriveButton": "Sync to Drive",
    "sync.toLocalButton": "Sync to local",
    "sync.confirmPush": "Copy every local note to Drive? Notes with the same name are overwritten unless Drive has a newer version or other text.",
    "sync.pushing": "Sending to Drive...",
    "sync.pushDone": "Sent to Drive",
    "sync.pushFailed": "Send to Drive failed",
    "sync.confirmPull": "Copy every Drive note to local? Notes with the same name are overwritten unless the local one is newer or has other text.",
    "sync.pulling": "Getting from Drive...",
    "sync.pullDone": "Got from Drive",
    "sync.pullFailed": "Get from Drive failed",
    "sync.driveNewerNotice": "Google Drive has {n} document(s) newer than this PC.",
    "sync.driveNewerPull": "Pull to PC",
    "sync.driveNewerClose": "Close",
    "sync.driveNewerPulled": "Pulled {n} document(s) from Drive",
    "sync.printingFolder": "Preparing folder for printing...",
    "sync.printFolderEmpty": "This folder has no documents to print",
    "sync.signInToSave": "Not saved: sign in with Google again",
    "sync.sessionExpired": "Your sign-in expired. Please sign in again.",
    "sync.renameFailed": "Rename failed",
    "sync.moveFailed": "Move failed",
    "sync.deleteFailed": "Delete failed",
    "sync.copyDone": "Copied",
    "sync.keptNewer": "kept {n} newer note(s)",
    "sync.skippedList": "{n} note(s) were left as they are, because each side has different text or several notes share the name:",
    "sync.failedList": "{n} item(s) could not be copied:",
    "sync.confirmOverwrite": "\"{name}\" at the destination is newer or has text this one lacks. Overwrite it?",
    "tabs.recovered": "Recovered text that wasn't saved",
    "auth.confirmSignOutUnsaved": "Some changes couldn't be saved. Sign out anyway?",
    "planner.loadFailed": "Couldn't load the planner",
    "planner.saveFailed": "Planner not saved, trying again",
    "conflict.title": "This note was changed elsewhere",
    "conflict.desc": "It was changed on another device, window or program after you opened it. Which version should be kept? With the first two choices, the other place is locked.",
    "conflict.deletedDesc": "This note was deleted elsewhere. What should happen to the text here?",
    "conflict.mine": "Written here",
    "conflict.theirs": "Saved elsewhere",
    "conflict.chars": "{n} characters",
    "conflict.useMine": "Overwrite with mine",
    "conflict.useTheirs": "Load the other version",
    "conflict.keepBoth": "Keep both",
    "conflict.saveAsNew": "Save as a new note",
    "conflict.letGo": "Close without saving",
    "conflict.copySuffix": "(conflict copy)",
    "conflict.copySaved": "Saved as a separate note",
    "conflict.loadedNewer": "Loaded the version saved elsewhere",
    "conflict.deletedStatus": "This note was deleted elsewhere",
    "conflict.locked": "This note is being written in another place, so it is locked here.",
    "conflict.lockedStatus": "Locked",
    "conflict.takeOver": "Continue here",
    "auth.signIn": "Sign in with Google",
    "auth.signOut": "Sign out",
    "auth.notConfigured":
      "Google Sign-In is not configured. Please set window.GOOGLE_CLIENT_ID in js/config.js.",
    "auth.popupBlocked": "Allow pop-ups to sign in",
    "sidebar.folders": "Folders",
    "sidebar.chooseFolder": "Choose folder / new item",
    "sidebar.search": "Search...",
    "sidebar.signInPrompt":
      "Sign in with Google to load your Drive workspace. Notes you create in notes_local below stay in this browser.",
    "sidebar.importTxt": "Import a .txt or .md file",
    "sidebar.newFolder": "New folder",
    "sidebar.noLocalNotesYet": "No local notes yet.",
    "sidebar.noMatchingLocalNotes": "No matching local notes.",
    "sidebar.noFoldersYet": "No folders yet. Use the + button to create one.",
    "sidebar.loading": "Loading…",
    "sidebar.collapse": "Collapse sidebar",
    "sidebar.expand": "Expand sidebar",
    "sidebar.newDocument": "New document",
    "sidebar.menuOpenTab": "Open in new window",
    "tabs.close": "Close",
    "tabs.confirmClose": "This note has unsaved changes. Close it without saving?",
    "tabs.unsaved": "Not saved yet",
    "sidebar.menuRename": "Rename",
    "sidebar.menuDelete": "Delete",
    "sidebar.menuPrintFolder": "Print folder",
    "sidebar.confirmDeleteDoc": "Delete this document?",
    "sidebar.confirmDeleteFolder": "Delete this folder and everything inside it?",
    "sidebar.confirmDeleteDriveNote": "(Moved to Google Drive's trash — recoverable there.)",
    "sidebar.confirmDeleteLocalNote": "(Permanently deleted from this device — cannot be undone.)",
    "sidebar.trashDrop": "Drop to delete",
    "empty.title": "No document selected",
    "empty.desc": "Choose a document from the sidebar or create a new one",
    "editor.save": "Save",
    "editor.export": "Export to a file",
    "editor.print": "Print",
    "editor.preview": "Preview",
    "editor.previewExit": "Edit",
    "editor.bold": "Bold (Ctrl+B)",
    "editor.italic": "Italic (Ctrl+I)",
    "editor.strike": "Strikethrough",
    "editor.inlineCode": "Inline Code",
    "editor.heading": "Heading",
    "editor.quote": "Quote",
    "editor.bullet": "Bullet List",
    "editor.numbered": "Numbered List",
    "editor.checklist": "Checklist",
    "editor.divider": "Divider",
    "editor.codeBlock": "Code Block",
    "editor.titlePlaceholder": "Untitled",
    "editor.bodyPlaceholder": "Start writing...",
    "editor.metaFolder": "Folder",
    "editor.metaCreated": "Created",
    "editor.metaModified": "Last modified",
    "cal.allFolders": "All folders",
    "cal.backToMonth": "Back to month",
    "cal.noEntries": "No documents created on this day.",
    "cal.months": [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December",
    ],
    "cal.weekday.sun": "Sun",
    "cal.weekday.mon": "Mon",
    "cal.weekday.tue": "Tue",
    "cal.weekday.wed": "Wed",
    "cal.weekday.thu": "Thu",
    "cal.weekday.fri": "Fri",
    "cal.weekday.sat": "Sat",
    "cal.statsMonth": "Month summary",
    "cal.statsYear": "Year summary",
    "cal.statsEmpty": "Nothing recorded yet.",
    "cal.statsWeekAll": "All",
    "planner.loading": "Loading...",
    "planner.colorUnnamed": "Unnamed",
    "planner.eraser": "Eraser",
    "planner.addColor": "Add color",
    "planner.importFromLocal": "Import from local",
    "planner.hoursShort": "h",
    "planner.minutesShort": "m",
    "modal.newItem": "New Item",
    "modal.newDocument": "New Document",
    "modal.newFolder": "New Folder",
    "modal.docTitlePlaceholder": "Document title...",
    "modal.folderNamePlaceholder": "Folder name...",
    "modal.typeDoc": "Document (.txt)",
    "modal.typeDocMd": "Document (.md)",
    "modal.typeFolder": "Folder",
    "modal.cancel": "Cancel",
    "modal.create": "Create",
    "modal.rootFolderOption": "AndysNote/ (root)",
    "settings.heading": "Settings",
    "settings.tabLibrary": "Library",
    "settings.tabFonts": "Fonts",
    "settings.tabCalendar": "Calendar",
    "settings.groupUI": "UI",
    "settings.groupBehavior": "Behavior",
    "settings.groupFont": "Font",
    "settings.theme": "Theme",
    "settings.themeDark": "Dark",
    "settings.themeLight": "Light",
    "settings.themeGray": "Gray",
    "settings.themeGreen": "Green",
    "settings.themeIndigo": "Indigo",
    "settings.themeLightGray": "Light Gray",
    "settings.themeLightGreen": "Light Green",
    "settings.themeLightIndigo": "Light Indigo",
    "settings.themeStarryNight": "Starry Night",
    "settings.themeLighthouse": "Lighthouse Sea",
    "settings.themeCamping": "Camping",
    "settings.language": "Language",
    "settings.languageEnglish": "English",
    "settings.languageKorean": "한국어",
    "settings.indentMode": "Indent mode (.txt / local notes)",
    "settings.compactMode": "Compact mode",
    "settings.autoSave": "Auto save",
    "settings.driveSync": "Drive sync",
    "settings.defaultStorage": "Default storage",
    "settings.defaultStorageDrive": "Google Drive",
    "settings.defaultStorageLocal": "Local folder (this PC)",
    "settings.sidebarTrees": "Note lists to show",
    "settings.sidebarTreesBoth": "Drive and local",
    "settings.sidebarTreesDrive": "Drive only",
    "settings.sidebarTreesLocal": "Local only",
    "settings.localFolder": "Local folder (uses the AndysNote folder inside it)",
    "settings.localFolderButton": "Change folder",
    "local.changeBusy": "Wait until the bulk sync is done.",
    "local.changeSame": "This folder is already in use.",
    "local.changeUnsaved": "Not changed: the open note or planner couldn't be saved.",
    "local.changeDone": "Local folder changed",
    "settings.groupSync": "Bulk sync",
    "settings.syncPush": "Copy every local note to Drive, overwriting same-named files",
    "settings.syncPushButton": "Send to Drive",
    "settings.syncPull": "Copy every Drive note to local, overwriting same-named files",
    "settings.syncPullButton": "Get from Drive",
    "settings.koreanFont": "Korean font",
    "settings.englishFont": "English font",
    "settings.fontSize": "Body font size",
    "settings.uiFontScale": "UI size (lists, menus, buttons)",
    "settings.groupSecurity": "Security",
    "settings.pinLock": "PIN lock",
    "settings.pinNeedsLogin": "Sign in with Google to set a PIN",
    "settings.pinDisableConfirm": "Turn off the PIN lock?",
    "settings.pinSetupHeading": "Set a PIN",
    "settings.pinNewPlaceholder": "New 4-digit PIN",
    "settings.pinConfirmPlaceholder": "Confirm PIN",
    "settings.pinInvalid": "Enter 4 digits.",
    "settings.pinMismatch": "PINs don't match.",
    "settings.pinSave": "Save",
    "lock.desc": "Enter your 4-digit PIN to continue.",
    "lock.unlock": "Unlock",
    "lock.forgot": "Forgot your PIN?",
    "lock.invalid": "Enter 4 digits.",
    "lock.wrong": "Wrong PIN.",
    "settings.emptyMore": "More settings coming soon.",
    "fontCat.cute": "Cute / Rounded",
    "fontCat.handwriting": "Mature Handwriting",
    "fontCat.formal": "Serif & Gothic (Document)",
    "local.textFileDescription": "Text file",
    "local.importedTitle": "Imported",
    "local.newFolderDefaultName": "New Folder",
    "local.connectPrompt": "Connect a real folder on your computer to store notes_local as actual .txt/.md files.",
    "local.connectButton": "Connect folder",
    "local.reconnectPrompt": "Permission to your connected folder needs to be re-granted.",
    "local.reconnectButton": "Reconnect folder",
    "local.reconnectHint": "Tip: choose \"Allow on every visit\" in the permission prompt to stay connected next time.",
    "local.reconnectDenied": "Folder permission wasn't granted. Please pick the folder again.",
    "local.folderMissing": "The connected folder can't be found. Please pick the folder again.",
    "local.connectFailed": "Couldn't connect the folder",
    "local.migrating": "Moving existing local notes into the folder...",
    "local.migrateDone": "Local notes moved into the folder",
    "local.fallbackNotice":
      "Your browser doesn't support real folder access, so local notes are stored like internal cache files on this computer, not visible files.",
    "claude.title": "Claude",
    "claude.usingInstructions": "Following the 지침 note in this folder",
    "claude.error.instructions_too_long": "The 지침 note is too long. Keep it under 50,000 characters.",
    "claude.model": "Model",
    "claude.model.default": "Default",
    "claude.model.opus": "Opus (careful, uses more)",
    "claude.model.sonnet": "Sonnet (balanced)",
    "claude.model.haiku": "Haiku (fast, uses little)",
    "claude.model.fable": "Fable (may need usage credits)",
    "claude.effort": "Effort",
    "claude.effort.default": "Default",
    "claude.effort.low": "Low",
    "claude.effort.medium": "Medium",
    "claude.effort.high": "High",
    "claude.effort.xhigh": "Very high",
    "claude.effort.max": "Maximum",
    "claude.folder": "Reading",
    "claude.useFolder": "Let Claude read this folder",
    "claude.drive": "Drive",
    "claude.local": "Local",
    "claude.copying": "Getting notes...",
    "claude.error.no_folder": "Right-click a folder on the left and choose Let Claude read this folder.",
    "claude.error.folder_read": "Couldn't read the folder. Try again, or right-click another folder on the left.",
    "claude.error.local_disconnected": "Connect the local folder on the left first.",
    "claude.error.not_found": "The bridge program is an old version. Update the AndysNote folder, then close the black window and run start.bat again.",
    "claude.error.drive_signin": "Sign in to Google in the app first.",
    "claude.error.too_many_notes": "Too many notes. Choose a smaller folder.",
    "claude.error.copy_failed": "Couldn't save the copy of your notes on this PC.",
    "claude.help": "How to use",
    "claude.helpButton": "Open",
    "claude.helpText":
      "[What you need]\n" +
      "A computer, Python, the Claude Code extension for VSCode (signed in), and the AndysNote folder.\n" +
      "\n" +
      "[First time]\n" +
      "1. Double-click tools/claude-bridge/start.bat in the AndysNote folder.\n" +
      "2. Copy the secret code from the black window into this settings tab.\n" +
      "3. Turn on AI assistant mode.\n" +
      "4. Press Claude at the top. If the browser asks about local network access, allow it.\n" +
      "5. Right-click a folder on the left and choose Let Claude read this folder. For everything, right-click the empty space in the list.\n" +
      "\n" +
      "[After that]\n" +
      "Just double-click start.bat. To turn it off, close the black window.\n" +
      "\n" +
      "[What you can do]\n" +
      "- Chat: write in the box and press Send.\n" +
      "- Edit: select text, then press Spelling or Polish. Nothing changes until you press Apply.\n" +
      "- Continue: select text and press it. Apply adds the new text after your selection.\n" +
      "- Diagnose paragraph: select up to 700 characters and right-click. Claude reads the whole document and suggests edits; press Apply on the ones you like and Dismiss on the rest.\n" +
      "- Summarize: select text and press it. Your text does not change.\n" +
      "- New note draft: write a topic in the box and press it. Save as new note saves it.\n" +
      "\n" +
      "[Instructions]\n" +
      "Put a note titled 지침 (.txt or .md) directly in the folder Claude reads. Claude follows it, and edits apply from the next message.\n" +
      "\n" +
      "[Model and effort]\n" +
      "Set them in this tab. Higher effort thinks longer and uses more of your plan. Changes apply from the next message.\n" +
      "\n" +
      "[Next sentence suggestions]\n" +
      "Choose Shortcut or Automatic in this tab. The next sentence appears in gray at the end of a paragraph.\n" +
      "- Tab: put it in your text. Ctrl+Z takes it back.\n" +
      "- Esc, or just keep writing: dismiss it.\n" +
      "- Ctrl+Enter: ask now. Press again for a different sentence.\n" +
      "Plot and style written in the 지침 note are followed here too. This always uses Sonnet, whatever the model setting is.\n" +
      "\n" +
      "[Good to know]\n" +
      "- Next sentence suggestions send the title, the text around the cursor and the 지침 note to Anthropic. Automatic sends them every time you pause, so it uses more of your plan.\n" +
      "- Your question, the open document, the selected text and any notes Claude reads are sent to Anthropic.\n" +
      "- Claude can only read the folder you picked.\n" +
      "- Notes from that folder are copied to this PC for reading. The copy is deleted the next time start.bat runs.\n" +
      "- Keep the secret code private.\n" +
      "\n" +
      "[If it won't connect]\n" +
      "Check that the black window is open, the secret code is right, and local network access is allowed.",
    "claude.settingsTab": "AI assistant",
    "claude.settingsGroup": "Claude on this PC",
    "claude.settingsEnabled": "AI assistant mode (computer only)",
    "claude.settingsToken": "Secret code",
    "claude.suggest": "Next sentence suggestions",
    "claude.suggest.off": "Off",
    "claude.suggest.manual": "Shortcut (Ctrl+Enter)",
    "claude.suggest.auto": "Automatic (sends text at every pause)",
    "claude.suggestAtEnd": "To get a suggestion, put the cursor at the end of a paragraph.",
    "claude.checking": "Checking connection...",
    "claude.connected": "Connected. Your message and the open document are sent to Claude.",
    "claude.spelling": "Spelling",
    "claude.polish": "Polish",
    "claude.summary": "Summarize",
    "claude.draft": "New note draft",
    "claude.inputPlaceholder": "Ask Claude, or write a topic for a draft",
    "claude.send": "Send",
    "claude.stop": "Stop",
    "claude.newChat": "New chat",
    "claude.close": "Close",
    "claude.apply": "Apply",
    "claude.dismiss": "Dismiss",
    "claude.saveDraft": "Save as new note",
    "claude.done": "Done",
    "claude.thinking": "Thinking...",
    "claude.stopped": "Stopped.",
    "claude.selectFirst": "Select some text in the document first.",
    "claude.draftNeedsTopic": "Write a topic in the box below first.",
    "claude.applyRefused": "Not applied: the text changed, another document is open, or the editor is in preview mode.",
    "claude.noStorage": "Connect a folder or sign in to Drive first.",
    "claude.saveFailed": "Couldn't save the note.",
    "claude.continue": "Continue",
    "claude.diagnose": "Diagnose paragraph",
    "claude.diagnosing": "Reading the whole document and diagnosing...",
    "claude.diagnoseNothing": "Nothing to suggest.",
    "claude.diagnoseDelete": "(delete)",
    "claude.diagnoseNotFound": "Couldn't find the exact place in your text. Please edit it yourself.",
    "claude.diagnoseTooLong": "Select up to {max} characters. You selected {length}.",
    "editor.menuCut": "Cut",
    "editor.menuCopy": "Copy",
    "editor.menuPaste": "Paste",
    "editor.clipboardFailed": "Clipboard blocked. Use Ctrl+X, C or V",
    "claude.error.offline": "Can't reach the bridge program. Double-click tools/claude-bridge/start.bat, then reopen this panel. If it is already on, allow local network access for this site in the browser.",
    "claude.error.token": "Wrong secret code. Check Settings > AI assistant.",
    "claude.error.origin": "This address isn't allowed to connect.",
    "claude.error.busy": "Claude is still answering another request.",
    "claude.error.too_large": "The text is too long.",
    "claude.error.other": "Something went wrong:",
  },
  ko: {
    "nav.library": "라이브러리",
    "nav.calendar": "캘린더",
    "topbar.settings": "설정",
    "sync.local": "로컬 전용",
    "sync.signInFailed": "로그인 실패",
    "sync.connecting": "연결 중...",
    "sync.opening": "여는 중...",
    "sync.opened": "열림",
    "sync.openFailed": "열기 실패",
    "sync.loading": "불러오는 중...",
    "sync.loadedFromCache": "캐시에서 불러옴",
    "sync.loaded": "불러옴",
    "sync.loadFailed": "불러오기 실패",
    "sync.saving": "저장 중...",
    "sync.saved": "저장됨",
    "sync.saveFailed": "저장 실패",
    "sync.creating": "만드는 중...",
    "sync.folderCreated": "폴더 생성됨",
    "sync.createFailed": "생성 실패",
    "sync.retry": "재시도",
    "sync.needSignIn": "먼저 구글에 로그인하세요",
    "sync.needFolder": "먼저 로컬 폴더를 연결하세요",
    "sync.toDriveButton": "드라이브에 동기화",
    "sync.toLocalButton": "로컬에 동기화",
    "sync.confirmPush": "로컬 노트를 전부 드라이브로 복사할까요? 이름이 같은 글은 덮어쓰지만, 드라이브 쪽이 더 최신이거나 다른 내용이 있으면 그대로 둡니다.",
    "sync.pushing": "드라이브로 보내는 중...",
    "sync.pushDone": "드라이브로 보냄",
    "sync.pushFailed": "드라이브로 보내기 실패",
    "sync.confirmPull": "드라이브 노트를 전부 로컬로 복사할까요? 이름이 같은 글은 덮어쓰지만, 로컬 쪽이 더 최신이거나 다른 내용이 있으면 그대로 둡니다.",
    "sync.pulling": "드라이브에서 가져오는 중...",
    "sync.pullDone": "드라이브에서 가져옴",
    "sync.pullFailed": "드라이브에서 가져오기 실패",
    "sync.driveNewerNotice": "구글 드라이브에 이 PC보다 최신인 문서가 {n}개 있습니다.",
    "sync.driveNewerPull": "PC로 불러오기",
    "sync.driveNewerClose": "닫기",
    "sync.driveNewerPulled": "드라이브에서 {n}개 문서를 불러왔습니다",
    "sync.printingFolder": "폴더 인쇄 준비 중...",
    "sync.printFolderEmpty": "인쇄할 문서가 없는 폴더입니다",
    "sync.signInToSave": "저장되지 않았습니다. 구글에 다시 로그인해 주세요",
    "sync.sessionExpired": "로그인이 만료되었습니다. 다시 로그인해 주세요.",
    "sync.renameFailed": "이름 변경 실패",
    "sync.moveFailed": "이동 실패",
    "sync.deleteFailed": "삭제 실패",
    "sync.copyDone": "복사됨",
    "sync.keptNewer": "더 최신인 글 {n}개는 그대로 둠",
    "sync.skippedList": "양쪽 내용이 서로 다르거나 같은 이름의 글이 여러 개라서 {n}개는 덮어쓰지 않았습니다:",
    "sync.failedList": "{n}개는 복사하지 못했습니다:",
    "sync.confirmOverwrite": "옮길 곳에 있는 \"{name}\" 글이 더 최신이거나, 이 글에 없는 내용이 있습니다. 덮어쓸까요?",
    "tabs.recovered": "저장하지 못했던 글을 되살렸습니다",
    "auth.confirmSignOutUnsaved": "저장하지 못한 내용이 있습니다. 그래도 로그아웃할까요?",
    "planner.loadFailed": "플래너를 불러오지 못했습니다",
    "planner.saveFailed": "플래너를 저장하지 못해 다시 시도합니다",
    "conflict.title": "다른 곳에서 이 글이 바뀌었습니다",
    "conflict.desc": "이 글을 연 뒤에 다른 기기나 창, 프로그램에서 내용이 바뀌었습니다. 어느 글을 남길까요? 앞의 두 가지를 고르면 다른 쪽에서는 이 글이 잠깁니다.",
    "conflict.deletedDesc": "다른 곳에서 이 글을 지웠습니다. 여기에 있는 글을 어떻게 할까요?",
    "conflict.mine": "여기서 쓴 글",
    "conflict.theirs": "다른 곳에서 저장한 글",
    "conflict.chars": "{n}자",
    "conflict.useMine": "내 글로 덮어쓰기",
    "conflict.useTheirs": "다른 글 불러오기",
    "conflict.keepBoth": "둘 다 남기기",
    "conflict.saveAsNew": "새 글로 저장",
    "conflict.letGo": "저장하지 않고 닫기",
    "conflict.copySuffix": "(충돌 사본)",
    "conflict.copySaved": "별도의 글로 저장했습니다",
    "conflict.loadedNewer": "다른 곳에서 저장한 글을 불러왔습니다",
    "conflict.deletedStatus": "다른 곳에서 지운 글입니다",
    "conflict.locked": "다른 곳에서 이 글을 이어 쓰고 있어 여기서는 잠갔습니다.",
    "conflict.lockedStatus": "잠김",
    "conflict.takeOver": "여기서 이어 쓰기",
    "auth.signIn": "Google로 로그인",
    "auth.signOut": "로그아웃",
    "auth.notConfigured":
      "Google 로그인이 설정되지 않았습니다. js/config.js에서 window.GOOGLE_CLIENT_ID를 설정해 주세요.",
    "auth.popupBlocked": "로그인하려면 팝업을 허용해 주세요",
    "sidebar.folders": "폴더",
    "sidebar.chooseFolder": "폴더 선택 / 새 항목",
    "sidebar.search": "검색...",
    "sidebar.signInPrompt":
      "Google로 로그인하면 Drive 작업 공간을 불러옵니다. 아래 notes_local에서 만든 노트는 이 브라우저에만 저장됩니다.",
    "sidebar.importTxt": ".txt/.md 파일 가져오기",
    "sidebar.newFolder": "새 폴더",
    "sidebar.noLocalNotesYet": "아직 로컬 노트가 없습니다.",
    "sidebar.noMatchingLocalNotes": "일치하는 로컬 노트가 없습니다.",
    "sidebar.noFoldersYet": "아직 폴더가 없습니다. + 버튼으로 새로 만드세요.",
    "sidebar.loading": "불러오는 중…",
    "sidebar.collapse": "사이드바 접기",
    "sidebar.expand": "사이드바 펼치기",
    "sidebar.newDocument": "새 문서",
    "sidebar.menuOpenTab": "새 창에서 열기",
    "tabs.close": "닫기",
    "tabs.confirmClose": "저장하지 않은 내용이 있습니다. 저장하지 않고 닫을까요?",
    "tabs.unsaved": "아직 저장하지 않음",
    "sidebar.menuRename": "이름 변경",
    "sidebar.menuDelete": "삭제",
    "sidebar.menuPrintFolder": "폴더 인쇄",
    "sidebar.confirmDeleteDoc": "이 문서를 삭제하시겠습니까?",
    "sidebar.confirmDeleteFolder": "이 폴더와 안의 모든 내용을 삭제하시겠습니까?",
    "sidebar.confirmDeleteDriveNote": "(Google Drive 휴지통으로 이동되며, 그곳에서 복구할 수 있습니다.)",
    "sidebar.confirmDeleteLocalNote": "(이 기기에서 완전히 삭제되며 되돌릴 수 없습니다.)",
    "sidebar.trashDrop": "휴지통에 놓아 삭제",
    "empty.title": "선택된 문서 없음",
    "empty.desc": "사이드바에서 문서를 선택하거나 새로 만드세요",
    "editor.save": "저장",
    "editor.export": "파일로 내보내기",
    "editor.print": "인쇄",
    "editor.preview": "미리보기",
    "editor.previewExit": "편집",
    "editor.bold": "굵게 (Ctrl+B)",
    "editor.italic": "기울임 (Ctrl+I)",
    "editor.strike": "취소선",
    "editor.inlineCode": "인라인 코드",
    "editor.heading": "제목",
    "editor.quote": "인용구",
    "editor.bullet": "글머리 기호 목록",
    "editor.numbered": "번호 매기기 목록",
    "editor.checklist": "체크리스트",
    "editor.divider": "구분선",
    "editor.codeBlock": "코드 블록",
    "editor.titlePlaceholder": "제목 없음",
    "editor.bodyPlaceholder": "내용을 입력하세요...",
    "editor.metaFolder": "폴더",
    "editor.metaCreated": "생성일",
    "editor.metaModified": "최종 수정일",
    "cal.allFolders": "전체 폴더",
    "cal.backToMonth": "월 보기로",
    "cal.noEntries": "이 날 생성된 문서가 없습니다.",
    "cal.months": [
      "1월", "2월", "3월", "4월", "5월", "6월",
      "7월", "8월", "9월", "10월", "11월", "12월",
    ],
    "cal.weekday.sun": "일",
    "cal.weekday.mon": "월",
    "cal.weekday.tue": "화",
    "cal.weekday.wed": "수",
    "cal.weekday.thu": "목",
    "cal.weekday.fri": "금",
    "cal.weekday.sat": "토",
    "cal.statsMonth": "월 종합",
    "cal.statsYear": "연 종합",
    "cal.statsEmpty": "아직 기록이 없습니다.",
    "cal.statsWeekAll": "전체",
    "planner.loading": "불러오는 중...",
    "planner.colorUnnamed": "미지정",
    "planner.eraser": "지우개",
    "planner.addColor": "색상 추가",
    "planner.importFromLocal": "로컬에서 가져오기",
    "planner.hoursShort": "시간",
    "planner.minutesShort": "분",
    "modal.newItem": "새 항목",
    "modal.newDocument": "새 문서",
    "modal.newFolder": "새 폴더",
    "modal.docTitlePlaceholder": "문서 제목...",
    "modal.folderNamePlaceholder": "폴더 이름...",
    "modal.typeDoc": "문서 (.txt)",
    "modal.typeDocMd": "문서 (.md)",
    "modal.typeFolder": "폴더",
    "modal.cancel": "취소",
    "modal.create": "만들기",
    "modal.rootFolderOption": "AndysNote/ (루트)",
    "settings.heading": "설정",
    "settings.tabLibrary": "라이브러리",
    "settings.tabFonts": "폰트",
    "settings.tabCalendar": "캘린더",
    "settings.groupUI": "UI",
    "settings.groupBehavior": "동작",
    "settings.groupFont": "폰트",
    "settings.theme": "테마",
    "settings.themeDark": "다크",
    "settings.themeLight": "라이트",
    "settings.themeGray": "그레이",
    "settings.themeGreen": "그린",
    "settings.themeIndigo": "인디고",
    "settings.themeLightGray": "라이트 그레이",
    "settings.themeLightGreen": "라이트 그린",
    "settings.themeLightIndigo": "라이트 인디고",
    "settings.themeStarryNight": "별이 보이는 밤하늘",
    "settings.themeLighthouse": "등대 뜬 바다",
    "settings.themeCamping": "캠핑",
    "settings.language": "언어",
    "settings.languageEnglish": "English",
    "settings.languageKorean": "한국어",
    "settings.indentMode": "들여쓰기 모드 (.txt / 로컬 노트)",
    "settings.compactMode": "컴팩트 모드",
    "settings.autoSave": "자동 저장",
    "settings.driveSync": "드라이브 동기화",
    "settings.defaultStorage": "기본 저장소",
    "settings.defaultStorageDrive": "구글 드라이브",
    "settings.defaultStorageLocal": "로컬 폴더 (이 PC)",
    "settings.sidebarTrees": "왼쪽에 보일 목록",
    "settings.sidebarTreesBoth": "드라이브와 로컬 모두",
    "settings.sidebarTreesDrive": "드라이브만",
    "settings.sidebarTreesLocal": "로컬만",
    "settings.localFolder": "로컬 폴더 (고른 폴더 안의 AndysNote를 씀)",
    "settings.localFolderButton": "폴더 바꾸기",
    "local.changeBusy": "대량 동기화가 끝난 뒤에 바꿔 주세요.",
    "local.changeSame": "이미 쓰고 있는 폴더입니다.",
    "local.changeUnsaved": "바꾸지 않았습니다. 열린 글이나 플래너를 저장하지 못했습니다.",
    "local.changeDone": "로컬 폴더를 바꿨습니다",
    "settings.groupSync": "대량 동기화",
    "settings.syncPush": "로컬 노트를 전부 드라이브로 복사합니다 (이름이 같은 파일은 덮어씀)",
    "settings.syncPushButton": "드라이브로 보내기",
    "settings.syncPull": "드라이브 노트를 전부 로컬로 복사합니다 (이름이 같은 파일은 덮어씀)",
    "settings.syncPullButton": "드라이브에서 가져오기",
    "settings.koreanFont": "한글 폰트",
    "settings.englishFont": "영문 폰트",
    "settings.fontSize": "본문 글자 크기",
    "settings.uiFontScale": "UI 글자 크기 (목록, 메뉴, 버튼)",
    "settings.groupSecurity": "보안",
    "settings.pinLock": "비밀번호 잠금",
    "settings.pinNeedsLogin": "구글 로그인 후 비밀번호를 설정할 수 있어요",
    "settings.pinDisableConfirm": "비밀번호 잠금을 끌까요?",
    "settings.pinSetupHeading": "비밀번호 설정",
    "settings.pinNewPlaceholder": "새 비밀번호 4자리",
    "settings.pinConfirmPlaceholder": "비밀번호 확인",
    "settings.pinInvalid": "4자리 숫자를 입력하세요.",
    "settings.pinMismatch": "비밀번호가 일치하지 않습니다.",
    "settings.pinSave": "저장",
    "lock.desc": "계속하려면 비밀번호 4자리를 입력하세요.",
    "lock.unlock": "잠금 해제",
    "lock.forgot": "비밀번호를 잊으셨나요?",
    "lock.invalid": "4자리 숫자를 입력하세요.",
    "lock.wrong": "비밀번호가 틀렸습니다.",
    "settings.emptyMore": "설정이 곧 추가될 예정입니다.",
    "fontCat.cute": "귀엽고 동글동글",
    "fontCat.handwriting": "성숙한 손글씨",
    "fontCat.formal": "명조 & 고딕 (문서)",
    "local.textFileDescription": "텍스트 파일",
    "local.importedTitle": "가져온 문서",
    "local.newFolderDefaultName": "새 폴더",
    "local.connectPrompt": "실제 컴퓨터 폴더를 연결하면 notes_local이 진짜 .txt/.md 파일로 저장됩니다.",
    "local.connectButton": "폴더 연결",
    "local.reconnectPrompt": "연결된 폴더에 대한 권한을 다시 허용해야 합니다.",
    "local.reconnectButton": "폴더 다시 연결",
    "local.reconnectHint": "권한 창에서 '방문할 때마다 허용'을 고르면 다음부터 자동으로 연결됩니다.",
    "local.reconnectDenied": "폴더 권한을 받지 못했습니다. 폴더를 다시 선택해 주세요.",
    "local.folderMissing": "연결된 폴더를 찾을 수 없습니다. 폴더를 다시 선택해 주세요.",
    "local.connectFailed": "폴더를 연결하지 못했습니다",
    "local.migrating": "기존 로컬 노트를 폴더로 옮기는 중...",
    "local.migrateDone": "로컬 노트를 폴더로 옮겼습니다",
    "local.fallbackNotice":
      "이 브라우저는 실제 폴더 접근을 지원하지 않아서, 로컬 노트가 눈에 보이는 파일이 아니라 이 컴퓨터의 내부 캐시처럼 저장됩니다.",
    "claude.title": "Claude",
    "claude.usingInstructions": "이 폴더의 '지침' 글을 따릅니다",
    "claude.error.instructions_too_long": "'지침' 글이 너무 깁니다. 5만 자 아래로 줄여 주세요.",
    "claude.model": "모델",
    "claude.model.default": "기본값",
    "claude.model.opus": "Opus (꼼꼼함, 사용량 많음)",
    "claude.model.sonnet": "Sonnet (균형)",
    "claude.model.haiku": "Haiku (빠름, 사용량 적음)",
    "claude.model.fable": "Fable (사용 크레딧이 필요할 수 있음)",
    "claude.effort": "노력",
    "claude.effort.default": "기본값",
    "claude.effort.low": "낮음",
    "claude.effort.medium": "보통",
    "claude.effort.high": "높음",
    "claude.effort.xhigh": "매우 높음",
    "claude.effort.max": "최대",
    "claude.folder": "읽는 폴더",
    "claude.useFolder": "Claude가 읽을 폴더로 선택",
    "claude.drive": "드라이브",
    "claude.local": "로컬",
    "claude.copying": "글을 가져오는 중...",
    "claude.error.no_folder": "왼쪽에서 폴더를 우클릭하고 'Claude가 읽을 폴더로 선택'을 눌러 주세요.",
    "claude.error.folder_read": "폴더를 읽지 못했습니다. 다시 하거나, 왼쪽에서 다른 폴더를 우클릭해 골라 주세요.",
    "claude.error.local_disconnected": "먼저 왼쪽에서 로컬 폴더를 연결해 주세요.",
    "claude.error.not_found": "연결 프로그램이 예전 버전입니다. AndysNote 폴더를 최신으로 받은 뒤, 검은 창을 닫고 start.bat을 다시 켜 주세요.",
    "claude.error.drive_signin": "먼저 앱에서 구글에 로그인해 주세요.",
    "claude.error.too_many_notes": "노트가 너무 많습니다. 더 작은 폴더를 골라 주세요.",
    "claude.error.copy_failed": "PC에 노트 복사본을 만들지 못했습니다.",
    "claude.help": "사용법",
    "claude.helpButton": "사용법 보기",
    "claude.helpText":
      "[준비물]\n" +
      "PC, Python, VSCode의 Claude Code 확장(로그인한 상태), AndysNote 폴더가 필요합니다.\n" +
      "\n" +
      "[처음 한 번]\n" +
      "1. AndysNote 폴더의 tools/claude-bridge/start.bat을 더블클릭합니다.\n" +
      "2. 검은 창에 나온 비밀 코드를 복사해 이 설정에 넣습니다.\n" +
      "3. AI 어시스턴트 모드를 켭니다.\n" +
      "4. 위쪽 Claude 버튼을 누릅니다. 브라우저가 로컬 네트워크 접근을 물으면 허용합니다.\n" +
      "5. 왼쪽에서 폴더를 우클릭하고 'Claude가 읽을 폴더로 선택'을 누릅니다. 전체를 고르려면 목록의 빈 곳을 우클릭합니다.\n" +
      "\n" +
      "[다음부터]\n" +
      "start.bat만 더블클릭하면 됩니다. 끄려면 검은 창을 닫습니다.\n" +
      "\n" +
      "[할 수 있는 일]\n" +
      "- 대화: 아래 칸에 적고 보내기를 누릅니다.\n" +
      "- 글 다듬기: 글을 선택하고 맞춤법이나 문장 다듬기를 누릅니다. 적용을 눌러야 글이 바뀝니다.\n" +
      "- 이어쓰기: 글을 선택하고 누릅니다. 적용하면 선택한 글 뒤에 붙습니다.\n" +
      "- 문단 진단: 글을 700자까지 선택하고 우클릭합니다. Claude가 글 전체와 '지침'을 읽고 고칠 곳을 제안합니다. 마음에 들면 적용, 아니면 미적용을 누릅니다.\n" +
      "- 요약: 글을 선택하고 누릅니다. 글은 바뀌지 않습니다.\n" +
      "- 새 노트 초안: 아래 칸에 주제를 적고 누릅니다. 새 노트로 저장을 누르면 저장됩니다.\n" +
      "\n" +
      "[지침]\n" +
      "Claude가 읽을 폴더 바로 안에 제목이 '지침'인 글(.txt 또는 .md)을 만들면 Claude가 따릅니다. 고치면 다음 질문부터 바뀝니다.\n" +
      "\n" +
      "[모델과 노력]\n" +
      "이 설정에서 고릅니다. 노력이 높을수록 더 오래 생각하고 사용량을 더 씁니다. 다음 질문부터 바뀝니다.\n" +
      "\n" +
      "[다음 문장 제안]\n" +
      "이 설정에서 단축키나 자동을 고르면, 문단 끝에 다음 문장이 회색으로 나타납니다.\n" +
      "- Tab: 글에 넣습니다. Ctrl+Z로 되돌릴 수 있습니다.\n" +
      "- Esc를 누르거나 계속 쓰기: 제안을 지웁니다.\n" +
      "- Ctrl+Enter: 바로 제안받습니다. 한 번 더 누르면 다른 문장을 제안합니다.\n" +
      "'지침' 글에 줄거리와 문체를 적어 두면 제안도 따릅니다. 모델 설정과 상관없이 Sonnet을 씁니다.\n" +
      "\n" +
      "[알아둘 점]\n" +
      "- 다음 문장 제안은 제목, 커서 앞뒤의 글, '지침' 글을 Anthropic으로 전송합니다. 자동이면 멈출 때마다 전송하므로 구독 사용량을 더 씁니다.\n" +
      "- 보낸 질문, 열린 글, 선택한 글, Claude가 읽은 노트는 Anthropic으로 전송됩니다.\n" +
      "- Claude는 고른 폴더의 글을 읽기만 합니다.\n" +
      "- 고른 폴더의 글은 읽기용 복사본으로 PC에 저장됩니다. 다음에 start.bat을 켤 때 지워집니다.\n" +
      "- 비밀 코드는 남에게 보여 주지 마세요.\n" +
      "\n" +
      "[연결이 안 될 때]\n" +
      "검은 창이 켜져 있는지, 비밀 코드가 맞는지, 로컬 네트워크 접근을 허용했는지 확인하세요.",
    "claude.settingsTab": "AI 어시스턴트",
    "claude.settingsGroup": "이 PC의 Claude",
    "claude.settingsEnabled": "AI 어시스턴트 모드 (PC 전용)",
    "claude.settingsToken": "비밀 코드",
    "claude.suggest": "다음 문장 제안",
    "claude.suggest.off": "끄기",
    "claude.suggest.manual": "단축키 (Ctrl+Enter)",
    "claude.suggest.auto": "자동 (멈출 때마다 글 전송)",
    "claude.suggestAtEnd": "다음 문장을 제안받으려면 문단 끝에 커서를 두세요.",
    "claude.checking": "연결 확인 중...",
    "claude.connected": "연결됨. 보내면 질문과 열린 글이 Claude로 전송됩니다.",
    "claude.spelling": "맞춤법",
    "claude.polish": "문장 다듬기",
    "claude.summary": "요약",
    "claude.draft": "새 노트 초안",
    "claude.inputPlaceholder": "Claude에게 묻거나 초안 주제를 적으세요",
    "claude.send": "보내기",
    "claude.stop": "중지",
    "claude.newChat": "새 대화",
    "claude.close": "닫기",
    "claude.apply": "적용",
    "claude.dismiss": "미적용",
    "claude.saveDraft": "새 노트로 저장",
    "claude.done": "완료",
    "claude.thinking": "생각하는 중...",
    "claude.stopped": "중지했습니다.",
    "claude.selectFirst": "먼저 글에서 고칠 부분을 선택해 주세요.",
    "claude.draftNeedsTopic": "먼저 아래 칸에 주제를 적어 주세요.",
    "claude.applyRefused": "적용하지 않았습니다. 글이 바뀌었거나, 다른 문서가 열려 있거나, 미리보기 상태입니다.",
    "claude.noStorage": "먼저 폴더를 연결하거나 드라이브에 로그인해 주세요.",
    "claude.saveFailed": "노트를 저장하지 못했습니다.",
    "claude.continue": "이어쓰기",
    "claude.diagnose": "문단 진단",
    "claude.diagnosing": "글 전체를 읽고 진단하는 중...",
    "claude.diagnoseNothing": "고칠 곳이 없습니다.",
    "claude.diagnoseDelete": "(삭제)",
    "claude.diagnoseNotFound": "글에서 정확한 위치를 찾지 못했습니다. 직접 고쳐 주세요.",
    "claude.diagnoseTooLong": "{max}자까지 선택할 수 있습니다. 지금은 {length}자입니다.",
    "editor.menuCut": "잘라내기",
    "editor.menuCopy": "복사",
    "editor.menuPaste": "붙여넣기",
    "editor.clipboardFailed": "클립보드가 막혀 있습니다. Ctrl+X, C, V를 쓰세요",
    "claude.error.offline": "연결 프로그램이 꺼져 있습니다. tools/claude-bridge/start.bat을 더블클릭한 뒤 패널을 다시 열어 주세요. 이미 켜져 있다면 크롬에서 이 사이트의 로컬 네트워크 접근을 허용해 주세요.",
    "claude.error.token": "비밀 코드가 다릅니다. 설정 > AI 어시스턴트에서 확인해 주세요.",
    "claude.error.origin": "이 주소에서는 연결할 수 없습니다.",
    "claude.error.busy": "Claude가 아직 다른 요청에 답하고 있습니다.",
    "claude.error.too_large": "글이 너무 깁니다.",
    "claude.error.other": "문제가 생겼습니다:",
  },
};

function currentLang() {
  return (appSettings && appSettings.ui && appSettings.ui.language) || "en";
}

function localeTag() {
  return currentLang() === "ko" ? "ko-KR" : "en-US";
}

/* t("some.key") -> current-language string, falling back to English then
   to the key itself so a missing translation never renders blank. */
function t(key) {
  const lang = currentLang();
  const table = I18N[lang] || I18N.en;
  if (key in table) return table[key];
  if (key in I18N.en) return I18N.en[key];
  return key;
}

/* "n word"/"n words" in English, "n개 단어" in Korean — kept out of the
   flat table since it needs the count, not just a lookup. */
function tWordCount(count) {
  if (currentLang() === "ko") return count + "개 단어";
  return count + (count === 1 ? " word" : " words");
}

/* "+N more" in the calendar's day cells when there are more entries than
   fit — also needs the count, so kept out of the flat table. */
function tMoreCount(count) {
  if (currentLang() === "ko") return `+${count}개 더보기`;
  return `+${count} more`;
}

/* "1주"/"2주" in Korean, "Week 1"/"Week 2" in English — the month summary's
   per-week buttons (js/planner.js: buildPlannerWeekButtons/renderPlannerStats). */
function tWeekLabel(n) {
  if (currentLang() === "ko") return `${n}주`;
  return `Week ${n}`;
}

/* Applies the current language to every static element in index.html that
   opted in via data-i18n / data-i18n-placeholder / data-i18n-title.
   Anything built dynamically (settings panel, calendar, sidebar rows, the
   modal) instead calls t() directly inside its own render function, so
   those stay current automatically the next time they re-render — see
   refreshUiLanguage() for what forces that re-render right when the
   language setting itself changes. */
function applyTranslations() {
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.getAttribute("data-i18n"));
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    el.placeholder = t(el.getAttribute("data-i18n-placeholder"));
  });
  document.querySelectorAll("[data-i18n-title]").forEach((el) => {
    el.title = t(el.getAttribute("data-i18n-title"));
  });
  // #doc-body-rich's placeholder is a CSS ::before { content: attr(...) }
  // rather than a real placeholder property, so it needs its own line.
  const richBody = document.getElementById("doc-body-rich");
  if (richBody) richBody.setAttribute("data-placeholder", t("editor.bodyPlaceholder"));
}

/* Called specifically when ui.language changes (see setSetting() in
   settings.js) to also re-render whatever dynamic panels are currently
   visible, so the switch is instant rather than waiting for their next
   unrelated re-render. */
function refreshUiLanguage() {
  applyTranslations();
  renderSidebar(typeof currentSearchValue === "function" ? currentSearchValue() : "");
  const settingsOverlay = document.getElementById("settings-overlay");
  if (settingsOverlay && settingsOverlay.classList.contains("open")) renderSettings();
  const calView = document.getElementById("calendar-view");
  if (calView && !calView.classList.contains("hidden")) renderCalendar();
  if (typeof updateWordCount === "function") updateWordCount();
  if (typeof updateTodayDate === "function") updateTodayDate();
}
