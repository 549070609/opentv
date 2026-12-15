import { useState } from 'react';
import {
  Clapperboard,
  FolderOpen,
  Home,
  Keyboard,
  Languages,
  MessageSquare,
  Moon,
  Plus,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { useAppStore, useI18n } from '../../store/useAppStore';

export function ProjectTabBar() {
  const t = useI18n();
  const route = useAppStore((s) => s.route);
  const theme = useAppStore((s) => s.theme);
  const locale = useAppStore((s) => s.locale);
  const projects = useAppStore((s) => s.projects);
  const openProjectIds = useAppStore((s) => s.openProjectIds);
  const activeProjectId = useAppStore((s) => s.activeProjectId);

  const goHome = useAppStore((s) => s.goHome);
  const openProject = useAppStore((s) => s.openProject);
  const closeProjectTab = useAppStore((s) => s.closeProjectTab);
  const createProject = useAppStore((s) => s.createProject);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const setLocale = useAppStore((s) => s.setLocale);
  const openModal = useAppStore((s) => s.openModal);

  const [showNewMenu, setShowNewMenu] = useState(false);

  const isElectron =
    typeof navigator !== 'undefined' && navigator.userAgent.toLowerCase().includes('electron');

  const handleQuickNew = async () => {
    setShowNewMenu(false);
    const num = projects.length + 1;
    await createProject({
      name: locale === 'zh-CN' ? `短剧项目 ${num}` : `Drama Project ${num}`,
      kind: 'short-drama',
      aspectRatio: '9:16',
    });
  };

  return (
    <header
      className="otv-row1"
      style={isElectron ? { paddingLeft: 76 } : undefined}
      data-testid="project-tab-bar"
    >
      <div className="otv-row1-left">
        <button
          type="button"
          className={`otv-tab-pill ${route === 'home' ? 'active' : ''}`}
          onClick={goHome}
          title={t.app.home}
          data-testid="tab-home-btn"
        >
          <Home size={14} />
          <span>{t.app.home}</span>
        </button>

        <div className="otv-row1-tabs" role="tablist" aria-label="Open projects">
          {openProjectIds.map((pid) => {
            const proj = projects.find((p) => p.id === pid);
            if (!proj) return null;
            const isActive = route === 'workspace' && activeProjectId === pid;
            return (
              <div
                key={pid}
                role="tab"
                aria-selected={isActive}
                className={`otv-tab-pill ${isActive ? 'active' : ''}`}
                onClick={() => void openProject(pid)}
                style={{ cursor: 'pointer' }}
                title={proj.name}
              >
                <Clapperboard size={13} />
                <span className="otv-tab-label">{proj.name}</span>
                <button
                  type="button"
                  className="otv-tab-close"
                  aria-label={`Close ${proj.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    closeProjectTab(pid);
                  }}
                >
                  <X size={12} />
                </button>
              </div>
            );
          })}
        </div>

        <div style={{ position: 'relative', flexShrink: 0 }}>
          <button
            type="button"
            className="otv-icon-btn"
            style={{ width: 28, height: 28 }}
            onClick={() => setShowNewMenu((v) => !v)}
            title={t.home.newCanvasTitle}
            data-testid="tab-add-project-btn"
          >
            <Plus size={15} />
          </button>

          {showNewMenu && (
            <div
              className="otv-popover"
              style={{
                position: 'absolute',
                top: 34,
                left: 0,
                width: 240,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <button
                type="button"
                className="otv-nav-item"
                onClick={() => void handleQuickNew()}
              >
                <Plus size={14} />
                <span>{t.home.newCanvasTitle}</span>
              </button>
              <button
                type="button"
                className="otv-nav-item"
                onClick={() => {
                  setShowNewMenu(false);
                  openModal('link-folder');
                }}
              >
                <FolderOpen size={14} />
                <span>{t.home.linkFolder}</span>
              </button>
              {projects.length > 0 && (
                <>
                  <div className="otv-divider" style={{ margin: '4px 0' }} />
                  <div className="otv-nav-section-label" style={{ paddingTop: 4 }}>
                    {t.home.recentProjects}
                  </div>
                  {projects.slice(0, 5).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="otv-nav-item"
                      onClick={() => {
                        setShowNewMenu(false);
                        void openProject(p.id);
                      }}
                    >
                      <Clapperboard size={13} />
                      <span className="otv-tab-label">{p.name}</span>
                    </button>
                  ))}
                </>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="otv-row1-right">
        <button
          type="button"
          className="otv-btn otv-btn-ghost"
          style={{ height: 28, padding: '0 8px' }}
          onClick={() => setLocale(locale === 'zh-CN' ? 'en-US' : 'zh-CN')}
          title={t.app.language}
          data-testid="locale-toggle-btn"
        >
          <Languages size={14} />
          <span>{locale === 'zh-CN' ? '中文' : 'EN'}</span>
        </button>

        <button
          type="button"
          className="otv-icon-btn"
          style={{ width: 28, height: 28 }}
          onClick={toggleTheme}
          title={theme === 'dark' ? t.app.lightMode : t.app.darkMode}
          data-testid="theme-toggle-btn"
        >
          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>

        <button
          type="button"
          className="otv-icon-btn"
          style={{ width: 28, height: 28 }}
          onClick={() => openModal('shortcuts')}
          title={t.app.shortcuts}
        >
          <Keyboard size={15} />
        </button>

        <button
          type="button"
          className="otv-btn otv-btn-ghost"
          style={{ height: 28, padding: '0 8px' }}
          onClick={() => openModal('settings', 'feedback')}
        >
          <MessageSquare size={14} />
          <span>{t.app.feedback}</span>
        </button>

        <button
          type="button"
          className="otv-icon-btn"
          style={{ width: 28, height: 28 }}
          onClick={() => openModal('settings', 'models')}
          title={t.app.settings}
          data-testid="header-settings-btn"
        >
          <Settings size={15} />
        </button>
      </div>
    </header>
  );
}
