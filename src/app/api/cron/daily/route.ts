import { NextResponse } from "next/server";
import { isValidCronSecret } from "@/lib/cron";
import { runDaily } from "@/modules/cron/daily";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  if (!isValidCronSecret(request.headers.get("x-cron-secret"))) {
    return NextResponse.json({ error: "Tidak diizinkan." }, { status: 401 });
  }
  try {
    const result = await runDaily();
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    console.error("[cron] daily gagal", error);
    return NextResponse.json({ ok: false, error: "Tugas harian gagal." }, { status: 500 });
  }
}
