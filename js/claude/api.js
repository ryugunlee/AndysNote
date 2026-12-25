/* ─── CLAUDE BRIDGE API ─────────────────────────────────────────────────────
   Talks to the local bridge program (tools/claude-bridge/bridge.py) and
   nothing else — no DOM, no editor access. Errors are thrown with a short
   code in `message` ("offline" | "token" | "busy" | ...) that the panel
   turns into text. */

async function claudeBridgeFetch(path, options = {}) {
  let res;
  try {
    res = await fetch(CLAUDE_BRIDGE_URL + path, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        "X-Bridge-Token": getSetting("claude.token"),
      },
    });
  } catch (e) {
    if (e.name === "AbortError") throw e;
    throw new Error("offline");
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "offline");
  }
  return res;
}

/* Sends one prompt. folder is the key claudeSyncNotes returned. onText(fullTextSoFar) fires as the answer streams in.
   Resolves to { text, sessionId }. Aborting the signal drops the connection,
   which makes the bridge stop Claude. */
async function claudeSend(prompt, sessionId, folder, signal, onText) {
  const body = {
    prompt,
    sessionId,
    folder,
    model: getSetting("claude.model"),
    effort: getSetting("claude.effort"),
  };
  return claudeStream("/chat", body, signal, onText);
}

/* Asks for the sentence after the caret; js/claude/suggest.js builds the
   request. Resolves to the raw answer. */
async function claudeSuggest(request, signal, onText) {
  return (await claudeStream("/suggest", request, signal, onText)).text;
}

/* Posts body and reads the streamed answer. Resolves to the final event. */
async function claudeStream(path, body, signal, onText) {
  const res = await claudeBridgeFetch(path, { method: "POST", body: JSON.stringify(body), signal });
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) throw new Error("offline"); // ended without a final event
    buffer += value;
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      if (!line) continue; // heartbeat
      const event = JSON.parse(line);
      if (event.type === "done") return event;
      if (event.type === "error") throw new Error(event.message);
      text = event.type === "reset" ? "" : text + event.text;
      onText(text);
    }
  }
}
