// Hand-verified examples for the habit engine. Dates are written out by hand so no test repeats the code's own arithmetic.
import test from "node:test";
import assert from "node:assert/strict";
import {
  HABITS, TOTAL, STORAGE_KEY, emptyState, localDate, isValidDate, addDays, cleanState, isDone, toggle, progress, activeDays,
  streak, longestStreak, nextHabit, summary, loadState, saveState, clearState, exportJson, exportFileName, parseImport, mergeStates, cardSummary,
} from "../habits.js";

const st = (done) => ({ done });
const noon = (y, m, d) => new Date(y, m - 1, d, 12, 0, 0);

test("there are exactly twelve habits with ids 1 to 12, unique titles and card labels under 16 characters", () => {
  assert.equal(HABITS.length, 12);
  assert.equal(TOTAL, 12);
  assert.deepEqual(HABITS.map((h) => h.id), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.equal(new Set(HABITS.map((h) => h.title)).size, 12);
  for (const h of HABITS) { assert.ok(h.short.length < 16, h.short); assert.ok(h.title && h.detail && h.try); }
});

test("habit copy makes no outcome or accuracy promises and names no vendor", () => {
  const text = HABITS.map((h) => [h.short, h.title, h.detail, h.try].join(" ")).join(" ");
  assert.doesNotMatch(text, /guarantee|always works|10x|ChatGPT|Claude|Gemini|Copilot|OpenAI|Anthropic/i);
});

test("localDate uses the local calendar day with zero padding", () => {
  assert.equal(localDate(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
  assert.equal(localDate(new Date(2026, 11, 29, 0, 1)), "2026-12-29");
});

test("isValidDate accepts real days and rejects impossible ones", () => {
  assert.equal(isValidDate("2028-02-29"), true);
  assert.equal(isValidDate("2027-02-29"), false);
  assert.equal(isValidDate("2026-13-01"), false);
  assert.equal(isValidDate("2026-4-1"), false);
  assert.equal(isValidDate("1999-12-31"), false);
  assert.equal(isValidDate(20261229), false);
});

test("addDays crosses month, year and leap-day boundaries", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2027-01-01", -1), "2026-12-31");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(addDays("2027-02-28", 1), "2027-03-01");
});

test("toggle checks with today's local date, then unchecks, without changing the input", () => {
  const a = emptyState();
  const b = toggle(a, 3, noon(2026, 12, 29));
  assert.deepEqual(a, { done: {} });
  assert.deepEqual(b, { done: { 3: "2026-12-29" } });
  assert.equal(isDone(b, 3), true);
  assert.deepEqual(toggle(b, 3), { done: {} });
  assert.deepEqual(toggle(b, 99), b);
});

test("progress worked examples: 0, 7 and 12 of 12", () => {
  assert.deepEqual(progress(emptyState()), { done: 0, total: 12, left: 12, percent: 0, complete: false });
  const seven = st(Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((i) => [i, "2026-12-29"])));
  assert.deepEqual(progress(seven), { done: 7, total: 12, left: 5, percent: 58, complete: false }); // 7/12 = 58.33
  const all = st(Object.fromEntries(HABITS.map((h) => [h.id, "2026-12-29"])));
  assert.deepEqual(progress(all), { done: 12, total: 12, left: 0, percent: 100, complete: true });
});

test("streak: three days in a row ending today is 3", () => {
  const s = st({ 1: "2026-12-27", 2: "2026-12-28", 3: "2026-12-29" });
  assert.equal(streak(s, "2026-12-29"), 3);
});
test("streak: still alive the morning after, broken after a missed whole day", () => {
  const s = st({ 1: "2026-12-27", 2: "2026-12-28", 3: "2026-12-29" });
  assert.equal(streak(s, "2026-12-30"), 3);
  assert.equal(streak(s, "2026-12-31"), 0);
});
test("streak: several checks on one day count as one day; a gap resets it", () => {
  const s = st({ 1: "2026-12-20", 2: "2026-12-20", 3: "2026-12-21", 4: "2026-12-23" });
  assert.deepEqual(activeDays(s), ["2026-12-20", "2026-12-21", "2026-12-23"]);
  assert.equal(streak(s, "2026-12-23"), 1);
  assert.equal(longestStreak(s), 2);
});
test("streak: crosses a year end, a leap day and a US daylight-saving change", () => {
  assert.equal(streak(st({ 1: "2026-12-31", 2: "2027-01-01" }), "2027-01-01"), 2);
  assert.equal(streak(st({ 1: "2028-02-28", 2: "2028-02-29", 3: "2028-03-01" }), "2028-03-01"), 3);
  assert.equal(streak(st({ 1: "2026-03-07", 2: "2026-03-08", 3: "2026-03-09" }), "2026-03-09"), 3); // clocks changed on 2026-03-08
});
test("streak and longest streak are 0 with nothing checked", () => {
  assert.equal(streak(emptyState(), "2026-12-29"), 0);
  assert.equal(longestStreak(emptyState()), 0);
});

test("nextHabit is the lowest unchecked id, then null when all are done", () => {
  assert.equal(nextHabit(emptyState()).id, 1);
  assert.equal(nextHabit(st({ 1: "2026-12-29", 2: "2026-12-29", 4: "2026-12-29" })).id, 3);
  assert.equal(nextHabit(st(Object.fromEntries(HABITS.map((h) => [h.id, "2026-12-29"])))), null);
});

test("summary combines progress, days active, streak and next habit", () => {
  const s = summary(st({ 1: "2026-12-28", 2: "2026-12-29" }), "2026-12-29");
  assert.equal(s.done, 2); assert.equal(s.daysActive, 2); assert.equal(s.streak, 2); assert.equal(s.best, 2); assert.equal(s.next.id, 3);
});

test("cleanState drops unknown ids, bad dates and wrong types", () => {
  assert.deepEqual(cleanState({ done: { 1: "2026-12-29", 13: "2026-12-29", 2: "yesterday", 3: 5, 4: "2026-02-30" } }), { done: { 1: "2026-12-29" } });
  assert.deepEqual(cleanState(null), { done: {} });
  assert.deepEqual(cleanState("x"), { done: {} });
  assert.deepEqual(cleanState({ done: [1, 2] }), { done: {} });
});

function memStore(init) {
  const m = new Map(init ? [[STORAGE_KEY, init]] : []);
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); }, m };
}
test("saveState and loadState round trip; clearState empties it; bad stored text gives an empty state", () => {
  const store = memStore();
  assert.deepEqual(loadState(store), { done: {} });
  assert.equal(saveState(store, st({ 5: "2026-12-29" })), true);
  assert.deepEqual(loadState(store), { done: { 5: "2026-12-29" } });
  assert.equal(clearState(store), true);
  assert.equal(store.m.size, 0);
  assert.deepEqual(loadState(memStore("{not json")), { done: {} });
  const throwing = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } };
  assert.deepEqual(loadState(throwing), { done: {} });
  assert.equal(saveState(throwing, emptyState()), false);
});

test("exportJson lists all twelve habits and round-trips through parseImport", () => {
  const s = st({ 2: "2026-12-29", 9: "2026-12-30" });
  const json = exportJson(s, noon(2026, 12, 30));
  const data = JSON.parse(json);
  assert.equal(data.format, "ai-habits");
  assert.equal(data.exportedOn, "2026-12-30");
  assert.equal(data.progress, "2 of 12");
  assert.equal(data.habits.length, 12);
  assert.deepEqual(data.habits[1], { id: 2, title: HABITS[1].title, done: true, date: "2026-12-29" });
  assert.deepEqual(data.habits[0], { id: 1, title: HABITS[0].title, done: false, date: null });
  const back = parseImport(json);
  assert.equal(back.ok, true);
  assert.deepEqual(back.state, s);
});
test("exportFileName uses the local date", () => { assert.equal(exportFileName(noon(2026, 12, 29)), "ai-habits-2026-12-29.json"); });

test("parseImport rejects other files, bad JSON and oversize text; skips bad rows", () => {
  assert.deepEqual(parseImport("nope"), { ok: false, reason: "not-json" });
  assert.deepEqual(parseImport('{"format":"other","habits":[]}'), { ok: false, reason: "wrong-file" });
  assert.deepEqual(parseImport("[]"), { ok: false, reason: "wrong-file" });
  assert.deepEqual(parseImport("x".repeat(200_001)), { ok: false, reason: "too-large" });
  const r = parseImport(JSON.stringify({ format: "ai-habits", habits: [{ id: 1, done: true, date: "2026-12-29" }, { id: 99, done: true, date: "2026-12-29" }, { id: 2, done: true, date: "bad" }, { id: 3, done: false, date: null }, null] }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.state, { done: { 1: "2026-12-29" } });
  assert.equal(r.skipped, 3);
});
test("parseImport ignores script-like text in titles (titles are never read)", () => {
  const r = parseImport(JSON.stringify({ format: "ai-habits", habits: [{ id: 1, title: "<img src=x onerror=alert(1)>", done: true, date: "2026-12-29" }] }));
  assert.deepEqual(r.state, { done: { 1: "2026-12-29" } });
});

test("mergeStates adds new checks, never unchecks, keeps the earlier date", () => {
  const m = mergeStates(st({ 1: "2026-12-30", 2: "2026-12-29" }), st({ 1: "2026-12-28", 3: "2026-12-31" }));
  assert.deepEqual(m.state, { done: { 1: "2026-12-28", 2: "2026-12-29", 3: "2026-12-31" } });
  assert.equal(m.added, 1);
});

test("cardSummary text for 0, 5 and 12 done", () => {
  assert.deepEqual(cardSummary(emptyState()), { headline: "0 of 12", sub: "Twelve habits to try" });
  assert.deepEqual(cardSummary(st({ 1: "2026-12-29", 2: "2026-12-29", 3: "2026-12-29", 4: "2026-12-29", 5: "2026-12-29" })), { headline: "5 of 12", sub: "7 to go" });
  assert.equal(cardSummary(st(Object.fromEntries(HABITS.map((h) => [h.id, "2026-12-29"])))).sub, "All twelve habits tried");
});
