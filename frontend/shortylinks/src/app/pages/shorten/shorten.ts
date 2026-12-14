import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, errorBody, errorMessage, errorStatus } from '../../core/api.service';
import { API_DISPLAY } from '../../core/config';
import { CopyFeedback } from '../../core/copy-feedback';
import {
  formatFull,
  formatWhen,
  mmss,
  parseLocal,
  relative,
  stripScheme,
  toApiDateTime,
  toInputValue,
} from '../../core/format';
import { LinkStore } from '../../core/link-store.service';
import { RateLimitStatus, ShortenResponse } from '../../core/models';
import { RateLimitService } from '../../core/rate-limit.service';
import { ToastService } from '../../core/toast.service';
import { Icon } from '../../shared/icon';
import { QrCode } from '../../shared/qr-code';

type Chip = '1 hour' | '1 day' | '7 days' | '30 days' | 'Never';
const CHIPS: { label: Chip; ms: number | null }[] = [
  { label: '1 hour', ms: 3_600_000 },
  { label: '1 day', ms: 86_400_000 },
  { label: '7 days', ms: 7 * 86_400_000 },
  { label: '30 days', ms: 30 * 86_400_000 },
  { label: 'Never', ms: null },
];
const URL_RE = /^https?:\/\/\S+$/i;
const ALIAS_RE = /^[A-Za-z0-9_-]{3,32}$/;

@Component({
  selector: 'sl-shorten-page',
  imports: [Icon, QrCode, RouterLink],
  templateUrl: './shorten.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShortenPage {
  private readonly api = inject(ApiService);
  private readonly store = inject(LinkStore);
  private readonly toasts = inject(ToastService);
  protected readonly rl = inject(RateLimitService);
  protected readonly copier = new CopyFeedback();

  protected readonly apiDisplay = API_DISPLAY;
  protected readonly chips = CHIPS;

  private readonly urlInput = viewChild<ElementRef<HTMLInputElement>>('urlInput');

  // Form state
  protected readonly url = signal('');
  protected readonly alias = signal('');
  protected readonly advOpen = signal(false);
  protected readonly chip = signal<Chip | null>('Never');
  protected readonly customExp = signal('');
  protected readonly submitted = signal(false);

  // Request state
  protected readonly loading = signal(false);
  protected readonly result = signal<ShortenResponse | null>(null);
  protected readonly serverUrlError = signal<string | null>(null);
  protected readonly aliasError = signal<string | null>(null);
  protected readonly expError = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);

  /** Ticks every 30 s so relative times stay fresh. */
  private readonly now = signal(new Date());

  // ----- validation -----
  protected readonly urlError = computed(() => {
    const v = this.url().trim();
    if (this.serverUrlError()) return this.serverUrlError();
    if (!v) return this.submitted() ? 'Paste a URL to shorten.' : null;
    if (!URL_RE.test(v)) return 'The URL must start with http:// or https://';
    return null;
  });

  protected readonly aliasMsg = computed(() => {
    if (this.aliasError()) return this.aliasError();
    const a = this.alias().trim();
    if (a && !ALIAS_RE.test(a)) return 'Use 3–32 letters, numbers, - or _.';
    return null;
  });

  // ----- expiry -----
  private readonly expiryDate = computed<Date | null>(() => {
    const c = this.chip();
    const base = this.now();
    if (c) {
      const ms = CHIPS.find((x) => x.label === c)?.ms ?? null;
      return ms === null ? null : new Date(base.getTime() + ms);
    }
    const v = this.customExp();
    return v ? new Date(v) : null;
  });

  protected readonly expInputValue = computed(() => {
    const d = this.expiryDate();
    return this.chip() ? (d ? toInputValue(d) : '') : this.customExp();
  });

  protected readonly minExp = computed(() => toInputValue(new Date(this.now().getTime() + 60_000)));

  protected readonly expHelp = computed(() => {
    if (this.expError()) return null;
    const d = this.expiryDate();
    if (this.chip() === 'Never') return 'This link never expires';
    if (!d) return 'Pick a date and time, or a quick option';
    if (d.getTime() <= this.now().getTime()) return null;
    return `Expires ${formatFull(d)} · ${relative(d, this.now())}`;
  });

  protected readonly expMsg = computed(() => {
    if (this.expError()) return this.expError();
    const d = this.expiryDate();
    if (!this.chip() && d && d.getTime() <= this.now().getTime()) return 'Pick a time in the future.';
    return null;
  });

  // ----- rate-limit meter -----
  protected readonly minDots = computed(() =>
    Array.from({ length: this.rl.minuteLimit() }, (_, i) => i >= this.rl.minuteLeft()),
  );
  protected readonly hourDots = computed(() =>
    Array.from({ length: this.rl.hourLimit() }, (_, i) => i >= this.rl.hourLeft()),
  );
  protected readonly countdown = computed(() => mmss(this.rl.secondsLeft()));
  protected readonly ringPct = computed(() =>
    Math.round((this.rl.secondsLeft() / Math.max(1, this.rl.waitTotal())) * 100),
  );

  // ----- result card -----
  protected readonly shortHost = computed(() => {
    const r = this.result();
    if (!r) return '';
    const s = stripScheme(r.shortUrl);
    return s.slice(0, s.length - r.shortCode.length);
  });
  protected readonly resultCreated = computed(() => formatWhen(parseLocal(this.result()?.createdAt), this.now()));
  protected readonly resultExpiry = computed(() => {
    const exp = parseLocal(this.result()?.expiresAt);
    if (!exp) return 'Never expires';
    return exp.getTime() <= this.now().getTime() ? 'Expired' : `Expires ${relative(exp, this.now())}`;
  });
  protected readonly stripScheme = stripScheme;

  constructor() {
    this.rl.refresh();
    const t = setInterval(() => this.now.set(new Date()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(t));
  }

  protected setUrl(v: string): void {
    this.url.set(v);
    this.serverUrlError.set(null);
  }

  protected setAlias(v: string): void {
    this.alias.set(v);
    this.aliasError.set(null);
  }

  protected pickChip(c: Chip): void {
    this.chip.set(c);
    this.expError.set(null);
  }

  protected setCustomExp(v: string): void {
    this.chip.set(null);
    this.customExp.set(v);
    this.expError.set(null);
  }

  protected submit(e: Event): void {
    e.preventDefault();
    this.submitted.set(true);
    this.formError.set(null);
    this.now.set(new Date());
    if (this.loading() || this.rl.blocked()) return;
    if (this.urlError() || this.aliasMsg() || this.expMsg()) {
      if (this.aliasMsg() || this.expMsg()) this.advOpen.set(true);
      return;
    }

    const exp = this.expiryDate();
    const alias = this.alias().trim();
    this.loading.set(true);
    this.api
      .shorten({
        originalUrl: this.url().trim(),
        customAlias: alias || null,
        expiresAt: exp ? toApiDateTime(exp) : null,
      })
      .subscribe({
        next: (r) => {
          this.loading.set(false);
          this.result.set(r);
          this.store.addCreated(r);
          this.rl.consume();
          this.rl.refresh();
          this.alias.set('');
          this.submitted.set(false);
          this.toasts.success('Link shortened', 'Saved to My Links on this device.');
        },
        error: (err) => {
          this.loading.set(false);
          this.handleError(err);
        },
      });
  }

  private handleError(err: unknown): void {
    const status = errorStatus(err);
    const body = errorBody(err);
    if (status === 429) {
      const rl: RateLimitStatus = body.rateLimit ?? {
        minuteLimit: this.rl.minuteLimit(),
        minuteRemaining: 0,
        hourLimit: this.rl.hourLimit(),
        hourRemaining: this.rl.hourLeft(),
        retryAfterSeconds: body.timeUntilReset ?? 60,
      };
      this.rl.apply(rl);
      return;
    }
    if (status === 400) {
      const fe = body.fieldErrors ?? {};
      const msg = body.error ?? 'Please check the form.';
      if (fe['originalUrl']) return void this.serverUrlError.set(fe['originalUrl']);
      if (fe['customAlias'] || /alias/i.test(msg)) {
        this.advOpen.set(true);
        const text = fe['customAlias'] ?? msg;
        return void this.aliasError.set(/already exists/i.test(text) ? 'Custom Alias already exists! Try another one.' : text);
      }
      if (fe['expiresAt']) {
        this.advOpen.set(true);
        return void this.expError.set(fe['expiresAt']);
      }
    }
    this.formError.set(errorMessage(err));
  }

  protected copyResult(): void {
    const r = this.result();
    if (r) void this.copier.copy(r.shortUrl, 'result');
  }

  protected shortenAnother(): void {
    this.result.set(null);
    this.url.set('');
    this.alias.set('');
    this.submitted.set(false);
    queueMicrotask(() => this.urlInput()?.nativeElement.focus());
  }
}
