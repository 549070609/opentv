import { useEffect, useRef, useState, type RefObject } from 'react';
import type { ReactFlowInstance } from '@xyflow/react';
import { ensureNonOverlappingLayout } from '@shared/canvas-graph';
import type { CanvasDocument, CanvasNode } from '@shared/types';

const TEMPLATE_LAYOUT_SETTLE_MS = 3500;
const pendingTemplateLayoutDeadlines = new Map<string, number>();

function makeCanvasKey(projectId: string, canvasId: string): string {
  return `${projectId}:${canvasId}`;
}

export function markCanvasPendingTemplateLayout(projectId?: string | null, canvasId?: string | null): void {
  if (!projectId || !canvasId) return;
  pendingTemplateLayoutDeadlines.set(makeCanvasKey(projectId, canvasId), Date.now() + TEMPLATE_LAYOUT_SETTLE_MS);
}

export function clearCanvasPendingTemplateLayout(projectId?: string | null, canvasId?: string | null): void {
  if (!projectId || !canvasId) return;
  pendingTemplateLayoutDeadlines.delete(makeCanvasKey(projectId, canvasId));
}

interface UseTemplateAutoLayoutOptions {
  canvas: CanvasDocument | undefined;
  nodesInitialized: boolean;
  dimsTick: number;
  measuredRef: RefObject<Record<string, { width?: number; height?: number }>>;
  reactFlow: ReactFlowInstance;
  setNodes: (nodes: CanvasNode[], save?: boolean, recordHistory?: boolean) => void;
  dismissCanvasMenus: () => void;
  onAutoLayout: () => void;
  isModalOpen: () => boolean;
}

export function useTemplateAutoLayout({
  canvas,
  nodesInitialized,
  dimsTick,
  measuredRef,
  reactFlow,
  setNodes,
  dismissCanvasMenus,
  onAutoLayout,
  isModalOpen,
}: UseTemplateAutoLayoutOptions): number {
  const [fitRevision, setFitRevision] = useState(0);
  const lastFittedCanvasRef = useRef<string | null>(null);
  const initialLayoutCheckedRef = useRef<Set<string>>(new Set());

  const canvasKey = canvas ? makeCanvasKey(canvas.projectId, canvas.id) : null;
  const nodeCount = canvas?.nodes.length ?? 0;
  const canvasIdentity = canvas
    ? `${canvasKey}:${nodeCount > 0 ? 'nonempty' : 'empty'}`
    : null;
  const pendingDeadline = canvasKey ? pendingTemplateLayoutDeadlines.get(canvasKey) : undefined;
  const pendingTemplateLayout = pendingDeadline !== undefined;

  // Safeguard newly instantiated templates once React Flow measures real card DOM sizes,
  // and keep watching async media-load resizes during a bounded settle window.
  useEffect(() => {
    if (!canvas || !canvasKey || !pendingTemplateLayout || pendingDeadline === undefined) return;
    if (Date.now() >= pendingDeadline) {
      pendingTemplateLayoutDeadlines.delete(canvasKey);
      return;
    }
    if (canvas.nodes.length < 2) {
      pendingTemplateLayoutDeadlines.delete(canvasKey);
      initialLayoutCheckedRef.current.add(canvasKey);
      return;
    }
    if (!nodesInitialized) return;

    const timer = window.setTimeout(() => {
      const currentDeadline = pendingTemplateLayoutDeadlines.get(canvasKey);
      if (currentDeadline === undefined) return;

      const measuredSnapshot: Record<string, { width?: number; height?: number }> = {};
      for (const node of canvas.nodes) {
        const domDim = measuredRef.current[node.id] ?? reactFlow.getNode(node.id)?.measured;
        if (
          typeof domDim?.width !== 'number' ||
          !Number.isFinite(domDim.width) ||
          domDim.width <= 0 ||
          typeof domDim?.height !== 'number' ||
          !Number.isFinite(domDim.height) ||
          domDim.height <= 0
        ) {
          return;
        }
        measuredSnapshot[node.id] = { width: domDim.width, height: domDim.height };
      }

      const isFirstCheck = !initialLayoutCheckedRef.current.has(canvasKey);
      initialLayoutCheckedRef.current.add(canvasKey);

      const { nodes: laidOut, relaidOut } = ensureNonOverlappingLayout(
        canvas.nodes,
        canvas.edges,
        measuredSnapshot,
      );
      if (relaidOut) {
        lastFittedCanvasRef.current = null;
        setNodes(laidOut, true, false);
        setFitRevision((revision) => revision + 1);
      } else if (isFirstCheck) {
        lastFittedCanvasRef.current = null;
        setFitRevision((revision) => revision + 1);
      }

      if (Date.now() >= currentDeadline) {
        pendingTemplateLayoutDeadlines.delete(canvasKey);
      }
    }, 100);

    return () => window.clearTimeout(timer);
  }, [
    canvas,
    canvasKey,
    pendingTemplateLayout,
    pendingDeadline,
    nodesInitialized,
    dimsTick,
    measuredRef,
    reactFlow,
    setNodes,
  ]);

  // Auto-fit newly opened or template-instantiated canvases once measured and clear of overlaps.
  useEffect(() => {
    if (!canvasIdentity || nodeCount === 0 || !nodesInitialized) return;
    if (
      canvasKey &&
      pendingTemplateLayoutDeadlines.has(canvasKey) &&
      !initialLayoutCheckedRef.current.has(canvasKey)
    ) {
      return;
    }
    if (lastFittedCanvasRef.current === canvasIdentity) return;
    const raf = window.requestAnimationFrame(() => {
      lastFittedCanvasRef.current = canvasIdentity;
      void reactFlow.fitView({ padding: 0.16, maxZoom: 1, duration: 240 })
        .then(() => setFitRevision((revision) => revision + 1));
    });
    return () => window.cancelAnimationFrame(raf);
  }, [canvasIdentity, canvasKey, nodeCount, nodesInitialized, fitRevision, reactFlow]);

  // Shift+L keyboard shortcut for full-canvas auto-layout.
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (
        !ev.shiftKey ||
        ev.metaKey ||
        ev.ctrlKey ||
        ev.altKey ||
        ev.isComposing ||
        ev.repeat ||
        ev.key.toLowerCase() !== 'l' ||
        isModalOpen()
      ) {
        return;
      }
      ev.preventDefault();
      dismissCanvasMenus();
      onAutoLayout();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dismissCanvasMenus, onAutoLayout, isModalOpen]);

  return fitRevision;
}
