import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  Clapperboard,
  Hand,
  Laptop,
  LayoutGrid,
  Maximize2,
  Mouse,
  MousePointer2,
  Play,
  SlidersHorizontal,
  Workflow,
} from 'lucide-react';
import { useNavigate } from 'react-router';
import { buildWorkspacePath } from '@/router/paths';
import { useAppStore, type ViewMode } from '@/store/useAppStore';
import type { CanvasInputMode } from '@/utils/canvasInput';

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
  const navigate = useNavigate();
  const locale = useAppStore((s) => s.locale);
  const activeProjectId = useAppStore((s) => s.activeProjectId);
  const activeCanvasId = useAppStore((s) => s.activeCanvasId);
  const canvasToolMode = useAppStore((s) => s.canvasToolMode);
  const setCanvasToolMode = useAppStore((s) => s.setCanvasToolMode);
  const canvasInputMode = useAppStore((s) => s.canvasInputMode);
  const setCanvasInputMode = useAppStore((s) => s.setCanvasInputMode);
  const viewMode = useAppStore((s) => s.viewMode);
  const setViewMode = useAppStore((s) => s.setViewMode);
  const canvas = useAppStore((s) => s.getActiveCanvas());
  const runWorkflow = useAppStore((s) => s.runWorkflow);

  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [zoomMenuOpen, setZoomMenuOpen] = useState(false);
  const [inputMenuOpen, setInputMenuOpen] = useState(false);

  const handleSwitchViewMode = (mode: ViewMode) => {
    setViewMenuOpen(false);
    setViewMode(mode);
    if (activeProjectId) {
      void navigate(buildWorkspacePath(activeProjectId, mode, activeCanvasId));
    }
  };

  const isZh = locale === 'zh-CN';
  const nodeCount = canvas?.nodes.length ?? 0;

  const inputModes: Array<{ id: CanvasInputMode; label: string; icon: React.ReactNode }> = [
    { id: 'auto', label: isZh ? '自动识别' : 'Auto', icon: <SlidersHorizontal size={13} /> },
    { id: 'trackpad', label: isZh ? '触控板 (Mac)' : 'Trackpad (Mac)', icon: <Laptop size={13} /> },
    { id: 'mouse', label: isZh ? '鼠标 (Win)' : 'Mouse (Win)', icon: <Mouse size={13} /> },
  ];

  const activeInputIcon =
    canvasInputMode === 'trackpad' ? (
      <Laptop size={13} />
    ) : canvasInputMode === 'mouse' ? (
      <Mouse size={13} />
    ) : (
      <SlidersHorizontal size={13} />
    );

  return (
    <div className="otv-canvas-bottom-bar nowheel">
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
        title={isZh ? '抓手平移 (H / Space)' : 'Pan Mode (H / Space)'}
        aria-label={isZh ? '抓手平移' : 'Pan Mode'}
        onClick={() => setCanvasToolMode('pan')}
      >
        <Hand size={14} />
      </button>

      {/* Mac Trackpad / Windows Mouse Input Switcher */}
      <div className="otv-popover-anchor">
        <button
          type="button"
          className="otv-icon-btn"
          title={
            isZh
              ? '画布交互模式（触控板 / 鼠标）'
              : 'Canvas Input Mode (Trackpad / Mouse)'
          }
          aria-label={isZh ? '画布交互模式' : 'Canvas Input Mode'}
          data-testid="canvas-input-mode-btn"
          onClick={() => {
            setInputMenuOpen((v) => !v);
            setViewMenuOpen(false);
            setZoomMenuOpen(false);
          }}
        >
          {activeInputIcon}
        </button>

        {inputMenuOpen && (
          <div className="otv-popover otv-dock-popover" style={{ minWidth: 190 }}>
            <div className="otv-subtle" style={{ fontSize: 11, fontWeight: 600, padding: '4px 6px' }}>
              {isZh ? 'Mac / Win 操作方式' : 'Mac / Win Input Mode'}
            </div>
            {inputModes.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`otv-mention-item ${canvasInputMode === item.id ? 'active' : ''}`}
                data-testid={`canvas-input-mode-option-${item.id}`}
                onClick={() => {
                  setCanvasInputMode(item.id);
                  setInputMenuOpen(false);
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {canvasInputMode === item.id && <Check size={13} />}
              </button>
            ))}
          </div>
        )}
      </div>

      <div style={{ width: 1, height: 16, background: 'var(--otv-border-subtle)', margin: '0 2px' }} />

      {/* View Switcher Popover (节点画布 <-> 故事板) */}
      <div className="otv-popover-anchor">
        <button
          type="button"
          className="otv-btn otv-btn-ghost"
          onClick={() => {
            setViewMenuOpen((v) => !v);
            setZoomMenuOpen(false);
            setInputMenuOpen(false);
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
              onClick={() => handleSwitchViewMode('canvas')}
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
              onClick={() => handleSwitchViewMode('storyboard')}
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
            setInputMenuOpen(false);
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
          <div style={{ width: 1, height: 16, background: 'var(--otv-border-subtle)', margin: '0 2px' }} />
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
