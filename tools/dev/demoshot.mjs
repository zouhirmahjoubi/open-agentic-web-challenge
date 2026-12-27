// Load a scanned PDF into the page the way a visitor would, and print what the page says
// afterwards: the OCR badge, the status line and the facts it found.
import { spawn } from "node:child_process";

const url = process.argv[2];
const fileUrl = process.argv[3];
const chrome = spawn("google-chrome", ["--headless=new", "--no-sandbox", "--disable-gpu",
  "--remote-debugging-port=0", "--user-data-dir=/tmp/cdp-ocr-" + Date.now(), "about:blank"],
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
const logs = [];
ws.addEventListener("message", (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
  if (msg.method === "Runtime.consoleAPICalled") logs.push("[" + msg.params.type + "] " + (msg.params.args || []).map((a) => a.value ?? a.description ?? "").join(" "));
  if (msg.method === "Runtime.exceptionThrown") logs.push("[exception] " + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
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
await sleep(5000);
const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, sessionId)).result?.result?.value;
const sleep2 = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (name) => {
  const out = await send("Page.captureScreenshot", { format: "png" }, sessionId);
  const { writeFileSync } = await import("node:fs");
  writeFileSync(`/downloads/${name}.png`, Buffer.from(out.result.data, "base64"));
  console.log("wrote", `/downloads/${name}.png`);
};
// 1. Second document and comparison, using only what the page offers a visitor.
console.log("compare:", await evaluate(`(async () => {
  const click = (text) => {
    const button = [...document.querySelectorAll('button')].find((one) => one.textContent.trim() === text);
    if (button) { button.click(); return true; }
    return false;
  };
  const added = click('Add a second document');
  await new Promise((r) => setTimeout(r, 800));
  const used = click('Use the contract sample');
  await new Promise((r) => setTimeout(r, 1200));
  const section = document.querySelector('#compare');
  return JSON.stringify({ added, used, compareHidden: section ? section.hidden : null, compareText: section ? section.innerText.slice(0, 300) : null });
})()`));
await evaluate("(() => { const s = document.querySelector('#compare'); if (s) s.scrollIntoView({ block: 'center' }); return true; })()");
await sleep2(600);
await shot("demo-compare");
// 2. The French page, read on the live site.
console.log("french:", await evaluate(`(async () => {
  const response = await fetch(${JSON.stringify(fileUrl)});
  const blob = await response.blob();
  const file = new File([blob], "french-invoice.pdf", { type: "application/pdf" });
  const input = document.querySelector("#doc-file");
  const transfer = new DataTransfer();
  transfer.items.add(file);
  input.files = transfer.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
  return true;
})()`));
for (let i = 0; i < 30; i += 1) {
  await sleep2(2000);
  const status = await evaluate("document.querySelector('#doc-status')?.textContent || ''");
  if (/Loaded french-invoice\.pdf/.test(status)) { console.log("status:", status); break; }
}
await evaluate("(() => { const s = document.querySelector('#doc-status'); if (s) s.scrollIntoView({ block: 'center' }); return true; })()");
await sleep2(600);
await shot("demo-french");
console.log("final:", await evaluate("document.querySelector('#doc-status')?.textContent"));
ws.close();
chrome.kill("SIGKILL");
process.exit(0);
