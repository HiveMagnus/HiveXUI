/**
 * Save bytes the browser already holds as a file. It makes no request. The object URL is revoked a
 * moment later, not at once: some browsers still read it after `click()` returns.
 */
export function saveBlob(blob: Blob, name: string): void {
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
