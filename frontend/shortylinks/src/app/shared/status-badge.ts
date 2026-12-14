import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LinkStatus, STATUS_LABEL } from '../core/models';

@Component({
  selector: 'sl-status-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="sl-badge sl-badge--{{ status() }}">{{ label() }}</span>`,
  host: { style: 'display: contents' },
})
export class StatusBadge {
  readonly status = input.required<LinkStatus>();
  protected readonly label = computed(() => STATUS_LABEL[this.status()]);
}
