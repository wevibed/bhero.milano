# Bhero Milano: website

A dark, editorial, phone-first shop for Bhero Milano (thrifted originals, Harare). Plain HTML, CSS and
JavaScript: no build step, no dependencies. Every "WhatsApp" button goes to +263 78 554 6067.

## What's on the site

- **Hero** with their own line, "Only originals. No stories.", and a slow-moving wall of current stock.
- **Fresh in**: the latest drop, swipeable.
- **Find your size**: pick a UK size (or jeans waist) and see only what fits. Categories, in-stock filter and sorting.
- **Product viewer** with full-size photo, size, price and a **Reserve on WhatsApp** button that sends the exact pair.
- **The Bhero standard**, **drop list** sign-up (opens WhatsApp), **Visit** with address, hours and map link.

## Keeping the stock up to date (the only thing that changes week to week)

Open `products.js`. Each pair is one block:

```js
{ "id": "20261127_wa0012", "name": "Rhime Astropod", "size": "UK 7.5", "price": 30, "cat": "sneakers",
  "first": "2026-11-27", "sold": false, "note": "" }
```

- **Sold a pair?** Change `"sold": false` to `"sold": true`. It shows as SOLD and drops out of "In stock only".
- **New pair?** Add the photos to `assets/img/p/` as `<id>.jpg` (about 600 x 800) and `<id>-lg.jpg` (about 960 x 1280),
  then add a block at the top of the list. `first` is the date it landed; the newest date becomes "Fresh in".
- `cat` is one of: `sneakers`, `derbies`, `boots`, `loafers`, `jeans`.

I marked 36 pairs as sold because they were in earlier posts in the WhatsApp group but missing from the latest
re-post (30 Nov). Check that list with Bhero Milano before launch. Jeans were left as in stock.

## Test on your computer (Windows CMD, in this folder)

```
python -m http.server 8000
```
Open http://localhost:8000

## Deploy to Cloudflare Pages

Create a Pages project, choose "Upload assets", drag this whole folder in. No build command; output folder is the root.

## Share one file with the client

```
node scripts\make-preview.mjs
```
Writes `bheromilano-preview.html` with the photos embedded.

## Notes

- The site states "Genuine pre-owned" and "Only thrifted originals", which is Bhero Milano's own promise (it is on
  their flyer). They are responsible for that claim, so only list pairs they can stand behind.
- Photos come from their WhatsApp group. Better photos (plain background, daylight, no hand) will lift the site a lot.
- Hours are shown as 8am to 7pm. Confirm which days they trade.
