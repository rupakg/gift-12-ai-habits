// 12 Days of AI Habits UI. Logic is in habits.js, the share card in card.js. All state is in localStorage on this device.
import config from "./series-config.js";
import { getGift, renderHeader, renderFooter, applyGiftTheme } from "./shell.js";
import { initShare } from "./share.js";
import { prefersReducedMotion } from "./tokens/graphics.js";
import { HABITS, TOTAL, STORAGE_KEY, isDone, toggle, summary, loadState, saveState, clearState, emptyState, exportJson, exportFileName, parseImport, mergeStates, localDate } from "./habits.js";
import { drawCard, cardAltText } from "./card.js";

const gift = getGift(document.documentElement.dataset.gift);
if (!gift) throw new Error("Set <html data-gift> to a gift number from series-config.json");
applyGiftTheme(gift);
renderHeader(document.getElementById("site-header"));
renderFooter(document.getElementById("site-footer"), gift);
initShare({
  button: document.getElementById("share-btn"),
  status: document.getElementById("share-status"),
  fallbackInput: document.getElementById("share-fallback"),
  title: `${gift.name} | ${config.seriesName}`,
});

const $ = (id) => document.getElementById(id);
const say = (id, msg) => { $(id).textContent = msg; };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const store = (() => { try { return window.localStorage; } catch { return null; } })();
const noStorage = { getItem() { throw new Error("no storage"); }, setItem() { throw new Error("no storage"); }, removeItem() { throw new Error("no storage"); } };
const db = store || noStorage;
let state = loadState(db);
let storageOk = !!store;

function persist() {
  const ok = saveState(db, state);
  if (!ok && storageOk) { storageOk = false; }
  if (!ok) say("data-status", "This browser blocked saving, so your checks will be lost when you close the page. Use Export JSON to keep a copy.");
}

// ---- Habit list (built once; classes and text update in place so keyboard focus is never lost) ----
const safeGift = getGift(14);
const safeUrl = (safeGift && safeGift.appUrl) || config.hubUrl || "";
const fmtDate = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: "short", day: "numeric" }); };

const promptGift = getGift(6);
const promptNote = $("prompt-station-note");
if (promptGift && promptGift.appUrl) {
  promptNote.append("Want to try the example prompts? Shape them into a clear, structured prompt with the ");
  const a = document.createElement("a");
  a.href = promptGift.appUrl; a.target = "_blank"; a.rel = "noopener"; a.textContent = promptGift.name;
  promptNote.append(a, " (Gift 6), then paste the result into your AI tool.");
}

const list = $("habits");
for (const h of HABITS) {
  const li = document.createElement("li");
  li.className = "habit card";
  li.dataset.id = String(h.id);
  const idc = `habit-${h.id}`;
  li.innerHTML = `
    <label class="tap-row habit-head" for="${idc}">
      <input type="checkbox" id="${idc}" aria-describedby="${idc}-detail">
      <span class="habit-text"><span class="day">Day ${h.id}</span><span class="habit-title"></span></span>
    </label>
    <div class="habit-body" id="${idc}-detail">
      <p class="habit-detail"></p>
      <p class="try"><span class="try-label">Try it</span><span class="try-text"></span></p>
      <p class="habit-done" hidden></p>
    </div>`;
  li.querySelector(".habit-title").textContent = h.title;
  li.querySelector(".habit-detail").textContent = h.detail;
  li.querySelector(".try-text").textContent = h.try;
  if (h.id === 9 && safeUrl) {
    const p = document.createElement("p");
    p.className = "crosslink";
    const a = document.createElement("a");
    a.href = safeUrl; a.target = "_blank"; a.rel = "noopener";
    a.textContent = safeGift && safeGift.appUrl ? "Open Safe to Share? (Gift 14)" : "Safe to Share? (Gift 14), find it at the hub";
    p.append(a);
    li.querySelector(".habit-body").append(p);
  }
  li.querySelector("input").addEventListener("change", (e) => onToggle(h.id, e.target, li));
  list.append(li);
}

function onToggle(id, box, li) {
  const wasDone = isDone(state, id);
  state = toggle(state, id, new Date());
  persist();
  render();
  if (!wasDone && !prefersReducedMotion() && li.animate) {
    li.animate([{ transform: "scale(1)" }, { transform: "scale(1.02)" }, { transform: "scale(1)" }], { duration: 320, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)" });
  }
}

// ---- Render ----
const fill = $("fill");
function render() {
  const s = summary(state, localDate());
  for (const li of list.children) {
    const id = Number(li.dataset.id), done = isDone(state, id);
    li.classList.toggle("is-done", done);
    const box = li.querySelector("input");
    if (box.checked !== done) box.checked = done;
    const note = li.querySelector(".habit-done");
    note.hidden = !done;
    if (done) note.textContent = `Done on ${fmtDate(state.done[id])}`;
  }
  $("big-count").textContent = `${s.done} of ${TOTAL}`;
  fill.style.transform = `scaleX(${s.done / TOTAL})`;
  const track = $("track");
  track.setAttribute("aria-valuenow", String(s.done));
  track.setAttribute("aria-valuetext", `${s.done} of ${TOTAL} habits done`);
  $("stat-days").textContent = String(s.daysActive);
  $("stat-streak").textContent = plural(s.streak, "day", "days");
  $("stat-next").textContent = s.next ? `Day ${s.next.id}` : "All done";
  $("progress-note").textContent = s.complete
    ? "All twelve tried. Keep the ones that fit your work and drop the rest."
    : s.done === 0 ? "Pick any habit below to begin. Day 1 is a good start."
    : `${plural(s.left, "habit", "habits")} to go. Next up is Day ${s.next.id}: ${s.next.short}.`;
  $("export-btn").disabled = s.done === 0;
  $("reset-btn").disabled = s.done === 0;
  scheduleCard();
}

// ---- Share card ----
const canvas = $("card-canvas");
const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#7A5A00";
let host = "";
try { if (gift.appUrl) host = new URL(gift.appUrl).host; } catch { host = ""; }
let blobVersion = 0, cached = null, pending = false;
function drawNow() {
  pending = false;
  drawCard(canvas, state, { accent, host });
  canvas.setAttribute("aria-label", cardAltText(state));
  blobVersion++; cached = null;
  if (!$("hold-panel").hidden) refreshHold();
}
function scheduleCard() { if (pending) return; pending = true; requestAnimationFrame(drawNow); }

function getBlob() {
  if (pending) drawNow();
  if (cached && cached.version === blobVersion) return cached.promise;
  const promise = new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/png"));
  cached = { version: blobVersion, promise };
  return promise;
}
const cardName = () => `ai-habits-card-${localDate()}.png`;

$("download-btn").addEventListener("click", async () => {
  const blob = await getBlob();
  if (!blob) { say("card-status", "Your browser could not make the picture. Try the Show image button."); return; }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: cardName() });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
  say("card-status", `Saved ${cardName()} to your downloads. On an iPhone it goes to the Files app; use Share image or Show image to put it in Photos.`);
});

// Share sheet with the picture: only where the browser can share files, and only on touch devices (on a computer the download is simpler).
const probe = typeof File === "function" ? new File([new Blob(["x"])], "card.png", { type: "image/png" }) : null;
const canShareFiles = !!(probe && navigator.canShare && navigator.canShare({ files: [probe] })) && matchMedia("(pointer: coarse)").matches;
$("share-img-btn").hidden = !canShareFiles;
$("share-img-btn").addEventListener("click", async () => {
  const blob = await getBlob();
  if (!blob) { say("card-status", "Your browser could not make the picture. Try the Show image button."); return; }
  const file = new File([blob], cardName(), { type: "image/png" });
  try {
    await navigator.share({ files: [file], title: "My 12 Days of AI Habits progress" });
    say("card-status", "Shared. In the share sheet, choose Save Image to keep it in Photos.");
  } catch (err) {
    if (err && err.name === "AbortError") return;
    say("card-status", "The share sheet did not open. Use the Show image button, or Download PNG.");
    showHold(true);
  }
});

let holdUrl = "";
async function refreshHold() {
  const blob = await getBlob();
  if (!blob) return;
  if (holdUrl) URL.revokeObjectURL(holdUrl);
  holdUrl = URL.createObjectURL(blob);
  $("hold-img").src = holdUrl;
}
async function showHold(open) {
  const panel = $("hold-panel"), btn = $("show-img-btn");
  panel.hidden = !open; btn.setAttribute("aria-expanded", String(open));
  btn.textContent = open ? "Hide the image" : "Show image";
  if (open) { await refreshHold(); panel.focus({ preventScroll: true }); panel.scrollIntoView({ block: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" }); }
}
$("show-img-btn").addEventListener("click", () => showHold($("hold-panel").hidden));

// ---- Export, import, start over ----
$("export-btn").addEventListener("click", () => {
  const name = exportFileName();
  const url = URL.createObjectURL(new Blob([exportJson(state)], { type: "application/json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  say("data-status", `Saved ${name} (check your Downloads folder).`);
});

const MAX_IMPORT_BYTES = 200_000;
$("import-btn").addEventListener("click", () => $("import-file").click());
$("import-file").addEventListener("change", async () => {
  const input = $("import-file");
  const file = input.files && input.files[0];
  input.value = "";
  if (!file) return;
  if (file.size > MAX_IMPORT_BYTES) { say("data-status", "That file is too large to be a habits export."); return; }
  let text;
  try { text = await file.text(); } catch { say("data-status", "That file could not be read."); return; }
  const r = parseImport(text);
  if (!r.ok) {
    say("data-status", r.reason === "not-json" ? "That file is not valid JSON." : r.reason === "too-large" ? "That file is too large to be a habits export." : "That file is not a 12 Days of AI Habits export.");
    return;
  }
  const m = mergeStates(state, r.state);
  state = m.state;
  persist(); render();
  say("data-status", m.added > 0 ? `Added ${plural(m.added, "habit", "habits")} from the file. Habits you had already checked stay checked.` : "Nothing new to add. Everything in that file is already checked here.");
});

function setReset(open) {
  $("reset-panel").hidden = !open;
  $("reset-btn").setAttribute("aria-expanded", String(open));
  if (open) $("reset-no").focus(); else $("reset-btn").focus();
}
$("reset-btn").addEventListener("click", () => setReset($("reset-panel").hidden));
$("reset-no").addEventListener("click", () => setReset(false));
$("reset-yes").addEventListener("click", () => {
  state = emptyState();
  clearState(db);
  $("reset-panel").hidden = true; $("reset-btn").setAttribute("aria-expanded", "false");
  render();
  say("data-status", "Your progress was cleared on this device.");
  $("habit-1").focus();
});

// Another tab changed the saved progress: follow it.
window.addEventListener("storage", (e) => {
  if (e.key === STORAGE_KEY || e.key === null) { state = loadState(db); render(); }
});

render();
