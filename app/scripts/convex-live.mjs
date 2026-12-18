import { spawn } from "node:child_process";
const CHROME = process.env.HOME + "/Library/Caches/ms-playwright/chromium-1259/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";
const chrome = spawn(CHROME, [
  "--headless=new", "--enable-unsafe-webgpu", "--remote-debugging-port=9333",
  "--window-size=1400,1000", "--no-first-run", "about:blank",
], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 2500));
const list = await (await fetch("http://127.0.0.1:9333/json")).json();
const ws = new WebSocket(list[0].webSocketDebuggerUrl);
let id = 0; const pending = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
await new Promise((r) => ws.onopen = r);
await send("Page.enable");
await send("Page.navigate", { url: "http://localhost:3100/?demo=1" });
await new Promise((r) => setTimeout(r, 12000)); // real seconds — let Convex connect
const evalJs = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true })).result?.result?.value;
const code = await evalJs(`localStorage.getItem("syndinerd.code")`);
const pid = await evalJs(`localStorage.getItem("syndinerd.playerId")`);
const stats = await evalJs(`document.querySelector(".stats")?.innerText?.replace(/\\n/g, " | ")`);
console.log("code:", code, "playerId:", pid);
console.log("navbar:", stats);
chrome.kill(); process.exit(0);
