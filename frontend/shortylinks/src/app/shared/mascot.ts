import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** The design's link-shaped mascot: happy (empty list) or puzzled (not found). */
@Component({
  selector: 'sl-mascot',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  template: `
    @if (mood() === 'happy') {
      <svg class="sl-mascot" viewBox="0 0 220 150" [attr.width]="width()" [attr.height]="width() * 150 / 220" aria-hidden="true">
        <ellipse cx="110" cy="138" rx="72" ry="7" style="fill: var(--sl-surface-3)" />
        <rect x="18" y="52" width="92" height="52" rx="26" style="fill: none; stroke: var(--sl-primary); stroke-width: 12" />
        <rect x="116" y="110" width="16" height="24" rx="8" style="fill: var(--sl-sticker-border)" />
        <rect x="150" y="110" width="16" height="24" rx="8" style="fill: var(--sl-sticker-border)" />
        <rect x="84" y="34" width="112" height="88" rx="44" style="fill: var(--sl-accent); stroke: var(--sl-sticker-border); stroke-width: 4" />
        <path d="M84 104 A26 26 0 0 0 110 78" style="fill: none; stroke: var(--sl-primary); stroke-width: 12" />
        <circle cx="126" cy="72" r="6" style="fill: var(--sl-sticker-border)" />
        <circle cx="158" cy="72" r="6" style="fill: var(--sl-sticker-border)" />
        <circle cx="128" cy="70" r="2" style="fill: #ffffff" />
        <circle cx="160" cy="70" r="2" style="fill: #ffffff" />
        <ellipse cx="116" cy="88" rx="7" ry="4" style="fill: var(--sl-pop); opacity: 0.6" />
        <ellipse cx="170" cy="88" rx="7" ry="4" style="fill: var(--sl-pop); opacity: 0.6" />
        <path d="M132 90 q10 10 20 0" style="fill: none; stroke: var(--sl-sticker-border); stroke-width: 4; stroke-linecap: round" />
        <path d="M44 18 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3z" style="fill: var(--sl-primary)" />
        <path d="M200 12 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" style="fill: var(--sl-pop)" />
      </svg>
    } @else {
      <svg class="sl-mascot" viewBox="0 0 220 150" [attr.width]="width()" [attr.height]="width() * 150 / 220" aria-hidden="true">
        <ellipse cx="110" cy="138" rx="72" ry="7" style="fill: var(--sl-surface-3)" />
        <rect x="18" y="58" width="92" height="52" rx="26" style="fill: none; stroke: var(--sl-border-strong); stroke-width: 12; stroke-dasharray: 18 12" />
        <rect x="116" y="110" width="16" height="24" rx="8" style="fill: var(--sl-sticker-border)" />
        <rect x="150" y="110" width="16" height="24" rx="8" style="fill: var(--sl-sticker-border)" />
        <rect x="84" y="34" width="112" height="88" rx="44" style="fill: var(--sl-accent); stroke: var(--sl-sticker-border); stroke-width: 4" />
        <path d="M116 64 l14 4" style="stroke: var(--sl-sticker-border); stroke-width: 4; stroke-linecap: round" />
        <path d="M166 64 l-14 4" style="stroke: var(--sl-sticker-border); stroke-width: 4; stroke-linecap: round" />
        <circle cx="126" cy="78" r="6" style="fill: var(--sl-sticker-border)" />
        <circle cx="156" cy="78" r="6" style="fill: var(--sl-sticker-border)" />
        <path d="M130 102 q11 -10 22 0" style="fill: none; stroke: var(--sl-sticker-border); stroke-width: 4; stroke-linecap: round" />
        <path d="M188 46 q7 11 0 16 q-7 -5 0 -16z" style="fill: var(--sl-info)" />
      </svg>
    }
  `,
})
export class Mascot {
  readonly mood = input<'happy' | 'puzzled'>('happy');
  readonly width = input(220);
}
