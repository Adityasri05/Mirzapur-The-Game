/**
 * Centralized keyboard and pointer-look input state.
 * Separates continuous `held` keys from edge-triggered `justPressed` actions.
 * Clears all held inputs on window blur so movement never gets stuck.
 */
class InputManager {
  held = new Set<string>();
  private queued = new Set<string>();

  mouseDeltaX = 0;
  mouseDeltaY = 0;
  isDragging = false;
  lastPointerX = 0;
  lastPointerY = 0;
  isPointerLocked = false;

  private initialized = false;
  private onKeyDownBound = (e: KeyboardEvent) => this.handleKeyDown(e);
  private onKeyUpBound = (e: KeyboardEvent) => this.handleKeyUp(e);
  private onBlurBound = () => this.clearAll();
  private onPointerLockChangeBound = () => {
    this.isPointerLocked = Boolean(document.pointerLockElement);
  };
  private onPointerLockErrorBound = (e: Event) => {
    console.warn('[MIRZAPUR] Pointer lock unavailable; continuing with click-and-drag look.', e);
    this.isPointerLocked = false;
  };
  private onMouseMoveBound = (e: MouseEvent) => this.handleMouseMove(e);
  private onMouseUpBound = () => {
    this.isDragging = false;
  };

  init() {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    document.addEventListener('pointerlockchange', this.onPointerLockChangeBound);
    document.addEventListener('pointerlockerror', this.onPointerLockErrorBound);
  }

  dispose() {
    if (!this.initialized || typeof window === 'undefined') return;
    this.initialized = false;
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
    document.removeEventListener('pointerlockchange', this.onPointerLockChangeBound);
    document.removeEventListener('pointerlockerror', this.onPointerLockErrorBound);
  }

  private handleKeyDown(e: KeyboardEvent) {
    const target = e.target as HTMLElement | null;
    if ((target instanceof Element && target.closest('[role="dialog"]')) || (target?.tagName==='BUTTON' && e.code==='Space')) return;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT')
    ) {
      return;
    }
    const code = e.code;
    if (code === 'F2') return;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
    if (!this.held.has(code)) {
      this.queued.add(code);
    }
    this.held.add(code);
  }

  private handleKeyUp(e: KeyboardEvent) {
    this.held.delete(e.code);
  }

  private handleMouseMove(e: MouseEvent) {
    if (this.isPointerLocked) {
      this.mouseDeltaX += e.movementX;
      this.mouseDeltaY += e.movementY;
    } else if (this.isDragging) {
      // If mouseup happened outside the iframe/window, release drag cleanly
      if (typeof e.buttons === 'number' && e.buttons === 0) {
        this.isDragging = false;
        return;
      }
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.mouseDeltaX += dx;
      this.mouseDeltaY += dy;
    }
  }

  beginDrag(clientX: number, clientY: number) {
    this.isDragging = true;
    this.lastPointerX = clientX;
    this.lastPointerY = clientY;
  }

  isHeld(...codes: string[]): boolean {
    return codes.some((c) => this.held.has(c));
  }

  consumePress(...codes: string[]): boolean {
    for (const c of codes) {
      if (this.queued.has(c)) {
        this.queued.delete(c);
        return true;
      }
    }
    return false;
  }

  consumeMouseDelta(): { dx: number; dy: number } {
    const dx = this.mouseDeltaX;
    const dy = this.mouseDeltaY;
    this.mouseDeltaX = 0;
    this.mouseDeltaY = 0;
    return { dx, dy };
  }

  clearPressedQueue() {
    this.queued.clear();
  }

  clearAll() {
    this.held.clear();
    this.queued.clear();
    this.isDragging = false;
    this.mouseDeltaX = 0;
    this.mouseDeltaY = 0;
  }
}

export const inputManager = new InputManager();
