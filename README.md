# Bhero Milano: motion version

The Bhero Milano shop with a motion layer. Same catalogue and WhatsApp reserve flow as the base site
(see `products.js`), plus animation built from the existing photos. No 3D models needed.

## What moves

- **Hero (WebGL, Three.js):** a wall of current pairs floats in real 3D with custom shaders (rounded corners, RGB split
  and bend that follow your drag speed), a floor reflection, drifting dust and a camera that reacts to pointer and scroll.
  Drag to spin, hover for the name, tap a pair to open it. If WebGL is unavailable it falls back to a CSS 3D ring.
- **Fresh in:** a coverflow, the cards bend in 3D as you scroll sideways.
- **Shop cards:** tilt and shine under the mouse; the SOLD stamp slams down.
- **Pair viewer:** the photo is a glass slab. Drag to turn it; it sways when idle and springs back.
- **Ticker:** a strip whose speed follows how fast you scroll. Headline lines and section titles reveal on scroll.

## Files

- `vendor/three.min.js`: Three.js r128 (MIT licence), bundled so the site works offline.
- `motion.css`, `motion.js`: the whole motion layer. Delete the two `<link>`/`<script>` lines for them
  in `index.html` and the site falls back to the plain version (the hero would then need the old photo wall).
- `prefers-reduced-motion` is respected: auto-rotation, sway and reveals are switched off.

## Notes

- With one photo per pair this is a 3D *feel*, not a real turntable. A true 360 spin needs several photos per pair.
- Stock list and sold/available is edited in `products.js`, exactly as in the base site.

## Test (Windows CMD, in this folder)
```
python -m http.server 8000
```
Open http://localhost:8000. Deploy by uploading the folder to Cloudflare Pages (no build step).
One shareable file: `node scripts\make-preview.mjs` writes `bheromilano-motion-preview.html`.


## Demo checkout addition

The original homepage, Three.js motion gallery, motion styles, catalogue, and product-photo viewer are retained.
A local-only shopping bag and demo checkout have been added to `index.html`, `script.js`, and `styles.css`.

- Product modal now includes **Add to bag**, while the existing WhatsApp reservation remains available.
- The bag supports the one-of-one catalogue items and removes items locally.
- Checkout uses prefilled fictional test details and USD catalogue prices.
- Collection is free in the demo; delivery uses an illustrative $5 test fee.
- EcoCash success/decline buttons only simulate UI outcomes.

**No Paynow API, EcoCash wallet, live payment, backend order, inventory update, or real transaction is connected.**
