// Generates fixtures/*.json from the legacy app's own code (legacy is the source of truth).
// Run: npm run fixtures   (needs `npm install` inside legacy/ for three)
// Math.random is seeded so ids are stable between runs.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

let s = 42; Math.random = () => (s = (s * 16807) % 2147483647, (s - 1) / 2147483646);
const { getTheme } = await import('../legacy/src/themes/index.js');
const out = fileURLToPath(new URL('../fixtures/', import.meta.url));
mkdirSync(out, { recursive: true });
const write = (name, doc) => { writeFileSync(out + name, JSON.stringify(doc, null, 2) + '\n'); console.log('wrote fixtures/' + name); };

const theme = getTheme('playroom');
const base = theme.defaultDoc(theme);
write('playroom-default.json', base);

// Variant covering the IO paths the default doc never hits: uploaded assets, image bg, gradient/color bg,
// asset image element, chat image icon, hidden/locked elements, a URL image.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR4AWP4z8DwHwyBNAMDAwMDAwBK2gT9+7nBGgAAAABJRU5ErkJggg==';
const d = theme.defaultDoc(theme);
d.assets = { a_fixture1: PNG, a_fixture2: PNG };
d.pages[4].elements[4].src = 'asset:a_fixture1';
d.pages[2].bg = { type: 'image', src: 'asset:a_fixture2', dim: 0.3 };
d.pages[5].bg = { type: 'gradient', from: '#ffd36b', to: '#ff8fb1', angle: 135 };
d.pages[6].elements[0].hidden = true;
d.pages[6].elements[1].locked = true;
d.pages[1].elements.push({ ...d.pages[1].elements[3], id: 'e_url_img', src: 'https://example.com/a.png', x: 40, y: 500, w: 120, h: 90 });
d.chat.icon = 'image'; d.chat.iconImage = 'asset:a_fixture1';
write('playroom-assets.json', d);
