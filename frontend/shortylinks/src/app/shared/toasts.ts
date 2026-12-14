import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../core/toast.service';
import { Icon } from './icon';

@Component({
  selector: 'sl-toasts',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="sl-toasts" aria-live="polite">
      @for (t of toasts.toasts(); track t.id) {
        <div class="sl-toast sl-toast--{{ t.kind }}" [attr.role]="t.kind === 'error' ? 'alert' : 'status'">
          <span class="sl-toast__icon">
            <svg [slIcon]="t.kind === 'success' ? 'check' : t.kind === 'error' ? 'alert' : 'info'"></svg>
          </span>
          <div class="sl-toast__body">
            <p class="sl-toast__title">{{ t.title }}</p>
            @if (t.message) {
              <p class="sl-toast__msg">{{ t.message }}</p>
            }
          </div>
          <button type="button" class="sl-btn sl-btn--ghost sl-btn--icon" aria-label="Dismiss notification" (click)="toasts.dismiss(t.id)">
            <svg slIcon="x" class="sl-ic--sm"></svg>
          </button>
        </div>
      }
    </div>
  `,
})
export class Toasts {
  protected readonly toasts = inject(ToastService);
}
