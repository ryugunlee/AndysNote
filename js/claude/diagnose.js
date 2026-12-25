/* ─── CLAUDE: PARAGRAPH DIAGNOSIS ───────────────────────────────────────────
   Right-click a selected paragraph and Claude reads the whole document, then
   suggests how to improve that paragraph. Each suggestion is a card in the
   Claude panel; the document only changes when its Apply button is pressed. */

const CLAUDE_DIAGNOSE_MAX_CHARS = 700;
const CLAUDE_DIAGNOSE_PROMPT = `<selection>은 지금 열려 있는 문서의 한 부분이다. 문서 전체를 읽고 이 부분의 서술을 진단해라.
- [작가의 지침]이 있으면 그것을 가장 중요한 기준으로 삼는다.
- 문서 전체의 흐름, 시점과 시제, 문체의 일관성, 되풀이되는 표현, 묘사의 구체성, 문장의 리듬을 살핀다.
- 고치면 분명히 좋아지는 것만 중요한 순서로 최대 5개 제안한다. 고칠 것이 없으면 제안하지 않는다.
- 사건, 설정, 인물의 생각은 바꾸지 않고 작가의 문체를 지킨다.
- 여러 제안이 같은 문장을 고치지 않게 한다. 한 문장의 문제는 제안 하나로 묶는다.

아래 형식으로만 출력한다. 다른 말은 붙이지 않는다. 제안이 없으면 <review>만 쓴다.
<review>이 부분의 좋은 점과 아쉬운 점을 한두 문장으로 쓴다.</review>
<item>
<why>왜 고치는지 한두 문장으로 쓴다. 지침에 따른 것이면 어떤 지침인지 밝힌다.</why>
<before>고칠 글을 <selection>에서 글자 하나 바꾸지 않고 그대로 옮긴다. 문장 단위로 옮긴다.</before>
<after>그 자리에 바꿔 넣을 글만 쓴다. 지우자는 제안이면 비워 둔다.</after>
</item>`;

/* Extra items for the editor's right-click menu (js/contextmenu.js). Empty
   unless the assistant is on, which leaves the browser's own menu alone. */
function claudeSelectionMenuItems(selection) {
  if (!isClaudeDevice() || !getSetting("claude.enabled")) return [];
  return [{ label: t("claude.diagnose"), onClick: () => claudeDiagnose(selection) }];
}

function claudeDiagnose(selection) {
  document.getElementById("claude-panel").classList.remove("hidden");
  claudeCheckConnection();
  if (claudeAbort) {
    claudeAddMessage("notice", t("claude.error.busy"));
    return;
  }
  const text = selection.text.trim();
  const length = [...text].length;
  if (length > CLAUDE_DIAGNOSE_MAX_CHARS) {
    claudeAddMessage(
      "notice",
      t("claude.diagnoseTooLong").replace("{max}", CLAUDE_DIAGNOSE_MAX_CHARS).replace("{length}", length),
    );
    return;
  }
  const area = {
    docKey: claudeDocKey(),
    start: selection.start + selection.text.indexOf(text),
    text,
    document: editorGetViewText(),
  };
  claudeRun(
    t("claude.diagnose") + ":\n" + text,
    CLAUDE_DIAGNOSE_PROMPT + "\n\n<selection>\n" + text + "\n</selection>",
    (answer, box) => claudeShowDiagnosis(area, answer, box),
    (body) => (body.textContent = t("claude.diagnosing")), // the raw tags are not for reading
  );
}

/* { review, items: [{ why, before, after }] }, or null if the answer isn't in
   the requested format. */
function claudeParseDiagnosis(answer) {
  const tag = (text, name) => {
    const match = text.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
    return match ? match[1].trim() : null;
  };
  const review = tag(answer, "review");
  const items = [...answer.matchAll(/<item>([\s\S]*?)<\/item>/g)]
    .map(([, item]) => ({ why: tag(item, "why"), before: tag(item, "before"), after: tag(item, "after") }))
    .filter((item) => item.before && item.after !== null && item.before !== item.after);
  return review === null && !items.length ? null : { review, items };
}

function claudeShowDiagnosis(area, answer, box) {
  const diagnosis = claudeParseDiagnosis(answer);
  if (!diagnosis) {
    claudeRenderAnswer(box.firstChild, answer);
    return;
  }
  const { review, items } = diagnosis;
  box.firstChild.textContent = [review, items.length ? "" : t("claude.diagnoseNothing")].filter(Boolean).join("\n\n");
  for (const item of items) {
    const card = document.createElement("div");
    card.className = "claude-diagnosis";
    for (const [name, text] of [
      ["why", item.why],
      ["before", item.before],
      ["after", item.after || t("claude.diagnoseDelete")],
    ]) {
      const part = document.createElement("div");
      part.className = "claude-diagnosis-" + name;
      part.textContent = text;
      card.appendChild(part);
    }
    box.appendChild(card);
    if (claudeOnlyIndexOf(area.text, item.before) !== -1) {
      claudeAddAction(card, t("claude.apply"), () => claudeApplyDiagnosis(area, item));
    } else {
      const note = document.createElement("div");
      note.className = "claude-diagnosis-why";
      note.textContent = t("claude.diagnoseNotFound");
      card.appendChild(note);
    }
  }
  // Several cards can be taller than the panel: start at the top, after
  // claudeRun has scrolled to the end.
  requestAnimationFrame(() => box.scrollIntoView({ block: "start" }));
}

/* Replaces one suggestion's text. area follows the paragraph as suggestions
   are applied and as text before it changes. Returns success. */
function claudeApplyDiagnosis(area, item) {
  const text = editorGetViewText();
  const start = text.startsWith(area.text, area.start) ? area.start : claudeOnlyIndexOf(text, area.text);
  // When the writer has edited the paragraph too, the sentence is looked up in
  // the whole document, but only if it never had a twin elsewhere.
  const inArea = start !== -1;
  const searched = inArea ? area.text : text;
  const known = inArea || claudeOnlyIndexOf(area.document, item.before) !== -1;
  const found = area.docKey === claudeDocKey() && known ? claudeOnlyIndexOf(searched, item.before) : -1;
  const { from, to } = claudeDiagnosisRange(searched, found, item);
  const offset = inArea ? start : 0;
  if (found === -1 || !editorReplaceRange(offset + from, offset + to, searched.slice(from, to), item.after)) {
    claudeAddMessage("notice", t("claude.applyRefused"));
    return false;
  }
  suggestCancel(); // an applied edit is not typing (js/claude/suggest.js)
  if (inArea) {
    area.start = start;
    area.text = searched.slice(0, from) + item.after + searched.slice(to);
  }
  return true;
}

/* The range to replace. Deleting a sentence takes one space next to it along. */
function claudeDiagnosisRange(text, from, item) {
  const to = from + item.before.length;
  if (item.after) return { from, to };
  if (text[to] === " " && (from === 0 || /\s/.test(text[from - 1]))) return { from, to: to + 1 };
  if (text[from - 1] === " " && (to === text.length || text[to] === "\n")) return { from: from - 1, to };
  return { from, to };
}

/* Where part is in text, or -1 if it is missing or appears more than once. */
function claudeOnlyIndexOf(text, part) {
  const index = text.indexOf(part);
  return index !== -1 && text.indexOf(part, index + 1) === -1 ? index : -1;
}
