import { Injectable, computed, signal } from '@angular/core';
import { LinkStatus, SavedLink, ShortenResponse, UrlStats, toLinkStatus } from './models';
import { parseLocal } from './format';

const KEY = 'shortylinks.history.v1';

/**
 * Links created in this browser. The API has no "list my links" endpoint and
 * keeps data in memory, so the browser is the only place a history can live.
 */
@Injectable({ providedIn: 'root' })
export class LinkStore {
  private readonly _links = signal<SavedLink[]>(this.load());
  readonly links = this._links.asReadonly();
  readonly count = computed(() => this._links().length);

  constructor() {
    // Keep tabs in step with each other.
    window.addEventListener('storage', (e) => {
      if (e.key === KEY) this._links.set(this.load());
    });
  }

  get(code: string): SavedLink | undefined {
    return this._links().find((l) => l.shortCode === code);
  }

  addCreated(r: ShortenResponse): void {
    const link: SavedLink = {
      shortCode: r.shortCode,
      shortUrl: r.shortUrl,
      originalUrl: r.originalUrl,
      createdAt: r.createdAt,
      expiresAt: r.expiresAt,
      clickCount: 0,
      status: 'active',
      syncedAt: new Date().toISOString(),
    };
    this.update((all) => [link, ...all.filter((l) => l.shortCode !== r.shortCode)]);
  }

  /** Apply a batch of server stats; codes missing from it become `unavailable`. */
  syncAll(stats: UrlStats[]): void {
    const byCode = new Map(stats.map((s) => [s.shortCode, s]));
    const now = new Date().toISOString();
    this.update((all) =>
      all.map((l) => {
        const s = byCode.get(l.shortCode);
        if (!s) return { ...l, status: 'unavailable' as LinkStatus, syncedAt: now };
        return this.merge(l, s, now);
      }),
    );
  }

  /** Apply one link's stats, if the link is in history. */
  syncOne(stats: UrlStats | { shortCode: string; status: UrlStats['status']; clickCount: number; expiresAt: string | null }): void {
    const now = new Date().toISOString();
    this.update((all) => all.map((l) => (l.shortCode === stats.shortCode ? this.merge(l, stats, now) : l)));
  }

  markUnavailable(code: string): void {
    this.setStatus(code, 'unavailable');
  }

  setStatus(code: string, status: LinkStatus): void {
    this.update((all) => all.map((l) => (l.shortCode === code ? { ...l, status } : l)));
  }

  remove(code: string): void {
    this.update((all) => all.filter((l) => l.shortCode !== code));
  }

  clear(): void {
    this.update(() => []);
  }

  /** Status to show: the server's, or "expired" once the expiry passes locally. */
  effectiveStatus(l: SavedLink, now = new Date()): LinkStatus {
    if (l.status === 'active') {
      const exp = parseLocal(l.expiresAt);
      if (exp && exp.getTime() <= now.getTime()) return 'expired';
    }
    return l.status;
  }

  private merge(
    l: SavedLink,
    s: { status: UrlStats['status']; clickCount: number; expiresAt: string | null },
    now: string,
  ): SavedLink {
    return { ...l, status: toLinkStatus(s.status), clickCount: s.clickCount, expiresAt: s.expiresAt, syncedAt: now };
  }

  private update(fn: (all: SavedLink[]) => SavedLink[]): void {
    const next = fn(this._links());
    this._links.set(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* storage full or blocked: keep the in-memory copy */
    }
  }

  private load(): SavedLink[] {
    try {
      const raw = localStorage.getItem(KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
}
