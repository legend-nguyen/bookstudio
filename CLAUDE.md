# Book Studio — TypeScript port (notes for AI coding agents)

We are porting the working vanilla app in `legacy/` to React 19 + Vite + TypeScript (strict) + three.js 0.170
(npm + @types/three) + Canvas 2D. **`legacy/` is the source of truth** for behaviour, constants, visuals and
Vietnamese UI text — read `legacy/CLAUDE.md` and the legacy code before porting anything.

**PORT, DO NOT REDESIGN**: same constants (PX 1024, PY 640, PW 1.6, PH 1.0, CW, CH, CT, E, SEG, COVER_H,
camera.up (0,0,−1), fov 35, renderer settings), same document JSON, same look, same interactions, same UI text.
All UI text is Vietnamese.

## Repo (npm workspaces)
```
legacy/            old app, READ-ONLY reference (own node_modules; `npm run dev:legacy` → :5174)
fixtures/          JSON docs from legacy (`npm run fixtures` regenerates them from legacy code)
packages/shared/   @bs/shared — document types, zod schemas, constants, pure helpers (no DOM, no three)
apps/web/          Vite React app (`npm run dev` → :5173)
apps/api/          phase 9 (Node + PostgreSQL) — do not create yet
scripts/           repo tooling (gen-fixtures.mjs)
```
Commands: `npm run dev`, `npm run build`, `npm run typecheck` (tsc -b over all projects), `npm run fixtures`.
No tests yet. `@bs/shared` is consumed as TS source (no build step).

## Architecture rules
- The 3D/canvas core stays imperative TypeScript classes (Engine, Book, ToyManager, theme environments,
  renderPage). Do NOT use @react-three/fiber or drei. React owns only DOM UI (nav, hero, HUD, chat, editor
  panels, stage overlay).
- Exactly one Engine per app, created in a useEffect on a `<canvas>` ref and disposed on unmount; must be safe
  under React StrictMode double-mount and Vite HMR.
- Per-frame values (camera, stage rects, hover, drag previews) never go through React state: the engine writes
  them to the DOM through refs. React re-renders only on discrete events: spread, selection, tab, mode, doc
  version, save status.
- The document stays a mutable object with an increasing `version`; mutations go through engine.markDirty() /
  engine.commit() as in legacy. UI state lives in a small zustand store fed by typed engine events.
- All persistence goes through the DocStore interface from @bs/shared:
  ```ts
  load(): Promise<Doc | null>;  save(doc: Doc): Promise<void>;  clear(): Promise<void>;
  putAsset(file: Blob): Promise<string>   // returns 'asset:<id>'
  assetUrl(ref: string): string           // sync, usable by the canvas renderer
  ```
  Phase 8 implements IndexedDbDocStore only. Nothing outside the store module touches IndexedDB or doc.assets.
- `window.__app` is exposed only when `import.meta.env.DEV`, with the same getters as legacy.
- No `any` except at JSON/IO boundaries, which are validated with zod. Element and Background are
  discriminated unions on `type`.

## Toolchain notes
- Versions: React 19.3, Vite 8 (Rolldown), TypeScript 7, zod 4, zustand 5, three + @types/three pinned 0.170.0.
- Vite 8: `build.rollupOptions.output.manualChunks` must be a function (object form is rejected).
- Legacy `doc.version` is `1` in fixtures (legacy uses it as a format marker); decide its meaning when writing the schema.
