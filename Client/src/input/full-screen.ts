// Full screen for playing: the whole page (game and HUD) fills the monitor,
// so the mouse stops at the screen edges and edge scrolling works the way it
// does in Empire Earth.
//
// In Chrome and Edge the keyboard is also locked while in full screen, so Esc
// and shortcuts like Ctrl + T reach the game instead of the browser. To leave
// full screen, hold Esc for two seconds, press Alt + Enter or use the button.

interface KeyboardLock {
  lock(keys?: string[]): Promise<void>;
  unlock(): void;
}

function keyboard(): KeyboardLock | undefined {
  return (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;
}

/** True in the game's own full screen, or when the browser itself is full screen (F11). */
export function isFullScreen(): boolean {
  if (document.fullscreenElement) return true;
  return window.innerWidth >= screen.width - 1 && window.innerHeight >= screen.height - 1;
}

export async function toggleFullScreen(): Promise<void> {
  try {
    if (document.fullscreenElement) {
      keyboard()?.unlock();
      await document.exitFullscreen();
      return;
    }
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    // Not every browser has a keyboard lock (Firefox doesn't); full screen still works without it.
    await keyboard()
      ?.lock()
      .catch(() => undefined);
  } catch {
    // The browser said no (for example, not started by a click or key press).
  }
}
