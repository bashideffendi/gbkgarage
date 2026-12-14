"use client";

import { CameraIcon, LoaderIcon, RotateCcwIcon, XIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { compressPhoto } from "@/lib/image-compress";
import { cn } from "@/lib/utils";

// Antrean upload foto di browser (SPEC 7.4): kalau sinyal putus, foto tetap di antrean dan dicoba ulang
// otomatis saat online, atau lewat tombol ulangi.

type Job = { id: string; file: File; preview: string; state: "working" | "failed"; error?: string };

export type UploadTarget =
  | { kind: "INSPECTION"; workOrderId: string }
  | { kind: "PROOF"; token: string; portal?: "s" | "o" }
  | { kind: "SETTING"; setting: "payment.accounts" }
  | { kind: "PRODUCT"; productId: string };

/** Kompres di browser → minta presigned URL → PUT FULL + THUMB. Mengembalikan mediaId. */
export async function uploadPhoto(file: File, target: UploadTarget): Promise<string> {
  const { full, thumb } = await compressPhoto(file);
  const sign = await fetch("/api/upload-sign", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      ...target,
      full: { contentType: full.type, bytes: full.blob.size },
      thumb: { contentType: thumb.type, bytes: thumb.blob.size },
      width: full.width,
      height: full.height,
    }),
  });
  const signed = (await sign.json().catch(() => ({}))) as { mediaId?: string; uploads?: { full: string; thumb: string }; error?: string };
  if (!sign.ok || !signed.mediaId || !signed.uploads) throw new Error(signed.error ?? "Gagal menyiapkan upload.");
  const put = (url: string, blob: Blob, type: string) => fetch(url, { method: "PUT", headers: { "content-type": type }, body: blob });
  const [a, b] = await Promise.all([put(signed.uploads.full, full.blob, full.type), put(signed.uploads.thumb, thumb.blob, thumb.type)]);
  if (!a.ok || !b.ok) throw new Error("Upload terputus.");
  return signed.mediaId;
}

export function PhotoUploader({
  workOrderId,
  remaining,
  onUploaded,
  className,
}: {
  workOrderId: string;
  /** Sisa slot foto untuk item ini. */
  remaining: number;
  /** Simpan mediaId ke item (server action). Lempar error kalau gagal. */
  onUploaded: (mediaId: string) => Promise<void>;
  className?: string;
}) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const running = useRef(new Set<string>());

  const run = useCallback(
    async (job: Job) => {
      if (running.current.has(job.id)) return;
      running.current.add(job.id);
      setJobs((list) => list.map((j) => (j.id === job.id ? { ...j, state: "working", error: undefined } : j)));
      try {
        const mediaId = await uploadPhoto(job.file, { kind: "INSPECTION", workOrderId });
        await onUploaded(mediaId);
        setJobs((list) => list.filter((j) => j.id !== job.id));
        URL.revokeObjectURL(job.preview);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Upload gagal.";
        setJobs((list) => list.map((j) => (j.id === job.id ? { ...j, state: "failed", error: message } : j)));
      } finally {
        running.current.delete(job.id);
      }
    },
    [onUploaded, workOrderId],
  );

  // Coba ulang otomatis yang gagal saat koneksi kembali.
  useEffect(() => {
    const retry = () => jobs.filter((j) => j.state === "failed").forEach((j) => void run(j));
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [jobs, run]);

  function onFiles(files: FileList | null) {
    if (!files) return;
    const slots = Math.max(0, remaining - jobs.length);
    const picked = Array.from(files).slice(0, slots);
    if (files.length > slots) toast.error(`Maksimal 4 foto per item. ${slots > 0 ? `${slots} foto diambil.` : ""}`);
    const created = picked.map((file) => ({ id: crypto.randomUUID(), file, preview: URL.createObjectURL(file), state: "working" as const }));
    setJobs((list) => [...list, ...created]);
    created.forEach((job) => void run(job));
    if (input.current) input.current.value = "";
  }

  const disabled = remaining - jobs.length <= 0;

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {jobs.map((job) => (
        <div key={job.id} className="relative size-16 overflow-hidden rounded-md border bg-muted">
          {/* eslint-disable-next-line @next/next/no-img-element -- pratinjau lokal (blob:) */}
          <img src={job.preview} alt="" className={cn("size-full object-cover", job.state === "working" && "opacity-60")} />
          {job.state === "working" ? (
            <LoaderIcon className="absolute inset-0 m-auto size-5 animate-spin text-foreground" aria-label="Mengunggah" />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center gap-1 bg-background/70">
              <button type="button" className="grid size-7 place-items-center rounded-full bg-card" onClick={() => void run(job)} aria-label={`Ulangi upload: ${job.error ?? ""}`}>
                <RotateCcwIcon className="size-4" />
              </button>
              <button
                type="button"
                className="grid size-7 place-items-center rounded-full bg-card"
                onClick={() => setJobs((list) => list.filter((j) => j.id !== job.id))}
                aria-label="Buang foto"
              >
                <XIcon className="size-4" />
              </button>
            </div>
          )}
        </div>
      ))}
      <label
        className={cn(
          "flex h-16 min-w-16 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md border border-dashed px-3 text-[12px] text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground focus-within:ring-3 focus-within:ring-ring/50",
          disabled && "pointer-events-none opacity-50",
        )}
      >
        <CameraIcon className="size-5" aria-hidden />
        Foto
        <input
          ref={input}
          type="file"
          accept="image/*"
          capture="environment"
          multiple
          className="sr-only"
          disabled={disabled}
          onChange={(e) => onFiles(e.target.files)}
          aria-label="Ambil atau pilih foto"
        />
      </label>
      {jobs.some((j) => j.state === "failed") ? <p className="w-full text-[12px] text-urgent">Ada foto yang belum terunggah. Ketuk ulangi, atau tunggu sinyal kembali.</p> : null}
    </div>
  );
}
