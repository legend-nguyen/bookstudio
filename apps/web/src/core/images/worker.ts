// The normalize pipeline off the main thread (big photos take a few hundred ms to decode and encode).
import { ImageError, normalizeHere } from './normalize';

self.onmessage = async (e: MessageEvent<{ id: number; file: Blob }>) => {
  const { id, file } = e.data;
  try { self.postMessage({ id, ok: await normalizeHere(file) }); }
  catch (err) { self.postMessage({ id, error: err instanceof Error ? err.message : String(err), user: err instanceof ImageError }); }
};
