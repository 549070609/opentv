import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Play, X } from 'lucide-react';
import { Button, buttonClasses, buttonSizes } from 'open-design-ui/button';
import { IconButton } from 'open-design-ui/icon-button';
import { useNavigate } from 'react-router';
import { FEATURED_CANVAS_CASES, type FeaturedCanvasCase, type FeaturedCategory } from '../../data/featuredCases';
import {
  buildTemplateRemixPrompt,
  getTemplateRemixRecipe,
  type TemplateRemixSubmission,
} from '../../data/templateRemix';
import { buildWorkspacePath } from '../../router/paths';
import { useAgentTextModels, useAppStore, useI18n } from '../../store/useAppStore';
import { TemplateRemixModal } from './TemplateRemixModal';

interface FeaturedTemplateWallProps {
  variant?: 'home' | 'page';
  headerRight?: ReactNode;
  busy: boolean;
  openingCaseId: string | null;
  onOpeningChange: (id: string | null) => void;
}

const categories = [
  { id: 'recommended', zh: '推荐', en: 'Recommended' },
  { id: 'short-drama', zh: '竖屏短剧', en: 'Short Drama' },
  { id: 'comic-drama', zh: '国风漫剧', en: 'Motion Comic' },
  { id: 'workflow', zh: '进阶工作流', en: 'Workflows' },
] as const;

function SamplePlayer({ video, poster }: NonNullable<FeaturedCanvasCase['sample']>) {
  const zh = useAppStore(s => s.locale === 'zh-CN');
  const [src, setSrc] = useState<string>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    // The local static server returns whole files with no range support. Give
    // the player a seekable MP4 only while this preview is open.
    const controller = new AbortController();
    let url: string | undefined;
    async function load() {
      try {
        const response = await fetch(video, { signal: controller.signal });
        if (!response.ok) throw new Error(response.statusText);
        const file = await response.blob();
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(file.slice(0, file.size, 'video/mp4'));
        setSrc(url);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [video]);

  if (failed) return <p role="alert">{zh ? '样片暂时无法播放，仍可使用模板。' : 'Preview unavailable. You can still use this template.'}</p>;
  return <video src={src} poster={poster} autoPlay controls playsInline onError={() => setFailed(true)} />;
}

export function FeaturedTemplateWall({
  variant = 'home',
  headerRight,
  busy,
  openingCaseId,
  onOpeningChange,
}: FeaturedTemplateWallProps) {
  const t = useI18n();
  const navigate = useNavigate();
  const locale = useAppStore((s) => s.locale);
  const templates = useAppStore((s) => s.templates);
  const localAgents = useAppStore((s) => s.localAgents);
  const defaultAgent = useAppStore((s) => s.userSettings.defaultAgent?.agentId);
  const selectedAgentId =
    localAgents.find((a) => a.id === defaultAgent && a.installed)?.id ?? 'opentv-native';
  const { selectedModelId } = useAgentTextModels(selectedAgentId);
  const createProject = useAppStore((s) => s.createProject);
  const deleteProject = useAppStore((s) => s.deleteProject);
  const createProjectFromTemplate = useAppStore((s) => s.createProjectFromTemplate);
  const uploadAsset = useAppStore((s) => s.uploadAsset);
  const createSession = useAppStore((s) => s.createSession);
  const sendAgentMessage = useAppStore((s) => s.sendAgentMessage);
  const setAgentDock = useAppStore((s) => s.setAgentDock);
  const setViewMode = useAppStore((s) => s.setViewMode);
  const setNodes = useAppStore((s) => s.setNodes);
  const setEdges = useAppStore((s) => s.setEdges);
  const pushToast = useAppStore((s) => s.pushToast);

  const zh = locale === 'zh-CN';
  const [category, setCategory] = useState<FeaturedCategory>('recommended');
  const [preview, setPreview] = useState<FeaturedCanvasCase | null>(null);
  const [remixTarget, setRemixTarget] = useState<FeaturedCanvasCase | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const featuredItems = useMemo<FeaturedCanvasCase[]>(() => {
    const serverById = new Map(templates.map((tpl) => [tpl.id, tpl]));
    const fallbackIds = new Set(
      FEATURED_CANVAS_CASES.map((item) => item.serverTemplateId).filter(Boolean),
    );
    const toFeaturedCase = (tpl: (typeof templates)[number]): FeaturedCanvasCase => {
      const local = FEATURED_CANVAS_CASES.find((item) => item.serverTemplateId === tpl.id);
      const category: FeaturedCanvasCase['category'] =
        tpl.category === 'short-drama' || tpl.category === 'comic-drama'
          ? tpl.category
          : 'workflow';
      const kind: FeaturedCanvasCase['kind'] =
        tpl.kind ??
        (tpl.category === 'comic-drama'
          ? 'comic-drama'
          : tpl.category === 'short-drama'
            ? 'short-drama'
            : 'video');
      return {
        id: local?.id ?? tpl.id,
        sample: local?.sample,
        serverTemplateId: tpl.id,
        category,
        kind,
        aspectRatio: tpl.aspectRatio,
        titleZh: tpl.name,
        titleEn: tpl.i18n?.['en-US']?.name ?? tpl.name,
        subtitleZh: tpl.description,
        subtitleEn: tpl.i18n?.['en-US']?.description ?? tpl.description,
        badgeZh: tpl.badge ?? '官方模板',
        badgeEn: tpl.i18n?.['en-US']?.badge ?? tpl.badge ?? 'Featured',
        nodeCount: tpl.nodeCount ?? tpl.nodes.length,
        estCost: tpl.estCost ?? '~$0.25',
        posterGradient: tpl.posterGradient ?? 'var(--otv-elevated)',
        posterAccent: tpl.posterAccent ?? 'var(--od-brand-primary)',
        posterTagZh: tpl.posterTag ?? tpl.tags[0] ?? '模板',
        posterTagEn: tpl.i18n?.['en-US']?.posterTag ?? tpl.posterTag ?? 'TEMPLATE',
        coverImage: tpl.coverImageUrl ?? local?.coverImage,
        coverPosition: tpl.coverImageUrl ? undefined : local?.coverPosition,
      };
    };

    const mappedPrism: FeaturedCanvasCase[] = templates
      .filter((tpl) => tpl.source === 'prism')
      .map(toFeaturedCase);

    const prismIds = new Set(mappedPrism.map((item) => item.serverTemplateId));
    const mappedRepoNew: FeaturedCanvasCase[] = templates
      .filter(
        (tpl) =>
          tpl.source === 'repository' && !prismIds.has(tpl.id) && !fallbackIds.has(tpl.id),
      )
      .map(toFeaturedCase);

    const fallbackItems = FEATURED_CANVAS_CASES.filter(
      (item) => !item.serverTemplateId || !prismIds.has(item.serverTemplateId),
    ).map((item) => {
      const matched = item.serverTemplateId ? serverById.get(item.serverTemplateId) : undefined;
      if (!matched?.coverImageUrl) return item;
      return {
        ...item,
        coverImage: matched.coverImageUrl,
      };
    });

    return [...mappedPrism, ...mappedRepoNew, ...fallbackItems];
  }, [templates]);

  const items = category === 'recommended'
    ? featuredItems
    : featuredItems.filter(item => item.category === category);

  const openRawCanvas = async (item: FeaturedCanvasCase) => {
    if (busy) return;
    onOpeningChange(item.id);
    try {
      const title = zh ? item.titleZh : item.titleEn;
      let created;
      if (item.serverTemplateId) {
        created = await createProjectFromTemplate(item.serverTemplateId, title);
      } else {
        created = await createProject({
          name: title,
          kind: item.kind,
          aspectRatio: item.aspectRatio,
          description: zh ? item.subtitleZh : item.subtitleEn,
        });
        if (item.buildGraph) {
          const graph = item.buildGraph();
          setNodes(graph.nodes, false);
          setEdges(graph.edges, true);
        }
      }
      setRemixTarget(null);
      const cid = useAppStore.getState().activeCanvasId ?? created.activeCanvasId ?? created.canvases?.[0]?.id;
      void navigate(buildWorkspacePath(created.id, 'canvas', cid), {
        state: { remixedTemplateId: item.serverTemplateId },
      });
      pushToast(
        zh ? `已打开「${title}」，可直接微调或运行` : `Opened "${title}" in canvas`,
        'success',
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to open template', 'error');
    } finally {
      onOpeningChange(null);
    }
  };

  const submitRemix = async (item: FeaturedCanvasCase, submission: TemplateRemixSubmission) => {
    if (busy) return;
    onOpeningChange(item.id);
    const prevState = useAppStore.getState();
    const prevActiveProjectId = prevState.activeProjectId;
    const prevActiveCanvasId = prevState.activeCanvasId;
    const prevRoute = prevState.route;
    const prevAgentDock = prevState.agentDock;
    const prevViewMode = prevState.viewMode;
    const prevSelectedNodeId = prevState.selectedNodeId;
    const prevSelectedNodeIds = prevState.selectedNodeIds;
    let createdProjectId: string | null = null;
    try {
      const baseTitle = zh ? item.titleZh : item.titleEn;
      const shortStory = submission.story.replace(/\s+/g, ' ').slice(0, 14);
      const projectName = zh ? `同款 · ${shortStory || baseTitle}` : `Remix · ${shortStory || baseTitle}`;

      const created = await createProject({
        name: projectName,
        kind: item.kind,
        aspectRatio: item.aspectRatio,
        description: submission.story,
      });
      createdProjectId = created.id;

      let uploadedAsset = undefined;
      if (submission.uploadedFile) {
        uploadedAsset = await uploadAsset(created.id, submission.uploadedFile, {
          category: 'character',
          role: 'character',
        });
      }

      const remixPrompt = buildTemplateRemixPrompt({
        item,
        submission,
        uploadedAssetPath: uploadedAsset?.relativePath,
        locale,
      });

      const existingSessions = useAppStore.getState().sessions[created.id] ?? [];
      const session =
        existingSessions[0] ??
        (await createSession(created.id, {
          title: projectName,
          agentId: selectedAgentId,
          modelId: selectedModelId,
        }));

      setAgentDock('sidebar');
      setViewMode('storyboard');
      void sendAgentMessage(created.id, session.id, {
        content: remixPrompt,
        agentId: selectedAgentId,
        modelId: selectedModelId,
        mode: 'auto',
        attachments: uploadedAsset ? [uploadedAsset] : undefined,
      });

      setRemixTarget(null);
      const cid = useAppStore.getState().activeCanvasId ?? created.activeCanvasId ?? created.canvases?.[0]?.id;
      void navigate(buildWorkspacePath(created.id, 'storyboard', cid));
      pushToast(
        zh
          ? `已启动「${baseTitle}」同款创作，AI 导演正在为你生成定妆分镜…`
          : `Started remix for "${baseTitle}"—AI Director is preparing keyframes…`,
        'success',
      );
    } catch (err) {
      if (createdProjectId) {
        const rollbackId = createdProjectId;
        const deleted = await deleteProject(rollbackId);
        if (deleted) {
          useAppStore.setState((state) => {
            const nextCanvases = Object.fromEntries(
              Object.entries(state.canvases).filter(([key]) => !key.startsWith(`${rollbackId}:`)),
            );
            const { [rollbackId]: _removedSessions, ...nextSessions } = state.sessions;
            const { [rollbackId]: _removedActiveSession, ...nextActiveSessionId } = state.activeSessionId;
            const { [rollbackId]: _removedAssets, ...nextProjectAssets } = state.projectAssets;
            return {
              activeProjectId: prevActiveProjectId,
              activeCanvasId: prevActiveCanvasId,
              route: prevRoute,
              agentDock: prevAgentDock,
              viewMode: prevViewMode,
              selectedNodeId: prevSelectedNodeId,
              selectedNodeIds: prevSelectedNodeIds,
              canvases: nextCanvases,
              sessions: nextSessions,
              activeSessionId: nextActiveSessionId,
              projectAssets: nextProjectAssets,
            };
          });
        }
      }
      pushToast(err instanceof Error ? err.message : 'Failed to start remix', 'error');
    } finally {
      onOpeningChange(null);
    }
  };

  const onUse = (item: FeaturedCanvasCase) => {
    if (busy) return;
    setRemixTarget(item);
  };

  return (
    <section className={variant === 'home' ? 'otv-home-templates' : 'otv-featured-section'}
      data-testid={variant === 'home' ? 'home-featured-wall' : 'featured-wall'}>
      {variant === 'page' ? (
        <div className="otv-featured-page-header">
          <div>
            <h1 className="otv-page-title">{t.community.featuredTitle}</h1>
            <div className="otv-muted otv-featured-page-subtitle">{t.community.featuredSubtitle}</div>
          </div>
          {headerRight}
        </div>
      ) : (
        <div className="otv-featured-header">
          <h2>{t.home.featuredTemplates}</h2>
          <Button type="button" variant="ghost" size="md" onClick={() => void navigate('/featured')}>
            {zh ? '全部模板' : 'All templates'} <ArrowRight size={13} aria-hidden="true" />
          </Button>
        </div>
      )}
      <div className="otv-featured-tabs">
        {categories.map(tab => (
          <Button key={tab.id} type="button" variant="plain"
            className={`otv-featured-tab ${category === tab.id ? 'active' : ''}`}
            aria-pressed={category === tab.id} onClick={() => setCategory(tab.id)}>
            {zh ? tab.zh : tab.en}
          </Button>
        ))}
      </div>
      <div className="otv-featured-grid" data-category={category}>
        {items.map(item => {
          const title = zh ? item.titleZh : item.titleEn;
          const subtitle = zh ? item.subtitleZh : item.subtitleEn;
          const sample = item.sample;
          return (
            <article key={item.id} className="otv-featured-card" data-has-sample={!!sample}>
              <div className="otv-featured-cover" style={{ background: item.posterGradient }}>
                {item.coverImage ? (
                  <img src={item.coverImage} style={{ objectPosition: item.coverPosition }} alt="" loading="lazy" />
                ) : (
                  <span className="otv-featured-fallback" aria-hidden="true">
                    {title}
                  </span>
                )}
                {sample && (
                  <Button type="button" variant="plain" className="otv-featured-poster"
                    data-testid={`home-poster-${item.id}`}
                    aria-label={`${t.home.previewSample} ${title}`}
                    onClick={() => {
                      setPreview(item);
                      dialog.current?.showModal();
                    }}>
                    <span className="otv-featured-play" aria-hidden="true">
                      <Play size={18} fill="currentColor" />
                    </span>
                  </Button>
                )}
                <Button type="button" variant="plain" className="otv-featured-use"
                  data-testid={variant === 'page' && item.serverTemplateId
                    ? `remix-template-${item.serverTemplateId}`
                    : `featured-case-${item.id}`}
                  aria-label={`${t.home.useTemplate} ${title}`}
                  disabled={busy} loading={openingCaseId === item.id}
                  onClick={() => onUse(item)}>
                  <span className={buttonClasses('primary', buttonSizes.lg)}>{t.home.useTemplate}</span>
                </Button>
              </div>
              <div className="otv-featured-copy">
                <h3 title={title}>{title}</h3>
                <span title={subtitle}>{item.aspectRatio} · {item.estCost} · {subtitle}</span>
              </div>
            </article>
          );
        })}
      </div>
      <dialog ref={dialog} className="otv-sample-dialog" aria-labelledby="sample-title"
        onClose={() => setPreview(null)}
        onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
        {preview?.sample && (
          <div>
            <div className="otv-modal-header">
              <h2 className="otv-modal-title" id="sample-title">{zh ? preview.titleZh : preview.titleEn}</h2>
              <IconButton type="button" variant="ghost" size="md" aria-label={t.app.close}
                icon={<X size={16} />} onClick={() => dialog.current?.close()} />
            </div>
            <SamplePlayer key={preview.id} {...preview.sample} />
            <div className="otv-modal-footer">
              <span className="otv-muted">
                {zh
                  ? `准备：${getTemplateRemixRecipe(preview).needsSummaryZh} · 按实际所选模型计费`
                  : `Needs: ${getTemplateRemixRecipe(preview).needsSummaryEn} · billed by selected models`}
              </span>
              <div className="otv-remix-footer-actions">
                <Button type="button" variant="ghost" size="md" disabled={busy}
                  onClick={() => {
                    const target = preview;
                    dialog.current?.close();
                    void openRawCanvas(target);
                  }}>
                  {zh ? '直接进画布' : 'Open canvas'}
                </Button>
                <Button type="button" variant="primary" size="lg" disabled={busy} data-testid="use-preview-template"
                  onClick={() => {
                    const target = preview;
                    dialog.current?.close();
                    onUse(target);
                  }}>
                  {t.home.useTemplate}
                </Button>
              </div>
            </div>
          </div>
        )}
      </dialog>
      <TemplateRemixModal
        item={remixTarget}
        busy={busy}
        onClose={() => setRemixTarget(null)}
        onSubmitRemix={submitRemix}
        onOpenCanvas={openRawCanvas}
      />
    </section>
  );
}
