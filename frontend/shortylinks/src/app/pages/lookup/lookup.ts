import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiService, errorMessage, errorStatus } from '../../core/api.service';
import { API_DISPLAY } from '../../core/config';
import { LinkStore } from '../../core/link-store.service';
import { Icon } from '../../shared/icon';
import { Mascot } from '../../shared/mascot';

/** Accepts `aB3xY9`, `localhost:8080/api/aB3xY9` or a full short URL. */
export function parseShortCode(raw: string): { code: string; fromUrl: boolean } | null {
  const v = raw.trim();
  const m = v.match(/\/api\/([A-Za-z0-9_-]+)\/?(?:[?#].*)?$/);
  if (m) return { code: m[1], fromUrl: true };
  if (/^[A-Za-z0-9_-]+$/.test(v)) return { code: v, fromUrl: false };
  return null;
}

@Component({
  selector: 'sl-lookup-page',
  imports: [Icon, RouterLink, Mascot],
  templateUrl: './lookup.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LookupPage {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly store = inject(LinkStore);

  /** `?code=` prefills the box (used by "Short code not found" on Analytics). */
  readonly code = input<string>();

  protected readonly apiDisplay = API_DISPLAY;
  protected readonly q = signal('');
  protected readonly loading = signal(false);
  protected readonly notFound = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly submitted = signal(false);

  protected readonly parsed = computed(() => parseShortCode(this.q()));
  protected readonly isBlank = computed(() => this.q().trim() === '');
  protected readonly isBad = computed(() => !this.isBlank() && !this.parsed());

  /** Up to 3 of this device's links, most-clicked first. */
  protected readonly recent = computed(() =>
    this.store
      .links()
      .filter((l) => l.status !== 'unavailable')
      .slice()
      .sort((a, b) => (b.clickCount ?? 0) - (a.clickCount ?? 0))
      .slice(0, 3),
  );

  ngOnInit(): void {
    const c = this.code();
    if (c) {
      this.q.set(c);
      this.submit(new Event('submit'));
    }
  }

  protected setQ(v: string): void {
    this.q.set(v);
    this.error.set(null);
  }

  protected submit(e: Event): void {
    e.preventDefault();
    this.submitted.set(true);
    const p = this.parsed();
    if (!p || this.loading()) return;
    this.loading.set(true);
    this.error.set(null);
    this.api.stats(p.code).subscribe({
      next: (s) => {
        this.loading.set(false);
        this.store.syncOne(s);
        void this.router.navigate(['/analytics', s.shortCode]);
      },
      error: (err) => {
        this.loading.set(false);
        if (errorStatus(err) === 404) {
          this.notFound.set(p.code);
          this.store.markUnavailable(p.code);
        } else {
          this.error.set(errorMessage(err));
        }
      },
    });
  }

  protected clear(input: HTMLInputElement): void {
    this.q.set('');
    this.notFound.set(null);
    this.submitted.set(false);
    void this.router.navigate([], { queryParams: {} });
    input.focus();
  }
}
