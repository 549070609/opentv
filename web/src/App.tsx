import { useEffect } from 'react';
import { X } from 'lucide-react';
import { subscribeEvents } from './api/sse';
import { AgentPanel } from './components/agent/AgentPanel';
import { CanvasWorkspace } from './components/canvas/CanvasWorkspace';
import { CanvasSubBar } from './components/chrome/CanvasSubBar';
import { ProjectTabBar } from './components/chrome/ProjectTabBar';
import { LeftToolRail } from './components/drawers/LeftToolRail';
import { HomeShell } from './components/home/HomeShell';
import { ExportModal } from './components/modals/ExportModal';
import { HelpModal } from './components/modals/HelpModal';
import { LinkFolderModal } from './components/modals/LinkFolderModal';
import { PricingModal } from './components/modals/PricingModal';
import { ShortcutsModal } from './components/modals/ShortcutsModal';
import { SettingsCenter } from './components/settings/SettingsCenter';
import { StoryboardView } from './components/storyboard/StoryboardView';
import { useAppStore } from './store/useAppStore';
import { useDocumentMeta } from './seo/useDocumentMeta';

export function App() {
  useDocumentMeta();
  const route = useAppStore((s) => s.route);
  const viewMode = useAppStore((s) => s.viewMode);
  const activeProjectId = useAppStore((s) => s.activeProjectId);
  const modal = useAppStore((s) => s.modal);
  const toasts = useAppStore((s) => s.toasts);
  const bootstrap = useAppStore((s) => s.bootstrap);
  const handleAppEvent = useAppStore((s) => s.handleAppEvent);
  const dismissToast = useAppStore((s) => s.dismissToast);
  const openSettings = useAppStore((s) => s.openSettings);
  const closeSettings = useAppStore((s) => s.closeSettings);
  const closeModal = useAppStore((s) => s.closeModal);
  const undo = useAppStore((s) => s.undo);
  const redo = useAppStore((s) => s.redo);

  useEffect(() => {
    void bootstrap();
    const unsub = subscribeEvents((evt) => {
      handleAppEvent(evt);
    });
    return unsub;
  }, [bootstrap, handleAppEvent]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable),
      );

      const isMod = e.metaKey || e.ctrlKey;
      if (isMod && e.key === ',') {
        e.preventDefault();
        openSettings();
        return;
      }

      if (e.key === 'Escape' && !isEditable) {
        if (modal) {
          e.preventDefault();
          closeModal();
          return;
        }
        if (route === 'settings') {
          e.preventDefault();
          closeSettings();
          return;
        }
      }

      if (route !== 'workspace' || isEditable || !isMod) return;
      if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [route, modal, openSettings, closeSettings, closeModal, undo, redo]);

  return (
    <div className="otv-app">
      <ProjectTabBar />

      {route === 'settings' ? (
        <SettingsCenter />
      ) : route === 'home' || !activeProjectId ? (
        <HomeShell />
      ) : (
        <>
          <CanvasSubBar />
          <div className="otv-workspace">
            <LeftToolRail />
            <div className="otv-canvas-stage">
              {viewMode === 'storyboard' ? <StoryboardView /> : <CanvasWorkspace />}
            </div>
            <AgentPanel />
          </div>
        </>
      )}

      {modal?.kind === 'pricing' && <PricingModal />}
      {modal?.kind === 'export' && <ExportModal />}
      {modal?.kind === 'shortcuts' && <ShortcutsModal />}
      {modal?.kind === 'help' && <HelpModal />}
      {modal?.kind === 'link-folder' && <LinkFolderModal />}

      {toasts.length > 0 && (
        <div className="otv-toast-stack" role="status" aria-live="polite">
          {toasts.map((toast) => (
            <div key={toast.id} className="otv-toast">
              <span>{toast.message}</span>
              <button
                type="button"
                className="otv-icon-btn"
                style={{ width: 22, height: 22 }}
                onClick={() => dismissToast(toast.id)}
              >
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default App;
