/**
 * Client-side image compression for Owner Add Property photos.
 *
 * Enforces a strict 1 MB (1,048,576 bytes) final size limit per photo while
 * preserving aspect ratio, transparency (when present), and visual quality.
 */

export const MAX_COMPRESSED_PHOTO_BYTES = 1024 * 1024; // 1 MB

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_EXT_RE = /\.(jpe?g|png|webp)$/i;

const MAX_INITIAL_DIMENSION = 2048;
const SCALE_FACTORS = [1, 0.85, 0.7, 0.55, 0.4, 0.3] as const;
const QUALITY_STEPS = [0.88, 0.78, 0.68, 0.58, 0.48, 0.38] as const;

export interface CompressedPhotoResult {
  file: File;
  blob: Blob;
  filename: string;
  mimeType: string;
  compressed: boolean;
  originalBytes: number;
  finalBytes: number;
}

export interface ImageCompressionAdapter {
  loadImage(blob: Blob): Promise<{
    width: number;
    height: number;
    hasAlpha: () => boolean;
    drawToBlob: (targetWidth: number, targetHeight: number, mimeType: string, quality?: number) => Promise<Blob>;
    dispose?: () => void;
  }>;
}

export function normalizePhotoMime(file: Pick<File, 'type' | 'name'>): string | null {
  const rawType = (file.type || '').toLowerCase().split(';')[0].trim();
  if (rawType === 'image/jpg') return 'image/jpeg';
  if (ALLOWED_MIME_TYPES.has(rawType)) return rawType;

  const name = (file.name || '').toLowerCase();
  if (/\.jpe?g$/.test(name)) return 'image/jpeg';
  if (/\.png$/.test(name)) return 'image/png';
  if (/\.webp$/.test(name)) return 'image/webp';
  return null;
}

export function isSupportedPhotoFile(file: Pick<File, 'type' | 'name'>): boolean {
  const typeOk = Boolean(file.type && ALLOWED_MIME_TYPES.has(file.type.toLowerCase().split(';')[0].trim()));
  const extOk = ALLOWED_EXT_RE.test(file.name || '');
  return typeOk || extOk;
}

function replaceFileExtension(filename: string, mimeType: string): string {
  const ext = mimeType === 'image/png' ? '.png' : mimeType === 'image/webp' ? '.webp' : '.jpg';
  const base = (filename || 'photo').replace(/\.[^.]+$/, '');
  return `${base}${ext}`;
}

function createBrowserCompressionAdapter(): ImageCompressionAdapter {
  return {
    async loadImage(blob: Blob) {
      const objectUrl = URL.createObjectURL(blob);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Could not decode image file.'));
          el.src = objectUrl;
        });
        const width = img.naturalWidth || img.width;
        const height = img.naturalHeight || img.height;
        if (!width || !height) {
          throw new Error('Image has invalid dimensions.');
        }

        const hasAlpha = (): boolean => {
          try {
            const sampleW = Math.min(width, 128);
            const sampleH = Math.min(height, 128);
            const canvas = document.createElement('canvas');
            canvas.width = sampleW;
            canvas.height = sampleH;
            const ctx = canvas.getContext('2d');
            if (!ctx) return true;
            ctx.drawImage(img, 0, 0, sampleW, sampleH);
            const data = ctx.getImageData(0, 0, sampleW, sampleH).data;
            for (let i = 3; i < data.length; i += 4) {
              if (data[i] < 255) return true;
            }
            return false;
          } catch {
            return true;
          }
        };

        const drawToBlob = (
          targetWidth: number,
          targetHeight: number,
          mimeType: string,
          quality?: number,
        ): Promise<Blob> =>
          new Promise((resolve, reject) => {
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(targetWidth));
            canvas.height = Math.max(1, Math.round(targetHeight));
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              reject(new Error('Canvas 2D context is unavailable.'));
              return;
            }
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            canvas.toBlob(
              (out) => {
                if (!out) {
                  reject(new Error('Failed to encode compressed image.'));
                  return;
                }
                resolve(out);
              },
              mimeType,
              quality,
            );
          });

        return {
          width,
          height,
          hasAlpha,
          drawToBlob,
          dispose: () => URL.revokeObjectURL(objectUrl),
        };
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        throw err;
      }
    },
  };
}

/**
 * Compress an image file so the final Blob is strictly <= 1 MB (1,048,576 bytes).
 * Files already <= 1 MB are returned untouched to avoid unnecessary quality loss.
 */
export async function compressPhotoForUpload(
  file: File,
  options?: {
    maxBytes?: number;
    adapter?: ImageCompressionAdapter;
  },
): Promise<CompressedPhotoResult> {
  const maxBytes = options?.maxBytes ?? MAX_COMPRESSED_PHOTO_BYTES;
  const mime = normalizePhotoMime(file);
  if (!mime || !isSupportedPhotoFile(file)) {
    throw new Error(`${file.name}: Only JPG, PNG, or WEBP images are supported.`);
  }

  if (file.size <= maxBytes) {
    return {
      file,
      blob: file,
      filename: file.name || replaceFileExtension('photo', mime),
      mimeType: mime,
      compressed: false,
      originalBytes: file.size,
      finalBytes: file.size,
    };
  }

  const adapter = options?.adapter ?? createBrowserCompressionAdapter();
  const loaded = await adapter.loadImage(file);

  try {
    const initialScale =
      Math.max(loaded.width, loaded.height) > MAX_INITIAL_DIMENSION
        ? MAX_INITIAL_DIMENSION / Math.max(loaded.width, loaded.height)
        : 1;

    let targetMime = mime;
    if (mime === 'image/png') {
      // Preserve transparency with WEBP when alpha exists; otherwise JPEG compresses far better.
      targetMime = loaded.hasAlpha() ? 'image/webp' : 'image/jpeg';
    }

    const candidateMimes =
      mime === 'image/png' && loaded.hasAlpha()
        ? [targetMime, 'image/png']
        : [targetMime];

    for (const outMime of candidateMimes) {
      const qualities = outMime === 'image/png' ? [undefined] : QUALITY_STEPS;
      for (const factor of SCALE_FACTORS) {
        const w = Math.max(1, Math.round(loaded.width * initialScale * factor));
        const h = Math.max(1, Math.round(loaded.height * initialScale * factor));
        for (const q of qualities) {
          const candidate = await loaded.drawToBlob(w, h, outMime, q);
          if (candidate.size <= maxBytes) {
            const actualMime = candidate.type || outMime;
            const outName = replaceFileExtension(file.name, actualMime);
            const outFile = new File([candidate], outName, { type: actualMime });
            return {
              file: outFile,
              blob: candidate,
              filename: outName,
              mimeType: actualMime,
              compressed: true,
              originalBytes: file.size,
              finalBytes: candidate.size,
            };
          }
        }
      }
    }

    throw new Error(
      `${file.name}: Could not compress image below 1 MB. Please choose a smaller image.`,
    );
  } finally {
    loaded.dispose?.();
  }
}
