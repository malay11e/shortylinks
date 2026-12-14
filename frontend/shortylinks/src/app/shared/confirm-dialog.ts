import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { Icon } from './icon';

/** Destructive confirm dialog. Esc or the scrim cancels. */
@Component({
  selector: 'sl-confirm-dialog',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'cancel.emit()' },
  template: `
    <div class="sl-scrim" (click)="onScrim($event)">
      <div class="sl-dialog" role="alertdialog" aria-modal="true" aria-labelledby="dlg-title" aria-describedby="dlg-msg">
        <span class="sl-dialog__icon"><svg slIcon="trash" class="sl-ic--lg"></svg></span>
        <h2 id="dlg-title" class="sl-dialog__title"><ng-content select="[dialog-title]" /></h2>
        <p id="dlg-msg" style="color: var(--sl-ink-2)"><ng-content /></p>
        <div class="sl-dialog__actions">
          <button #cancelBtn type="button" class="sl-btn sl-btn--secondary" (click)="cancel.emit()" [disabled]="busy()">Cancel</button>
          <button type="button" class="sl-btn sl-btn--danger" (click)="confirm.emit()" [disabled]="busy()">
            @if (busy()) {
              <span class="sl-spinner" aria-hidden="true"></span>
            } @else {
              <svg slIcon="trash"></svg>
            }
            {{ confirmLabel() }}
          </button>
        </div>
      </div>
    </div>
  `,
})
export class ConfirmDialog {
  readonly confirmLabel = input('Delete link');
  readonly busy = input(false);
  readonly confirm = output<void>();
  readonly cancel = output<void>();

  private readonly cancelBtn = viewChild<ElementRef<HTMLButtonElement>>('cancelBtn');
  private readonly host = inject(ElementRef<HTMLElement>);

  constructor() {
    // Focus the safe choice first.
    afterNextRender(() => this.cancelBtn()?.nativeElement.focus());
  }

  protected onScrim(e: MouseEvent): void {
    if (e.target === (this.host.nativeElement as HTMLElement).querySelector('.sl-scrim')) this.cancel.emit();
  }
}
