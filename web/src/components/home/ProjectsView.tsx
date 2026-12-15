import { useRef, useState } from 'react';
import {
  Clapperboard,
  Download,
  FolderOpen,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../../api/client';
import { useAppStore, useI18n } from '../../store/useAppStore';

export function ProjectsView() {
  const t = useI18n();
  const locale = useAppStore((s) => s.locale);
  const projects = useAppStore((s) => s.projects);
  const createProject = useAppStore((s) => s.createProject);
  const openProject = useAppStore((s) => s.openProject);
  const deleteProject = useAppStore((s) => s.deleteProject);
  const importProjectZip = useAppStore((s) => s.importProjectZip);
  const openModal = useAppStore((s) => s.openModal);
  const pushToast = useAppStore((s) => s.pushToast);

  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<string>('all');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const filtered = projects.filter((p) => {
    if (kindFilter !== 'all' && p.kind !== kindFilter) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return p.name.toLowerCase().includes(q) || p.rootDir.toLowerCase().includes(q);
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }} data-testid="projects-view">
      <div className="otv-form-row" style={{ flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{t.home.allProjects}</h1>
          <div className="otv-muted" style={{ fontSize: 12, marginTop: 2 }}>
            {locale === 'zh-CN'
              ? '所有项目均存储在本地目录中，支持直接用外部 Agent 读写与 .opentv.zip 打包分享'
              : 'Every project lives in a real local folder with portable .opentv.zip export'}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button type="button" className="otv-btn" onClick={() => openModal('link-folder')}>
            <FolderOpen size={14} />
            <span>{t.home.linkFolder}</span>
          </button>
          <button type="button" className="otv-btn" onClick={() => fileRef.current?.click()}>
            <Upload size={14} />
            <span>{t.home.importZip}</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".zip,.opentv.zip"
            style={{ display: 'none' }}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.currentTarget.value = '';
              if (!f) return;
              try {
                await importProjectZip(f);
              } catch (err) {
                pushToast(err instanceof Error ? err.message : 'Import failed', 'error');
              }
            }}
          />
          <button
            type="button"
            className="otv-btn otv-btn-primary"
            onClick={() =>
              void createProject({
                name: locale === 'zh-CN' ? `新建项目 ${projects.length + 1}` : `Project ${projects.length + 1}`,
                kind: 'short-drama',
                aspectRatio: '9:16',
              })
            }
          >
            <Plus size={14} />
            <span>{t.home.newCanvasTitle}</span>
          </button>
        </div>
      </div>

      <div className="otv-form-row">
        <div className="otv-composer-pills">
          {[
            { id: 'all', label: t.assets.all },
            { id: 'short-drama', label: locale === 'zh-CN' ? '短剧' : 'Short Drama' },
            { id: 'comic-drama', label: locale === 'zh-CN' ? '漫剧' : 'Motion Comic' },
            { id: 'video', label: locale === 'zh-CN' ? '视频' : 'Video' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`otv-pill ${kindFilter === tab.id ? 'active' : ''}`}
              onClick={() => setKindFilter(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="otv-search-wrap" style={{ width: 240 }}>
          <Search size={14} className="otv-subtle" />
          <input
            type="text"
            placeholder={t.home.searchProjects}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="otv-card otv-card-pad" style={{ padding: 36, alignItems: 'center' }}>
          <p className="otv-muted" style={{ margin: 0 }}>{t.home.noProjects}</p>
        </div>
      ) : (
        <div className="otv-grid-3">
          {filtered.map((p) => (
            <div key={p.id} className="otv-card otv-card-pad" style={{ gap: 10 }}>
              <div className="otv-form-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <Clapperboard size={16} className="otv-muted" />
                  <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {p.name}
                  </strong>
                </div>
                <span className="otv-badge">{p.aspectRatio}</span>
              </div>

              <div
                className="otv-subtle"
                style={{
                  fontSize: 11,
                  fontFamily: 'var(--otv-font-mono)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={p.rootDir}
              >
                {p.rootDir}
              </div>

              <div className="otv-form-row">
                <span className="otv-badge">
                  {p.canvases?.length ?? 1} {t.workspace.canvasPrefix}
                </span>
                <span className="otv-badge otv-badge-accent">
                  ${(p.totalCostUsd ?? 0).toFixed(4)}
                </span>
              </div>

              <div className="otv-form-row" style={{ marginTop: 4 }}>
                <button
                  type="button"
                  className="otv-btn otv-btn-primary"
                  style={{ flex: 1 }}
                  onClick={() => void openProject(p.id)}
                >
                  {t.home.openInCanvas}
                </button>
                <a
                  className="otv-icon-btn"
                  href={api.getExportProjectUrl(p.id)}
                  download
                  title="Export .opentv.zip"
                >
                  <Download size={14} />
                </a>
                <button
                  type="button"
                  className="otv-icon-btn"
                  onClick={() => void deleteProject(p.id)}
                  title={t.app.delete}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
