// 12 Days of AI Habits: data and logic. Pure and DOM-free so node tests can run it. State never leaves the device.
export const STORAGE_KEY = "aihabits.v1";
export const FORMAT = "ai-habits";
export const VERSION = 1;

// Twelve low-risk habits. `short` is the label on the share card (kept under 16 characters). `try` is a generic example prompt.
export const HABITS = [
  { id: 1, short: "Name the goal", title: "Say what you want and who it is for",
    detail: "Start with the outcome, the audience and the length before you ask for anything.",
    try: "Write a friendly two-paragraph reminder for my neighbors about the shared recycling schedule." },
  { id: 2, short: "Add context", title: "Give it the background it cannot guess",
    detail: "Two or three sentences of context beat a long list of rules. Use public or made-up details only.",
    try: "I am planning a small birthday dinner for six people, one vegetarian. Suggest a simple three-course menu." },
  { id: 3, short: "Ask for options", title: "Ask for three versions, not one answer",
    detail: "Options make it easier to see what you actually prefer, and to combine the best parts.",
    try: "Give me three different openings for a short thank-you email to a colleague who covered for me." },
  { id: 4, short: "Set the format", title: "Tell it the shape of the answer",
    detail: "Ask for a table, a checklist, five bullets or 100 words, whatever you can use right away.",
    try: "Compare two ways to learn guitar in a table with cost, time per week and who each suits." },
  { id: 5, short: "Let it ask you", title: "Invite questions before it answers",
    detail: "For anything open ended, ask it to question you first. The answer improves when the gaps are filled.",
    try: "Before you suggest a weekly meal plan, ask me up to five questions about my week." },
  { id: 6, short: "Refine in steps", title: "Improve the answer with one small follow-up",
    detail: "Skip starting over. Ask for shorter, plainer, warmer or more specific, one change at a time.",
    try: "Make that reply half as long and a little less formal." },
  { id: 7, short: "Use it to review", title: "Ask it to review your draft, not write it",
    detail: "Paste a short non-sensitive draft and ask what is unclear, missing or repeated. You stay the author.",
    try: "Here is my short announcement. What is unclear, and what question would a reader still have?" },
  { id: 8, short: "Check the facts", title: "Verify names, numbers and dates",
    detail: "AI can sound sure and be wrong. Check anything you will rely on against a source you trust.",
    try: "List the specific claims in your answer that I should verify, and what kind of source would confirm each." },
  { id: 9, short: "Share with care", title: "Check what you paste before you paste it",
    detail: "Before you share text with any AI tool, remove names, numbers and anything private, and check your organization's policy.",
    try: "Rewrite this paragraph with the names, places and figures replaced by placeholders." },
  { id: 10, short: "Save good prompts", title: "Keep a prompt that worked",
    detail: "When a prompt gives a result you like, copy it into a notes file with a one-line label.",
    try: "Save today's best prompt with a label such as Weekly update, friendly, 100 words." },
  { id: 11, short: "Learn it simply", title: "Ask for a plain explanation and a quick quiz",
    detail: "Use it as a patient tutor. Ask for an explanation at your level, then three questions to test yourself.",
    try: "Explain how compound interest works as if I am new to it, then quiz me with three questions." },
  { id: 12, short: "You decide", title: "Finish it yourself and note what helped",
    detail: "Read the result, edit it into your own words and take responsibility for it. Jot down what saved time.",
    try: "Summarize my edits so far as a two-line note on what worked and what to do differently next time." },
];

export const TOTAL = HABITS.length;

export function emptyState() { return { done: {} }; }

// Local calendar date as YYYY-MM-DD (the person's own day, not UTC).
export function localDate(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
export function isValidDate(s) {
  const m = DATE_RE.exec(String(s));
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d && y >= 2000 && y <= 2100;
}

// Whole-day arithmetic on YYYY-MM-DD strings in UTC, so DST never shifts a day.
export function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

// Keep only known habit ids with valid dates. Returns a fresh, normalized state.
export function cleanState(raw) {
  const done = {};
  const src = raw && typeof raw === "object" && raw.done && typeof raw.done === "object" ? raw.done : {};
  for (const h of HABITS) {
    const v = src[h.id];
    if (typeof v === "string" && isValidDate(v)) done[h.id] = v;
  }
  return { done };
}

export function isDone(state, id) { return Object.prototype.hasOwnProperty.call(state.done, id); }

// Check or uncheck a habit. Checking stamps the person's local date.
export function toggle(state, id, now = new Date()) {
  if (!HABITS.some((h) => h.id === id)) return state;
  const done = { ...state.done };
  if (isDone(state, id)) delete done[id]; else done[id] = localDate(now);
  return { done };
}

export function progress(state) {
  const done = HABITS.filter((h) => isDone(state, h.id)).length;
  return { done, total: TOTAL, left: TOTAL - done, percent: Math.round((done / TOTAL) * 100), complete: done === TOTAL };
}

// Distinct local days on which at least one habit was checked, oldest first.
export function activeDays(state) {
  return [...new Set(Object.values(state.done))].sort();
}

// Current streak: consecutive days with a check, counting back from today. If today has none yet,
// a streak that reached yesterday is still alive (it breaks only when a whole day is missed).
export function streak(state, today = localDate()) {
  const days = new Set(activeDays(state));
  let cursor = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(cursor)) { n++; cursor = addDays(cursor, -1); }
  return n;
}

export function longestStreak(state) {
  const days = activeDays(state);
  let best = 0, run = 0, prev = null;
  for (const d of days) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    if (run > best) best = run;
    prev = d;
  }
  return best;
}

// The lowest-numbered habit not yet checked, or null.
export function nextHabit(state) { return HABITS.find((h) => !isDone(state, h.id)) || null; }

export function summary(state, today = localDate()) {
  const p = progress(state);
  return { ...p, daysActive: activeDays(state).length, streak: streak(state, today), best: longestStreak(state), next: nextHabit(state) };
}

// ---- Storage (the caller passes localStorage or a stub) ----
export function loadState(store) {
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    return cleanState(JSON.parse(raw));
  } catch { return emptyState(); }
}
export function saveState(store, state) {
  try { store.setItem(STORAGE_KEY, JSON.stringify({ v: VERSION, done: state.done })); return true; } catch { return false; }
}
export function clearState(store) { try { store.removeItem(STORAGE_KEY); return true; } catch { return false; } }

// ---- JSON export and import ----
export function exportJson(state, now = new Date()) {
  const clean = cleanState(state);
  const out = {
    format: FORMAT, version: VERSION, exportedOn: localDate(now),
    progress: `${progress(clean).done} of ${TOTAL}`,
    habits: HABITS.map((h) => ({ id: h.id, title: h.title, done: isDone(clean, h.id), date: clean.done[h.id] || null })),
  };
  return JSON.stringify(out, null, 2) + "\n";
}
export function exportFileName(now = new Date()) { return `ai-habits-${localDate(now)}.json`; }

export const MAX_IMPORT_CHARS = 200_000;
// Returns { ok: true, state } or { ok: false, reason }. Only the id, done and date fields are read; titles are ignored.
export function parseImport(text) {
  if (typeof text !== "string" || text.length > MAX_IMPORT_CHARS) return { ok: false, reason: "too-large" };
  let data;
  try { data = JSON.parse(text); } catch { return { ok: false, reason: "not-json" }; }
  if (!data || typeof data !== "object" || data.format !== FORMAT || !Array.isArray(data.habits)) return { ok: false, reason: "wrong-file" };
  const done = {};
  let skipped = 0;
  for (const row of data.habits) {
    if (!row || typeof row !== "object" || !HABITS.some((h) => h.id === row.id)) { skipped++; continue; }
    if (row.done === true) {
      if (typeof row.date === "string" && isValidDate(row.date)) done[row.id] = row.date; else skipped++;
    }
  }
  return { ok: true, state: { done }, skipped };
}

// Merge never unchecks. For habits checked in both, the earlier date wins.
export function mergeStates(current, incoming) {
  const done = { ...current.done };
  let added = 0;
  for (const [id, date] of Object.entries(incoming.done)) {
    if (!(id in done)) { done[id] = date; added++; }
    else if (date < done[id]) done[id] = date;
  }
  return { state: { done }, added };
}

// ---- Share card text (the canvas drawing lives in card.js) ----
export function cardSummary(state) {
  const p = progress(state);
  return { headline: `${p.done} of ${TOTAL}`, sub: p.complete ? "All twelve habits tried" : p.done === 0 ? "Twelve habits to try" : `${p.left} to go` };
}
