"use client";

import { useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const MAX_BYTES = 5 * 1024 * 1024;

/** Compresses the photo in the browser, uploads it to Storage, and puts the path in a hidden input. */
export function PhotoInput({ userId, name = "photo_path" }: { userId: string; name?: string }) {
  const [path, setPath] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) return setStatus("Please choose a photo.");
    setStatus("Compressing…");
    try {
      const { default: imageCompression } = await import("browser-image-compression");
      const small = await imageCompression(file, { maxSizeMB: 1, maxWidthOrHeight: 1600, useWebWorker: true, fileType: "image/jpeg" });
      if (small.size > MAX_BYTES) return setStatus("That photo is over 5 MB even after compression.");
      setStatus("Uploading…");
      const key = `${userId}/${crypto.randomUUID()}.jpg`;
      const { error } = await createClient().storage.from("issue-photos").upload(key, small, { contentType: "image/jpeg" });
      if (error) throw error;
      setPath(key);
      setPreview(URL.createObjectURL(small));
      setStatus(null);
    } catch {
      setStatus("Upload failed. You can submit without a photo.");
    }
  }

  function clear() {
    setPath("");
    setPreview(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div className="space-y-2">
      <input type="hidden" name={name} value={path} />
      {preview ? (
        <div className="relative inline-block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="Photo to attach" className="h-32 rounded-md border object-cover" />
          <button type="button" onClick={clear} className="absolute -right-2 -top-2 rounded-full bg-black p-1 text-white" aria-label="Remove photo">
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-dashed border-neutral-400 px-3 py-2 font-medium focus-within:ring-2 focus-within:ring-accent">
          <Camera className="size-5" aria-hidden />
          Add a photo <span className="font-normal text-neutral-600">(optional, max 5 MB)</span>
          <input ref={inputRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={onChange} />
        </label>
      )}
      {status && <p role="status" className="text-sm text-neutral-700">{status}</p>}
    </div>
  );
}
