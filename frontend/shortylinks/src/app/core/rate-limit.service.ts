import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { ApiService } from './api.service';
import { RateLimitStatus } from './models';

/**
 * The caller's shorten quota (2/minute, 10/hour by default) and a live
 * countdown while it is used up.
 */
@Injectable({ providedIn: 'root' })
export class RateLimitService {
  private readonly api = inject(ApiService);
  private readonly status = signal<RateLimitStatus | null>(null);
  private readonly blockedUntil = signal<number>(0);
  private readonly now = signal(Date.now());

  readonly minuteLimit = computed(() => this.status()?.minuteLimit ?? 2);
  readonly hourLimit = computed(() => this.status()?.hourLimit ?? 10);
  readonly minuteLeft = computed(() => this.status()?.minuteRemaining ?? this.minuteLimit());
  readonly hourLeft = computed(() => this.status()?.hourRemaining ?? this.hourLimit());
  readonly known = computed(() => this.status() !== null);

  /** Seconds until shortening is allowed again; 0 when allowed now. */
  readonly secondsLeft = computed(() => Math.max(0, Math.ceil((this.blockedUntil() - this.now()) / 1000)));
  readonly blocked = computed(() => this.secondsLeft() > 0);
  /** Length of the current wait, for the progress ring. */
  readonly waitTotal = signal(60);
  /** Which window ran out: drives the copy on the rate-limit card. */
  readonly hourExhausted = computed(() => this.blocked() && this.status()?.hourRemaining === 0);

  private timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopTimer());
  }

  refresh(): void {
    this.api.rateLimit().subscribe({
      next: (s) => this.apply(s),
      error: () => {
        /* meter is optional: keep the last known value */
      },
    });
  }

  apply(s: RateLimitStatus): void {
    this.status.set(s);
    if (s.retryAfterSeconds > 0) {
      this.waitTotal.set(s.hourRemaining === 0 ? Math.max(s.retryAfterSeconds, 60) : 60);
      this.blockedUntil.set(Date.now() + s.retryAfterSeconds * 1000);
      this.startTimer();
    }
  }

  /** After a successful shorten, count it locally until the next refresh. */
  consume(): void {
    this.status.update((s) =>
      s ? { ...s, minuteRemaining: Math.max(0, s.minuteRemaining - 1), hourRemaining: Math.max(0, s.hourRemaining - 1) } : s,
    );
  }

  private startTimer(): void {
    this.now.set(Date.now());
    if (this.timer) return;
    this.timer = setInterval(() => {
      this.now.set(Date.now());
      if (!this.blocked()) {
        this.stopTimer();
        this.refresh();
      }
    }, 250);
  }

  private stopTimer(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
