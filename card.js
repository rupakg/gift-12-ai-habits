// Share card: a 1080 x 1350 picture of your progress, drawn on a canvas with system fonts only.
// fitLabel and cardGeometry are pure (tested); drawCard needs a canvas 2D context.
import { HABITS, TOTAL, isDone, progress, cardSummary } from "./habits.js";

export const CARD_W = 1080;
export const CARD_H = 1350;
export const FONT = 'system-ui, -apple-system, "Segoe UI", "Helvetica Neue", Arial, sans-serif';
export const PALETTE = { bg: "#F7F6F3", surface: "#FFFFFF", text: "#111111", muted: "#5E5D59", border: "#D9D7D1", track: "#E3E2DE", onAccent: "#FFFFFF" };

// Grid of habit tiles: 3 columns by 4 rows inside the side padding.
export function cardGeometry() {
  const pad = 72, cols = 3, rows = 4, gapX = 24, gapY = 18, top = 640, tileH = 134;
  const tileW = (CARD_W - pad * 2 - gapX * (cols - 1)) / cols;
  const tiles = HABITS.map((h, i) => ({ id: h.id, x: pad + (i % cols) * (tileW + gapX), y: top + Math.floor(i / cols) * (tileH + gapY), w: tileW, h: tileH }));
  const bottom = top + rows * tileH + (rows - 1) * gapY;
  return { pad, cols, rows, gapX, gapY, tileW, tileH, top, bottom, tiles, bar: { x: pad, y: 560, w: CARD_W - pad * 2, h: 24 }, textX: 100, textPadRight: 18 };
}

// Largest font size (from the list, biggest first) at which `text` fits in `maxLines` lines of `maxW`. Returns { size, lines }.
// `measure(text, size)` returns a pixel width, so tests can pass a fake. Falls back to the smallest size, clipped to maxLines.
export function fitLabel(text, maxW, measure, { sizes = [34, 32, 30, 28, 26, 24, 22], maxLines = 2 } = {}) {
  const words = String(text).split(/\s+/).filter(Boolean);
  let fallback = null;
  for (const size of sizes) {
    const lines = [];
    let cur = "";
    let ok = true;
    for (const w of words) {
      if (measure(w, size) > maxW) { ok = false; break; }
      const next = cur ? `${cur} ${w}` : w;
      if (measure(next, size) <= maxW) cur = next; else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    fallback = { size, lines: lines.slice(0, maxLines) };
    if (ok && lines.length <= maxLines) return { size, lines };
  }
  return fallback || { size: sizes[sizes.length - 1], lines: [] };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r); ctx.closePath();
}

export function drawCard(canvas, state, { accent = "#7A5A00", host = "" } = {}) {
  canvas.width = CARD_W; canvas.height = CARD_H;
  const ctx = canvas.getContext("2d");
  const g = cardGeometry(), P = PALETTE, p = progress(state), s = cardSummary(state);
  const font = (size, weight = 400) => `${weight} ${size}px ${FONT}`;
  ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";

  ctx.fillStyle = P.bg; ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.fillStyle = accent; ctx.fillRect(0, 0, CARD_W, 18); // top strip

  ctx.fillStyle = P.muted; ctx.font = font(26, 600);
  ctx.fillText("PLAYING SANTA: GIFTS UNWRAPPED", g.pad, 104);
  ctx.fillStyle = P.text; ctx.font = font(76, 700);
  ctx.fillText("12 Days of AI Habits", g.pad, 204);

  ctx.fillStyle = accent; ctx.font = font(190, 700);
  ctx.fillText(s.headline, g.pad - 6, 408);
  ctx.fillStyle = P.muted; ctx.font = font(40, 500);
  ctx.fillText(s.sub, g.pad, 478);

  // Progress bar
  const b = g.bar;
  ctx.fillStyle = P.track; roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2); ctx.fill();
  if (p.done > 0) { ctx.fillStyle = accent; roundRect(ctx, b.x, b.y, Math.max(b.h, (b.w * p.done) / TOTAL), b.h, b.h / 2); ctx.fill(); }

  // Tiles
  const measureAt = (text, size) => { ctx.font = font(size, 600); return ctx.measureText(text).width; };
  for (const t of g.tiles) {
    const habit = HABITS[t.id - 1], done = isDone(state, t.id);
    ctx.fillStyle = done ? accent : P.surface; roundRect(ctx, t.x, t.y, t.w, t.h, 18); ctx.fill();
    if (!done) { ctx.strokeStyle = P.border; ctx.lineWidth = 3; roundRect(ctx, t.x + 1.5, t.y + 1.5, t.w - 3, t.h - 3, 17); ctx.stroke(); }
    // Badge circle on the left: check mark when done, the day number otherwise
    const cx = t.x + 50, cy = t.y + t.h / 2;
    ctx.fillStyle = done ? P.onAccent : P.track; ctx.beginPath(); ctx.arc(cx, cy, 30, 0, Math.PI * 2); ctx.fill();
    if (done) {
      ctx.strokeStyle = accent; ctx.lineWidth = 7; ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.beginPath(); ctx.moveTo(cx - 13, cy + 1); ctx.lineTo(cx - 3, cy + 11); ctx.lineTo(cx + 15, cy - 10); ctx.stroke();
    } else {
      ctx.fillStyle = P.text; ctx.font = font(t.id > 9 ? 28 : 32, 700); ctx.textAlign = "center";
      ctx.fillText(String(t.id), cx, cy + (t.id > 9 ? 10 : 11)); ctx.textAlign = "left";
    }
    const maxW = t.w - g.textX - g.textPadRight;
    const fit = fitLabel(habit.short, maxW, measureAt);
    ctx.fillStyle = done ? P.onAccent : P.text; ctx.font = font(fit.size, 600);
    const lh = Math.round(fit.size * 1.18), blockH = lh * fit.lines.length;
    fit.lines.forEach((line, i) => ctx.fillText(line, t.x + g.textX, t.y + (t.h - blockH) / 2 + lh * i + fit.size * 0.88));
  }

  // Footer
  ctx.fillStyle = P.muted; ctx.font = font(28, 500);
  ctx.fillText("Gift 12", g.pad, CARD_H - 62);
  if (host) { ctx.textAlign = "right"; ctx.fillText(host, CARD_W - g.pad, CARD_H - 62); ctx.textAlign = "left"; }
  return g;
}

export function cardAltText(state) {
  const p = progress(state);
  const done = HABITS.filter((h) => isDone(state, h.id)).map((h) => h.short);
  return `Progress card, 12 Days of AI Habits: ${p.done} of ${TOTAL} habits done${done.length ? ". Done: " + done.join(", ") : ""}.`;
}
