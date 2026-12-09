// Undo stack of JSON snapshots. Snapshots exclude doc.assets (uploaded images are append-only), so undo stays cheap,
// and doc.version (bumped by every commit, so it would make every snapshot differ).
import type { Doc } from './types';

export type DocSnapshot = Omit<Doc, 'assets' | 'version'>;

export class History {
  stack: string[] = []; i = -1;
  constructor(public limit = 80) {}
  snap(doc: Doc) { const { assets: _assets, version: _version, ...rest } = doc; return JSON.stringify(rest); }
  reset(doc: Doc) { this.stack = [this.snap(doc)]; this.i = 0; }
  commit(doc: Doc) {
    const s = this.snap(doc); if (this.stack[this.i] === s) return false;
    this.stack.length = this.i + 1; this.stack.push(s);
    if (this.stack.length > this.limit) this.stack.shift();
    this.i = this.stack.length - 1; return true;
  }
  get canUndo() { return this.i > 0; }
  get canRedo() { return this.i < this.stack.length - 1; }
  // snapshots are our own JSON.stringify output, no validation needed
  undo(): DocSnapshot | null { return this.canUndo ? JSON.parse(this.stack[--this.i]!) as DocSnapshot : null; }
  redo(): DocSnapshot | null { return this.canRedo ? JSON.parse(this.stack[++this.i]!) as DocSnapshot : null; }
}
