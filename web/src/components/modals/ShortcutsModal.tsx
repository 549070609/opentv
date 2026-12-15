import { Keyboard, X } from 'lucide-react';
import { useAppStore, useI18n } from '../../store/useAppStore';

export function ShortcutsModal() {
  const t = useI18n();
  const locale = useAppStore((s) => s.locale);
  const closeModal = useAppStore((s) => s.closeModal);

  const items = [
    { key: 'Double Click', desc: locale === 'zh-CN' ? '在画布空白处快速创建节点' : 'Create node on canvas' },
    { key: 'Space + Drag', desc: locale === 'zh-CN' ? '平移无限画布' : 'Pan infinite canvas' },
    { key: 'Cmd / Ctrl + Scroll', desc: locale === 'zh-CN' ? '缩放画布' : 'Zoom canvas' },
    { key: 'Delete / Backspace', desc: locale === 'zh-CN' ? '删除选中节点或连线' : 'Delete selected node or edge' },
    { key: 'Cmd / Ctrl + Enter', desc: locale === 'zh-CN' ? '发送 Agent 指令' : 'Send Agent prompt' },
    { key: '@', desc: locale === 'zh-CN' ? '在 Agent 输入框唤起 @模型 / @节点 / @资产 补全' : 'Open @model / @node / @asset autocomplete' },
  ];

  return (
    <div className="otv-modal-backdrop" onClick={closeModal}>
      <div className="otv-modal otv-modal-sm" onClick={(e) => e.stopPropagation()}>
        <div className="otv-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Keyboard size={16} />
            <h2 className="otv-modal-title">{t.modals.shortcutsTitle}</h2>
          </div>
          <button type="button" className="otv-icon-btn" onClick={closeModal}>
            <X size={16} />
          </button>
        </div>
        <div className="otv-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {items.map((item) => (
            <div
              key={item.key}
              className="otv-form-row"
              style={{
                padding: '8px 12px',
                borderRadius: 'var(--otv-radius-sm)',
                background: 'var(--otv-surface-2)',
              }}
            >
              <span style={{ fontSize: 12 }}>{item.desc}</span>
              <span className="otv-badge" style={{ fontFamily: 'var(--otv-font-mono)' }}>{item.key}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
