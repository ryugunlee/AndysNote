/* ─── GHOST TEXT ────────────────────────────────────────────────────────────
   Draws gray text right after the caret without making it part of the
   document. Only looks: what the text means and when it is accepted is
   js/claude/suggest.js's job.

   - rich mode  : a CSS ::after on the focused line (index.html). Generated
     content is never in textContent, so richHandleInput can't save it.
   - plain mode : a <textarea> can't hold styled text, so #doc-ghost shows the
     same text plus the ghost on top while the textarea's own text is
     transparent. The caret stays the textarea's. */

let _ghostLineEl = null;
let _ghostSpanEl = null;

/* The caret must be at the end of a line. Calling again replaces the text. */
function editorShowGhost(text) {
  if (richMode) {
    const line = _lineEls[_focusedLine];
    if (line !== _ghostLineEl) editorClearGhost();
    if (!line) return;
    _ghostLineEl = line;
    line.dataset.ghost = text;
    return;
  }
  if (!_ghostSpanEl) {
    const mirror = document.getElementById("doc-ghost");
    const caret = _plainEl.selectionStart;
    _ghostSpanEl = document.createElement("span");
    mirror.replaceChildren(_plainEl.value.slice(0, caret), _ghostSpanEl, _plainEl.value.slice(caret));
    mirror.hidden = false;
    // offsetTop is rounded, which would shift the text by a fraction of a pixel.
    const top = mirror.offsetParent.getBoundingClientRect().top;
    mirror.style.top = _plainEl.getBoundingClientRect().top - top + "px";
    _plainEl.classList.add("ghost-shown");
  }
  _ghostSpanEl.textContent = text;
}

function editorClearGhost() {
  if (_ghostLineEl) {
    delete _ghostLineEl.dataset.ghost;
    _ghostLineEl = null;
  }
  if (_ghostSpanEl) {
    const mirror = document.getElementById("doc-ghost");
    mirror.hidden = true;
    mirror.replaceChildren();
    _plainEl.classList.remove("ghost-shown");
    _ghostSpanEl = null;
  }
}
