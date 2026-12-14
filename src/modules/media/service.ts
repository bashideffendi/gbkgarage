// Aturan foto (SPEC 10.3). Murni.

/** Kunci thumbnail dari kunci FULL (keduanya memakai id dasar yang sama). */
export function thumbKeyOf(fullKey: string): string {
  return fullKey.replace(/-full\.(webp|jpg)$/, "-thumb.$1");
}

/** URL tampilan lewat /media (redirect ke presigned GET). `t` = token portal untuk pelanggan. */
export function mediaUrl(key: string, token?: string): string {
  return `/media/${key}${token ? `?t=${encodeURIComponent(token)}` : ""}`;
}

export const PUBLIC_MEDIA_KINDS = ["PRODUCT", "CONTENT"] as const;
