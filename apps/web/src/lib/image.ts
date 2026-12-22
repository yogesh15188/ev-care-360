import type { NewAttachment } from '@/store/useAppStore';

/**
 * Downscales large images before upload (max 1920px, JPEG q0.82) to keep
 * complaint evidence light on slow connections and low-end devices.
 * Falls back to the original attachment when the browser cannot decode it.
 */
export async function compressImage(att: NewAttachment, maxSide = 1920, quality = 0.82): Promise<NewAttachment> {
  if (att.kind !== 'image' || !att.preview_url) return att;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('decode failed'));
      el.src = att.preview_url!;
    });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    if (scale >= 1 && att.size_bytes <= 1.5 * 1024 * 1024) return att;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    canvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
    canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob) return att;
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(blob);
    });
    return { ...att, preview_url: dataUrl, mime_type: 'image/jpeg', size_bytes: blob.size, file_name: att.file_name.replace(/\.[^.]+$/, '') + '.jpg' };
  } catch {
    return att;
  }
}
