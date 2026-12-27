// Same as chat.mjs, and then look at the citation pills: count them, screenshot the answer,
// hover the first pill and screenshot the card. The key is read from a file, never printed.
// Usage: node pillshot.mjs <url> <keyFilePath> <message> [waitMs]
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";

const [url, keyPath, message, waitArg] = process.argv.slice(2);
const key = readFileSync(keyPath, "utf8").trim();
const waitMs = Number(waitArg || 70000);

const chrome = spawn("google-chrome", ["--headless=new", "--no-sandbox", "--disable-gpu",
  "--remote-debugging-port=0", "--user-data-dir=/tmp/cdp-chat-" + Date.now(), "about:blank"],
  { stdio: ["ignore", "ignore", "pipe"] });
const endpoint = await new Promise((resolve, reject) => {
  let buffer = "";
  const timer = setTimeout(() => reject(new Error("no devtools endpoint")), 15000);
  chrome.stderr.on("data", (chunk) => {
    buffer += chunk.toString();
    const match = buffer.match(/DevTools listening on (ws:\/\/\S+)/);
    if (match) { clearTimeout(timer); resolve(match[1]); }
  });
});
const ws = new WebSocket(endpoint);
await new Promise((resolve) => ws.addEventListener("open", resolve, { once: true }));
let nextId = 1;
const pending = new Map();
const consoleLines = [];
ws.addEventListener("message", (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
  if (msg.method === "Runtime.consoleAPICalled") {
    consoleLines.push(`[${msg.params.type}] ` + (msg.params.args || []).map((a) => a.value ?? a.description ?? "").join(" "));
  }
  if (msg.method === "Runtime.exceptionThrown") {
    consoleLines.push(`[exception] ${msg.params.exceptionDetails.text} ${msg.params.exceptionDetails.exception?.description || ""}`);
  }
});
const send = (method, params = {}, sessionId) => new Promise((resolve) => {
  const id = nextId++;
  pending.set(id, resolve);
  ws.send(JSON.stringify({ id, method, params, sessionId }));
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const target = await send("Target.createTarget", { url: "about:blank" });
const { result: { sessionId } } = await send("Target.attachToTarget", { targetId: target.result.targetId, flatten: true });
await send("Runtime.enable", {}, sessionId);
await send("Page.enable", {}, sessionId);
await send("Page.navigate", { url }, sessionId);
const evaluate = async (expression) => {
  const out = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, sessionId);
  return out.result?.result?.value;
};
const waitFor = async (expression, ms) => {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (await evaluate(expression)) return true;
    await sleep(500);
  }
  return false;
};


console.log("page ready:", await waitFor("!!document.querySelector('#ns-msgs') && !!document.querySelector('#doc-name') && document.querySelector('#doc-name').textContent !== 'No document yet'", 20000));
console.log("document:", await evaluate("document.querySelector('#doc-name').textContent"));
const probe = await evaluate(`import('/js/app.js').then((m) => {
  const p = m.App.page;
  if (!p || !p.doc) { window.__probe = 'ERR no doc'; return; }
  const text = p.doc.page(1).text || '';
  const line = text.split(String.fromCharCode(10)).find((one) => /total/i.test(one)) || '';
  const r = p.recordCitation({ document: 'A', page: 1, quote: line.trim() });
  window.__probe = JSON.stringify({ line: line.trim(), ok: r.ok, count: p.citations.length });
}).catch((e) => { window.__probe = 'ERR ' + e.message; })`);
await sleep(900);
console.log("probe:", await evaluate("window.__probe"));
await evaluate(`(() => {
  const msgs = document.querySelector('#ns-msgs');
  const asked = document.createElement('div');
  asked.className = 'ns-msg user';
  asked.textContent = 'What is the total?';
  msgs.append(asked);
  const bubble = document.createElement('div');
  bubble.className = 'ns-msg bot';
  bubble.textContent = 'The total is 1 728,00 EUR, and it is due on 15/02/2027.';
  msgs.append(bubble);
  return true;
})()`);
await sleep(1600);
const pills = await evaluate(`JSON.stringify([...document.querySelectorAll('.ns-cite-pills')].map((row) => ({ pills: row.querySelectorAll('.ns-cite-pill').length, text: row.innerText.replace(/\s+/g, ' | ') })))`);
console.log("--- pills ---");
console.log(pills);
const shot = async (name, clip) => {
  const out = await send("Page.captureScreenshot", { format: "png", ...(clip ? { clip: { ...clip, scale: 2 } } : {}) }, sessionId);
  if (!out.result?.data) { console.log("no screenshot for", name); return; }
  const { writeFileSync } = await import("node:fs");
  writeFileSync(`/downloads/${name}.png`, Buffer.from(out.result.data, "base64"));
  console.log("wrote", `/downloads/${name}.png`);
};
await evaluate("(() => { const pill = document.querySelector('.ns-cite-pill'); if (pill) pill.scrollIntoView({ block: 'center' }); return true; })()");
await sleep(400);
const box = await evaluate(`(() => {
  const row = document.querySelector('.ns-cite-pills');
  if (!row) return null;
  const bubble = row.closest('.ns-msg');
  const r = (bubble || row).getBoundingClientRect();
  return { x: Math.max(0, r.x + window.scrollX - 8), y: Math.max(0, r.y + window.scrollY - 8), width: Math.min(1000, r.width + 16), height: Math.min(600, r.height + 16) };
})()`);
if (box) {
  await shot("pills-answer");
  const at = await evaluate(`(() => {
    const pill = document.querySelector('.ns-cite-pill');
    if (!pill) return null;
    const r = pill.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  })()`);
  if (at) {
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 4, y: 4, button: "none", pointerType: "mouse" }, sessionId);
    await sleep(200);
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: at.x, y: at.y, button: "none", pointerType: "mouse" }, sessionId);
    await sleep(800);
    console.log("hovering:", await evaluate("!!document.querySelector('.ns-cite-pill:hover')"));
    console.log("diag:", await evaluate(`(() => { const pill = document.querySelector('.ns-cite-pill'); const r = pill.getBoundingClientRect(); const el = document.elementFromPoint(${at.x}, ${at.y}); return JSON.stringify({ at: { x: ${at.x}, y: ${at.y} }, rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, vw: innerWidth, vh: innerHeight, scrollY, hit: el && (el.className || el.tagName) }); })()`));
    console.log("--- hover card ---");
    console.log(await evaluate(`(() => { const c = document.querySelector('.ns-cite-card'); if (!c) return 'no card'; const r = c.getBoundingClientRect(); return JSON.stringify({ visible: r.width > 0 && r.height > 0, text: c.innerText.replace(/\s+/g, ' | ') }); })()`));
    const wide = await evaluate(`(() => {
      const pill = document.querySelector('.ns-cite-pill');
      const bubble = pill.closest('.ns-msg');
      const b = bubble.getBoundingClientRect();
      const c = document.querySelector('.ns-cite-card').getBoundingClientRect();
      const sx = window.scrollX, sy = window.scrollY;
      const x = Math.max(0, Math.min(b.x, c.x) + sx - 8);
      const y = Math.max(0, Math.min(b.y, c.y) + sy - 8);
      return { x, y, width: Math.min(1000, Math.max(b.right, c.right) - x + 8), height: Math.min(600, Math.max(b.bottom, c.bottom) - y + 8) };
    })()`);
    await shot("pills-hover");
  }
}
console.log("--- console ---");
console.log(consoleLines.slice(-6).join("\n"));
ws.close();
chrome.kill("SIGKILL");
process.exit(0);
