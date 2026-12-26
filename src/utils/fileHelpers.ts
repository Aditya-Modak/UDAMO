import { AI_CONFIG } from '../config/ai';
import type { UploadedAttachment } from '../types/udamo';

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function readUploadedFile(file: File): Promise<UploadedAttachment> {
  return new Promise((resolve, reject) => {
    const lowerName = file.name.toLowerCase();
    const rawType = file.type.trim().toLowerCase();
    const inferredImageMime =
      lowerName.endsWith('.png')
        ? 'image/png'
        : lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')
          ? 'image/jpeg'
          : lowerName.endsWith('.webp')
            ? 'image/webp'
            : lowerName.endsWith('.gif')
              ? 'image/gif'
              : '';
    const normalizedImageMime =
      rawType === 'image/jpg' ? 'image/jpeg' : rawType || inferredImageMime;

    const isText =
      rawType.startsWith('text/') ||
      AI_CONFIG.allowedTextExtensions.some((ext) => lowerName.endsWith(ext));
    const isPdf = rawType === 'application/pdf' || lowerName.endsWith('.pdf');
    const isImage =
      (AI_CONFIG.allowedImageMimeTypes as readonly string[]).includes(normalizedImageMime);

    if (!isText && !isPdf && !isImage) {
      reject(new Error('Unsupported file type. Upload a .txt, .md, .csv, .pdf, PNG, JPG, WebP, or GIF file.'));
      return;
    }

    if (file.size > AI_CONFIG.maxAttachmentBytes) {
      reject(new Error(`File is too large (${formatBytes(file.size)}). Maximum allowed size is 8 MB.`));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected file.'));

    if (isText) {
      reader.onload = () => {
        const textContent = typeof reader.result === 'string' ? reader.result : '';
        resolve({
          name: file.name,
          mimeType: file.type || 'text/plain',
          kind: 'text',
          textContent,
          sizeBytes: file.size,
        });
      };
      reader.readAsText(file);
      return;
    }

    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = dataUrl.indexOf(',');
      const dataBase64 = commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : '';
      if (!dataBase64) {
        reject(new Error('Failed to encode the selected file.'));
        return;
      }
      resolve({
        name: file.name,
        mimeType: isPdf ? 'application/pdf' : normalizedImageMime,
        kind: isPdf ? 'pdf' : 'image',
        dataBase64,
        sizeBytes: file.size,
      });
    };
    reader.readAsDataURL(file);
  });
}

export function sanitizeFilename(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'udamo-diagram';
}
