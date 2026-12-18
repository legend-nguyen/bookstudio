// Filters off the main thread: a cropped, already-resized ImageBitmap in, the filtered ImageBitmap out (both transferred).
import type { ImageFilter } from '@bs/shared';
import { filterPixels } from './filters';

self.onmessage = (e: MessageEvent<{ id: number; bmp: ImageBitmap; f: ImageFilter }>) => {
  const { id, bmp, f } = e.data;
  try {
    const cv = new OffscreenCanvas(bmp.width, bmp.height), c = cv.getContext('2d', { willReadFrequently: true })!;
    c.drawImage(bmp, 0, 0); bmp.close();
    const d = c.getImageData(0, 0, cv.width, cv.height); filterPixels(d.data, cv.width, cv.height, f); c.putImageData(d, 0, 0);
    const out = cv.transferToImageBitmap(); (self as unknown as Worker).postMessage({ id, bmp: out }, [out]);
  } catch (err) { self.postMessage({ id, error: String(err) }); } // e.g. a CORS-tainted image: the page draws it unfiltered
};
