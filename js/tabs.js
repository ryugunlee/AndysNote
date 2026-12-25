"use strict";
/* ─── OPEN-NOTE TABS ────────────────────────────────────────────────────────
   The bar between the top bar and the editor toolbar. There is still only one
   editor: a tab just remembers which note it stands for, and switching tabs
   reopens that note through openDoc()/openLocalNote(). A note has at most one
   tab, so two copies of it can never overwrite each other.

   Text that could not be saved before leaving a note (autosave off, or a
   failed save) is kept in the tab as `draft` and put back on return. */

function findTab(mode, id) {
  return openTabs.find((tab) => tab.mode === mode && tab.id === id) || null;
}

function activeTab() {
  return currentFileId ? findTab(storageMode, currentFileId) : null;
}

function tabNode(tab) {
  if (tab.mode === "local") return localNotes.find((n) => n.id === tab.id) || null;
  return findNodeById(tab.id, driveTree) || tab.node;
}

function tabStoredTitle(tab) {
  const node = tabNode(tab);
  if (!node) return "";
  return tab.mode === "local" ? node.title : parseCreatedFromName(node.name).cleanTitle;
}

/* Unsaved edits of the open note, with the stored version they started from
   (js/conflict.js), or null if there are none. */
function currentDraft() {
  const tab = activeTab();
  if (!tab || !docEdited || !docBase) return null;
  const title = document.getElementById("doc-title").value;
  return {
    text: editorGetText(),
    title: title.trim() === tabStoredTitle(tab) ? null : title, // null: follow later renames
    base: docBase,
  };
}

/* Called by openDoc/openLocalNote after their flush, just before they switch. */
function tabsLeaveCurrent() {
  const tab = activeTab();
  if (!tab) return;
  tab.scroll = document.querySelector(".editor-wrap").scrollTop;
  storeDraft();
  tab.draft = currentDraft();
}

/* Called while currentFileId still names the old note. Reuses the note's tab
   if it has one; otherwise takes over the current tab, unless a new tab was
   asked for or the current one still holds unsaved text. */
function tabsEnter(mode, id, newTab, node) {
  if (!findTab(mode, id)) {
    const current = activeTab();
    const tab = { mode, id, node: node || null, scroll: 0, draft: null };
    if (current && !newTab && !current.draft) openTabs[openTabs.indexOf(current)] = tab;
    else if (current) openTabs.splice(openTabs.indexOf(current) + 1, 0, tab);
    else openTabs.push(tab);
  }
}

/* Puts unsaved text back into the editor. Returns whether there was any. */
function tabsRestoreDraft(editorOpts, messageKey) {
  const tab = activeTab();
  if (!tab || !tab.draft) return false;
  const { text, title, base } = tab.draft;
  tab.draft = null;
  docBase = base;
  editorOpen(text, editorOpts);
  if (title !== null) document.getElementById("doc-title").value = title;
  if (storageMode === "local") scheduleLocalSave();
  else scheduleDriveSave();
  setSyncStatus("local", t(messageKey));
  return true;
}

function tabsRestoreScroll() {
  const tab = activeTab();
  if (tab) document.querySelector(".editor-wrap").scrollTop = tab.scroll;
}

async function activateTab(tab) {
  if (tab === activeTab()) return;
  const node = tabNode(tab);
  if (!node) return;
  if (tab.mode === "local") await openLocalNote(tab.id);
  else await openDoc(node);
}

async function closeTab(tab) {
  if (tab === activeTab()) {
    await flushDriveSave();
    await flushLocalSave();
  }
  const isActive = tab === activeTab();
  if ((tab.draft || (isActive && docEdited)) && !confirm(t("tabs.confirmClose"))) return;
  const index = openTabs.indexOf(tab);
  if (index === -1) return;
  if (tab.draft) deleteDraft(docKey(tab.mode, tab.id));
  else if (isActive && docEdited) forgetOpenDraft();
  openTabs.splice(index, 1);
  if (isActive) {
    showEmptyState();
    renderSidebar(currentSearchValue());
    renderLocalNotes(currentSearchValue());
    const next = openTabs[index] || openTabs[index - 1];
    if (next) await activateTab(next);
  }
  renderTabs();
}

/* For notes that no longer exist or can no longer be reached. */
function removeTabs(shouldRemove) {
  openTabs = openTabs.filter((tab) => !shouldRemove(tab));
  renderTabs();
}

function renderTabs() {
  const bar = document.getElementById("tab-bar");
  bar.hidden = openTabs.length === 0;
  const active = activeTab();
  const scrollLeft = bar.scrollLeft;
  bar.innerHTML = "";
  for (const tab of openTabs) {
    const isActive = tab === active;
    const unsaved = !!tab.draft;
    const typedTitle = isActive && docEdited ? document.getElementById("doc-title").value.trim() : "";
    const title = typedTitle || (unsaved && tab.draft.title) || tabStoredTitle(tab) || t("editor.titlePlaceholder");

    const el = document.createElement("div");
    el.className = "doc-tab" + (isActive ? " active" : "");
    el.title = title;
    el.addEventListener("mousedown", (e) => {
      if (e.button === 1) e.preventDefault(); // no autoscroll on middle click
    });
    el.addEventListener("auxclick", (e) => {
      if (e.button === 1) closeTab(tab);
    });

    const name = document.createElement("button");
    name.className = "doc-tab-name";
    name.textContent = (unsaved ? "● " : "") + title;
    name.onclick = () => activateTab(tab);
    if (isActive) name.setAttribute("aria-current", "true");

    const close = document.createElement("button");
    close.className = "doc-tab-close";
    close.textContent = "×";
    close.title = t("tabs.close");
    close.setAttribute("aria-label", t("tabs.close") + ": " + title);
    close.onclick = () => closeTab(tab);

    el.append(name, close);
    bar.appendChild(el);
    if (isActive) active.el = el;
  }
  bar.scrollLeft = scrollLeft;
  if (active) active.el.scrollIntoView({ block: "nearest", inline: "nearest" });
}
