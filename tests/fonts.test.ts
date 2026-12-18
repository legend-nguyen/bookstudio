import { expect, it } from 'vitest';
import { usedFonts } from '../apps/web/src/ui/fonts';

it('usedFonts: element fonts anywhere in the doc, and hand for voice cassettes', () => {
  const doc = { cover: { elements: [{ type: 'text', font: 'brush' }] }, pages: [{ elements: [{ type: 'toc', font: 'display' }, { type: 'voice', style: 'cassette' }] }] };
  expect([...usedFonts(doc)].sort()).toEqual(['brush', 'display', 'hand']);
});
