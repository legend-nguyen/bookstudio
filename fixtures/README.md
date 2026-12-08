# Fixtures

Documents produced by the legacy app's own code (`npm run fixtures` → `scripts/gen-fixtures.mjs`, seeded ids).

- `playroom-default.json` — exactly `playroom.defaultDoc()` (what a fresh legacy install shows).
- `playroom-assets.json` — the default doc plus the IO cases the default never hits: `doc.assets` data URLs,
  `asset:` image element, image / gradient page backgrounds, chat image icon, hidden + locked elements, URL image.

Docs exported by hand from legacy (editor → nút "⬇ Xuất JSON") can be dropped here too.
