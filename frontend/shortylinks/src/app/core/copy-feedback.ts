import { signal } from '@angular/core';

/** Copies text and remembers which key was copied for ~1.6 s ("Copied!"). */
export class CopyFeedback {
  readonly copied = signal<string | null>(null);
  private timer: ReturnType<typeof setTimeout> | null = null;

  async copy(text: string, key = text): Promise<boolean> {
    let ok = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      ok = fallbackCopy(text);
    }
    if (ok) {
      this.copied.set(key);
      if (this.timer) clearTimeout(this.timer);
      this.timer = setTimeout(() => this.copied.set(null), 1600);
    }
    return ok;
  }

  is(key: string): boolean {
    return this.copied() === key;
  }
}

function fallbackCopy(text: string): boolean {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}
