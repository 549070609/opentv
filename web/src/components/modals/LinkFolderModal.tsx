import { useState } from 'react';
import { FolderOpen, X } from 'lucide-react';
import { useNavigate } from 'react-router';
import { buildWorkspacePath } from '../../router/paths';
import { useAppStore, useI18n } from '../../store/useAppStore';

declare global {
  interface Window {
    opentvDesktop?: {
      selectFolder?: () => Promise<string | null>;
    };
  }
}

export function LinkFolderModal() {
  const t = useI18n();
  const navigate = useNavigate();
  const locale = useAppStore((s) => s.locale);
  const linkLocalFolder = useAppStore((s) => s.linkLocalFolder);
  const closeModal = useAppStore((s) => s.closeModal);
  const pushToast = useAppStore((s) => s.pushToast);

  const [rootDir, setRootDir] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);

  const handleBrowse = async () => {
    const picked = await window.opentvDesktop?.selectFolder?.();
    if (picked) {
      setRootDir(picked);
      if (!name) {
        const parts = picked.split(/[/\\]/).filter(Boolean);
        setName(parts[parts.length - 1] ?? '');
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rootDir.trim()) return;
    setLoading(true);
    try {
      const linked = await linkLocalFolder(rootDir.trim(), name.trim() || undefined);
      const cid =
        useAppStore.getState().activeCanvasId ?? linked.activeCanvasId ?? linked.canvases?.[0]?.id;
      closeModal();
      void navigate(buildWorkspacePath(linked.id, 'canvas', cid));
      pushToast(locale === 'zh-CN' ? '已关联本地文件夹' : 'Local folder linked', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to link folder', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="otv-modal-backdrop" onClick={closeModal} data-testid="link-folder-modal">
      <div className="otv-modal otv-modal-sm" onClick={(e) => e.stopPropagation()}>
        <div className="otv-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FolderOpen size={16} />
            <h2 className="otv-modal-title">{t.modals.linkFolderTitle}</h2>
          </div>
          <button type="button" className="otv-icon-btn" onClick={closeModal}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)}>
          <div className="otv-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="otv-form-stack">
              <label className="otv-muted" style={{ fontSize: 12 }}>
                {locale === 'zh-CN' ? '本地文件夹绝对路径' : 'Absolute Folder Path'}
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="otv-input"
                  style={{ flex: 1 }}
                  value={rootDir}
                  onChange={(e) => setRootDir(e.target.value)}
                  placeholder="/Users/you/Projects/my-short-drama"
                  required
                />
                {typeof window.opentvDesktop?.selectFolder === 'function' && (
                  <button type="button" className="otv-btn" onClick={() => void handleBrowse()}>
                    {locale === 'zh-CN' ? '选择...' : 'Browse...'}
                  </button>
                )}
              </div>
            </div>

            <div className="otv-form-stack">
              <label className="otv-muted" style={{ fontSize: 12 }}>
                {locale === 'zh-CN' ? '项目显示名称（可选）' : 'Project Name (optional)'}
              </label>
              <input
                className="otv-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={locale === 'zh-CN' ? '默认使用文件夹名称' : 'Defaults to folder name'}
              />
            </div>
          </div>

          <div className="otv-modal-footer">
            <button type="button" className="otv-btn" onClick={closeModal}>
              {t.app.cancel}
            </button>
            <button
              type="submit"
              className="otv-btn otv-btn-primary"
              disabled={loading || !rootDir.trim()}
            >
              {loading ? t.app.loading : t.app.confirm}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
