import { NextResponse } from "next/server";
import { contentTypeForKey, isLocalStorage, MAX_IMAGE_BYTES, readLocalObject, verifyLocalSignature, writeLocalObject } from "@/lib/storage";

// Pengganti bucket untuk pengembangan/e2e (STORAGE_DRIVER=local, DECISIONS D42). URL ditandatangani HMAC + masa berlaku.

function params(request: Request) {
  const url = new URL(request.url);
  const get = (k: string) => url.searchParams.get(k) ?? "";
  return { key: get("key"), exp: get("exp"), sig: get("sig"), ct: get("ct"), len: get("len") };
}

export async function PUT(request: Request) {
  if (!isLocalStorage()) return new NextResponse(null, { status: 404 });
  const p = params(request);
  if (!verifyLocalSignature({ method: "PUT", ...p })) return new NextResponse("Tanda tangan tidak sah", { status: 403 });
  if (request.headers.get("content-type") !== p.ct) return new NextResponse("Content-Type tidak cocok", { status: 400 });
  const body = new Uint8Array(await request.arrayBuffer());
  if (body.byteLength !== Number(p.len) || body.byteLength > MAX_IMAGE_BYTES) return new NextResponse("Ukuran tidak cocok", { status: 400 });
  await writeLocalObject(p.key, body);
  return new NextResponse(null, { status: 200 });
}

export async function GET(request: Request) {
  if (!isLocalStorage()) return new NextResponse(null, { status: 404 });
  const p = params(request);
  if (!verifyLocalSignature({ method: "GET", key: p.key, exp: p.exp, sig: p.sig })) return new NextResponse(null, { status: 403 });
  const body = await readLocalObject(p.key);
  if (!body) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(body), {
    headers: { "content-type": contentTypeForKey(p.key), "cache-control": "private, max-age=3000" },
  });
}
