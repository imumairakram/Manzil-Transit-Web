import type { Map as LeafletMap } from 'leaflet';

export type MapGestureHintKind = 'touch' | 'wheel' | null;

const HINT_TIMEOUT_MS = 1600;
const WHEEL_ZOOM_STEP_THRESHOLD = 35;
const WHEEL_RESET_GAP_MS = 260;

/**
 * Enables cooperative two-finger / Ctrl+scroll (and trackpad pinch) gestures
 * on a Leaflet map for both mobile touchscreens and laptops:
 *
 * - Mobile (touch): 1 finger scrolls the page normally; 2 fingers pan & pinch-zoom the map.
 * - Laptop (trackpad / mouse): plain scroll scrolls the page; Ctrl/⌘ + scroll or
 *   two-finger trackpad pinch (emitted as `wheel` with `ctrlKey: true`) zooms around the cursor.
 *   Mouse click-and-drag continues to pan normally.
 */
export function attachCooperativeGestures(
  map: LeafletMap,
  container: HTMLElement,
  onHintChange: (kind: MapGestureHintKind) => void
): () => void {
  // Override Leaflet's `.leaflet-container { touch-action: none }` so 1-finger page scroll works
  const prevTouchAction = container.style.touchAction;
  container.style.touchAction = 'pan-x pan-y';

  // Ensure Leaflet's built-in scroll wheel zoom stays off; we drive Ctrl/⌘+wheel & pinch ourselves
  map.scrollWheelZoom.disable();
  map.touchZoom.enable();
  map.dragging.enable();

  let hideTimer: ReturnType<typeof setTimeout> | null = null;
  let wheelAccum = 0;
  let lastWheelTs = 0;
  let isTouching = false;

  const showHint = (kind: Exclude<MapGestureHintKind, null>) => {
    onHintChange(kind);
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      onHintChange(null);
      hideTimer = null;
    }, HINT_TIMEOUT_MS);
  };

  const clearHint = () => {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
    onHintChange(null);
  };

  const handleTouchStart = (e: TouchEvent) => {
    isTouching = true;
    if (e.touches.length >= 2) {
      map.dragging.enable();
      map.touchZoom.enable();
      clearHint();
    } else if (e.touches.length === 1) {
      // Allow 1-finger vertical/horizontal page scrolling without trapping the user
      map.dragging.disable();
    }
  };

  const handleTouchMove = (e: TouchEvent) => {
    if (e.touches.length >= 2) {
      // Keep two-finger pinch/pan inside the map instead of zooming the webpage
      e.preventDefault();
      clearHint();
    } else if (e.touches.length === 1) {
      showHint('touch');
    }
  };

  const handleTouchEnd = (e: TouchEvent) => {
    if (e.touches.length === 0) {
      isTouching = false;
      // Leave dragging enabled for subsequent mouse usage on hybrid touchscreen laptops
      map.dragging.enable();
    } else if (e.touches.length === 1) {
      map.dragging.disable();
    }
  };

  const handlePointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
      isTouching = false;
      map.dragging.enable();
    }
  };

  const handleWheel = (e: WheelEvent) => {
    if (isTouching) return;

    // Plain scroll (or 2-finger trackpad scroll): let the page scroll normally and hint briefly
    if (!e.ctrlKey && !e.metaKey) {
      showHint('wheel');
      return;
    }

    // Trackpad 2-finger pinch (ctrlKey: true) OR Ctrl/⌘ + mouse wheel: zoom the map
    e.preventDefault();
    e.stopPropagation();
    clearHint();

    const now = performance.now();
    if (now - lastWheelTs > WHEEL_RESET_GAP_MS) {
      wheelAccum = 0;
    }
    lastWheelTs = now;

    // Normalize wheel delta to pixels across browsers (DOM_DELTA_LINE=1, DOM_DELTA_PAGE=2)
    const scale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1;
    const dy = e.deltaY * scale;
    if (dy === 0) return;

    // Reset accumulator if user flips zoom direction mid-gesture
    if (wheelAccum !== 0 && Math.sign(dy) !== Math.sign(wheelAccum)) {
      wheelAccum = 0;
    }
    wheelAccum += dy;

    if (Math.abs(wheelAccum) < WHEEL_ZOOM_STEP_THRESHOLD) {
      return;
    }

    const direction = wheelAccum < 0 ? 1 : -1;
    wheelAccum = 0;

    const currentZoom = map.getZoom();
    const minZoom = map.getMinZoom();
    const maxZoom = map.getMaxZoom();
    const targetZoom = Math.max(minZoom, Math.min(maxZoom, currentZoom + direction));

    if (targetZoom !== currentZoom) {
      const rect = container.getBoundingClientRect();
      const point: [number, number] = [e.clientX - rect.left, e.clientY - rect.top];
      const anchor = map.containerPointToLatLng(point);
      map.setZoomAround(anchor, targetZoom, { animate: false });
    }
  };

  container.addEventListener('touchstart', handleTouchStart, { capture: true, passive: true });
  container.addEventListener('touchmove', handleTouchMove, { passive: false });
  container.addEventListener('touchend', handleTouchEnd, { passive: true });
  container.addEventListener('touchcancel', handleTouchEnd, { passive: true });
  container.addEventListener('pointerdown', handlePointerDown, { capture: true, passive: true });
  container.addEventListener('wheel', handleWheel, { passive: false });

  return () => {
    clearHint();
    container.style.touchAction = prevTouchAction;
    container.removeEventListener('touchstart', handleTouchStart, { capture: true });
    container.removeEventListener('touchmove', handleTouchMove);
    container.removeEventListener('touchend', handleTouchEnd);
    container.removeEventListener('touchcancel', handleTouchEnd);
    container.removeEventListener('pointerdown', handlePointerDown, { capture: true });
    container.removeEventListener('wheel', handleWheel);
  };
}
