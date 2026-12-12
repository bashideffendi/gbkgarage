import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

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

export function isStorageConfigured(): boolean {
  return readConfig() !== null;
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
  const { client, config } = getStorage();
  return getSignedUrl(client, new GetObjectCommand({ Bucket: config.bucket, Key: key }), { expiresIn });
}

/** Metadata objek setelah diunggah; null kalau tidak ada. */
export async function headObject(key: string) {
  const { client, config } = getStorage();
  try {
    const res = await client.send(new HeadObjectCommand({ Bucket: config.bucket, Key: key }));
    return { contentType: res.ContentType ?? "", bytes: res.ContentLength ?? 0 };
  } catch {
    return null;
  }
}

export async function deleteObject(key: string) {
  const { client, config } = getStorage();
  await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
}
