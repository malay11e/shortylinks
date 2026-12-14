import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { API_DISPLAY } from './core/config';
import { ThemeService } from './core/theme.service';
import { Icon } from './shared/icon';
import { Toasts } from './shared/toasts';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, Toasts],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly themes = inject(ThemeService);
  protected readonly apiDisplay = API_DISPLAY;
  protected readonly themeLabel = computed(() =>
    this.themes.theme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
  );
}
