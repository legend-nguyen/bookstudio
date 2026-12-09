import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseDoc } from '@bs/shared';

const dir = new URL('../fixtures/', import.meta.url);
const files = readdirSync(dir).filter(f => f.endsWith('.json'));

describe('parseDoc', () => {
  it('finds fixtures', () => expect(files.length).toBeGreaterThan(0));
  for (const f of files) it(`round-trips ${f} unchanged`, () => {
    const json: unknown = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
    expect(parseDoc(json)).toStrictEqual(json);
  });
  it('fills legacy fallbacks on a minimal old doc', () => {
    const json: unknown = JSON.parse(readFileSync(new URL('playroom-default.json', dir), 'utf8'));
    const d = structuredClone(json) as { book?: unknown; toys?: unknown; assets?: unknown; pages: { elements: Record<string, unknown>[] }[] };
    delete d.book; delete d.toys; delete d.assets;
    const el = d.pages[1]!.elements[0]!; delete el.rot; delete el.anim; delete el.opacity;
    const doc = parseDoc(d);
    expect(doc.book).toEqual({ cloth: '#2569c2', spine: '#E2452C' });
    expect(doc.toys).toEqual([]); expect(doc.assets).toEqual({});
    expect(doc.pages[1]!.elements[0]).toMatchObject({ rot: 0, anim: 'none', opacity: 1 });
  });
  it('rejects garbage', () => expect(() => parseDoc({ pages: 'x' })).toThrow());
});
