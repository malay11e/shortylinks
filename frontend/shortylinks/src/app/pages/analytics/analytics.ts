import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiService, errorMessage, errorStatus } from '../../core/api.service';
import { API_DISPLAY } from '../../core/config';
import { CopyFeedback } from '../../core/copy-feedback';
import {
  dayKey,
  distance,
  formatFull,
  formatShortDate,
  formatStamp,
  formatTime,
  hourLabel,
  isSameDay,
  parseLocal,
  parseUserAgent,
  referrerHost,
  relative,
  stripScheme,
} from '../../core/format';
import { LinkStore } from '../../core/link-store.service';
import { LinkStatus, UrlAnalytics, toLinkStatus } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { Icon } from '../../shared/icon';
import { Mascot } from '../../shared/mascot';
import { StatusBadge } from '../../shared/status-badge';

const REFRESH_MS = 30_000;
const DAY_MS = 86_400_000;

interface Bar {
  v: number;
  h: number;
  lab: string;
  title: string;
  peak: boolean;
}

/** Round a chart's top up to an even number so the half-way gridline is whole. */
function niceMax(max: number): number {
  if (max <= 2) return 2;
  return Math.ceil(max / 2) * 2;
}

@Component({
  selector: 'sl-analytics-page',
  imports: [Icon, RouterLink, StatusBadge, ConfirmDialog, Mascot],
  templateUrl: './analytics.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnalyticsPage {
  private readonly api = inject(ApiService);
  private readonly store = inject(LinkStore);
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly copier = new CopyFeedback();
  protected readonly apiDisplay = API_DISPLAY;

  /** Route param `:code`. */
  readonly code = input.required<string>();

  protected readonly data = signal<UrlAnalytics | null>(null);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly updatedAt = signal<Date | null>(null);
  protected readonly confirming = signal(false);
  protected readonly deleting = signal(false);
  private readonly now = signal(new Date());

  // ----- header -----
  protected readonly status = computed<LinkStatus>(() => {
    const d = this.data();
    if (!d) return 'active';
    const s = toLinkStatus(d.status);
    const exp = parseLocal(d.expiresAt);
    if (s === 'active' && exp && exp.getTime() <= this.now().getTime()) return 'expired';
    return s;
  });
  protected readonly readOnly = computed(() => this.status() !== 'active');
  protected readonly shortHost = computed(() => {
    const d = this.data();
    if (!d) return '';
    const s = stripScheme(d.shortUrl);
    return s.slice(0, s.length - d.shortCode.length);
  });
  protected readonly origShort = computed(() => stripScheme(this.data()?.originalUrl ?? ''));
  private readonly created = computed(() => parseLocal(this.data()?.createdAt));
  private readonly expires = computed(() => parseLocal(this.data()?.expiresAt));
  protected readonly createdLabel = computed(() => formatFull(this.created()));
  protected readonly expiryLabel = computed(() => {
    const exp = this.expires();
    if (!exp) return 'Never expires';
    if (exp.getTime() <= this.now().getTime()) return `Expired ${formatFull(exp)}`;
    return `Expires ${formatFull(exp)} · ${relative(exp, this.now())}`;
  });
  protected readonly updatedLabel = computed(() => {
    const u = this.updatedAt();
    if (!u) return '';
    const r = relative(u, this.now());
    return r === 'just now' ? 'Updated just now' : `Updated ${r}`;
  });

  // ----- KPIs -----
  protected readonly total = computed(() => this.data()?.totalClicks ?? 0);
  protected readonly hasClicks = computed(() => this.total() > 0);

  protected readonly kpiToday = computed(() => {
    const d = this.data();
    const now = this.now();
    const today = d?.clicksByDay[dayKey(now)] ?? 0;
    const y = new Date(now.getTime() - DAY_MS);
    const yesterday = d?.clicksByDay[dayKey(y)] ?? 0;
    const created = this.created();
    let sub: string;
    if (created && isSameDay(created, now)) sub = today === 0 ? 'Nothing yet today' : 'Created today';
    else sub = `${yesterday} yesterday`;
    return { value: today, sub };
  });

  protected readonly kpiTotalSub = computed(() => {
    const c = this.created();
    if (!c) return '';
    return isSameDay(c, this.now()) ? `Since today, ${formatTime(c)}` : `Since ${formatShortDate(c)}`;
  });

  protected readonly hourValues = computed(() => {
    const byHour = this.data()?.clicksByHour ?? {};
    return Array.from({ length: 24 }, (_, h) => byHour[`${h}:00`] ?? 0);
  });

  protected readonly kpiPeak = computed(() => {
    const vals = this.hourValues();
    const max = Math.max(...vals);
    if (max === 0) return { value: '—', sub: 'Shows after the first click' };
    const h = vals.indexOf(max);
    return {
      value: hourLabel(h),
      sub: `${max} ${max === 1 ? 'click' : 'clicks'} between ${h}:00 and ${h}:59`,
    };
  });

  protected readonly kpi4 = computed(() => {
    const exp = this.expires();
    const now = this.now();
    const status = this.status();
    if (exp && status === 'active') {
      return { label: 'Time left', value: distance(exp.getTime() - now.getTime()), sub: `Expires ${formatShortDate(exp)}, ${formatTime(exp)}` };
    }
    const c = this.created();
    const days = c ? Math.max(1, Math.floor((now.getTime() - c.getTime()) / DAY_MS) + 1) : 0;
    const sub = status === 'deleted' ? 'Deleted · read-only' : status === 'expired' ? 'Expired · read-only' : 'Never expires';
    return { label: 'Days active', value: String(days), sub };
  });

  // ----- charts -----
  protected readonly days = computed(() => {
    const d = this.data();
    const now = this.now();
    const created = this.created() ?? now;
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const createdDay = new Date(created.getFullYear(), created.getMonth(), created.getDate());
    const span = Math.round((end.getTime() - createdDay.getTime()) / DAY_MS) + 1;
    const n = Math.min(14, Math.max(7, span));
    const dates = Array.from({ length: n }, (_, i) => new Date(end.getFullYear(), end.getMonth(), end.getDate() - (n - 1 - i)));
    const vals = dates.map((dt) => d?.clicksByDay[dayKey(dt)] ?? 0);
    const max = Math.max(...vals);
    const top = niceMax(max);
    const bars: Bar[] = dates.map((dt, i) => ({
      v: vals[i],
      h: (vals[i] / top) * 100,
      lab: String(dt.getDate()),
      title: formatShortDate(dt, true),
      peak: max > 0 && vals[i] === max,
    }));
    const range = `${formatShortDate(dates[0])} – ${formatShortDate(dates[n - 1])}`;
    return { bars, top, range };
  });

  protected readonly hours = computed(() => {
    const vals = this.hourValues();
    const max = Math.max(...vals);
    const top = niceMax(max);
    const bars: Bar[] = vals.map((v, h) => ({
      v,
      h: (v / top) * 100,
      lab: h % 3 === 0 ? `${h}:00` : '',
      title: `${h}:00`,
      peak: max > 0 && v === max,
    }));
    return { bars, top };
  });

  protected readonly refs = computed(() => {
    const byRef = this.data()?.clicksByReferrer ?? {};
    const merged = new Map<string, number>();
    for (const [k, v] of Object.entries(byRef)) {
      const host = referrerHost(k);
      merged.set(host, (merged.get(host) ?? 0) + v);
    }
    const sorted = [...merged.entries()].sort((a, b) => b[1] - a[1]);
    const total = Math.max(1, this.total());
    const top = sorted[0]?.[1] ?? 1;
    const sum = sorted.reduce((a, [, v]) => a + v, 0);
    const items = sorted.slice(0, 5).map(([name, v]) => ({
      name,
      v,
      pct: `${Math.round((v / total) * 100)}%`,
      w: (v / top) * 100,
    }));
    const direct = Math.max(0, this.total() - sum);
    return {
      items,
      sum,
      note: `${sum} of ${this.total()} clicks`,
      directNote: `${direct} ${direct === 1 ? 'click' : 'clicks'} came with no referrer (direct, apps or QR scans).`,
    };
  });

  protected readonly recent = computed(() =>
    (this.data()?.recentClicks ?? []).map((c) => {
      const t = parseLocal(c.timestamp);
      const ua = parseUserAgent(c.userAgent);
      const location = [c.city, c.country].filter(Boolean).join(', ');
      return {
        rel: t ? relative(t, this.now()) : '—',
        abs: formatStamp(t),
        ip: c.ipAddress ?? '—',
        browser: ua.browser,
        os: ua.os,
        mobile: ua.mobile,
        ref: c.referrer ? referrerHost(c.referrer) : 'Direct',
        hasRef: !!c.referrer,
        location,
      };
    }),
  );
  protected readonly hasLocation = computed(() => this.recent().some((c) => c.location));

  protected readonly skelBars = [30, 45, 38, 60, 72, 55, 40, 80, 66, 48, 62, 90, 75, 62];
  protected readonly four = [1, 2, 3, 4];
  protected readonly five = [1, 2, 3, 4, 5];

  constructor() {
    // (Re)load whenever the route's code changes.
    effect(() => {
      const code = this.code();
      untracked(() => this.load(code, true));
    });

    const tick = setInterval(() => {
      this.now.set(new Date());
      // Keep live links fresh; read-only ones don't change.
      const d = this.data();
      const u = this.updatedAt();
      if (d && !this.readOnly() && u && Date.now() - u.getTime() >= REFRESH_MS && !document.hidden) {
        this.load(d.shortCode, false);
      }
    }, 5_000);
    inject(DestroyRef).onDestroy(() => clearInterval(tick));
  }

  protected reload(): void {
    this.load(this.code(), !this.data());
  }

  private load(code: string, showSkeleton: boolean): void {
    if (showSkeleton) {
      this.loading.set(true);
      this.data.set(null);
    }
    this.notFound.set(false);
    this.error.set(null);
    this.api.analytics(code).subscribe({
      next: (d) => {
        this.data.set(d);
        this.loading.set(false);
        this.updatedAt.set(new Date());
        this.now.set(new Date());
        this.store.syncOne({ shortCode: d.shortCode, status: d.status, clickCount: d.totalClicks, expiresAt: d.expiresAt });
      },
      error: (err) => {
        this.loading.set(false);
        if (errorStatus(err) === 404) {
          this.data.set(null);
          this.notFound.set(true);
          this.store.markUnavailable(code);
        } else if (showSkeleton) {
          this.error.set(errorMessage(err));
        }
      },
    });
  }

  protected copy(): void {
    const d = this.data();
    if (d) void this.copier.copy(d.shortUrl, 'link');
  }

  protected open(): void {
    const d = this.data();
    if (d) window.open(d.shortUrl, '_blank', 'noopener');
  }

  protected doDelete(): void {
    const d = this.data();
    if (!d) return;
    this.deleting.set(true);
    this.api.delete(d.shortCode).subscribe({
      next: () => {
        this.deleting.set(false);
        this.confirming.set(false);
        this.store.setStatus(d.shortCode, 'deleted');
        this.toasts.success('Link deleted', `${d.shortCode} no longer redirects.`);
        this.load(d.shortCode, false);
      },
      error: (err) => {
        this.deleting.set(false);
        this.confirming.set(false);
        this.toasts.error("Couldn't delete link", errorMessage(err));
      },
    });
  }

  protected removeFromHistory(): void {
    const d = this.data();
    if (!d) return;
    this.store.remove(d.shortCode);
    this.toasts.info('Removed from history', `${d.shortCode} is no longer listed on this device.`);
    void this.router.navigate(['/links']);
  }

  protected readonly inHistory = computed(() => {
    const d = this.data();
    return !!d && this.store.links().some((l) => l.shortCode === d.shortCode);
  });
}
