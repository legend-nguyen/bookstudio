# Fixtures

Frozen test documents in the original JSON export format (generated once by the old vanilla app, `doc.version` 1).
They double as the compatibility check for importing users' old exported files — edit by hand, don't regenerate.

- `playroom-default.json` — the playroom default book.
- `playroom-assets.json` — the default doc plus the IO cases the default never hits: `doc.assets` data URLs,
  `asset:` image element, image / gradient page backgrounds, chat image icon, hidden + locked elements, URL image.
