import { useCallback, useRef, useState } from 'react';
import {
  ChevronDown,
  FolderOpen,
  GitBranch,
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
import { useLocation, useNavigate } from 'react-router';
import { buildWorkspacePath, parseWorkspacePath } from '../../router/paths';
import { useAppStore, useI18n } from '../../store/useAppStore';
import { useDismissable } from '../../utils/useDismissable';

interface DesktopHint {
  platform?: 'darwin' | 'win32' | 'linux';
  insetLeft?: number;
}

export function ProjectTabBar() {
  const t = useI18n();
  const location = useLocation();
  const navigate = useNavigate();

  const theme = useAppStore((s) => s.theme);
  const locale = useAppStore((s) => s.locale);
  const projects = useAppStore((s) => s.projects);
  const openProjectIds = useAppStore((s) => s.openProjectIds);

  const closeProjectTab = useAppStore((s) => s.closeProjectTab);
  const createProject = useAppStore((s) => s.createProject);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const setLocale = useAppStore((s) => s.setLocale);
  const openModal = useAppStore((s) => s.openModal);

  const [creating, setCreating] = useState(false);
  const [showSwitcher, setShowSwitcher] = useState(false);
  const switcherRef = useRef<HTMLDivElement | null>(null);
  const closeSwitcher = useCallback(() => setShowSwitcher(false), []);
  useDismissable(showSwitcher, closeSwitcher, switcherRef);

  const desktop = (window as unknown as { __OPENTV_DESKTOP__?: DesktopHint }).__OPENTV_DESKTOP__;
  const parsedWorkspace = parseWorkspacePath(location.pathname);
  const isHomeActive = !parsedWorkspace && !location.pathname.startsWith('/settings');
  const isElectron =
    Boolean(desktop) ||
    (typeof navigator !== 'undefined' && navigator.userAgent.toLowerCase().includes('electron'));

  const headerStyle: React.CSSProperties | undefined = isElectron
    ? desktop?.platform === 'win32'
      ? { paddingRight: 138 }
      : { paddingLeft: desktop?.insetLeft ?? 76 }
    : undefined;

  const navigateToProject = (projectId: string, canvasId?: string | null) => {
    const proj = projects.find((p) => p.id === projectId);
    const targetCanvas = canvasId ?? proj?.activeCanvasId ?? proj?.canvases?.[0]?.id;
    void navigate(buildWorkspacePath(projectId, 'canvas', targetCanvas));
  };

  const handleQuickNew = async () => {
    if (creating) return;
    setCreating(true);
    setShowSwitcher(false);
    try {
      const num = projects.length + 1;
      const created = await createProject({
        name: locale === 'zh-CN' ? `新建项目 ${num}` : `Project ${num}`,
        kind: 'short-drama',
        aspectRatio: '9:16',
      });
      const cid = useAppStore.getState().activeCanvasId ?? created.activeCanvasId ?? created.canvases?.[0]?.id;
      void navigate(buildWorkspacePath(created.id, 'canvas', cid));
    } finally {
      setCreating(false);
    }
  };

  const handleCloseTab = (pid: string) => {
    const result = closeProjectTab(pid);
    if (!result.wasActive) return;
    if (result.nextProjectId) {
      void navigate(buildWorkspacePath(result.nextProjectId, 'canvas', result.nextCanvasId));
    } else {
      void navigate('/');
    }
  };

  return (
    <header
      className="otv-row1"
      style={headerStyle}
      data-testid="project-tab-bar"
    >
      <div className="otv-row1-left">
        <button
          type="button"
          className={`otv-icon-btn ${isHomeActive ? 'active' : ''}`}
          style={{
            width: 30,
            height: 28,
            background: isHomeActive ? 'var(--otv-surface-2)' : 'transparent',
            color: isHomeActive ? 'var(--otv-text-1)' : 'var(--otv-text-2)',
          }}
          onClick={() => void navigate('/')}
          title={t.app.home}
          aria-label={t.app.home}
          data-testid="tab-home-btn"
        >
          <Home size={14} strokeWidth={1.7} />
        </button>

        <span className="otv-row1-sep" aria-hidden="true" />

        <div className="otv-row1-tabs" role="tablist" aria-label="Open projects">
          {openProjectIds.map((pid) => {
            const proj = projects.find((p) => p.id === pid);
            if (!proj) return null;
            const isActive = parsedWorkspace?.projectId === pid;
            return (
              <div
                key={pid}
                role="tab"
                aria-selected={isActive}
                className={`otv-tab-pill ${isActive ? 'active' : ''}`}
                onClick={() => navigateToProject(pid)}
                style={{ cursor: 'pointer' }}
                title={proj.name}
              >
                <GitBranch size={12} strokeWidth={1.7} />
                <span className="otv-tab-label">{proj.name}</span>
                <button
                  type="button"
                  className="otv-tab-close"
                  aria-label={`Close ${proj.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCloseTab(pid);
                  }}
                >
                  <X size={11} />
                </button>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          className="otv-icon-btn"
          style={{ width: 28, height: 28 }}
          disabled={creating}
          onClick={() => void handleQuickNew()}
          title={t.app.newProject}
          aria-label={t.app.newProject}
          data-testid="tab-add-project-btn"
        >
          <Plus size={14} strokeWidth={1.8} />
        </button>
      </div>

      <div className="otv-row1-right">
        <div ref={switcherRef} style={{ position: 'relative', flexShrink: 0 }}>
          <button
            type="button"
            className="otv-icon-btn"
            style={{ width: 28, height: 28 }}
            onClick={() => setShowSwitcher((v) => !v)}
            title={t.app.projectSwitcher}
            aria-label={t.app.projectSwitcher}
            aria-expanded={showSwitcher}
            data-testid="tab-switcher-btn"
          >
            <ChevronDown size={14} strokeWidth={1.7} />
          </button>

          {showSwitcher && (
            <div
              className="otv-popover"
              style={{
                position: 'absolute',
                top: 34,
                right: 0,
                width: 240,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <button
                type="button"
                className="otv-nav-item"
                disabled={creating}
                onClick={() => void handleQuickNew()}
              >
                <Plus size={14} />
                <span>{t.app.newProject}</span>
              </button>
              <button
                type="button"
                className="otv-nav-item"
                onClick={() => {
                  setShowSwitcher(false);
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
                  {projects.slice(0, 8).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="otv-nav-item"
                      onClick={() => {
                        setShowSwitcher(false);
                        navigateToProject(p.id);
                      }}
                    >
                      <GitBranch size={13} />
                      <span className="otv-tab-label">{p.name}</span>
                    </button>
                  ))}
                </>
              )}
            </div>
          )}
        </div>
        <button
          type="button"
          className="otv-btn otv-btn-ghost"
          style={{ height: 28, padding: '0 8px' }}
          onClick={() => setLocale(locale === 'zh-CN' ? 'en-US' : 'zh-CN')}
          title={t.app.language}
          data-testid="locale-toggle-btn"
        >
          <Languages size={13} strokeWidth={1.7} />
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
          {theme === 'dark' ? <Sun size={14} strokeWidth={1.7} /> : <Moon size={14} strokeWidth={1.7} />}
        </button>

        <button
          type="button"
          className="otv-icon-btn"
          style={{ width: 28, height: 28 }}
          onClick={() => openModal('shortcuts')}
          title={t.app.shortcuts}
        >
          <Keyboard size={14} strokeWidth={1.7} />
        </button>

        <button
          type="button"
          className="otv-btn otv-btn-ghost"
          style={{ height: 28, padding: '0 8px' }}
          onClick={() => openModal('settings', 'feedback')}
        >
          <MessageSquare size={13} strokeWidth={1.7} />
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
          <Settings size={14} strokeWidth={1.7} />
        </button>
      </div>
    </header>
  );
}
