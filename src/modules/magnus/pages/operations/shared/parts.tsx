import { cn } from '@lib/cn';
import { saveBlob } from '@lib/download';

export function FormError({ message, className }: { message: string | null | undefined; className?: string }) {
  return message ? <p role="alert" className={cn('m-0 rounded-control border border-danger bg-danger-soft px-3 py-2 text-sm text-danger glow-danger', className)}>{message}</p> : null;
}

/** Save text the browser already holds. It makes no request. */
export function downloadText(text: string, fileName: string, type: string): void {
  saveBlob(new Blob([text], { type }), fileName);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
}
