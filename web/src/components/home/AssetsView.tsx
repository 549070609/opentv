import { useEffect, useState } from 'react';
import { FileText, Film, Image as ImageIcon, Music, RefreshCw, Search } from 'lucide-react';
import { api } from '../../api/client';
import { useAppStore, useI18n } from '../../store/useAppStore';

export function AssetsView() {
  const t = useI18n();
  const locale = useAppStore((s) => s.locale);
  const allAssets = useAppStore((s) => s.allAssets);
  const refreshAllAssets = useAppStore((s) => s.refreshAllAssets);
  const openProject = useAppStore((s) => s.openProject);

  const [kindFilter, setKindFilter] = useState<'all' | 'image' | 'video' | 'audio' | 'script'>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    void refreshAllAssets();
  }, [refreshAllAssets]);

  const filtered = allAssets.filter((a) => {
    if (kindFilter !== 'all' && a.kind !== kindFilter) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      a.name.toLowerCase().includes(q) ||
      (a.projectName ?? '').toLowerCase().includes(q) ||
      (a.prompt ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }} data-testid="assets-view">
      <div className="otv-form-row">
        <div>
          <h1 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{t.app.assets}</h1>
          <div className="otv-muted" style={{ fontSize: 12, marginTop: 2 }}>
            {locale === 'zh-CN'
              ? '跨项目浏览所有本地生成的图片、视频片段、配音与成片 MP4'
              : 'Browse all locally generated images, clips, audio stems, and stitched finals'}
          </div>
        </div>
        <button type="button" className="otv-btn" onClick={() => void refreshAllAssets()}>
          <RefreshCw size={14} />
          <span>{t.app.refresh}</span>
        </button>
      </div>

      <div className="otv-form-row" style={{ flexWrap: 'wrap' }}>
        <div className="otv-composer-pills">
          {(
            [
              { id: 'all', label: t.assets.all },
              { id: 'image', label: t.assets.images },
              { id: 'video', label: t.assets.videos },
              { id: 'audio', label: t.assets.audio },
              { id: 'script', label: t.assets.scripts },
            ] as const
          ).map((tab) => (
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
            placeholder={t.app.search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="otv-card otv-card-pad" style={{ padding: 40, alignItems: 'center' }}>
          <p className="otv-muted" style={{ margin: 0 }}>{t.assets.empty}</p>
        </div>
      ) : (
        <div className="otv-grid-4">
          {filtered.map((asset) => {
            const mediaUrl = asset.url || api.getAssetFileUrl(asset.projectId, asset.relativePath);
            return (
              <div key={`${asset.projectId}:${asset.id}`} className="otv-card">
                <div className="otv-project-thumb" style={{ height: 150 }}>
                  {asset.kind === 'image' && <img src={mediaUrl} alt={asset.name} />}
                  {asset.kind === 'video' && <video src={mediaUrl} controls preload="metadata" />}
                  {asset.kind === 'audio' && (
                    <div style={{ padding: 12, width: '100%' }}>
                      <Music size={22} className="otv-muted" style={{ marginBottom: 8 }} />
                      <audio src={mediaUrl} controls style={{ width: '100%' }} />
                    </div>
                  )}
                  {asset.kind !== 'image' && asset.kind !== 'video' && asset.kind !== 'audio' && (
                    <FileText size={26} className="otv-subtle" />
                  )}
                  <span className="otv-badge" style={{ position: 'absolute', top: 8, left: 8 }}>
                    {asset.kind === 'image' && <ImageIcon size={11} />}
                    {asset.kind === 'video' && <Film size={11} />}
                    {asset.kind === 'audio' && <Music size={11} />}
                    <span>{asset.category ?? asset.kind}</span>
                  </span>
                </div>
                <div className="otv-project-body">
                  <div
                    style={{
                      fontWeight: 600,
                      fontSize: 12,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                    title={asset.name}
                  >
                    {asset.name}
                  </div>
                  <div className="otv-form-row">
                    <span className="otv-subtle" style={{ fontSize: 11 }}>
                      {asset.projectName ?? asset.projectId}
                    </span>
                    <button
                      type="button"
                      className="otv-btn"
                      style={{ height: 24, padding: '0 8px', fontSize: 11 }}
                      onClick={() => void openProject(asset.projectId)}
                    >
                      {t.assets.openProject}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
