// Kompres foto di browser sebelum upload (SPEC 10.3 langkah 1): FULL 1600 px dan THUMB 400 px, masing-masing ≤ 200 KB.
// WebP kalau canvas.toBlob mendukung; kalau tidak (Safari iOS lama), JPEG dengan batas yang sama (DECISIONS D43).

export const FULL_MAX_SIDE = 1600;
export const THUMB_MAX_SIDE = 400;
export const MAX_BYTES = 200 * 1024;

export type CompressedImage = { blob: Blob; type: "image/webp" | "image/jpeg"; width: number; height: number };

/** Ukuran tujuan dengan sisi terpanjang ≤ maxSide, rasio tetap. */
export function fitSize(width: number, height: number, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

let webpSupport: boolean | null = null;
async function supportsWebp(): Promise<boolean> {
  if (webpSupport !== null) return webpSupport;
  const c = document.createElement("canvas");
  c.width = c.height = 2;
  const blob = await toBlob(c, "image/webp", 0.8);
  webpSupport = blob?.type === "image/webp";
  return webpSupport;
}

async function encode(source: ImageBitmap, maxSide: number): Promise<CompressedImage> {
  const { width, height } = fitSize(source.width, source.height, maxSide);
  const type = (await supportsWebp()) ? "image/webp" : "image/jpeg";
  let w = width;
  let h = height;
  // Turunkan kualitas dulu, lalu ukuran, sampai ≤ 200 KB.
  for (let attempt = 0; attempt < 8; attempt++) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas tidak tersedia");
    ctx.drawImage(source, 0, 0, w, h);
    for (const quality of [0.82, 0.7, 0.58, 0.46]) {
      const blob = await toBlob(canvas, type, quality);
      if (blob && blob.size <= MAX_BYTES) return { blob, type, width: w, height: h };
    }
    w = Math.round(w * 0.8);
    h = Math.round(h * 0.8);
  }
  throw new Error("Foto terlalu besar untuk dikompres.");
}

export async function compressPhoto(file: File): Promise<{ full: CompressedImage; thumb: CompressedImage }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const full = await encode(bitmap, FULL_MAX_SIDE);
    const thumb = await encode(bitmap, THUMB_MAX_SIDE);
    return { full, thumb };
  } finally {
    bitmap.close();
  }
}
