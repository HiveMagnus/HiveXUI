import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { pollWhileShown } from './visible-poll';

function fakeDocument() {
  const listeners = new Set<() => void>();
  return {
    hidden: false,
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
    show(hidden: boolean) {
      this.hidden = hidden;
      for (const listener of listeners) listener();
    },
    listeners,
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('runs on every tick while shown', () => {
  const run = vi.fn();
  const stop = pollWhileShown(run, 1000, fakeDocument() as unknown as Document);
  vi.advanceTimersByTime(3000);
  expect(run).toHaveBeenCalledTimes(3);
  stop();
});

it('skips ticks while hidden and runs once when shown again', () => {
  const run = vi.fn();
  const doc = fakeDocument();
  const stop = pollWhileShown(run, 1000, doc as unknown as Document);
  doc.show(true);
  vi.advanceTimersByTime(5000);
  expect(run).not.toHaveBeenCalled();
  doc.show(false);
  expect(run).toHaveBeenCalledTimes(1);
  // Showing it again without a missed tick in between does not run it.
  doc.show(true);
  doc.show(false);
  expect(run).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(1000);
  expect(run).toHaveBeenCalledTimes(2);
  stop();
});

it('stops the timer and the listener', () => {
  const run = vi.fn();
  const doc = fakeDocument();
  const stop = pollWhileShown(run, 1000, doc as unknown as Document);
  stop();
  vi.advanceTimersByTime(5000);
  expect(run).not.toHaveBeenCalled();
  expect(doc.listeners.size).toBe(0);
});
