import React from 'react';
import type { NodeProps } from '@xyflow/react';
import { Film, PlaySquare, Sparkles } from 'lucide-react';
import type { CanvasNodeData } from '@shared/types';
import { api } from '@/api/client';
import { useAppStore } from '@/store/useAppStore';
import { NodeFrame } from './NodeFrame';

export const VideoNode: React.FC<NodeProps> = ({ id, data, selected }) => {
  const nodeData = data as CanvasNodeData;
  const locale = useAppStore((s) => s.locale);
  const activeProjectId = useAppStore((s) => s.activeProjectId);
  const updateNode = useAppStore((s) => s.updateNode);
  const selectNode = useAppStore((s) => s.selectNode);
  const isZh = locale === 'zh-CN';

  const output = nodeData.outputAssets?.[0];
  const videoUrl = output
    ? output.url || (activeProjectId ? api.getAssetFileUrl(activeProjectId, output.relativePath) : '')
    : '';

  return (
    <NodeFrame id={id} nodeType="video" data={nodeData} selected={selected}>
      {videoUrl ? (
        <div className="otv-node-media nodrag">
          <video src={videoUrl} controls playsInline preload="metadata" />
        </div>
      ) : (
        <div className="otv-node-placeholder">
          <Film size={22} className="otv-subtle" />
          <div className="otv-muted" style={{ fontSize: 11.5, lineHeight: 1.4 }}>
            {nodeData.prompt
              ? nodeData.prompt.slice(0, 90) + (nodeData.prompt.length > 90 ? '...' : '')
              : isZh
                ? '连接首帧图片或输入提示词生成视频'
                : 'Connect keyframe or enter prompt'}
          </div>
          <div className="otv-node-quick-btns nodrag">
            <button
              type="button"
              className="otv-pill"
              style={{ height: 26, fontSize: 11 }}
              onClick={() => {
                updateNode(id, { mode: 'first-last-frame' });
                selectNode(id);
              }}
            >
              <PlaySquare size={11} />
              <span>{isZh ? '首尾帧生成视频' : 'First+Last'}</span>
            </button>
            <button
              type="button"
              className="otv-pill"
              style={{ height: 26, fontSize: 11 }}
              onClick={() => {
                updateNode(id, { mode: 'image-to-video' });
                selectNode(id);
              }}
            >
              <Sparkles size={11} />
              <span>{isZh ? '首帧生成视频' : 'First Frame'}</span>
            </button>
          </div>
        </div>
      )}

      {nodeData.model && (
        <div className="otv-subtle" style={{ fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {nodeData.mode ? `${nodeData.mode} · ` : ''}
          {nodeData.model}
        </div>
      )}
    </NodeFrame>
  );
};
