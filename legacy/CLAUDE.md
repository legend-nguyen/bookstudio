# Book Studio — notes for AI coding agents

A brand website rendered as a **3D picture book on the floor of a themed 3D room** (three.js), with an
in-place **drag & drop editor**. Vanilla ES modules + Vite. No framework, no TypeScript, no backend.
All UI text is **Vietnamese** — keep new UI strings in Vietnamese.

## Commands
- `npm run dev` — dev server on http://localhost:5174 (HMR does a full reload; state survives via IndexedDB)
- `npm run build` — static output in `dist/` (relative base `./`, deploy anywhere)
- `npm run preview` — serve `dist/` on :4174
There are no tests and no linter. Verify changes in the browser; `window.__app` exposes the app object.

## Layout
```
index.html            all DOM: site overlay (nav/hero/HUD/chat), editor chrome (top bar, panels, pager), loader
src/main.js           boot, renderer, camera choreography, view-mode interaction, the `app` object, render loop
src/core/util.js      PX=1024, PY=640, clamp/lerp/ease/uid/mkCanvas/seeded/rrect/deepClone/debounce/esc
src/core/book.js      Book: cover + leaves, page-curl, tweens, surface canvases, picking, corners()
src/core/render.js    renderPage() paints page data onto a 2D canvas; hitTest/toLocal; fonts, anims, tocLayout
src/core/templates.js ELEMENT_TYPES, newElement(), TEMPLATES, newPage()
src/core/store.js     IndexedDB ('pinwheel-book-editor' / store 'kv' / key 'doc'), History, file helpers
src/scene/toys.js     ToyManager: build/add/sync/rebuild/remove/pick/hop/showRing
src/ui/editor.js      Editor (edit mode, 3 tabs, stage overlay, inspector, shortcuts)  — largest file
src/ui/chat.js        chat launcher + panel
src/themes/index.js   THEMES registry + the theme contract (read this before touching themes)
src/themes/playroom.js the only complete theme ("Phòng chơi vui nhộn")
src/styles/app.css    all styles
```

## Core ideas you must not break
1. **Single source of truth = `app.doc`** (JSON). Everything visible is derived from it.
   After mutating it: `app.markDirty(surfaceId)` (repaint one page) → on gesture end `app.commit()`
   (history snapshot + debounced save). Use `app.rebuildBook()` only for structural changes (pages added/removed,
   cloth colour). History snapshots exclude `doc.assets` (uploaded images are data URLs, too big).
2. **Pages are 2D canvases mapped onto 3D meshes.** Page canvas 1024×640; cover 1024×`COVER_H`.
   Element coordinates are canvas pixels, `x/y` = top-left before rotation, `rot` in degrees around the centre.
3. **Book geometry** (`core/book.js`): spine at x=0, book on y=0, canvas top = −z, `camera.up = (0,0,-1)` in every view.
   Constants `PW 1.6, PH 1.0, SEG 40, E 0.0035, CT 0.035, CW, CH` are relied on by the camera framing and the editor.
   Curl: `bend = .75·sin(2θ)`, `φ = clamp(θ + bend·u^1.3, 0, π)`. Spread s (≥1) shows `pages[2s−3]` | `pages[2s−2]`.
4. **Editor stage overlay** (`ui/editor.js` `frame()/buildStages()`): every frame the 4 world corners of each visible
   surface (`book.corners(side)`) are projected to screen; an absolutely positioned `.stage` covers that rect and
   contains a `.surf` sized in canvas px with `transform: scale(sx, sy)` and CSS var `--s`. Selection boxes,
   handles and the inline `<textarea>` therefore use canvas coordinates directly. In the Pages tab the camera is
   exactly top-down so the projection is an axis-aligned rect. If selection boxes drift from painted content, the
   bug is in `corners()`, UV orientation, or a missing `updateMatrixWorld()` — not in the editor.
5. **Repaint budget**: only dirty surfaces repaint; animation (~30 fps) only for the hovered page, or all visible
   pages when ▶ (`book.playAll`) is on.
6. **Themes are plug-ins.** Everything theme-specific (environment, toys, backgrounds, arts, stickers, palette,
   default document) lives in the theme object. Do not put theme logic into core/ or ui/.

## Data model (short)
`doc = { theme, site, book{cloth,spine}, scene{sunAzimuth,sunElevation,sunIntensity,motes}, chat{…}, cover, pages[], toys[], assets{} }`
Page/cover: `{ id, title, inToc, bg, elements[] }`. bg types: preset | color | gradient | image.
Element types: text, button, image (`src`: `asset:<id>` | `art:<name>` | URL), sticker, bubble, shape, toc.
Common element fields: `id,type,x,y,w,h,rot,opacity,anim,locked,hidden`. Anims: none, float, wiggle, spin, pulse, bounce.
Fonts keys: display, body, serif, mono, fun. Button `href`: `#next #prev #cover #chat #page:<id|index>`, mailto:, tel:, http(s).
Toy: `{ id, type, x, z, y, ry (rad), s, props }`.

## Adding a theme (sea / nature are placeholders with `comingSoon: true`)
1. Create `src/themes/<key>.js` implementing the full contract in `themes/index.js` (copy playroom.js's shape).
2. Replace the placeholder in `THEMES` with the import. Switching theme keeps page content; toys reset to theme defaults.
3. Check: switch back and forth several times — no console errors, no leaked meshes/textures (dispose in `dispose()`).

## Conventions
- Compact, dense code style (matches existing files); 2-space indent; single quotes; no semicolon-free style changes.
- Don't add dependencies without a reason; three.js is pinned to 0.170.0 (addons imported from `three/addons/...`).
- Uploaded images are downscaled to ≤1600 px (`fileToDataURL`) and stored in `doc.assets`.
