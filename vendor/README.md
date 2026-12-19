# Vendored runtime assets (fix for M7)

These files are served from this app's own origin. The app itself no longer
loads Dexie, Lucide icons, Tesseract, or Transformers from jsDelivr. Each file
keeps its upstream bytes, except for a provenance comment at the top. The only
other change is in `transformers/transformers.web.min.js`: its two bare import
specifiers were rewritten to pin the exact onnxruntime bundles on jsDelivr,
which remains a third-party script load (pinned version, covered by CSP).

| Local file | Upstream | Version | License |
|---|---|---|---|
| `vendor/dexie.js` | `https://cdn.jsdelivr.net/npm/dexie@4.0.8/+esm` | 4.0.8 | Apache-2.0 |
| `vendor/tesseract/tesseract.esm.js` | `https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.esm.min.js` | 5.1.1 | Apache-2.0 |
| `vendor/tesseract/worker.min.js` | `https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js` | 5.1.1 | Apache-2.0 |
| `vendor/tesseract/core/tesseract-core-simd-lstm.wasm.js` | `https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1/tesseract-core-simd-lstm.wasm.js` | 5.1.1 | Apache-2.0 |
| `vendor/tesseract/core/tesseract-core-lstm.wasm.js` | `https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1/tesseract-core-lstm.wasm.js` | 5.1.1 | Apache-2.0 |
| `vendor/transformers/transformers.web.min.js` | `https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.0/dist/transformers.web.min.js` | 3.7.0 | Apache-2.0 |
| `icons/*.svg` | `https://cdn.jsdelivr.net/npm/lucide-static@0.469.0/icons/<name>.svg` | 0.469.0 | ISC |

## Tesseract notes

`saver.js` calls `createWorker('eng', 1, ...)` (LSTM-only mode). The pinned
worker loads `tesseract-core-simd-lstm.wasm.js` on browsers with WASM SIMD and
falls back to `tesseract-core-lstm.wasm.js` otherwise. The worker script and
both core files are local. English language data (`eng.traineddata.gz`) is
still fetched at runtime from the pinned public host
`https://tessdata.projectnaptha.com/4.0.0` (data, not executable code).

## Transformers notes

`transformers.web.min.js` imports onnxruntime through these two pinned URLs,
both served with CORS by jsDelivr:

- `https://cdn.jsdelivr.net/npm/onnxruntime-common@1.22.0-dev.20250409-89f8206ba4/+esm`
- `https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0-dev.20250409-89f8206ba4/+esm`

The onnxruntime WASM binary and the translation models are data loaded at
runtime. The app CSP limits scripts to `'self'` and `https://cdn.jsdelivr.net`.

## SHA-256 of vendored files (as stored, including provenance comment)

```
6374a583e708d5e082955209ce56ddfd37fd86730cdbbec5c05077ee52272b03  icons/bell.svg
76a6f56a21280b9b9112728783a7bfcc8c4550ac9c4f3b6797e6b93490e5f342  icons/calendar-days.svg
38b3ed398445f965aacc72edb26e37f4884fa5bef95bd8ae944696dc83919d50  icons/circle-check.svg
9cfe97fe8e7505015fedbb8951cdc68d0e3d2f51605e6c2ac4b4bdc9807b0275  icons/clock.svg
da5ac43141b52e139a561787f8a58c7ba6b2a851189dce5948a8d3ac4e004bfd  icons/cloud.svg
e31b694ea939a24362ac8498f37f99e8d1ab2ae37053b715963a909dc297004a  icons/eye-off.svg
6468c082f80a9ad1e8c55a890af4321cc53324bdbbb111a5c218029f4ee58eb6  icons/eye.svg
a30abd71cbf7dd86974e375cc78b139e8222e2477b8f34d2f9bdad162832d4fe  icons/globe.svg
9193f2a5b64a1a3ffaffe69e0e81124b89858e50139a6d317e882e3862460873  icons/key-round.svg
05c672108c48098291fb34e033a2a5bf81dbdaecc8d94883730b12400fb43dbe  icons/list-checks.svg
af9058cabc9d28756e6e8570fb805fb84bba79b6933dfa64a342f59fbcaee5a2  icons/lock.svg
1229f042c22cf56c7160efa5b7386d1534cdf6d949b1fdb709ef35c8486752b1  icons/mail.svg
0e4a2af049aaa5f9214ac83b81b3a6957e0bcaae1a9d9bdb52f8f087fd11eb2b  icons/moon.svg
093472f174a17653f85ffa7e8c2aed8d75b1f9b66699e748fff36ce1ac909390  icons/pencil.svg
c3b0bd990caf1e04f04962fa58e8df56f18d30092d1df901df52f41ef5a2560e  icons/receipt.svg
5e7cdeb6d2f3ed22e3582c86b989e94d76c1558281d6d9437d59d21732714f6c  icons/refresh-cw.svg
c0d698715ff08bd25a7ab2bbbb3fe6e368307e475be11507d1eb62bfbe320449  icons/shopping-bag.svg
2ec70133b82e95cf164a43f8a96678c9b69044da44d5ed7376bd845ce28dc2f0  icons/shopping-basket.svg
cbeddf734f91eef715ed743afedfece97cbae5a7aa705c6e62b49bce5f9449a8  icons/shopping-cart.svg
3f5c0abee4967ef4e8cbd19d5b163c34ec8ebed838cf8b9a5848416d56901a33  icons/smartphone.svg
6ead4523791b4d6eec66f282241d07fa4a900b43925012c994d60548ca2cf9cf  icons/sparkles.svg
cd7c425fb291c3efc967337bc2443ce5bd034ebc75e91467eb0eb4e9c9e5229a  icons/sun.svg
3ba49f7a5f46ec170034a29036e308edddfb65522e030d5cdc434c09a94c1f1b  icons/triangle-alert.svg
39d2919d4fd39ee79baccc173c72e3086e9c39cab0d8f0595545fac1c63ff7ea  icons/utensils.svg
9116b90c764be3c66d692571eaa5a76f25ed2f1982ae3cc329cbed6b2fd1afc4  vendor/dexie.js
eb2a38684b2611524d6b9d082902ed83cfc4fbb8823a3bd2f8f38d7dfa4354d4  vendor/tesseract/core/tesseract-core-lstm.wasm.js
0b18e8cf61e13dc56f77c9879c4fabdba559ee2d852a0e73b73e82b36f97eddd  vendor/tesseract/core/tesseract-core-simd-lstm.wasm.js
59384a1ad2b176a09e01005063b87b1a05d99ff3f3b1bca7d3f42200d5aa1ad4  vendor/tesseract/tesseract.esm.js
3ceb70929017e631dbd1686248c6673aa83db1e1b151d3b183353fcccf9fd8a8  vendor/tesseract/worker.min.js
d4aa58a84741e2df542b7caa7f2f80adc5aa68dc107a8451e633c744ad042c04  vendor/transformers/transformers.web.min.js
```
