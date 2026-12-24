# 12 Days of AI Habits (Gift 12)

![12 Days of AI Habits preview](og/og.png)

Twelve small, low-risk habits for using AI tools well. Check each one off at your own pace, watch your progress, and save a share card. Free, MIT licensed, provided as-is.

Part of the Playing Santa: Gifts Unwrapped series. Find every gift at the [Gifting Apps Hub](https://playing-santa-hub.vercel.app/).

Try it: [12 Days of AI Habits](https://gift-12-ai-habits.vercel.app/)

**Your progress stays on your device.** Checks are saved in this browser's `localStorage`, and the app sends nothing anywhere. There are no accounts, ads or tracking.

## How to use

1. Read the twelve habits. Each has a short description and a generic example prompt under "Try it". Swap in your own topic and keep private details out.
   - To shape an example prompt into a clear, structured one, use the [Prompt Wrapping Station](https://gift-06-prompt-wrapping-station.vercel.app/) (Gift 6), then paste the result into your AI tool.

2. Try a habit, then tick its checkbox. Go in any order; nothing locks. The date you ticked it is saved.
3. Watch **Your progress**: the count out of 12, the bar, days active, your current streak and the next habit up.
4. Under **Share card**, press **Download PNG** to save the picture. On a phone, **Share image** opens the share sheet where the browser supports it, and **Show image** displays the picture so you can press and hold to save it.
5. Under **Your data**, press **Export JSON** to keep a copy of your progress, and **Import JSON** to add a saved copy back (it only adds checks, never removes them).
6. **Start over** unchecks everything after you confirm. Export first if you want to keep it.

## Stack

Plain HTML, CSS and ES modules. No dependencies, no build step, no backend, no third-party scripts, no API keys, system fonts only. Progress is stored in `localStorage` under `aihabits.v1`.

## Run it

```
python3 -m http.server 9012   # then open http://localhost:9012 (ES modules need http, not file://)
npm test                      # habit engine and share card layout (node:test, Node 20+)
npm run lint
npm run build                 # repo check: LICENSE, README, disclaimer, no third-party scripts, key scan
node --experimental-websocket scripts/browser-check.mjs [outDir]   # optional: needs Google Chrome
```

## How it works

- `habits.js` holds the twelve habits and the pure logic: toggle, progress, streaks (computed from the saved dates, never stored), storage, JSON export and import. `card.js` draws the 1080 x 1350 share card on a canvas with system fonts and holds the tested layout rules.
- Export files carry `format: "ai-habits"`. Import reads only habit ids, done flags and dates, so text in a file is never inserted as markup.
- The share card shows only the count and the twelve short labels.

## Open Graph

`og/og.png` is an original 1200 x 630 image (source `og/og.svg`, rendered with `rsvg-convert`).

## Attributions

All art (share card, OG image, favicon) is original and drawn in code. System fonts only. No third-party assets or code.

## License

MIT, see `LICENSE`. Hosting: Vercel (`*.vercel.app`).
