import React, { useEffect, useMemo, useRef, useState } from 'react';

export interface VirtualGridProps<T> {
  items: T[];
  getKey: (item: T, index: number) => string | number;
  renderItem: (item: T, index: number) => React.ReactNode;
  aspect?: 'landscape' | 'poster' | 'row';
  minColumnWidth?: number;
  mobileColumns?: number;
  gap?: number;
  fixedRowHeight?: number;
  overscanRows?: number;
}

function findScrollContainer(el: HTMLElement | null): HTMLElement | Window {
  let node = el?.parentElement ?? null;
  while (node) {
    const style = window.getComputedStyle(node);
    if (/(auto|scroll)/.test(style.overflowY)) {
      return node;
    }
    node = node.parentElement;
  }
  return window;
}

/**
 * Grid/Lista virtualizada nativa (zero dependências externas).
 * Renderiza apenas as linhas visíveis + overscan, mantendo 60 FPS mesmo com +20.000 itens.
 */
export function VirtualGrid<T>({
  items,
  getKey,
  renderItem,
  aspect = 'poster',
  minColumnWidth = 175,
  mobileColumns = 2,
  gap = 16,
  fixedRowHeight,
  overscanRows = 3,
}: VirtualGridProps<T>): React.ReactElement {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(960);
  const [viewportRange, setViewportRange] = useState<{ top: number; height: number }>({
    top: 0,
    height: 900,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const nextWidth = el.clientWidth;
      if (nextWidth > 0) {
        setContainerWidth((prev) => (Math.abs(prev - nextWidth) > 2 ? nextWidth : prev));
      }
    };

    updateWidth();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateWidth);
      ro.observe(el);
    } else {
      window.addEventListener('resize', updateWidth);
    }

    return () => {
      if (ro) ro.disconnect();
      else window.removeEventListener('resize', updateWidth);
    };
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const scroller = findScrollContainer(el);
    let rafId: number | null = null;

    const measureScroll = () => {
      rafId = null;
      const node = containerRef.current;
      if (!node) return;

      if (scroller === window) {
        const rect = node.getBoundingClientRect();
        const top = Math.max(0, -rect.top);
        const height = window.innerHeight || 900;
        setViewportRange((prev) =>
          Math.abs(prev.top - top) > 8 || Math.abs(prev.height - height) > 8
            ? { top, height }
            : prev
        );
      } else {
        const scrollerEl = scroller as HTMLElement;
        const scrollerRect = scrollerEl.getBoundingClientRect();
        const nodeRect = node.getBoundingClientRect();
        const top = Math.max(0, scrollerRect.top - nodeRect.top);
        const height = scrollerEl.clientHeight || 900;
        setViewportRange((prev) =>
          Math.abs(prev.top - top) > 8 || Math.abs(prev.height - height) > 8
            ? { top, height }
            : prev
        );
      }
    };

    const onScroll = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(measureScroll);
      }
    };

    measureScroll();
    scroller.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      scroller.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [items.length]);

  const isMobile = typeof window !== 'undefined' ? window.innerWidth <= 768 : containerWidth <= 640;
  const effectiveGap = isMobile ? Math.min(gap, 12) : gap;

  const columns = useMemo(() => {
    if (aspect === 'row') return 1;
    if (isMobile) return Math.max(1, mobileColumns);
    return Math.max(2, Math.floor((containerWidth + effectiveGap) / (minColumnWidth + effectiveGap)));
  }, [aspect, isMobile, mobileColumns, containerWidth, effectiveGap, minColumnWidth]);

  const rowHeight = useMemo(() => {
    if (fixedRowHeight && fixedRowHeight > 0) return fixedRowHeight;
    if (aspect === 'row') return 78;
    const colWidth = Math.max(120, (containerWidth - effectiveGap * (columns - 1)) / columns);
    if (aspect === 'landscape') {
      return Math.round(colWidth * (9 / 16) + 74);
    }
    return Math.round(colWidth * 1.5 + 72);
  }, [fixedRowHeight, aspect, containerWidth, effectiveGap, columns]);

  const rowStep = rowHeight + effectiveGap;
  const totalRows = Math.ceil(items.length / columns);
  const totalHeight = Math.max(0, totalRows * rowStep - (totalRows > 0 ? effectiveGap : 0));

  const startRow = Math.max(0, Math.floor(viewportRange.top / rowStep) - overscanRows);
  const visibleRowCount = Math.ceil(viewportRange.height / rowStep) + overscanRows * 2;
  const endRow = Math.min(totalRows - 1, startRow + visibleRowCount);

  const visibleSlice = useMemo(() => {
    if (totalRows === 0 || endRow < startRow) return [];
    const startIdx = startRow * columns;
    const endIdx = Math.min(items.length, (endRow + 1) * columns);
    return items.slice(startIdx, endIdx).map((item, offset) => ({
      item,
      index: startIdx + offset,
    }));
  }, [items, totalRows, startRow, endRow, columns]);

  const offsetY = startRow * rowStep;

  return (
    <div
      ref={containerRef}
      style={{
        position: 'relative',
        width: '100%',
        height: `${totalHeight}px`,
        minWidth: 0,
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          transform: `translate3d(0, ${offsetY}px, 0)`,
          display: 'grid',
          gridTemplateColumns:
            aspect === 'row' ? 'minmax(0, 1fr)' : `repeat(${columns}, minmax(0, 1fr))`,
          gap: `${effectiveGap}px`,
        }}
      >
        {visibleSlice.map(({ item, index }) => (
          <div key={getKey(item, index)} style={{ minWidth: 0 }}>
            {renderItem(item, index)}
          </div>
        ))}
      </div>
    </div>
  );
}
