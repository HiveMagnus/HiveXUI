type VisibilityDocument = Pick<Document, 'hidden' | 'addEventListener' | 'removeEventListener'>;

/**
 * Calls `run` every `ms` while the tab is shown. A hidden tab skips its calls, and the first one it
 * missed runs as soon as the tab is shown again, so a tab left in the background makes no requests.
 * Returns the function that stops it.
 */
export function pollWhileShown(run: () => void, ms: number, doc: VisibilityDocument = document): () => void {
  let missed = false;
  const timer = setInterval(() => {
    if (doc.hidden) missed = true;
    else run();
  }, ms);
  const shown = () => {
    if (doc.hidden || !missed) return;
    missed = false;
    run();
  };
  doc.addEventListener('visibilitychange', shown);
  return () => {
    clearInterval(timer);
    doc.removeEventListener('visibilitychange', shown);
  };
}
