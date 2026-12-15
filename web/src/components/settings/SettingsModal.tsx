import { useState } from 'react';
import {
  Bell,
  Bot,
  Cpu,
  FolderOpen,
  Info,
  LayoutGrid,
  MessageSquare,
  Plug,
  Sliders,
  X,
} from 'lucide-react';
import type { AspectRatio } from '@shared/types';
import { useAppStore, useI18n } from '../../store/useAppStore';
import { AgentManagerPanel } from './AgentManagerPanel';
import { ModelManagerPanel } from './ModelManagerPanel';

type SettingsSection =
  | 'general'
  | 'notifications'
  | 'canvas'
  | 'agents'
  | 'plugins'
  | 'models'
  | 'computer'
  | 'feedback'
  | 'about';

export function SettingsModal({ initialSection }: { initialSection?: string }) {
  const t = useI18n();
  const locale = useAppStore((s) => s.locale);
  const theme = useAppStore((s) => s.theme);
  const health = useAppStore((s) => s.health);
  const mcpConfig = useAppStore((s) => s.mcpConfig);
  const defaultAspectRatio = useAppStore((s) => s.defaultAspectRatio);
  const defaultResolution = useAppStore((s) => s.defaultResolution);

  const setTheme = useAppStore((s) => s.setTheme);
  const setLocale = useAppStore((s) => s.setLocale);
  const setDefaultAspectRatio = useAppStore((s) => s.setDefaultAspectRatio);
  const setDefaultResolution = useAppStore((s) => s.setDefaultResolution);
  const closeModal = useAppStore((s) => s.closeModal);
  const pushToast = useAppStore((s) => s.pushToast);

  const [section, setSection] = useState<SettingsSection>(
    (initialSection as SettingsSection) ?? 'models',
  );
  const [feedbackText, setFeedbackText] = useState('');

  const navGroups: Array<{
    title: string;
    items: Array<{ id: SettingsSection; label: string; icon: typeof Sliders }>;
  }> = [
    {
      title: t.settings.personal,
      items: [
        { id: 'general', label: t.settings.general, icon: Sliders },
        { id: 'notifications', label: t.settings.notifications, icon: Bell },
      ],
    },
    {
      title: t.settings.advancedTools,
      items: [
        { id: 'canvas', label: t.settings.canvasSettings, icon: LayoutGrid },
        { id: 'agents', label: t.settings.creativeAgent, icon: Bot },
        { id: 'plugins', label: t.settings.pluginsExt, icon: Plug },
        { id: 'models', label: t.settings.modelManager, icon: Cpu },
        { id: 'computer', label: t.settings.computerControl, icon: FolderOpen },
      ],
    },
    {
      title: t.settings.other,
      items: [
        { id: 'feedback', label: t.settings.feedback, icon: MessageSquare },
        { id: 'about', label: t.settings.about, icon: Info },
      ],
    },
  ];

  return (
    <div className="otv-modal-backdrop" onClick={closeModal} data-testid="settings-modal">
      <div className="otv-modal" onClick={(e) => e.stopPropagation()}>
        <div className="otv-modal-header">
          <h2 className="otv-modal-title">{t.app.settings}</h2>
          <button type="button" className="otv-icon-btn" onClick={closeModal} aria-label={t.app.close}>
            <X size={16} />
          </button>
        </div>

        <div className="otv-settings-layout">
          <nav className="otv-settings-nav">
            {navGroups.map((grp) => (
              <div key={grp.title} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <div className="otv-nav-section-label">{grp.title}</div>
                {grp.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`otv-nav-item ${section === item.id ? 'active' : ''}`}
                      onClick={() => setSection(item.id)}
                      data-testid={`settings-nav-${item.id}`}
                    >
                      <Icon size={15} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="otv-settings-content">
            {section === 'general' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="otv-form-row">
                  <div>
                    <div style={{ fontWeight: 600 }}>{t.settings.themeLabel}</div>
                    <div className="otv-muted" style={{ fontSize: 12 }}>
                      {locale === 'zh-CN' ? '切换深色影视工作台或浅色工作台' : 'Switch between Dark Cinema and Light Studio'}
                    </div>
                  </div>
                  <select
                    className="otv-select"
                    value={theme}
                    onChange={(e) => setTheme(e.target.value as 'dark' | 'light')}
                  >
                    <option value="dark">{t.app.darkMode}</option>
                    <option value="light">{t.app.lightMode}</option>
                  </select>
                </div>

                <div className="otv-form-row">
                  <div>
                    <div style={{ fontWeight: 600 }}>{t.settings.languageLabel}</div>
                    <div className="otv-muted" style={{ fontSize: 12 }}>
                      ZH-CN / EN-US
                    </div>
                  </div>
                  <select
                    className="otv-select"
                    value={locale}
                    onChange={(e) => setLocale(e.target.value as 'zh-CN' | 'en-US')}
                  >
                    <option value="zh-CN">简体中文</option>
                    <option value="en-US">English</option>
                  </select>
                </div>
              </div>
            )}

            {section === 'notifications' && (
              <div className="otv-card otv-card-pad" style={{ background: 'var(--otv-surface-2)', gap: 8 }}>
                <strong>{t.settings.notifications}</strong>
                <div className="otv-muted" style={{ fontSize: 12 }}>
                  {locale === 'zh-CN'
                    ? '任务完成、FFmpeg 成片导出与外部 Agent 修改画布时将自动推送实时状态通知。'
                    : 'Live SSE notifications alert you on job completion, FFmpeg exports, and external agent edits.'}
                </div>
              </div>
            )}

            {section === 'canvas' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="otv-form-row">
                  <div>
                    <div style={{ fontWeight: 600 }}>{t.settings.defaultAspectRatio}</div>
                    <div className="otv-muted" style={{ fontSize: 12 }}>
                      9:16 {locale === 'zh-CN' ? '适合竖屏短剧/漫剧' : 'recommended for vertical short dramas'}
                    </div>
                  </div>
                  <select
                    className="otv-select"
                    value={defaultAspectRatio}
                    onChange={(e) => setDefaultAspectRatio(e.target.value as AspectRatio)}
                  >
                    <option value="9:16">9:16 (Vertical)</option>
                    <option value="16:9">16:9 (Widescreen)</option>
                    <option value="1:1">1:1 (Square)</option>
                    <option value="4:3">4:3</option>
                    <option value="3:4">3:4</option>
                  </select>
                </div>

                <div className="otv-form-row">
                  <div>
                    <div style={{ fontWeight: 600 }}>{t.settings.defaultResolution}</div>
                  </div>
                  <select
                    className="otv-select"
                    value={defaultResolution}
                    onChange={(e) => setDefaultResolution(e.target.value as '720p' | '1080p')}
                  >
                    <option value="720p">720P</option>
                    <option value="1080p">1080P</option>
                  </select>
                </div>
              </div>
            )}

            {section === 'models' && <ModelManagerPanel />}
            {section === 'agents' && <AgentManagerPanel />}

            {section === 'plugins' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ fontWeight: 600 }}>{t.plugins.mcpEndpoint}</div>
                <pre className="otv-code-block">{mcpConfig?.endpoint ?? 'http://127.0.0.1:41730/mcp'}</pre>
                <div style={{ fontWeight: 600 }}>{t.plugins.stdioCommand}</div>
                <pre className="otv-code-block">{mcpConfig?.stdioCommand ?? 'npm run mcp --silent'}</pre>
              </div>
            )}

            {section === 'computer' && (
              <div className="otv-card otv-card-pad" style={{ background: 'var(--otv-surface-2)', gap: 8 }}>
                <strong>{locale === 'zh-CN' ? '本地项目目录与 FFmpeg 状态' : 'Local Workspace & FFmpeg Status'}</strong>
                <div className="otv-muted" style={{ fontSize: 12 }}>
                  Projects Root: <code>{health?.projectsDir ?? '~/OpenTVProjects'}</code>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <span className={`otv-badge ${health?.ffmpegAvailable ? 'otv-badge-success' : 'otv-badge-warning'}`}>
                    ffmpeg: {health?.ffmpegAvailable ? 'Ready' : 'Check PATH'}
                  </span>
                  <span className={`otv-badge ${health?.ffprobeAvailable ? 'otv-badge-success' : 'otv-badge-warning'}`}>
                    ffprobe: {health?.ffprobeAvailable ? 'Ready' : 'Check PATH'}
                  </span>
                </div>
              </div>
            )}

            {section === 'feedback' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontWeight: 600 }}>{t.app.feedback}</div>
                <textarea
                  className="otv-textarea"
                  rows={4}
                  value={feedbackText}
                  onChange={(e) => setFeedbackText(e.target.value)}
                  placeholder={locale === 'zh-CN' ? '告诉我们你的建议或遇到的问题...' : 'Share feedback or report an issue...'}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="otv-btn otv-btn-primary"
                    onClick={() => {
                      setFeedbackText('');
                      pushToast(locale === 'zh-CN' ? '感谢反馈！' : 'Feedback recorded!', 'success');
                    }}
                  >
                    {t.app.confirm}
                  </button>
                </div>
              </div>
            )}

            {section === 'about' && (
              <div className="otv-card otv-card-pad" style={{ background: 'var(--otv-surface-2)', gap: 8 }}>
                <strong style={{ fontSize: 15 }}>OpenTV Studio v{health?.version ?? '0.1.0'}</strong>
                <p className="otv-muted" style={{ margin: 0, fontSize: 12 }}>
                  {t.app.tagline}
                </p>
                <div className="otv-subtle" style={{ fontSize: 11 }}>
                  Local-first JSON + Media Assets · MCP + Multi-Agent · 1/10-Cost AI Video Models
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
