import { useCallback, useEffect, useRef, useState } from 'react';

interface Point {
  x: number;
  y: number;
}

interface Size {
  width: number;
  height: number;
}

interface View {
  zoom: number;
  pan: Point;
}

export function useZoomPan(base: Size, minZoom = 1, maxZoom = 6) {
  const [stage, setStage] = useState<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState<Size>({ width: 0, height: 0 });
  const [view, setViewState] = useState<View>({ zoom: minZoom, pan: { x: 0, y: 0 } });
  const viewRef = useRef(view);

  const setView = useCallback((next: View) => {
    viewRef.current = next;
    setViewState(next);
  }, []);

  useEffect(() => {
    if (!stage) {
      setStageSize({ width: 0, height: 0 });
      return;
    }

    const updateSize = () => {
      const next = { width: stage.clientWidth, height: stage.clientHeight };
      setStageSize(current =>
        current.width === next.width && current.height === next.height ? current : next
      );
    };
    updateSize();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateSize);
      return () => window.removeEventListener('resize', updateSize);
    }

    const observer = new ResizeObserver(updateSize);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [stage]);

  const clampPan = useCallback((pan: Point, zoom: number): Point => {
    if (!stage || stageSize.width <= 0 || stageSize.height <= 0) return pan;
    const maxX = Math.max(0, (base.width * zoom - stageSize.width) / 2);
    const maxY = Math.max(0, (base.height * zoom - stageSize.height) / 2);
    return {
      x: Math.min(maxX, Math.max(-maxX, pan.x)),
      y: Math.min(maxY, Math.max(-maxY, pan.y)),
    };
  }, [base.height, base.width, stage, stageSize.height, stageSize.width]);

  useEffect(() => {
    const current = viewRef.current;
    const pan = clampPan(current.pan, current.zoom);
    if (pan.x !== current.pan.x || pan.y !== current.pan.y) {
      setView({ ...current, pan });
    }
  }, [clampPan, setView]);

  const zoomAt = useCallback((targetZoom: number, clientX?: number, clientY?: number) => {
    const { zoom, pan } = viewRef.current;
    const nextZoom = Math.min(maxZoom, Math.max(minZoom, targetZoom));
    if (nextZoom <= minZoom) {
      setView({ zoom: minZoom, pan: { x: 0, y: 0 } });
      return;
    }

    let anchorX = 0;
    let anchorY = 0;
    if (stage && clientX !== undefined && clientY !== undefined) {
      const bounds = stage.getBoundingClientRect();
      anchorX = clientX - (bounds.left + bounds.width / 2);
      anchorY = clientY - (bounds.top + bounds.height / 2);
    }
    const ratio = nextZoom / zoom;
    setView({
      zoom: nextZoom,
      pan: clampPan({
        x: anchorX - ratio * (anchorX - pan.x),
        y: anchorY - ratio * (anchorY - pan.y),
      }, nextZoom),
    });
  }, [clampPan, maxZoom, minZoom, setView, stage]);

  const panTo = useCallback((pan: Point) => {
    setView({
      zoom: viewRef.current.zoom,
      pan: clampPan(pan, viewRef.current.zoom),
    });
  }, [clampPan, setView]);

  const reset = useCallback(() => {
    setView({ zoom: minZoom, pan: { x: 0, y: 0 } });
  }, [minZoom, setView]);

  useEffect(() => {
    if (!stage) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? 400 : 1;
      const speed = event.ctrlKey ? 0.01 : 0.0015;
      zoomAt(
        viewRef.current.zoom * Math.exp(-event.deltaY * unit * speed),
        event.clientX,
        event.clientY
      );
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [stage, zoomAt]);

  return { stageRef: setStage, view, viewRef, zoomAt, panTo, reset };
}
