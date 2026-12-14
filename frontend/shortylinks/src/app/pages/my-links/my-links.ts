import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService, errorMessage, errorStatus } from '../../core/api.service';
import { CopyFeedback } from '../../core/copy-feedback';
import { formatShortDate, formatWhen, parseLocal, relative, stripScheme } from '../../core/format';
import { LinkStore } from '../../core/link-store.service';
import { LinkStatus, STATUS_LABEL, SavedLink } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { Icon } from '../../shared/icon';
import { Mascot } from '../../shared/mascot';
import { StatusBadge } from '../../shared/status-badge';

type Filter = 'all' | LinkStatus;
const FILTERS: Filter[] = ['all', 'active', 'expired', 'deleted', 'unavailable'];

interface Row {
  link: SavedLink;
  code: string;
  url: string;
  short: string;
  status: LinkStatus;
  clicksLabel: string;
  clicksText: string;
  created: string;
  expires: string;
  expRel: string;
  expText: string;
}

@Component({
  selector: 'sl-my-links-page',
  imports: [Icon, RouterLink, StatusBadge, ConfirmDialog, Mascot, NgTemplateOutlet],
  templateUrl: './my-links.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyLinksPage {
  private readonly api = inject(ApiService);
  private readonly store = inject(LinkStore);
  private readonly toasts = inject(ToastService);
  protected readonly copier = new CopyFeedback();

  protected readonly q = signal('');
  protected readonly filter = signal<Filter>('all');
  protected readonly syncing = signal(false);
  protected readonly syncError = signal<string | null>(null);
  protected readonly confirmDelete = signal<string | null>(null);
  protected readonly confirmClear = signal(false);
  protected readonly deleting = signal(false);

  private readonly now = signal(new Date());

  private readonly all = computed<Row[]>(() => {
    const now = this.now();
    return this.store.links().map((l) => {
      const status = this.store.effectiveStatus(l, now);
      const exp = parseLocal(l.expiresAt);
      const expired = !!exp && exp.getTime() <= now.getTime();
      return {
        link: l,
        code: l.shortCode,
        url: l.originalUrl,
        short: stripScheme(l.originalUrl),
        status,
        clicksLabel: l.clickCount === null || status === 'unavailable' ? '—' : String(l.clickCount),
        clicksText:
          l.clickCount === null || status === 'unavailable'
            ? 'Clicks unknown'
            : l.clickCount === 1
              ? '1 click'
              : `${l.clickCount} clicks`,
        created: formatWhen(parseLocal(l.createdAt), now),
        expires: exp ? formatWhen(exp, now) : 'Never',
        expRel: exp ? relative(exp, now) : '',
        expText: !exp ? 'Never expires' : expired ? `Expired ${formatShortDate(exp)}` : `Expires ${relative(exp, now)}`,
      };
    });
  });

  protected readonly total = computed(() => this.all().length);
  protected readonly countLabel = computed(() => {
    const n = this.total();
    return n === 0 ? 'none saved yet' : n === 1 ? '1 saved' : `${n} saved`;
  });

  protected readonly rows = computed(() => {
    const needle = this.q().trim().toLowerCase();
    const f = this.filter();
    return this.all().filter(
      (r) =>
        (f === 'all' || r.status === f) &&
        (!needle || r.code.toLowerCase().includes(needle) || r.url.toLowerCase().includes(needle)),
    );
  });

  protected readonly filters = computed(() =>
    FILTERS.map((f) => ({
      value: f,
      label: f === 'all' ? 'All' : STATUS_LABEL[f],
      count: this.all().filter((r) => f === 'all' || r.status === f).length,
    })),
  );

  constructor() {
    this.sync();
  }

  /** Refresh status and clicks for every saved link in one request. */
  protected sync(): void {
    const codes = this.store.links().map((l) => l.shortCode);
    this.now.set(new Date());
    if (codes.length === 0) return;
    this.syncing.set(true);
    this.syncError.set(null);
    this.api.statsBatch(codes).subscribe({
      next: (stats) => {
        this.store.syncAll(stats);
        this.syncing.set(false);
      },
      error: (err) => {
        this.syncing.set(false);
        this.syncError.set(errorMessage(err));
      },
    });
  }

  protected setFilter(f: Filter): void {
    this.filter.set(f);
  }

  protected clearFilters(): void {
    this.q.set('');
    this.filter.set('all');
  }

  protected copy(r: Row): void {
    void this.copier.copy(r.link.shortUrl, r.code);
  }

  protected open(r: Row): void {
    window.open(r.link.shortUrl, '_blank', 'noopener');
  }

  protected remove(r: Row): void {
    this.store.remove(r.code);
    this.toasts.info('Removed from history', `${r.code} still works on the server.`);
  }

  protected doDelete(): void {
    const code = this.confirmDelete();
    if (!code) return;
    this.deleting.set(true);
    this.api.delete(code).subscribe({
      next: () => {
        this.deleting.set(false);
        this.confirmDelete.set(null);
        this.store.setStatus(code, 'deleted');
        this.toasts.success('Link deleted', `${code} no longer redirects.`);
      },
      error: (err) => {
        this.deleting.set(false);
        this.confirmDelete.set(null);
        if (errorStatus(err) === 404) {
          this.store.markUnavailable(code);
          this.toasts.error('Link not found', 'The server no longer knows this code.');
        } else {
          this.toasts.error("Couldn't delete link", errorMessage(err));
        }
      },
    });
  }

  protected doClear(): void {
    this.store.clear();
    this.confirmClear.set(false);
    this.clearFilters();
    this.toasts.info('History cleared', 'Your links still work on the server.');
  }
}
