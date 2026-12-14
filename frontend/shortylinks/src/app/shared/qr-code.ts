import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { encodeQr, qrPath } from '../core/qr';
import { Icon } from './icon';

const BORDER = 2;

/** QR code for a short URL, drawn as SVG, with a PNG download. */
@Component({
  selector: 'sl-qr-code',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="sl-qr">
      <div class="sl-qr__box">
        <svg
          class="sl-qr__svg"
          role="img"
          [attr.aria-label]="'QR code for ' + label()"
          [attr.viewBox]="'0 0 ' + dim() + ' ' + dim()"
          shape-rendering="crispEdges"
        >
          <path [attr.d]="path()" fill="#172033" />
        </svg>
      </div>
      <figcaption>
        Scan to open
        <button type="button" class="sl-link" style="font-size: 14px" (click)="download()">
          <svg slIcon="download" class="sl-ic--sm"></svg>Download PNG
        </button>
      </figcaption>
    </figure>
  `,
})
export class QrCode {
  readonly value = input.required<string>();
  readonly label = input('');
  readonly fileName = input('shortylink-qr');

  private readonly matrix = computed(() => encodeQr(this.value()));
  protected readonly dim = computed(() => this.matrix().size + BORDER * 2);
  protected readonly path = computed(() => qrPath(this.matrix(), BORDER));

  protected download(): void {
    const m = this.matrix();
    const scale = 12;
    const quiet = 4;
    const px = (m.size + quiet * 2) * scale;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = px;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, px, px);
    ctx.fillStyle = '#172033';
    for (let y = 0; y < m.size; y++) {
      for (let x = 0; x < m.size; x++) {
        if (m.modules[y][x]) ctx.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
      }
    }
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${this.fileName()}.png`;
    a.click();
  }
}
