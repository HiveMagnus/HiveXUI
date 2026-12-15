import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { hiveEvent } from '../inbox/test-fixtures';
import { AttentionCard, urgentUnread } from './attention';

const card = (waiting: { products: number; approvals: number; alerts: number }) => renderToStaticMarkup(<AttentionCard waiting={waiting} />);

describe('what the overview says needs attention', () => {
  it('never says nothing is waiting while an Agent server waits for approval', () => {
    const page = card({ products: 0, approvals: 1, alerts: 0 });
    expect(page).not.toContain('nothing is waiting on you');
    expect(page).toContain('1 Agent server');
    expect(page).toContain('/?page=agent-servers');
  });
  it('adds products, approvals and alerts up, and says nothing is waiting only at zero', () => {
    const page = card({ products: 1, approvals: 2, alerts: 3 });
    expect(page).toContain('>6<');
    expect(page).toContain('1 product');
    expect(page).toContain('3 unread alerts');
    expect(card({ products: 0, approvals: 0, alerts: 0 })).toContain('nothing is waiting on you');
  });
  it('counts unread warnings and critical events, not information', () => {
    const events = [hiveEvent('magnus', 1, 1, { severity: 'critical' }), hiveEvent('magnus', 2, 2, { severity: 'warning' }), hiveEvent('magnus', 3, 3, { severity: 'info' })];
    expect(urgentUnread({ events, read: { seen: {}, magnusRead: new Map() } })).toBe(2);
    const { occurredAt, id } = events[0]!;
    expect(urgentUnread({ events, read: { seen: { magnus: { occurredAt, id } }, magnusRead: new Map() } })).toBe(1);
  });
});
