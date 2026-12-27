// Open a page in headless Chrome over CDP, collect console messages, exceptions and the
// page's own status text, and print them. Node 22's built-in WebSocket is enough.
// Usage: node cdp.mjs <url> [waitMs] [evalExpression]
import { spawn } from "node:child_process";

const url = process.argv[2];
const waitMs = Number(process.argv[3] || 6000);
const expression = process.argv[4] || "document.body.innerText.slice(0,1500)";

const chrome = spawn("google-chrome", [
  "--headless=new", "--no-sandbox", "--disable-gpu", "--remote-debugging-port=0",
  "--user-data-dir=/tmp/cdp-profile-" + Date.now(), "about:blank",
], { stdio: ["ignore", "ignore", "pipe"] });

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
const events = [];
ws.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    pending.get(message.id)(message);
    pending.delete(message.id);
    return;
  }
  events.push(message);
});
function send(method, params = {}, sessionId) {
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
}

const target = await send("Target.createTarget", { url: "about:blank" });
const attached = await send("Target.attachToTarget", { targetId: target.result.targetId, flatten: true });
const session = attached.result.sessionId;
await send("Runtime.enable", {}, session);
await send("Log.enable", {}, session);
await send("Page.enable", {}, session);
await send("Page.navigate", { url }, session);
await new Promise((resolve) => setTimeout(resolve, waitMs));

for (const event of events) {
  if (event.method === "Runtime.consoleAPICalled") {
    const text = (event.params.args || []).map((arg) => arg.value ?? arg.description ?? arg.type).join(" ");
    console.log(`[console.${event.params.type}] ${text}`);
  }
  if (event.method === "Runtime.exceptionThrown") {
    const details = event.params.exceptionDetails;
    console.log(`[exception] ${details.text} ${details.exception?.description || ""}`);
  }
  if (event.method === "Log.entryAdded") {
    const entry = event.params.entry;
    console.log(`[log.${entry.level}] ${entry.text} ${entry.url || ""}`);
  }
}
const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: false }, session);
console.log("--- evaluate ---");
console.log(JSON.stringify(result.result?.result?.value ?? result.result, null, 1).slice(0, 4000));
ws.close();
chrome.kill("SIGKILL");
process.exit(0);
