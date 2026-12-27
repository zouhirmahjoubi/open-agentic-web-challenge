// Drive the deployed page in headless Chrome: put a real key in AI model settings, send one
// message, and print the chat. The key is read from a file and never printed.
// Usage: node chat.mjs <url> <keyFilePath> <message> [waitMs]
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

console.log("key field:", await waitFor("!!document.querySelector('#ns-key')", 20000));
await evaluate(`(() => {
  const field = document.querySelector('#ns-key');
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(field, ${JSON.stringify(key)});
  field.dispatchEvent(new Event('input', { bubbles: true }));
  field.dispatchEvent(new Event('change', { bubbles: true }));
  return field.value.length > 10;
})()`);
await evaluate("document.querySelector('#ns-apply')?.click(), true");
await sleep(4000);
await waitFor("!!document.querySelector('#ns-msgs')", 20000);
console.log("status:", await evaluate("document.querySelector('#assistant-status')?.textContent"));
console.log("input ready:", await waitFor("!!document.querySelector('#ns-input')", 20000));
await evaluate(`(() => {
  const box = document.querySelector('#ns-input');
  const proto = box instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
  setter.call(box, ${JSON.stringify(message)});
  box.dispatchEvent(new Event('input', { bubbles: true }));
  box.focus();
  return true;
})()`);
await sleep(300);
await evaluate(`(() => {
  const box = document.querySelector('#ns-input');
  for (const type of ['keydown', 'keypress', 'keyup']) {
    box.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
  }
  return true;
})()`);
let last = "";
let stable = 0;
let consentClicked = 0;
const until = Date.now() + waitMs;
while (Date.now() < until) {
  await sleep(2500);
  const clicked = await evaluate(`(() => {
    const card = document.querySelector('.ns-consent-actions');
    if (!card) return 0;
    for (const button of card.querySelectorAll('button')) {
      if (/^(allow|always allow)$/i.test(button.textContent.trim())) { button.click(); return 1; }
    }
    return 0;
  })()`);
  if (clicked) consentClicked += 1;
  const text = await evaluate("document.querySelector('#ns-msgs')?.innerText || ''");
  if (text === last) { stable += 1; if (stable >= 3 && text.length > 0) break; } else { stable = 0; }
  last = text;
}
console.log("--- chat ---");
console.log(last);
console.log("consent cards allowed:", consentClicked);
console.log("--- console ---");
console.log(consoleLines.slice(-8).join("\n"));
ws.close();
chrome.kill("SIGKILL");
process.exit(0);
