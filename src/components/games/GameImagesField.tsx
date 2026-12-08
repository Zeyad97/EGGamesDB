"use client";

import { useState, type ChangeEvent } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import toast from "react-hot-toast";
import { ImagePlus, Trash2, Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { GAME_ASSETS_BUCKET } from "@/lib/validators/game";
import type { Screenshot } from "@/types";

/** Stays under the bucket's 10 MB limit (migration 007) and keeps pages light. */
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_SCREENSHOTS = 20;
/** Narrower images look blurry in the store layout. */
const MIN_COVER_WIDTH = 600;
const MIN_SCREENSHOT_WIDTH = 640;

async function imageWidth(file: File): Promise<number> {
  try {
    const bitmap = await createImageBitmap(file);
    const width = bitmap.width;
    bitmap.close();
    return width;
  } catch {
    return 0;
  }
}

interface GameImagesFieldProps {
  headerImage: string;
  onHeaderImage: (url: string) => void;
  screenshots: Screenshot[];
  onScreenshots: (next: Screenshot[]) => void;
  onUploadingChange: (uploading: boolean) => void;
}

/**
 * Cover image and screenshots for the submit form. Imported store images show
 * here too and can be removed; new images upload to the game-assets bucket in
 * the user's own folder (the storage policy only allows that folder).
 */
export function GameImagesField({ headerImage, onHeaderImage, screenshots, onScreenshots, onUploadingChange }: GameImagesFieldProps) {
  const t = useTranslations("submission");
  const [busy, setBusy] = useState<"cover" | "screens" | null>(null);

  const upload = async (file: File, minWidth: number): Promise<string | null> => {
    if (!TYPES[file.type]) { toast.error(t("image_type_error")); return null; }
    if (file.size > MAX_BYTES) { toast.error(t("image_size_error", { name: file.name })); return null; }
    const width = await imageWidth(file);
    if (width && width < minWidth) { toast.error(t("image_small_error", { name: file.name, width: minWidth })); return null; }
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { toast.error(t("image_login_error")); return null; }
    const path = `${user.id}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${TYPES[file.type]}`;
    const { error } = await supabase.storage.from(GAME_ASSETS_BUCKET).upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
    if (error) { toast.error(t("image_upload_failed", { message: error.message })); return null; }
    return supabase.storage.from(GAME_ASSETS_BUCKET).getPublicUrl(path).data.publicUrl;
  };

  const start = (kind: "cover" | "screens") => { setBusy(kind); onUploadingChange(true); };
  const finish = () => { setBusy(null); onUploadingChange(false); };

  const handleCover = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    start("cover");
    const url = await upload(file, MIN_COVER_WIDTH);
    finish();
    if (url) onHeaderImage(url);
  };

  const handleScreens = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;
    const room = MAX_SCREENSHOTS - screenshots.length;
    if (room <= 0) { toast.error(t("screenshot_limit")); return; }
    if (files.length > room) toast.error(t("screenshot_limit"));
    start("screens");
    const added: Screenshot[] = [];
    for (const file of files.slice(0, room)) {
      const url = await upload(file, MIN_SCREENSHOT_WIDTH);
      if (url) added.push({ id: `upload-${crypto.randomUUID()}`, path_full: url, path_thumbnail: url });
    }
    finish();
    if (added.length) onScreenshots([...screenshots, ...added]);
  };

  const uploadButton = "inline-flex h-9 cursor-pointer items-center gap-2 border border-eg-border bg-eg-surface px-3 text-[13px] text-eg-text transition-colors hover:border-eg-border-strong";

  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 block text-sm font-medium text-eg-text-sub">{t("cover_image")}</p>
        {headerImage ? (
          <div className="relative mb-2 aspect-[460/215] w-full max-w-md overflow-hidden border border-eg-border">
            <Image src={headerImage} alt={t("header_preview")} fill sizes="448px" className="object-cover" />
            <button type="button" onClick={() => onHeaderImage("")} aria-label={t("remove_cover")} className="absolute end-2 top-2 rounded bg-black/70 p-1.5 text-white hover:bg-eg-red"><Trash2 size={14} /></button>
          </div>
        ) : null}
        <label className={`${uploadButton} ${busy ? "pointer-events-none opacity-60" : ""}`}>
          <Upload size={14} aria-hidden="true" />
          {busy === "cover" ? t("uploading") : headerImage ? t("replace_cover") : t("upload_cover")}
          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={!!busy} onChange={handleCover} />
        </label>
        <p className="mt-1 text-xs text-eg-muted">{t("cover_hint")}</p>
      </div>

      <div>
        <p className="mb-2 block text-sm font-medium text-eg-text-sub">{t("screenshots_label", { count: screenshots.length, max: MAX_SCREENSHOTS })}</p>
        {screenshots.length > 0 && (
          <ul className="mb-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {screenshots.map((shot, index) => (
              <li key={shot.id ?? shot.path_full} className="relative aspect-video overflow-hidden border border-eg-border">
                <Image src={shot.path_thumbnail} alt={t("screenshot_preview", { index: index + 1 })} fill sizes="200px" className="object-cover" />
                <button type="button" onClick={() => onScreenshots(screenshots.filter((_, i) => i !== index))} aria-label={t("remove_screenshot", { index: index + 1 })} className="absolute end-1.5 top-1.5 rounded bg-black/70 p-1 text-white hover:bg-eg-red"><Trash2 size={12} /></button>
              </li>
            ))}
          </ul>
        )}
        <label className={`${uploadButton} ${busy || screenshots.length >= MAX_SCREENSHOTS ? "pointer-events-none opacity-60" : ""}`}>
          <ImagePlus size={14} aria-hidden="true" />
          {busy === "screens" ? t("uploading") : t("add_screenshots")}
          <input type="file" multiple accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={!!busy || screenshots.length >= MAX_SCREENSHOTS} onChange={handleScreens} />
        </label>
        <p className="mt-1 text-xs text-eg-muted">{t("screenshots_hint")}</p>
      </div>
    </div>
  );
}
