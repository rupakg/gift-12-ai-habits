import test from "node:test";
import assert from "node:assert/strict";
import { cardGeometry, fitLabel, cardAltText, CARD_W, CARD_H } from "../card.js";
import { HABITS, emptyState } from "../habits.js";

// Fake measure: every character is 0.5 em wide, so widths are exact by hand.
const measure = (text, size) => text.length * size * 0.5;

test("card geometry: tiles are 3 x 4, inside the card, never overlapping, and above the footer", () => {
  const g = cardGeometry();
  assert.equal(g.tiles.length, 12);
  // 1080 - 2*72 = 936 usable; 936 - 2*24 = 888; 888 / 3 = 296 per tile
  assert.equal(g.tileW, 296);
  assert.equal(g.tiles[0].x, 72);
  assert.equal(g.tiles[1].x, 72 + 296 + 24);
  assert.equal(g.tiles[2].x + g.tileW, 1080 - 72);
  // 4 * 134 + 3 * 18 = 590; 640 + 590 = 1230
  assert.equal(g.bottom, 1230);
  assert.ok(g.bottom < CARD_H - 62 - 28, "footer text must clear the grid");
  for (const a of g.tiles) {
    assert.ok(a.x >= 0 && a.x + a.w <= CARD_W && a.y + a.h <= CARD_H);
    for (const b of g.tiles) if (a !== b) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `tile ${a.id} overlaps ${b.id}`);
  }
  assert.ok(g.bar.y + g.bar.h < g.top, "progress bar sits above the grid");
});

test("fitLabel keeps a short label on one line at the biggest size", () => {
  // "Review drafts" = 13 chars; at 34px, 13 * 17 = 221 > 176, so the label wraps to two lines at 34 (Review / drafts).
  assert.deepEqual(fitLabel("Review drafts", 176, measure), { size: 34, lines: ["Review", "drafts"] });
  // "Hi" = 2 chars; 2 * 17 = 34 <= 176
  assert.deepEqual(fitLabel("Hi", 176, measure), { size: 34, lines: ["Hi"] });
});
test("fitLabel steps the size down when a word is too wide, and never exceeds two lines", () => {
  // "Verification" = 12 chars. Width 130: size 34 -> 204, 28 -> 168, 22 -> 132 (> 130), so no size fits; falls back to the smallest.
  const r = fitLabel("Verification", 130, measure);
  assert.equal(r.size, 22);
  // Width 170: 12 * s * 0.5 <= 170 -> s <= 28.33, so the largest listed size that fits is 28.
  assert.deepEqual(fitLabel("Verification", 170, measure), { size: 28, lines: ["Verification"] });
  const long = fitLabel("one two three four five six", 100, measure);
  assert.ok(long.lines.length <= 2);
});

test("every habit label fits in two lines at 22px or larger in the real tile width, using a wide fake font", () => {
  const g = cardGeometry();
  const maxW = g.tileW - g.textX - g.textPadRight;
  const wide = (t, s) => t.length * s * 0.6; // 0.6 em per character is wider than most system fonts
  for (const h of HABITS) {
    const r = fitLabel(h.short, maxW, wide);
    assert.ok(r.lines.join(" ") === h.short, `${h.short} was clipped: ${JSON.stringify(r)}`);
    assert.ok(r.size >= 22);
  }
});

test("cardAltText states the count and lists done habits", () => {
  assert.equal(cardAltText(emptyState()), "Progress card, 12 Days of AI Habits: 0 of 12 habits done.");
  assert.equal(cardAltText({ done: { 1: "2026-12-29" } }), "Progress card, 12 Days of AI Habits: 1 of 12 habits done. Done: Name the goal.");
});
