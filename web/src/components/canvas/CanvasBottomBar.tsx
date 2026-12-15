import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  Clapperboard,
  Hand,
  LayoutGrid,
  Maximize2,
  MousePointer2,
  Play,
  Workflow,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';

interface CanvasBottomBarProps {
  zoomPercent: number;
  onSetZoom: (zoom: number) => void;
  onFitView: () => void;
  onAutoLayout: () => void;
}

export const CanvasBottomBar: React.FC<CanvasBottomBarProps> = ({
  zoomPercent,
  onSetZoom,
  onFitView,
  onAutoLayout,
}) => {
  const locale = useAppStore((s) => s.locale);
  const canvasToolMode = useAppStore((s) => s.canvasToolMode);
  const setCanvasToolMode = useAppStore((s) => s.setCanvasToolMode);
  const viewMode = useAppStore((s) => s.viewMode);
  const setViewMode = useAppStore((s) => s.setViewMode);
  const canvas = useAppStore((s) => s.getActiveCanvas());
  const runWorkflow = useAppStore((s) => s.runWorkflow);

  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [zoomMenuOpen, setZoomMenuOpen] = useState(false);

  const isZh = locale === 'zh-CN';
  const nodeCount = canvas?.nodes.length ?? 0;

  return (
    <div className="otv-canvas-bottom-bar">
      <button
        type="button"
        className={`otv-icon-btn ${canvasToolMode === 'select' ? 'otv-btn-primary' : ''}`}
        title={isZh ? '选择模式 (V)' : 'Select Mode (V)'}
        aria-label={isZh ? '选择模式' : 'Select Mode'}
        onClick={() => setCanvasToolMode('select')}
      >
        <MousePointer2 size={14} />
      </button>
      <button
        type="button"
        className={`otv-icon-btn ${canvasToolMode === 'pan' ? 'otv-btn-primary' : ''}`}
        title={isZh ? '抓手平移 (H)' : 'Pan Mode (H)'}
        aria-label={isZh ? '抓手平移' : 'Pan Mode'}
        onClick={() => setCanvasToolMode('pan')}
      >
        <Hand size={14} />
      </button>

      <div style={{ width: 1, height: 18, background: 'var(--otv-border-subtle)', margin: '0 2px' }} />

      {/* View Switcher Popover (节点画布 <-> 故事板) */}
      <div className="otv-popover-anchor">
        <button
          type="button"
          className="otv-btn otv-btn-ghost"
          onClick={() => {
            setViewMenuOpen((v) => !v);
            setZoomMenuOpen(false);
          }}
        >
          {viewMode === 'storyboard' ? <Clapperboard size={14} /> : <Workflow size={14} />}
          <span>{viewMode === 'storyboard' ? (isZh ? '故事板' : 'Storyboard') : isZh ? '节点画布' : 'Node Canvas'}</span>
          <ChevronDown size={12} />
        </button>

        {viewMenuOpen && (
          <div className="otv-popover otv-dock-popover" style={{ minWidth: 180 }}>
            <button
              type="button"
              className={`otv-mention-item ${viewMode === 'canvas' ? 'active' : ''}`}
              onClick={() => {
                setViewMode('canvas');
                setViewMenuOpen(false);
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Workflow size={14} />
                {isZh ? '节点画布' : 'Node Canvas'}
              </span>
              {viewMode === 'canvas' && <Check size={13} />}
            </button>
            <button
              type="button"
              className={`otv-mention-item ${viewMode === 'storyboard' ? 'active' : ''}`}
              onClick={() => {
                setViewMode('storyboard');
                setViewMenuOpen(false);
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Clapperboard size={14} />
                {isZh ? '故事板' : 'Storyboard'}
              </span>
              {viewMode === 'storyboard' && <Check size={13} />}
            </button>
          </div>
        )}
      </div>

      <button
        type="button"
        className="otv-icon-btn"
        title={isZh ? '自动整理节点布局' : 'Auto-Layout DAG'}
        aria-label={isZh ? '自动整理节点布局' : 'Auto-Layout DAG'}
        onClick={onAutoLayout}
      >
        <LayoutGrid size={14} />
      </button>

      <button
        type="button"
        className="otv-icon-btn"
        title={isZh ? '适应画布视图' : 'Fit View'}
        aria-label={isZh ? '适应画布视图' : 'Fit View'}
        onClick={onFitView}
      >
        <Maximize2 size={14} />
      </button>

      {/* Zoom % Popover */}
      <div className="otv-popover-anchor">
        <button
          type="button"
          className="otv-btn otv-btn-ghost"
          onClick={() => {
            setZoomMenuOpen((v) => !v);
            setViewMenuOpen(false);
          }}
        >
          <span>{zoomPercent}%</span>
          <ChevronDown size={11} />
        </button>

        {zoomMenuOpen && (
          <div className="otv-popover otv-dock-popover" style={{ minWidth: 120 }}>
            {[50, 75, 100, 125, 150].map((pct) => (
              <button
                key={pct}
                type="button"
                className={`otv-mention-item ${zoomPercent === pct ? 'active' : ''}`}
                onClick={() => {
                  onSetZoom(pct / 100);
                  setZoomMenuOpen(false);
                }}
              >
                <span>{pct}%</span>
              </button>
            ))}
            <button
              type="button"
              className="otv-mention-item"
              onClick={() => {
                onFitView();
                setZoomMenuOpen(false);
              }}
            >
              <span>{isZh ? '适应画面' : 'Fit View'}</span>
            </button>
          </div>
        )}
      </div>

      {nodeCount > 0 && (
        <>
          <div style={{ width: 1, height: 18, background: 'var(--otv-border-subtle)', margin: '0 2px' }} />
          <button
            type="button"
            className="otv-btn otv-btn-primary"
            onClick={() => void runWorkflow()}
            title={isZh ? '按 DAG 拓扑顺序运行整条工作流' : 'Run full DAG workflow'}
          >
            <Play size={13} />
            <span>{isZh ? '运行工作流' : 'Run DAG'}</span>
          </button>
        </>
      )}
    </div>
  );
};
