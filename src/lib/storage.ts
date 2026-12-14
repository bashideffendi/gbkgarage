import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

// Foto tidak boleh disimpan di DB (CLAUDE.md). Bucket S3 Railway, diakses lewat presigned URL (SPEC 10.3).

export const MAX_IMAGE_BYTES = 200 * 1024;
export const ALLOWED_IMAGE_TYPES = ["image/webp", "image/jpeg"] as const;
export type ImageContentType = (typeof ALLOWED_IMAGE_TYPES)[number];

const UPLOAD_URL_TTL_SECONDS = 5 * 60;
export const DOWNLOAD_URL_TTL_SECONDS = 60 * 60;

type StorageConfig = {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
};

function readConfig(env: NodeJS.ProcessEnv = process.env): StorageConfig | null {
  const { S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = env;
  if (!S3_ENDPOINT || !S3_BUCKET || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) return null;
  return {
    endpoint: S3_ENDPOINT,
    region: S3_REGION || "auto",
    bucket: S3_BUCKET,
    accessKeyId: S3_ACCESS_KEY_ID,
    secretAccessKey: S3_SECRET_ACCESS_KEY,
    forcePathStyle: env.S3_FORCE_PATH_STYLE === "true",
  };
}

// ── Driver lokal (DECISIONS D42) ──
// Hanya untuk pengembangan dan e2e tanpa bucket: STORAGE_DRIVER=local. Disk Railway tidak permanen, jadi jangan dipakai di produksi.
// URL "presigned" diganti URL ke /api/media-local yang ditandatangani HMAC dengan masa berlaku.

export function isLocalStorage(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.STORAGE_DRIVER === "local";
}

function localDir(): string {
  return path.resolve(/*turbopackIgnore: true*/ process.env.LOCAL_STORAGE_DIR || ".data/media");
}

function localSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET dibutuhkan untuk driver penyimpanan lokal.");
  return secret;
}

function signLocal(parts: string[]): string {
  return createHmac("sha256", localSecret()).update(parts.join("|")).digest("base64url");
}

/** Path aman di dalam folder lokal (tolak ../). */
export function localPathFor(key: string): string | null {
  if (!/^[a-z0-9/_.-]+$/i.test(key) || key.includes("..")) return null;
  return path.join(localDir(), key);
}

export function verifyLocalSignature(input: { method: "PUT" | "GET"; key: string; exp: string; ct?: string; len?: string; sig: string }, now = Date.now()): boolean {
  if (!/^\d+$/.test(input.exp) || Number(input.exp) * 1000 < now) return false;
  const expected = Buffer.from(signLocal([input.method, input.key, input.exp, input.ct ?? "", input.len ?? ""]));
  const given = Buffer.from(input.sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

function localUrl(method: "PUT" | "GET", key: string, ttl: number, ct = "", len = ""): string {
  const exp = String(Math.floor(Date.now() / 1000) + ttl);
  const params = new URLSearchParams({ key, exp, sig: signLocal([method, key, exp, ct, len]) });
  if (method === "PUT") {
    params.set("ct", ct);
    params.set("len", len);
  }
  return `/api/media-local?${params.toString()}`;
}

export async function writeLocalObject(key: string, body: Uint8Array): Promise<void> {
  const file = localPathFor(key);
  if (!file) throw new Error("Kunci tidak sah");
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, body);
}

export async function readLocalObject(key: string): Promise<Buffer | null> {
  const file = localPathFor(key);
  if (!file) return null;
  try {
    return await readFile(/*turbopackIgnore: true*/ file);
  } catch {
    return null;
  }
}

export function contentTypeForKey(key: string): string {
  return key.endsWith(".webp") ? "image/webp" : key.endsWith(".jpg") ? "image/jpeg" : "application/octet-stream";
}

export function isStorageConfigured(): boolean {
  return isLocalStorage() || readConfig() !== null;
}

let cached: { client: S3Client; config: StorageConfig } | null = null;

function getStorage() {
  if (cached) return cached;
  const config = readConfig();
  if (!config) throw new Error("Bucket foto belum dikonfigurasi (S3_*).");
  const client = new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    forcePathStyle: config.forcePathStyle,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  });
  cached = { client, config };
  return cached;
}

/** Validasi sebelum presign. Mengembalikan pesan error untuk pengguna, atau null kalau sah. */
export function validateImageUpload(contentType: string, bytes: number): string | null {
  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(contentType)) {
    return "Format foto harus WebP atau JPEG.";
  }
  if (!Number.isInteger(bytes) || bytes <= 0) return "Ukuran foto tidak terbaca.";
  if (bytes > MAX_IMAGE_BYTES) return "Ukuran foto melebihi 200 KB setelah dikompres.";
  return null;
}

/** Kunci objek: "inspection/2026/12/<id>-full.webp" */
export function buildMediaKey(input: {
  kind: string;
  variant: "FULL" | "THUMB";
  id: string;
  contentType: ImageContentType;
  now?: Date;
}): string {
  const now = input.now ?? new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const ext = input.contentType === "image/webp" ? "webp" : "jpg";
  return `${input.kind.toLowerCase()}/${yyyy}/${mm}/${input.id}-${input.variant.toLowerCase()}.${ext}`;
}

/** Presigned PUT. Content-Type dan Content-Length ikut ditandatangani, jadi browser tidak bisa mengganti. */
export async function presignUpload(key: string, contentType: ImageContentType, bytes: number) {
  const problem = validateImageUpload(contentType, bytes);
  if (problem) throw new Error(problem);
  if (isLocalStorage()) return localUrl("PUT", key, UPLOAD_URL_TTL_SECONDS, contentType, String(bytes));
  const { client, config } = getStorage();
  const command = new PutObjectCommand({
    Bucket: config.bucket,
    Key: key,
    ContentType: contentType,
    ContentLength: bytes,
  });
  return getSignedUrl(client, command, {
    expiresIn: UPLOAD_URL_TTL_SECONDS,
    signableHeaders: new Set(["content-type", "content-length"]),
  });
}

export async function presignDownload(key: string, expiresIn = DOWNLOAD_URL_TTL_SECONDS) {
  if (isLocalStorage()) return localUrl("GET", key, expiresIn);
  const { client, config } = getStorage();
  return getSignedUrl(client, new GetObjectCommand({ Bucket: config.bucket, Key: key }), { expiresIn });
}

/** Metadata objek setelah diunggah; null kalau tidak ada. */
export async function headObject(key: string) {
  if (isLocalStorage()) {
    const file = localPathFor(key);
    if (!file) return null;
    try {
      const st = await stat(/*turbopackIgnore: true*/ file);
      return { contentType: contentTypeForKey(key), bytes: st.size };
    } catch {
      return null;
    }
  }
  const { client, config } = getStorage();
  try {
    const res = await client.send(new HeadObjectCommand({ Bucket: config.bucket, Key: key }));
    return { contentType: res.ContentType ?? "", bytes: res.ContentLength ?? 0 };
  } catch {
    return null;
  }
}

export async function deleteObject(key: string) {
  if (isLocalStorage()) {
    const file = localPathFor(key);
    if (file) await rm(file, { force: true });
    return;
  }
  const { client, config } = getStorage();
  await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
}
