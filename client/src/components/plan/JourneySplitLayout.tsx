'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';

type SheetSnap = 'collapsed' | 'half' | 'expanded';

interface JourneySplitLayoutProps {
  mapSlot: React.ReactNode;
  desktopToolbar?: React.ReactNode;
  summaryHeader: React.ReactNode;
  sheetBody: React.ReactNode;
  dragHandleLabel: string;
}

const SHEET_TOP_GAP_PX = 12;
const FLICK_VELOCITY_THRESHOLD = 0.42; // px per ms
const TAP_MOVE_THRESHOLD_PX = 6;

export function JourneySplitLayout({
  mapSlot,
  desktopToolbar,
  summaryHeader,
  sheetBody,
  dragHandleLabel
}: JourneySplitLayoutProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const [snap, setSnap] = useState<SheetSnap>('half');
  const [bottomPadPx, setBottomPadPx] = useState<number>(0);

  const metricsRef = useRef({
    containerH: 700,
    sheetMaxH: 688,
    halfY: 288,
    collapsedY: 528,
    isMobile: false
  });
  const currentYRef = useRef<number>(288);
  const justDraggedRef = useRef(false);
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startY: number;
    startOffset: number;
    startSnap: SheetSnap;
    lastY: number;
    lastTime: number;
    velocity: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: -1,
    startY: 0,
    startOffset: 0,
    startSnap: 'half',
    lastY: 0,
    lastTime: 0,
    velocity: 0,
    moved: false
  });

  const applyOffset = useCallback((y: number) => {
    const { sheetMaxH } = metricsRef.current;
    const clampedY = Math.max(0, Math.min(metricsRef.current.collapsedY, y));
    currentYRef.current = clampedY;

    const visibleH = Math.max(0, sheetMaxH - clampedY);
    sheetRef.current?.style.setProperty('--sheet-y', `${Math.round(clampedY)}px`);
    rootRef.current?.style.setProperty('--journey-sheet-inset', `${Math.round(visibleH)}px`);
  }, []);

  const getOffsetForSnap = useCallback((target: SheetSnap): number => {
    const { halfY, collapsedY } = metricsRef.current;
    if (target === 'expanded') return 0;
    if (target === 'collapsed') return collapsedY;
    return halfY;
  }, []);

  const measure = useCallback(
    (activeSnap: SheetSnap) => {
      const root = rootRef.current;
      if (!root) return;

      const isMobile = window.innerWidth < 1024;
      const containerH = root.clientHeight || 700;
      const sheetMaxH = Math.max(360, containerH - SHEET_TOP_GAP_PX);
      const headerH = headerRef.current?.offsetHeight || 132;
      const peekH = Math.max(136, Math.min(headerH + 20, Math.round(sheetMaxH * 0.45)));
      const halfY = Math.max(100, Math.min(Math.round(containerH * 0.36), sheetMaxH - peekH - 80));
      const collapsedY = Math.max(halfY + 64, sheetMaxH - peekH);

      metricsRef.current = { containerH, sheetMaxH, halfY, collapsedY, isMobile };

      if (!isMobile) {
        root.style.removeProperty('--journey-sheet-inset');
        sheetRef.current?.style.removeProperty('--sheet-y');
        setBottomPadPx(0);
        return;
      }

      const targetY =
        activeSnap === 'expanded' ? 0 : activeSnap === 'collapsed' ? collapsedY : halfY;
      applyOffset(targetY);
      setBottomPadPx(activeSnap === 'collapsed' ? 0 : Math.round(targetY) + 28);
    },
    [applyOffset]
  );

  // Ensure results open at the top on mobile and prevent background page scroll behind the fixed map/sheet
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    let prevOverflow = '';
    let locked = false;

    const applyLock = () => {
      if (mq.matches) {
        if (!locked) {
          window.scrollTo({ top: 0, behavior: 'auto' });
          prevOverflow = document.body.style.overflow;
          document.body.style.overflow = 'hidden';
          locked = true;
        }
      } else if (locked) {
        document.body.style.overflow = prevOverflow;
        locked = false;
      }
    };

    applyLock();
    mq.addEventListener('change', applyLock);

    return () => {
      mq.removeEventListener('change', applyLock);
      if (locked) {
        document.body.style.overflow = prevOverflow;
      }
    };
  }, []);

  // Sync layout metrics on mount, resize, and summary header height changes
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const raf = window.requestAnimationFrame(() => measure(snap));
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        if (!dragStateRef.current.active) {
          measure(snap);
        }
      });
      ro.observe(root);
      if (headerRef.current) ro.observe(headerRef.current);
    }

    const onWindowResize = () => {
      if (!dragStateRef.current.active) measure(snap);
    };
    window.addEventListener('resize', onWindowResize);

    return () => {
      window.cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', onWindowResize);
    };
  }, [measure, snap]);

  function finishDrag(targetSnap: SheetSnap) {
    setSnap(targetSnap);
    const nextY = getOffsetForSnap(targetSnap);
    applyOffset(nextY);
    setBottomPadPx(targetSnap === 'collapsed' ? 0 : Math.round(nextY) + 28);
    if (targetSnap === 'collapsed' && scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }

  function handlePointerDown(e: React.PointerEvent<HTMLElement>) {
    if (!metricsRef.current.isMobile || e.button !== 0) return;

    const target = e.target as HTMLElement | null;
    const isHandleBtn = Boolean(target?.closest('[data-sheet-handle="true"]'));
    if (!isHandleBtn && target?.closest('button, a, input, select, textarea')) {
      return;
    }

    const startOffset = currentYRef.current;
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startY: e.clientY,
      startOffset,
      startSnap: snap,
      lastY: e.clientY,
      lastTime: performance.now(),
      velocity: 0,
      moved: false
    };

    rootRef.current?.setAttribute('data-dragging', 'true');
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors on unsupported synthetic events
    }
  }

  function handlePointerMove(e: React.PointerEvent<HTMLElement>) {
    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    const dy = e.clientY - drag.startY;
    if (Math.abs(dy) > TAP_MOVE_THRESHOLD_PX) {
      drag.moved = true;
    }

    const now = performance.now();
    const dt = now - drag.lastTime;
    if (dt > 0) {
      drag.velocity = (e.clientY - drag.lastY) / dt;
      drag.lastY = e.clientY;
      drag.lastTime = now;
    }

    applyOffset(drag.startOffset + dy);
  }

  function handlePointerEnd(e: React.PointerEvent<HTMLElement>) {
    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    drag.active = false;
    rootRef.current?.removeAttribute('data-dragging');
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    if (!drag.moved) {
      justDraggedRef.current = false;
      return;
    }

    justDraggedRef.current = true;
    window.setTimeout(() => {
      justDraggedRef.current = false;
    }, 220);

    const { halfY, collapsedY } = metricsRef.current;
    const finalY = currentYRef.current;
    const { velocity, startSnap } = drag;

    let nextSnap: SheetSnap;
    if (velocity < -FLICK_VELOCITY_THRESHOLD) {
      nextSnap = startSnap === 'collapsed' ? 'half' : 'expanded';
    } else if (velocity > FLICK_VELOCITY_THRESHOLD) {
      nextSnap = startSnap === 'expanded' ? 'half' : 'collapsed';
    } else {
      const candidates: Array<{ key: SheetSnap; dist: number }> = [
        { key: 'expanded', dist: Math.abs(finalY - 0) },
        { key: 'half', dist: Math.abs(finalY - halfY) },
        { key: 'collapsed', dist: Math.abs(finalY - collapsedY) }
      ];
      candidates.sort((a, b) => a.dist - b.dist);
      nextSnap = candidates[0].key;
    }

    finishDrag(nextSnap);
  }

  function handleHandleClick() {
    if (!metricsRef.current.isMobile || justDraggedRef.current) return;
    const nextSnap: SheetSnap =
      snap === 'collapsed' ? 'half' : snap === 'half' ? 'expanded' : 'half';
    finishDrag(nextSnap);
  }

  function handleHandleKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (!metricsRef.current.isMobile) return;
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      finishDrag(snap === 'collapsed' ? 'half' : 'expanded');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      finishDrag(snap === 'expanded' ? 'half' : 'collapsed');
    }
  }

  return (
    <div
      ref={rootRef}
      data-sheet-snap={snap}
      className="journey-split-root fixed inset-x-0 bottom-0 top-[84px] z-30 overflow-hidden bg-[#eef3f8] sm:top-[88px] lg:static lg:inset-auto lg:z-auto lg:grid lg:h-auto lg:grid-cols-[minmax(380px,450px)_minmax(0,1fr)] lg:items-start lg:gap-7 lg:overflow-visible lg:bg-transparent"
    >
      {/* Map: fills full mobile container behind sliding sheet; sticky right column on desktop */}
      <div className="absolute inset-0 lg:static lg:order-2 lg:sticky lg:top-[88px]">
        {mapSlot}
      </div>

      {/* Bottom Sheet on mobile (< lg) | Left Panel on desktop (lg+) */}
      <div
        ref={sheetRef}
        className="journey-bottom-sheet absolute inset-x-0 bottom-0 top-3 z-10 flex flex-col rounded-t-[28px] bg-[#f7f9fc] shadow-[0_-12px_32px_-12px_rgba(15,19,26,0.22)] lg:static lg:z-auto lg:order-1 lg:block lg:min-w-0 lg:rounded-none lg:bg-transparent lg:shadow-none"
      >
        {/* Draggable Top Region: Grab Handle + Trip Summary Card */}
        <div
          ref={headerRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          className="shrink-0 select-none touch-none px-4 pb-2.5 pt-1 sm:px-6 lg:select-auto lg:touch-auto lg:p-0"
        >
          {/* Mobile-only interactive grab handle button */}
          <div className="flex justify-center pb-1.5 lg:hidden">
            <button
              type="button"
              data-sheet-handle="true"
              onClick={handleHandleClick}
              onKeyDown={handleHandleKeyDown}
              aria-label={dragHandleLabel}
              aria-expanded={snap === 'expanded'}
              className="group flex h-6 w-24 cursor-grab items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-[#0476af] active:cursor-grabbing"
            >
              <span
                aria-hidden="true"
                className="h-1.5 w-10 rounded-full bg-[#cbd5e1] transition-colors group-hover:bg-[#94a3b8] group-active:bg-[#0476af]"
              />
            </button>
          </div>

          {desktopToolbar}
          {summaryHeader}
        </div>

        {/* Scrollable Route Options Body */}
        <div
          ref={scrollRef}
          className={`min-h-0 flex-1 space-y-3 px-4 sm:px-6 lg:mt-4 lg:space-y-4 lg:overflow-visible lg:p-0 ${
            snap === 'collapsed' ? 'overflow-hidden' : 'overflow-y-auto overscroll-contain'
          }`}
          style={{
            paddingBottom: bottomPadPx > 0 ? `${bottomPadPx}px` : undefined
          }}
        >
          {sheetBody}
        </div>
      </div>
    </div>
  );
}
