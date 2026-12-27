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
await sleep(4000);
const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, sessionId)).result?.result?.value;
console.log("injected:", await evaluate(`(async () => {
  const response = await fetch(${JSON.stringify(fileUrl)});
  const blob = await response.blob();
  const file = new File([blob], "scan-page.pdf", { type: "application/pdf" });
  const input = document.querySelector("#doc-file");
  const transfer = new DataTransfer();
  transfer.items.add(file);
  input.files = transfer.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
  return true;
})()`));
for (let i = 0; i < 40; i += 1) {
  await sleep(2000);
  const status = await evaluate("document.querySelector('#doc-status')?.textContent || ''");
  if (i % 3 === 0) console.log("status:", status.slice(0, 160));
  if (/Loaded scan-page\.pdf/.test(status)) break;
}
console.log("--- result ---");
console.log(await evaluate(`JSON.stringify({
  meta: document.querySelector('#doc-meta')?.textContent,
  status: document.querySelector('#doc-status')?.textContent,
  ocrBadges: [...document.querySelectorAll('.page-ocr')].map((el) => el.textContent),
  facts: [...document.querySelectorAll('#facts-body tr')].slice(0, 6).map((row) => row.innerText.replace(/\\n/g, ' | ')),
})`));
console.log("--- console ---");
console.log(logs.slice(-6).join("\n"));
ws.close();
chrome.kill("SIGKILL");
process.exit(0);
