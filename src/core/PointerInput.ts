import { VIEW_H, VIEW_W } from './math';

/**
 * Unified Pointer Events input (mouse + touch + pen). Converts client
 * coordinates to the 1280x720 logical stage, uses coalesced events for silky
 * brush strokes, and blocks browser scrolling / zooming / context menus.
 */
export interface PointerHandlers {
  down(x: number, y: number, t: number): void;
  move(x: number, y: number, t: number): void;
  up(): void;
  wipe(): void;
  wheel(dir: number): void;
  key(code: string, e: KeyboardEvent): void;
}

export class PointerInput {
  /** last known pointer position in stage coordinates (for hover cursor) */
  x = VIEW_W / 2;
  y = VIEW_H / 2;
  active = false;
  hover = false;
  private pointerId = -1;
  lastType = 'mouse';

  constructor(private canvas: HTMLCanvasElement, private h: PointerHandlers) {
    const c = canvas;
    c.style.touchAction = 'none';
    c.addEventListener('pointerdown', this.onDown, { passive: false });
    c.addEventListener('pointermove', this.onMove, { passive: false });
    c.addEventListener('pointerup', this.onUp);
    c.addEventListener('pointercancel', this.onUp);
    c.addEventListener('lostpointercapture', this.onUp);
    c.addEventListener('pointerleave', () => (this.hover = false));
    c.addEventListener('pointerenter', () => (this.hover = true));
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (Math.abs(e.deltaY) > 2) this.h.wheel(Math.sign(e.deltaY));
      },
      { passive: false },
    );
    // stop pinch-zoom / double-tap zoom / pull-to-refresh everywhere on the page
    const block = (e: Event) => {
      if ((e.target as HTMLElement)?.closest?.('.scroll-y')) return;
      e.preventDefault();
    };
    document.addEventListener('touchmove', block, { passive: false });
    document.addEventListener('gesturestart', block as EventListener, { passive: false } as AddEventListenerOptions);
    document.addEventListener('dblclick', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (e.repeat) return;
      this.h.key(e.code, e);
    });
    window.addEventListener('blur', () => this.release());
  }

  toStage(clientX: number, clientY: number): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((clientX - r.left) / (r.width || VIEW_W)) * VIEW_W,
      y: ((clientY - r.top) / (r.height || VIEW_H)) * VIEW_H,
    };
  }

  private onDown = (e: PointerEvent): void => {
    e.preventDefault();
    this.lastType = e.pointerType;
    if (e.button === 2) {
      this.h.wipe();
      return;
    }
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (this.active) return; // ignore a second finger while drawing
    this.active = true;
    this.pointerId = e.pointerId;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    const p = this.toStage(e.clientX, e.clientY);
    this.x = p.x;
    this.y = p.y;
    this.h.down(p.x, p.y, e.timeStamp);
  };

  private onMove = (e: PointerEvent): void => {
    const p0 = this.toStage(e.clientX, e.clientY);
    this.x = p0.x;
    this.y = p0.y;
    this.hover = true;
    if (!this.active || e.pointerId !== this.pointerId) return;
    e.preventDefault();
    const list = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    if (list.length > 1) {
      for (const ce of list) {
        const p = this.toStage(ce.clientX, ce.clientY);
        this.h.move(p.x, p.y, ce.timeStamp);
      }
    } else {
      this.h.move(p0.x, p0.y, e.timeStamp);
    }
  };

  private onUp = (e: PointerEvent): void => {
    if (!this.active || e.pointerId !== this.pointerId) return;
    this.release();
  };

  release(): void {
    if (!this.active) return;
    this.active = false;
    this.pointerId = -1;
    this.h.up();
  }
}
