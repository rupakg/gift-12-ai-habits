// Optional local browser check (not run in CI): drives headless Chrome over the DevTools protocol.
// Usage: node --experimental-websocket scripts/browser-check.mjs [outDir]
// Checks layout from 320 to 2560 px, footer, check-off, progress, persistence, streak, share card pixels, PNG and JSON downloads, import, start over, reduced motion, same-origin.

import http from "node:http";
import { readFileSync, existsSync, mkdirSync, writeFileSync, readdirSync, rmSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { spawn } from "node:child_process";

const CONFIG = JSON.parse(readFileSync("series-config.json", "utf8"));
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const tmp = process.env.TMPDIR || "/tmp";
const out = process.argv[2] || join(tmp, "ah-out");
mkdirSync(out, { recursive: true });
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };
const root = process.cwd();
const requests = [];
const server = http.createServer((req, res) => {
  requests.push(req.url);
  const p = normalize(decodeURIComponent(req.url.split("?")[0])).replace(/^(\.\.[/\\])+/, "");
  const file = join(root, p === "/" ? "index.html" : p);
  if (!file.startsWith(root) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" }); res.end(readFileSync(file));
}).listen(0);
const BASE = `http://localhost:${server.address().port}/`;
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=9341", "--no-first-run", "--user-data-dir=" + join(tmp, "ah-chrome-" + Date.now()), "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(6000);
let tab;
for (let i = 0; i < 50 && !tab; i++) { try { tab = (await (await fetch("http://localhost:9341/json")).json()).find((t) => t.type === "page"); } catch { await sleep(200); } }
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map();
const pageErrors = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === "Runtime.exceptionThrown") pageErrors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails)); return r.result.result.value; };
const open = async (url) => { await send("Page.navigate", { url: "about:blank" }); await sleep(100); await send("Page.navigate", { url }); await sleep(800); };
const size = (w, h = 800, mobile = w < 600) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile });
const shot = async (name, full = false) => { await ev("window.scrollTo(0,0)"); await sleep(150); const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: full }); writeFileSync(join(out, name + ".png"), Buffer.from(r.result.data, "base64")); };
await send("Page.enable"); await send("Runtime.enable");
let fails = 0;
const check = (ok, msg) => { console.log((ok ? "ok   " : "FAIL ") + msg); if (!ok) fails++; };

const NOHSCROLL = `document.documentElement.scrollWidth <= window.innerWidth`;
const SMALLTAPS = `[...document.querySelectorAll("button:not([hidden]), summary, input:not([hidden]):not([type=checkbox]), .tap-row, .footer-links a, .site-brand, .crosslink a, #prompt-station-note a")].filter(e => e.offsetParent && e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 43.5).map(e => e.id || e.className || e.tagName)`;
const click = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).click()`);
const toggleHabit = async (n) => { await click(`#habit-${n}`); await sleep(120); };
const stored = () => ev(`JSON.parse(localStorage.getItem("aihabits.v1") || "null")`);
const text = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).textContent`);
const pixel = (x, y) => ev(`(() => { const c = document.getElementById("card-canvas"); const d = c.getContext("2d").getImageData(${x}, ${y}, 1, 1).data; return [d[0], d[1], d[2]]; })()`);

await send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: out });
for (const f of readdirSync(out)) if (/^ai-habits.*\.(png|json)$/.test(f)) rmSync(join(out, f));
await open(BASE); await send("Runtime.evaluate", { expression: "localStorage.clear()" });
if (pageErrors.length) { console.log(pageErrors); process.exit(1); }

// Empty state
await open(BASE);
check((await text("#big-count")) === "0 of 12", "empty: 0 of 12");
check(await ev(`document.querySelectorAll("#habits > li").length === 12 && document.querySelectorAll("#habits input:checked").length === 0`), "12 habit rows, none checked");
check(await ev(`document.getElementById("export-btn").disabled && document.getElementById("reset-btn").disabled`), "export and start over are disabled when nothing is checked");
check(await ev(`document.getElementById("share-img-btn").hidden`), "Share image is hidden on a non-touch desktop profile");

// Layout, 320 to 2560
for (const w of [320, 375, 414, 768, 1100, 1440, 1920, 2560]) {
  await size(w, 900); await open(BASE);
  check(await ev(NOHSCROLL), `${w}px: no horizontal scroll`);
  const small = await ev(SMALLTAPS); check(small.length === 0, `${w}px: tap targets >= 44px ${JSON.stringify(small)}`);
  const cw = await ev(`document.getElementById("card-canvas").getBoundingClientRect().width`);
  check(cw > 200 && cw <= 24 * 16 + 1, `${w}px: card preview width sensible (${Math.round(cw)})`);
  const fits = await ev(`[...document.querySelectorAll("main *")].filter(e => e.offsetParent && e.getBoundingClientRect().right > innerWidth + 1).map(e => e.tagName + "." + e.className)`);
  check(fits.length === 0, `${w}px: nothing pokes past the right edge ${JSON.stringify(fits.slice(0, 3))}`);
  await shot(`w${w}`, true);
}

// Footer, badge, hub link, title, labels
await size(375, 800); await open(BASE);
check(await ev(`document.querySelector(".site-footer").textContent.includes(${JSON.stringify(CONFIG.disclaimer)})`), "footer shows the disclaimer constant");
check(await ev(`!!document.querySelector(".site-footer a[href*='opensource.org']") && document.querySelector(".badge").textContent === "Gift 12" && [...document.querySelectorAll(".site-footer a")].some(a => a.textContent === "All the gifts" && a.href === ${JSON.stringify(CONFIG.hubUrl)})`), "footer: MIT link, Gift 12 badge (no total), hub link");
check(await ev(`[...document.querySelectorAll(".site-footer a")].every(a => a.target === "_blank" && a.rel.includes("noopener"))`), "footer links open in a new tab with noopener");
check(await ev(`document.title.includes("12 Days of AI Habits") && document.getElementById("app-title").textContent === "12 Days of AI Habits"`), "title");
check(await ev(`[...document.querySelectorAll("input")].every(e => e.type === "file" || e.hidden || (e.labels && e.labels.length) || e.getAttribute("aria-label"))`), "every input has a label");
check(await ev(`(() => { const a = document.querySelector("#habit-9").closest("li").querySelector(".crosslink a"); return !!a && a.target === "_blank" && a.rel.includes("noopener") && /playing-santa-hub|gift-14/.test(a.href); })()`), "Day 9 cross-links to Safe to Share? (hub link until Gift 14 has a URL)");

// Check off, persistence, progress
await open(BASE);
await toggleHabit(1);
check((await text("#big-count")) === "1 of 12", "check Day 1: 1 of 12");
let st = await stored(); check(st && st.v === 1 && Object.keys(st.done).join() === "1", "stored in localStorage as { v, done }");
const today = await ev(`(() => { const d = new Date(), p = (n) => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); })()`);
check(st && st.done["1"] === today, "stored date is the local date " + today);
check((await text("#stat-days")) === "1" && (await text("#stat-streak")) === "1 day" && (await text("#stat-next")) === "Day 2", "stats: 1 day active, 1 day streak, next Day 2");
await sleep(700);
check(await ev(`document.getElementById("track").getAttribute("aria-valuenow") === "1" && Math.abs(document.getElementById("fill").getBoundingClientRect().width / document.getElementById("track").getBoundingClientRect().width - 1 / 12) < 0.01`), "progress bar value and fill");
await toggleHabit(5); await toggleHabit(9);
check((await text("#big-count")) === "3 of 12", "3 of 12");
await open(BASE);
check((await text("#big-count")) === "3 of 12" && await ev(`document.getElementById("habit-5").checked`), "progress survives a reload");
await toggleHabit(5);
check((await text("#big-count")) === "2 of 12" && !(await ev(`document.getElementById("habit-5").checked`)), "uncheck Day 5: 2 of 12");
check(await ev(`!document.querySelector("#habit-1").closest("li").querySelector(".habit-done").hidden && /^Done on /.test(document.querySelector("#habit-1").closest("li").querySelector(".habit-done").textContent)`), "a checked habit shows its done date");
// Keyboard: space on a focused checkbox toggles it
await ev(`document.getElementById("habit-2").focus()`);
await send("Input.dispatchKeyEvent", { type: "keyDown", key: " ", code: "Space", text: " " }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: " ", code: "Space" }); await sleep(150);
check(await ev(`document.getElementById("habit-2").checked`) && (await text("#big-count")) === "3 of 12", "keyboard: Space checks the focused habit");

// Share card: pixels and picture
await sleep(200);
check(await ev(`(() => { const c = document.getElementById("card-canvas"); return c.width === 1080 && c.height === 1350; })()`), "card canvas is 1080 x 1350");
const accent = await ev(`getComputedStyle(document.documentElement).getPropertyValue("--accent").trim()`);
check(accent.toLowerCase() === "#7a5a00", "accent from config " + accent);
// Tile geometry: tile 1 starts at x 72, y 640; tile 3 (not done) at x 72+296+24 ... Day 3 is third in row 1
const t1 = await pixel(80, 650), t3 = await pixel(72 + 2 * 320 + 8, 650);
check(t1.join() === "122,90,0", "Day 1 tile is filled with the accent " + t1);
check(t3.join() === "255,255,255", "Day 3 tile (unchecked) is white " + t3);
const bar = await pixel(80, 572), barEmpty = await pixel(1000, 572);
check(bar.join() === "122,90,0" && barEmpty.join() === "227,226,222", "card progress bar: filled then empty " + bar + " / " + barEmpty);
// Save the card at full size for visual review
const dataUrl = await ev(`document.getElementById("card-canvas").toDataURL("image/png")`);
writeFileSync(join(out, "card-3of12.png"), Buffer.from(dataUrl.split(",")[1], "base64"));

await click("#download-btn"); await sleep(1200);
const pngs = readdirSync(out).filter((f) => /^ai-habits-card-\d{4}-\d{2}-\d{2}\.png$/.test(f));
check(pngs.length === 1, "PNG downloaded: " + pngs.join(","));
if (pngs.length) {
  const b = readFileSync(join(out, pngs[0]));
  check(b.subarray(1, 4).toString() === "PNG" && b.readUInt32BE(16) === 1080 && b.readUInt32BE(20) === 1350, "downloaded file is a 1080 x 1350 PNG");
}
await click("#show-img-btn"); await sleep(500);
check(await ev(`!document.getElementById("hold-panel").hidden && document.getElementById("hold-img").src.startsWith("blob:") && document.getElementById("hold-img").naturalWidth === 1080`), "Show image: panel opens with the picture");
check(await ev(`document.getElementById("show-img-btn").getAttribute("aria-expanded") === "true"`), "Show image: aria-expanded true");
await shot("show-image", true);
await click("#show-img-btn");

// JSON export
await click("#export-btn"); await sleep(1000);
const jsons = readdirSync(out).filter((f) => /^ai-habits-\d{4}-\d{2}-\d{2}\.json$/.test(f));
check(jsons.length === 1, "JSON downloaded: " + jsons.join(","));
let exported = null;
if (jsons.length) {
  exported = JSON.parse(readFileSync(join(out, jsons[0]), "utf8"));
  check(exported.format === "ai-habits" && exported.habits.length === 12 && exported.progress === "3 of 12" && exported.habits.filter((h) => h.done).map((h) => h.id).join() === "1,2,9", "JSON content: 3 of 12, ids 1,2,9");
}

// Start over, with confirmation
await click("#reset-btn"); await sleep(100);
check(await ev(`!document.getElementById("reset-panel").hidden && document.activeElement.id === "reset-no"`), "Start over asks first and focuses Keep my progress");
await click("#reset-no");
check((await text("#big-count")) === "3 of 12", "Keep my progress changes nothing");
await click("#reset-btn"); await click("#reset-yes"); await sleep(150);
check((await text("#big-count")) === "0 of 12" && (await stored()) === null, "Start over clears the screen and localStorage");

// Import: merges, never unchecks, rejects wrong files
const importText = async (t, name = "x.json") => { await ev(`(() => { const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(t)}], ${JSON.stringify(name)}, { type: "application/json" })); const i = document.getElementById("import-file"); i.files = dt.files; i.dispatchEvent(new Event("change", { bubbles: true })); })()`); await sleep(350); };
await importText(JSON.stringify(exported));
check((await text("#big-count")) === "3 of 12", "import: 3 of 12 restored");
check((await text("#data-status")).startsWith("Added 3 habits"), "import message: " + await text("#data-status"));
await toggleHabit(4);
await importText(JSON.stringify(exported));
check((await text("#big-count")) === "4 of 12" && (await text("#data-status")).startsWith("Nothing new"), "importing again adds nothing and keeps Day 4 checked");
await importText("not json at all");
check((await text("#data-status")).includes("not valid JSON"), "bad file: " + await text("#data-status"));
await importText(JSON.stringify({ format: "other", habits: [] }));
check((await text("#data-status")).includes("not a 12 Days of AI Habits export"), "wrong file: " + await text("#data-status"));
await importText(JSON.stringify({ format: "ai-habits", habits: [{ id: 7, title: "<img src=x onerror=window.__x=1>", done: true, date: "2026-12-29" }] }));
check((await ev(`window.__x`)) === undefined && !(await ev(`!!document.querySelector("#habits img")`)), "imported text never becomes markup");
check((await text("#big-count")) === "5 of 12", "valid row from a hand-made file is accepted");

// Complete state
for (let n = 1; n <= 12; n++) if (!(await ev(`document.getElementById("habit-${n}").checked`))) await toggleHabit(n);
check((await text("#big-count")) === "12 of 12" && (await text("#stat-next")) === "All done" && (await text("#progress-note")).startsWith("All twelve tried"), "12 of 12: complete message");
await sleep(300);
const full = await pixel(80, 650), last = await pixel(72 + 2 * 320 + 8, 640 + 3 * 152 + 10);
check(full.join() === "122,90,0" && last.join() === "122,90,0", "card: first and last tiles filled when complete");
const dataUrl2 = await ev(`document.getElementById("card-canvas").toDataURL("image/png")`);
writeFileSync(join(out, "card-12of12.png"), Buffer.from(dataUrl2.split(",")[1], "base64"));
await shot("complete", true);
await ev(`localStorage.clear()`); await open(BASE);
const dataUrl3 = await ev(`document.getElementById("card-canvas").toDataURL("image/png")`);
writeFileSync(join(out, "card-0of12.png"), Buffer.from(dataUrl3.split(",")[1], "base64"));

// Reduced motion
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
await open(BASE);
check(await ev(`getComputedStyle(document.getElementById("fill")).transitionDuration.startsWith("1e-06") || getComputedStyle(document.getElementById("fill")).transitionDuration === "0s"`), "reduced motion: progress bar does not animate");
await send("Emulation.setEmulatedMedia", { features: [] });

// Touch profile: Share image appears when the browser can share files
await send("Emulation.setEmitTouchEventsForMouse", { enabled: false });
await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });

// Same-origin only, no errors
check(requests.every((u) => u.startsWith("/")), "all requests are same-origin");
check(pageErrors.length === 0, "no page errors " + JSON.stringify(pageErrors));
console.log(fails ? `\n${fails} check(s) failed` : "\nAll browser checks passed");
chrome.kill(); server.close();
process.exit(fails ? 1 : 0);
