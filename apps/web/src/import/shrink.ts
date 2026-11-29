// Readies a picture for a hot spot question: any picture the browser can open goes in, and a
// PNG, JPEG or WebP of at most 300 KB (or the SVG as it is) comes out, at the sharpest size that
// fits. The import check holds every picture to the same 300 KB, and an SVG to a viewBox on its
// <svg> element, so the places land in the same spot on every screen; an SVG without one is drawn
// into a PNG or JPEG instead.

import type { PictureSource } from "./marking";

/** The largest picture a question may carry, after base64 decoding (the server's imageMaxBytes). */
export const PICTURE_MAX_BYTES = 300 * 1024;
/** A picture is never kept larger than this on its long side: sharper than any screen shows it in a question. */
const LONG_SIDE_MAX = 2400;
/** Below this on its long side a picture is too small to mark, so the shrinking stops. */
const LONG_SIDE_MIN = 320;
/** JPEG qualities tried at each size, best first, before the size steps down. */
const QUALITIES = [0.9, 0.82, 0.74];

export interface PreparedPicture {
  source: PictureSource;
  /** What an img tag draws. */
  url: string;
  width: number;
  height: number;
  bytes: number;
  /** What the tool says it did: "kept as it is, 62 KB" or "shrunk to 1200 px, 96 KB". */
  note: string;
}

export class PictureError extends Error {}

const RASTER_TYPES = ["image/png", "image/jpeg", "image/webp"];

/**
 * The picture as the question file will carry it. Refuses with a sentence the screen shows as it
 * is. An SVG with a viewBox stays markup; whether its markup is safe to carry is the import check's
 * to say.
 */
export async function preparePicture(file: File): Promise<PreparedPicture> {
  const isSvg = file.type === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg");
  if (isSvg) {
    const svg = (await file.text()).trim();
    const bytes = new TextEncoder().encode(svg).length;
    if (bytes <= PICTURE_MAX_BYTES && hasViewBox(svg)) {
      const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
      const image = await load(url);
      return { source: { svg }, url, width: image.naturalWidth, height: image.naturalHeight, bytes, note: `kept as it is, ${kb(bytes)}` };
    }
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await load(objectUrl);
    const longSide = Math.max(image.naturalWidth, image.naturalHeight);
    if (RASTER_TYPES.includes(file.type) && file.size <= PICTURE_MAX_BYTES && longSide <= LONG_SIDE_MAX) {
      const url = await dataUrl(file);
      return { source: { src: url }, url, width: image.naturalWidth, height: image.naturalHeight, bytes: file.size, note: `kept as it is, ${kb(file.size)}` };
    }
    return await shrink(image, isSvg ? "drawn at" : "shrunk to");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * The largest size, from the picture's own down, at which a PNG or a good JPEG fits the limit. A
 * PNG keeps a drawing's lines exact, so it is tried first at each size; a photo fits as a JPEG.
 */
async function shrink(image: HTMLImageElement, done: "shrunk to" | "drawn at"): Promise<PreparedPicture> {
  const ratio = image.naturalWidth / image.naturalHeight;
  let longSide = Math.min(LONG_SIDE_MAX, Math.max(image.naturalWidth, image.naturalHeight));
  while (longSide >= LONG_SIDE_MIN) {
    const width = Math.max(1, Math.round(ratio >= 1 ? longSide : longSide * ratio));
    const height = Math.max(1, Math.round(ratio >= 1 ? longSide / ratio : longSide));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new PictureError("This browser could not shrink the picture.");
    // A JPEG has no transparency, and questions draw pictures on white, so the backing is white.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, width, height);
    const tries: [string, number | undefined][] = [["image/png", undefined], ...QUALITIES.map((quality): [string, number] => ["image/jpeg", quality])];
    for (const [type, quality] of tries) {
      const blob = await encode(canvas, type, quality);
      if (blob && blob.size <= PICTURE_MAX_BYTES) {
        const url = await dataUrl(blob);
        return { source: { src: url }, url, width, height, bytes: blob.size, note: `${done} ${String(Math.max(width, height))} px, ${kb(blob.size)}` };
      }
    }
    longSide = Math.floor(longSide * 0.85);
  }
  throw new PictureError("This picture stays over 300 KB even when shrunk. Crop it to the part the question needs and choose it again.");
}

/**
 * Whether the first <svg> start tag in the markup, the outermost, has a viewBox, written `viewBox`
 * as SVG is read as XML: the import check's test, step for step.
 */
export function hasViewBox(svg: string): boolean {
  const root = /<svg\b[^>]*>/.exec(svg)?.[0] ?? "";
  return /\sviewBox\s*=/.test(root);
}

function encode(canvas: HTMLCanvasElement, type: string, quality: number | undefined): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        // A browser that cannot write the type writes a PNG instead; that is not the JPEG asked for.
        resolve(blob?.type === type ? blob : null);
      },
      type,
      quality,
    );
  });
}

function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new PictureError("The picture could not be read."));
    };
    reader.onerror = () => {
      reject(new PictureError("The picture could not be read."));
    };
    reader.readAsDataURL(blob);
  });
}

/** The picture decoded, as any picture the browser can show: an SVG, a photo from a phone, a screenshot. */
function load(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      if (image.naturalWidth > 0 && image.naturalHeight > 0) resolve(image);
      else reject(new PictureError("This picture has no size to draw at. Choose a PNG, JPEG or WebP picture."));
    };
    image.onerror = () => {
      reject(new PictureError("This picture could not be opened here. Choose a PNG, JPEG, WebP or SVG picture."));
    };
    image.src = url;
  });
}

/** Kilobytes as the tool shows them, rounded up so a picture shown at 300 KB is never over. */
export function kb(bytes: number): string {
  return `${String(Math.ceil(bytes / 1024))} KB`;
}
