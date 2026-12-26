import { FileText, Image as ImageIcon, Paperclip, X } from 'lucide-react';
import { type ChangeEvent, useRef } from 'react';
import type { UploadedAttachment } from '../types/udamo';
import { formatBytes, readUploadedFile } from '../utils/fileHelpers';

interface AttachmentPickerProps {
  attachment: UploadedAttachment | null;
  onChange: (file: UploadedAttachment | null) => void;
  onError: (message: string) => void;
  compact?: boolean;
  disabled?: boolean;
}

export function AttachmentPicker({
  attachment,
  onChange,
  onError,
  compact = false,
  disabled = false,
}: AttachmentPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const parsed = await readUploadedFile(file);
      onChange(parsed);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to load file.');
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        ref={inputRef}
        type="file"
        accept=".txt,.md,.pdf,image/png,image/jpeg,image/webp,image/gif"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Upload text, PDF, or image file"
        disabled={disabled}
      />

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={disabled}
        className="ud-btn-secondary inline-flex items-center gap-2 px-3 py-2 text-xs sm:text-sm whitespace-nowrap cursor-pointer"
      >
        <Paperclip className="w-4 h-4 text-[var(--ud-olive)] shrink-0" aria-hidden="true" />
        <span>{compact ? 'Upload file' : 'Upload .txt, .pdf or image'}</span>
      </button>

      {attachment && (
        <div className="inline-flex items-center gap-2 rounded-[var(--ud-radius-sm)] border border-[var(--ud-border)] bg-[var(--ud-highlight)] px-3 py-1.5 text-xs text-[var(--ud-highlight-fg)] max-w-full">
          {attachment.kind === 'image' ? (
            <ImageIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )}
          <span className="truncate max-w-[180px] font-medium">{attachment.name}</span>
          <span className="opacity-75 whitespace-nowrap tabular-nums">
            {formatBytes(attachment.sizeBytes)}
          </span>
          <button
            type="button"
            onClick={() => onChange(null)}
            aria-label={`Remove attachment ${attachment.name}`}
            className="rounded p-0.5 hover:bg-[var(--ud-surface)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
