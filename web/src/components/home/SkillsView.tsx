import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  Eye,
  FileCode2,
  FolderPlus,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { Button } from 'open-design-ui/button';
import { IconButton } from 'open-design-ui/icon-button';
import { useNavigate } from 'react-router';
import {
  isSkillTextFilePath,
  SKILL_CATEGORY_CATALOG,
  type SkillCategory,
  type SkillDetail,
  type SkillExecutionBoundary,
  type SkillMediaType,
  type SkillRecord,
} from '@shared/skill-catalog';
import { api } from '../../api/client';
import { homeTabToPath } from '../../router/paths';
import { useAppStore, useI18n } from '../../store/useAppStore';

type CategoryFilter = 'all' | SkillCategory;
type MediaFilter = 'all' | SkillMediaType;

const MEDIA_FILTERS: Array<{ id: MediaFilter; zh: string; en: string }> = [
  { id: 'all', zh: '全部类型', en: 'All Media' },
  { id: 'video', zh: '视频', en: 'Video' },
  { id: 'image', zh: '图片', en: 'Image' },
  { id: 'text', zh: '文本/脚本', en: 'Text' },
  { id: 'workflow', zh: '画布工作流', en: 'Workflow' },
];

function mediaLabel(mediaType: SkillMediaType, isZh: boolean): string {
  switch (mediaType) {
    case 'video':
      return isZh ? '视频' : 'Video';
    case 'image':
      return isZh ? '图片' : 'Image';
    case 'text':
      return isZh ? '文本' : 'Text';
    case 'audio':
      return isZh ? '音频' : 'Audio';
    case 'workflow':
    default:
      return isZh ? '工作流' : 'Workflow';
  }
}

function boundaryMeta(
  boundary: SkillExecutionBoundary,
  isZh: boolean,
): { label: string; badgeClass: string; desc: string } {
  switch (boundary) {
    case 'plan-only':
      return {
        label: isZh ? '纯规划 · 0 消耗' : 'Plan Only · $0',
        badgeClass: 'otv-badge-success',
        desc: isZh
          ? '仅输出文本、分镜表或提示词，不会修改画布也不会触发付费生成。'
          : 'Outputs text, tables, or prompts only. Never mutates canvas or spends generation credits.',
      };
    case 'full-pipeline-confirm':
      return {
        label: isZh ? '全流程 · 确认后生成' : 'Full Flow · Confirm Spend',
        badgeClass: 'otv-badge-gold',
        desc: isZh
          ? '端到端编排全流程画布与预算清单，经用户确认后再运行生图/生视频并由 FFmpeg 合成成片。'
          : 'Wires the complete DAG with itemized cost estimate, waits for approval, then runs models and FFmpeg stitch.',
      };
    case 'canvas-confirm':
    default:
      return {
        label: isZh ? '先建画布 · 确认后生成' : 'Wire First · Confirm Spend',
        badgeClass: 'otv-badge-cyan',
        desc: isZh
          ? '先搭建节点、关联素材与校验参数（零消耗），等待用户明确确认后再执行模型生成。'
          : 'Builds/wires nodes and audits references at $0 first, then pauses for explicit confirmation before paid runs.',
      };
  }
}

function sourceBadgeMeta(
  mode: string | undefined,
  isZh: boolean,
): { label: string; cls: string } {
  switch (mode) {
    case 'hosted':
      return { label: isZh ? '云端 CDN 目录' : 'Hosted CDN', cls: 'otv-badge-cyan' };
    case 'cached':
      return { label: isZh ? '离线缓存兜底' : 'Offline Cache', cls: 'otv-badge-gold' };
    case 'bundled-fallback':
      return { label: isZh ? '内置离线兜底' : 'Bundled Fallback', cls: 'otv-badge-gold' };
    default:
      return { label: isZh ? '本地仓库目录' : 'Repository Catalog', cls: 'otv-badge-success' };
  }
}

function boundaryCoverChipClass(boundary: SkillExecutionBoundary): string {
  switch (boundary) {
    case 'plan-only':
      return 'otv-skill-cover-chip-success';
    case 'canvas-confirm':
      return 'otv-skill-cover-chip-cyan';
    case 'full-pipeline-confirm':
      return 'otv-skill-cover-chip-gold';
    default:
      return '';
  }
}

export function SkillsView() {
  const t = useI18n();
  const navigate = useNavigate();
  const locale = useAppStore((s) => s.locale);
  const isZh = locale === 'zh-CN';

  const skills = useAppStore((s) => s.skills);
  const skillsLoaded = useAppStore((s) => s.skillsLoaded);
  const skillCategories = useAppStore((s) => s.skillCategories);
  const skillSource = useAppStore((s) => s.skillSource);
  const skillInstallTargets = useAppStore((s) => s.skillInstallTargets);
  const refreshSkills = useAppStore((s) => s.refreshSkills);
  const syncSkills = useAppStore((s) => s.syncSkills);
  const toggleSkillEnabled = useAppStore((s) => s.toggleSkillEnabled);
  const installSkill = useAppStore((s) => s.installSkill);
  const installAllSkills = useAppStore((s) => s.installAllSkills);
  const importCustomSkill = useAppStore((s) => s.importCustomSkill);
  const deleteCustomSkill = useAppStore((s) => s.deleteCustomSkill);
  const mountSkillForComposer = useAppStore((s) => s.mountSkillForComposer);
  const trackSkillMarketplaceAction = useAppStore((s) => s.trackSkillMarketplaceAction);
  const pushToast = useAppStore((s) => s.pushToast);

  const [category, setCategory] = useState<CategoryFilter>('all');
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('all');
  const [search, setSearch] = useState('');
  const [installHost, setInstallHost] = useState<string>('agents');
  const [syncing, setSyncing] = useState(false);
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Detail modal state
  const [detailSkill, setDetailSkill] = useState<SkillDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [activeFilePath, setActiveFilePath] = useState('SKILL.md');
  const [activeFileContent, setActiveFileContent] = useState('');
  const [fileViewMode, setFileViewMode] = useState<'preview' | 'raw'>('preview');
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [failedCovers, setFailedCovers] = useState<Record<string, boolean>>({});
  const detailReqSeqRef = useRef(0);
  const fileReqSeqRef = useRef(0);

  // Import custom skill modal state
  const [importOpen, setImportOpen] = useState(false);
  const [importDir, setImportDir] = useState('');
  const [importId, setImportId] = useState('');
  const [importCategory, setImportCategory] = useState<SkillCategory>('workflow-ops');
  const [importing, setImporting] = useState(false);

  const closeDetailModal = () => {
    detailReqSeqRef.current += 1;
    fileReqSeqRef.current += 1;
    setDetailLoading(false);
    setDetailSkill(null);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (importOpen) setImportOpen(false);
        else if (detailSkill || detailLoading) closeDetailModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [detailSkill, detailLoading, importOpen]);

  const categories = skillCategories.length > 0 ? skillCategories : [...SKILL_CATEGORY_CATALOG];

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: skills.length };
    for (const s of skills) {
      counts[s.category] = (counts[s.category] ?? 0) + 1;
    }
    return counts;
  }, [skills]);

  const filteredSkills = useMemo(() => {
    const q = search.trim().toLowerCase();
    return skills.filter((skill) => {
      if (category !== 'all' && skill.category !== category) return false;
      if (mediaFilter !== 'all' && skill.mediaType !== mediaFilter) return false;
      if (!q) return true;
      return (
        skill.id.toLowerCase().includes(q) ||
        skill.slashCommand.toLowerCase().includes(q) ||
        skill.titleZh.toLowerCase().includes(q) ||
        skill.titleEn.toLowerCase().includes(q) ||
        skill.summaryZh.toLowerCase().includes(q) ||
        skill.summaryEn.toLowerCase().includes(q) ||
        skill.tags.some((tag) => tag.toLowerCase().includes(q)) ||
        skill.mcpTools.some((tool) => tool.toLowerCase().includes(q)) ||
        skill.recommendedModels.some((model) => model.toLowerCase().includes(q))
      );
    });
  }, [skills, category, mediaFilter, search]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // ignore
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      const ok = await syncSkills();
      if (ok) {
        pushToast(isZh ? '技能目录已刷新' : 'Skill catalog synced', 'success');
      }
    } finally {
      setSyncing(false);
    }
  };

  const openSkillDetail = async (skill: SkillRecord) => {
    const reqSeq = ++detailReqSeqRef.current;
    fileReqSeqRef.current += 1;
    trackSkillMarketplaceAction('view_detail', {
      skill_id: skill.origin === 'custom' ? 'custom' : skill.id,
      category: skill.category,
      origin: skill.origin,
    });
    setDetailLoading(true);
    setFileViewMode('preview');
    setActiveFilePath(skill.entryFile || 'SKILL.md');
    try {
      const detail = await api.getSkillDetail(skill.id, skill.entryFile || 'SKILL.md');
      if (detailReqSeqRef.current !== reqSeq) return;
      setDetailSkill(detail);
      setActiveFilePath(detail.activeFilePath);
      setActiveFileContent(detail.fileContents?.[detail.activeFilePath] ?? detail.markdown);
    } catch (err) {
      if (detailReqSeqRef.current !== reqSeq) return;
      pushToast(err instanceof Error ? err.message : 'Failed to load skill detail', 'error');
    } finally {
      if (detailReqSeqRef.current === reqSeq) {
        setDetailLoading(false);
      }
    }
  };

  const selectSkillFile = async (skillId: string, relPath: string) => {
    const reqSeq = ++fileReqSeqRef.current;
    try {
      const res = await api.getSkillFile(skillId, relPath);
      if (fileReqSeqRef.current !== reqSeq) return;
      setActiveFilePath(relPath);
      setActiveFileContent(res.content);
    } catch (err) {
      if (fileReqSeqRef.current !== reqSeq) return;
      pushToast(err instanceof Error ? err.message : 'Failed to read skill file', 'error');
    }
  };

  const handleInstallOne = async (skill: SkillRecord, host = installHost) => {
    setInstallingId(skill.id);
    try {
      const res = await installSkill(skill.id, host, false);
      pushToast(
        isZh
          ? `已安装「${skill.titleZh}」到 ${res.skillsDirectory}`
          : `Installed "${skill.titleEn}" to ${res.skillsDirectory}`,
        'success',
      );
      if (detailSkill?.id === skill.id) {
        const refreshed = useAppStore.getState().skills.find((s) => s.id === skill.id);
        if (refreshed) {
          setDetailSkill((prev) => (prev ? { ...prev, installedHosts: refreshed.installedHosts } : prev));
        }
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Install failed', 'error');
    } finally {
      setInstallingId(null);
    }
  };

  const handleInstallAll = async () => {
    setInstallingId('__all__');
    try {
      const res = await installAllSkills(installHost, false);
      pushToast(
        isZh
          ? `已同步 ${res.installedSkills.length} 个已启用技能到 ${res.skillsDirectory}`
          : `Synced ${res.installedSkills.length} enabled skills to ${res.skillsDirectory}`,
        'success',
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Install all failed', 'error');
    } finally {
      setInstallingId(null);
    }
  };

  const handleToggleEnabled = async (skill: SkillRecord) => {
    setTogglingId(skill.id);
    try {
      const next = !skill.enabled;
      await toggleSkillEnabled(skill.id, next);
      if (detailSkill?.id === skill.id) {
        setDetailSkill((prev) => (prev ? { ...prev, enabled: next } : prev));
      }
      pushToast(
        isZh
          ? next
            ? `已启用技能 ${skill.slashCommand}`
            : `已停用技能 ${skill.slashCommand}`
          : next
            ? `Enabled ${skill.slashCommand}`
            : `Disabled ${skill.slashCommand}`,
        'info',
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to toggle skill', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleUseInStudio = (skill: SkillRecord) => {
    if (!skill.enabled) return;
    mountSkillForComposer(skill.id, 'marketplace');
    closeDetailModal();
    pushToast(
      isZh
        ? `已挂载技能 ${skill.slashCommand}，在首页输入框补充你的灵感即可开始`
        : `Mounted ${skill.slashCommand} in composer — add your prompt to launch`,
      'success',
    );
    void navigate(homeTabToPath('home'));
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importDir.trim()) return;
    setImporting(true);
    try {
      const imported = await importCustomSkill({
        sourceDir: importDir.trim(),
        id: importId.trim() || undefined,
        category: importCategory,
      });
      setImportOpen(false);
      setImportDir('');
      setImportId('');
      pushToast(
        isZh
          ? `已导入自定义技能「${imported.titleZh}」(${imported.slashCommand})`
          : `Imported custom skill "${imported.titleEn}" (${imported.slashCommand})`,
        'success',
      );
      void openSkillDetail(imported);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Import failed', 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleDeleteCustom = async (skill: SkillRecord) => {
    try {
      await deleteCustomSkill(skill.id);
      closeDetailModal();
      pushToast(
        isZh ? `已移除自定义技能「${skill.titleZh}」` : `Removed custom skill "${skill.titleEn}"`,
        'info',
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const srcBadge = sourceBadgeMeta(skillSource?.mode, isZh);
  const enabledCount = skills.filter((s) => s.enabled).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }} data-testid="skills-view">
      {/* Page Header */}
      <div className="otv-page-header">
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h1 className="otv-page-title">{t.skills.title}</h1>
            <span className={`otv-badge ${srcBadge.cls}`} data-testid="skills-source-badge">
              {srcBadge.label}
            </span>
            {skillSource?.catalogVersion && (
              <span className="otv-badge" title="Catalog SHA Version">
                v:{skillSource.catalogVersion.slice(0, 8)}
              </span>
            )}
          </div>
          <div className="otv-page-subtitle">{t.skills.subtitle}</div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexShrink: 0, flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            className="otv-select"
            value={installHost}
            onChange={(e) => setInstallHost(e.target.value)}
            aria-label={isZh ? '选择本机 Agent 安装目录' : 'Local Agent target'}
            style={{ height: 32, fontSize: 12 }}
          >
            {(skillInstallTargets.length > 0
              ? skillInstallTargets
              : [
                  {
                    id: 'agents',
                    labelZh: '~/.agents/skills (Codex / Agy / Cursor)',
                    labelEn: '~/.agents/skills (Codex / Agy / Cursor)',
                    skillsDirectory: '~/.agents/skills',
                    hostsLabel: 'Codex · Agy · Cursor',
                  },
                  {
                    id: 'claude',
                    labelZh: '~/.claude/skills (Claude Code)',
                    labelEn: '~/.claude/skills (Claude Code)',
                    skillsDirectory: '~/.claude/skills',
                    hostsLabel: 'Claude Code',
                  },
                ]
            ).map((target) => (
              <option key={target.id} value={target.id}>
                {isZh ? target.labelZh : target.labelEn}
              </option>
            ))}
          </select>

          <Button
            type="button"
            variant="secondary"
            size="lg"
            icon={<FolderPlus size={14} aria-hidden="true" />}
            onClick={() => setImportOpen(true)}
            data-testid="skills-import-btn"
          >
            <span>{t.skills.importLocal}</span>
          </Button>

          <Button
            type="button"
            variant="primary"
            size="lg"
            loading={installingId === '__all__'}
            icon={installingId === '__all__' ? undefined : <Download size={14} aria-hidden="true" />}
            onClick={() => void handleInstallAll()}
            data-testid="skills-install-all-btn"
          >
            <span>{t.skills.installAll}</span>
          </Button>

          <IconButton
            type="button"
            variant="secondary"
            size="lg"
            aria-label={t.app.refresh}
            title={t.app.refresh}
            icon={<RefreshCw size={14} className={syncing ? 'otv-spin' : undefined} aria-hidden="true" />}
            onClick={() => void handleSync()}
          />
        </div>
      </div>

      {/* Offline / Stale Warning Banner if applicable */}
      {skillSource?.warning && (
        <div
          className="otv-card otv-card-pad"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            background: 'var(--otv-warning-soft)',
            borderColor: 'var(--otv-border)',
          }}
        >
          <AlertTriangle size={15} style={{ color: 'var(--otv-warning)', flexShrink: 0 }} />
          <div style={{ fontSize: 12, color: 'var(--otv-text-1)' }}>{skillSource.warning}</div>
        </div>
      )}

      {/* Summary Strip */}
      <section className="otv-card otv-card-pad" style={{ gap: 10 }}>
        <div className="otv-form-row" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span className="otv-badge otv-badge-accent">
              <Sparkles size={11} />
              <span>
                {isZh
                  ? `${skills.length} 个原生技能 · ${enabledCount} 个已对 MCP 开放`
                  : `${skills.length} Native Skills · ${enabledCount} Active in MCP`}
              </span>
            </span>
            <span className="otv-subtle" style={{ fontSize: 12 }}>
              {isZh
                ? '每个技能均声明输入/输出契约与费用边界，支持在首页或画布 Agent 中输入 / 随时挂载。'
                : 'Every skill declares I/O contracts and spend boundaries, invokable via / in Home or Canvas Agent.'}
            </span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void refreshSkills()}
          >
            <span>{isZh ? 'MCP 资源' : 'MCP Resources'}: opentv://skills/*</span>
          </Button>
        </div>
      </section>

      {/* Filter & Search Bar */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="otv-filter-bar">
          <div className="otv-filter-pills" role="tablist" aria-label={isZh ? '技能赛道分类' : 'Skill Categories'}>
            <Button
              type="button"
              role="tab"
              aria-selected={category === 'all'}
              variant="plain"
              className={`otv-pill ${category === 'all' ? 'active' : ''}`}
              onClick={() => {
                setCategory('all');
                trackSkillMarketplaceAction('filter_category', { category: 'all' });
              }}
              data-testid="skills-cat-all"
            >
              <span>{t.skills.allCategories}</span>
              <span className="otv-pill-count">{categoryCounts.all ?? 0}</span>
            </Button>
            {categories.map((cat) => (
              <Button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={category === cat.id}
                variant="plain"
                className={`otv-pill ${category === cat.id ? 'active' : ''}`}
                onClick={() => {
                  setCategory(cat.id);
                  trackSkillMarketplaceAction('filter_category', { category: cat.id });
                }}
                data-testid={`skills-cat-${cat.id}`}
              >
                <span>{isZh ? cat.labelZh : cat.labelEn}</span>
                <span className="otv-pill-count">{categoryCounts[cat.id] ?? 0}</span>
              </Button>
            ))}
          </div>

          <div className="otv-search-wrap" style={{ width: 290, maxWidth: '100%' }}>
            <Search size={14} className="otv-subtle" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.skills.searchPlaceholder}
              data-testid="skills-search-input"
            />
            {search && (
              <IconButton
                type="button"
                variant="ghost"
                size="sm"
                aria-label={isZh ? '清空搜索' : 'Clear search'}
                icon={<X size={12} aria-hidden="true" />}
                onClick={() => setSearch('')}
              />
            )}
          </div>
        </div>

        <div className="otv-seg-tabs" role="group" aria-label={isZh ? '交付媒体类型筛选' : 'Media Type Filter'}>
          {MEDIA_FILTERS.map((mf) => (
            <Button
              key={mf.id}
              type="button"
              variant="plain"
              className={`otv-seg-tab ${mediaFilter === mf.id ? 'active' : ''}`}
              onClick={() => setMediaFilter(mf.id)}
            >
              <span>{isZh ? mf.zh : mf.en}</span>
            </Button>
          ))}
        </div>
      </div>

      {/* Skills Grid */}
      {!skillsLoaded && skills.length === 0 ? (
        <div className="otv-grid-3" aria-busy="true">
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <div key={idx} className="otv-card otv-card-pad" style={{ gap: 10 }}>
              <div className="otv-project-skeleton-line" style={{ width: '68%', height: 14 }} />
              <div className="otv-project-skeleton-line" style={{ width: '100%', height: 11 }} />
              <div className="otv-project-skeleton-line" style={{ width: '82%', height: 11 }} />
            </div>
          ))}
        </div>
      ) : filteredSkills.length === 0 ? (
        <div
          className="otv-card otv-card-pad"
          style={{ alignItems: 'center', padding: '42px 20px', textAlign: 'center', gap: 10 }}
        >
          <Layers size={28} className="otv-subtle" />
          <div className="otv-muted" style={{ fontSize: 13 }}>
            {t.skills.empty}
          </div>
          {(category !== 'all' || mediaFilter !== 'all' || search.trim()) && (
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => {
                setCategory('all');
                setMediaFilter('all');
                setSearch('');
              }}
            >
              <span>{isZh ? '重置筛选' : 'Reset Filters'}</span>
            </Button>
          )}
        </div>
      ) : (
        <div className="otv-grid-3" data-testid="skills-grid">
          {filteredSkills.map((skill) => {
            const bMeta = boundaryMeta(skill.executionBoundary, isZh);
            const isInstalled = skill.installedHosts.includes(installHost);
            const catMeta = categories.find((c) => c.id === skill.category);
            const docFileCount = skill.files.filter((f) => isSkillTextFilePath(f.path)).length;
            const showCover = Boolean(skill.coverUrl && !failedCovers[skill.id]);

            return (
              <article
                key={skill.id}
                className="otv-card otv-card-interactive"
                style={{
                  justifyContent: 'space-between',
                  opacity: skill.enabled ? 1 : 0.68,
                }}
                onClick={() => void openSkillDetail(skill)}
                data-testid={`skill-card-${skill.id}`}
              >
                {/* 16:9 Visual Cover */}
                <div className="otv-skill-cover" data-testid={`skill-cover-${skill.id}`}>
                  {showCover ? (
                    <img
                      src={skill.coverUrl}
                      alt={isZh ? skill.titleZh : skill.titleEn}
                      className="otv-skill-cover-img"
                      loading="lazy"
                      decoding="async"
                      onError={() =>
                        setFailedCovers((prev) => (prev[skill.id] ? prev : { ...prev, [skill.id]: true }))
                      }
                    />
                  ) : (
                    <div className="otv-skill-cover-fallback">
                      <Sparkles size={22} />
                      <span style={{ fontSize: 11.5, fontWeight: 500 }}>
                        {catMeta ? (isZh ? catMeta.labelZh : catMeta.labelEn) : skill.category}
                      </span>
                    </div>
                  )}
                  <div className="otv-skill-cover-scrim" />
                  <div className="otv-skill-cover-top">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                      <span className="otv-skill-cover-chip otv-skill-cover-chip-accent">
                        {mediaLabel(skill.mediaType, isZh)}
                      </span>
                      <span className={`otv-skill-cover-chip ${boundaryCoverChipClass(skill.executionBoundary)}`}>
                        {bMeta.label}
                      </span>
                    </div>
                    {skill.origin === 'custom' && (
                      <span className="otv-skill-cover-chip">{isZh ? '自定义' : 'Custom'}</span>
                    )}
                  </div>
                  <div className="otv-skill-cover-bottom">
                    <span className="otv-skill-cover-chip">
                      {catMeta ? (isZh ? catMeta.labelZh : catMeta.labelEn) : skill.category}
                    </span>
                    <code className="otv-skill-cover-chip" style={{ fontFamily: 'var(--otv-font-mono)' }}>
                      {skill.slashCommand}
                    </code>
                  </div>
                </div>

                {/* Card Content Body */}
                <div
                  className="otv-card-pad"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 10,
                    flex: '1 1 auto',
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {/* Title & Summary */}
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--otv-text-1)' }}>
                        {isZh ? skill.titleZh : skill.titleEn}
                      </div>
                      <div
                        className="otv-muted"
                        style={{
                          fontSize: 12,
                          lineHeight: 1.55,
                          marginTop: 4,
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}
                      >
                        {isZh ? skill.summaryZh : skill.summaryEn}
                      </div>
                    </div>

                    {/* Contract Mini-Summary */}
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                        padding: '8px 10px',
                        borderRadius: 'var(--otv-radius-sm)',
                        background: 'var(--otv-inset)',
                        fontSize: 11.5,
                      }}
                    >
                      <div style={{ display: 'flex', gap: 6, alignItems: 'baseline' }}>
                        <span className="otv-subtle" style={{ flexShrink: 0, fontWeight: 600 }}>
                          {isZh ? '输入' : 'In'}:
                        </span>
                        <span
                          className="otv-muted"
                          style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                        >
                          {(isZh ? skill.requiredInputsZh : skill.requiredInputsEn)[0]}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'baseline' }}>
                        <span className="otv-subtle" style={{ flexShrink: 0, fontWeight: 600 }}>
                          {isZh ? '交付' : 'Out'}:
                        </span>
                        <span
                          className="otv-muted"
                          style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                        >
                          {(isZh ? skill.expectedDeliverablesZh : skill.expectedDeliverablesEn)[0]}
                        </span>
                      </div>
                    </div>

                    {/* Meta Row */}
                    <div
                      className="otv-subtle"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        fontSize: 11,
                        flexWrap: 'wrap',
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <Wrench size={11} />
                        <span>
                          {skill.mcpTools.length} MCP · {docFileCount}{' '}
                          {isZh ? '文档' : docFileCount === 1 ? 'doc' : 'docs'}
                        </span>
                      </span>
                      <span>
                        {skill.estimatedCostHint ? skill.estimatedCostHint.split(' ')[0] : ''}
                      </span>
                    </div>
                  </div>

                  {/* Footer Actions */}
                  <div
                    className="otv-form-row"
                    style={{ paddingTop: 8, borderTop: '1px solid var(--otv-border-subtle)', gap: 6, flexWrap: 'wrap' }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      icon={<FileCode2 size={12} aria-hidden="true" />}
                      onClick={() => void openSkillDetail(skill)}
                      data-testid={`skill-detail-btn-${skill.id}`}
                    >
                      <span>{t.skills.previewSource}</span>
                    </Button>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Button
                        type="button"
                        variant={isInstalled ? 'ghost' : 'secondary'}
                        size="sm"
                        loading={installingId === skill.id}
                        icon={
                          installingId === skill.id ? undefined : isInstalled ? (
                            <CheckCircle2 size={12} aria-hidden="true" />
                          ) : (
                            <Download size={12} aria-hidden="true" />
                          )
                        }
                        onClick={() => void handleInstallOne(skill)}
                        data-testid={`skill-install-btn-${skill.id}`}
                      >
                        <span>{isInstalled ? t.skills.installedBadge : t.skills.installOne}</span>
                      </Button>

                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={!skill.enabled}
                        onClick={() => handleUseInStudio(skill)}
                        data-testid={`skill-use-btn-${skill.id}`}
                      >
                        <span>{t.skills.useInAgent}</span>
                        <ArrowRight size={12} aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Skill Detail & Multi-File Source Modal */}
      {(detailSkill || detailLoading) && (
        <div
          className="otv-modal-backdrop"
          onClick={closeDetailModal}
          data-testid="skill-detail-modal"
        >
          <div
            className="otv-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="skill-detail-dialog-title"
            style={{ width: 'min(920px, 94vw)', maxHeight: '88vh' }}
            onClick={(e) => e.stopPropagation()}
          >
            {detailLoading && !detailSkill ? (
              <div className="otv-route-loading">
                <Loader2 size={18} className="otv-spin" />
                <span id="skill-detail-dialog-title">{t.app.loading}</span>
              </div>
            ) : (
              detailSkill && (
                <>
                  <div className="otv-modal-header">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <h2 id="skill-detail-dialog-title" className="otv-modal-title" style={{ margin: 0 }}>
                          {isZh ? detailSkill.titleZh : detailSkill.titleEn}
                        </h2>
                        <code className="otv-badge">{detailSkill.slashCommand}</code>
                        <span className={`otv-badge ${boundaryMeta(detailSkill.executionBoundary, isZh).badgeClass}`}>
                          {boundaryMeta(detailSkill.executionBoundary, isZh).label}
                        </span>
                      </div>
                      <div className="otv-subtle" style={{ fontSize: 12 }}>
                        {isZh ? detailSkill.summaryZh : detailSkill.summaryEn}
                      </div>
                    </div>

                    <IconButton
                      type="button"
                      variant="ghost"
                      size="md"
                      aria-label={t.app.close}
                      icon={<X size={16} aria-hidden="true" />}
                      onClick={closeDetailModal}
                    />
                  </div>

                  <div className="otv-modal-body" style={{ overflowY: 'auto' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    {/* Hero Cover Artwork */}
                    {detailSkill.coverUrl && !failedCovers[detailSkill.id] && (
                      <div className="otv-skill-detail-hero" data-testid="skill-detail-cover">
                        <img
                          src={detailSkill.coverUrl}
                          alt={isZh ? detailSkill.titleZh : detailSkill.titleEn}
                          onError={() =>
                            setFailedCovers((prev) =>
                              prev[detailSkill.id] ? prev : { ...prev, [detailSkill.id]: true },
                            )
                          }
                        />
                        <div className="otv-skill-cover-scrim" />
                        <div className="otv-skill-cover-bottom">
                          <span className="otv-skill-cover-chip otv-skill-cover-chip-accent">
                            {mediaLabel(detailSkill.mediaType, isZh)}
                          </span>
                          {detailSkill.aspectRatios.length > 0 && (
                            <span className="otv-skill-cover-chip">
                              {detailSkill.aspectRatios.join(' · ')}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Execution Boundary & Cost Callout */}
                    <div
                      className="otv-card otv-card-pad"
                      style={{
                        gap: 6,
                        background: detailSkill.triggersGenerationCost
                          ? 'var(--otv-gold-soft)'
                          : 'var(--otv-success-soft)',
                      }}
                    >
                      <div className="otv-form-row" style={{ flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 12.5 }}>
                          <ShieldCheck size={14} />
                          <span>
                            {isZh ? '执行边界与费用说明' : 'Execution & Cost Boundary'}
                          </span>
                        </div>
                        {detailSkill.estimatedCostHint && (
                          <span className="otv-badge">{detailSkill.estimatedCostHint}</span>
                        )}
                      </div>
                      <div className="otv-muted" style={{ fontSize: 12, lineHeight: 1.5 }}>
                        {boundaryMeta(detailSkill.executionBoundary, isZh).desc}
                      </div>
                    </div>

                    {/* I/O Contract Grid */}
                    <div className="otv-grid-3">
                      <div className="otv-card otv-card-pad" style={{ gap: 6 }}>
                        <div style={{ fontWeight: 600, fontSize: 12.5 }}>
                          {isZh ? '适用场景' : 'Applicable Scenarios'}
                        </div>
                        <ul style={{ margin: 0, paddingLeft: 16, fontSize: 12, color: 'var(--otv-text-2)', lineHeight: 1.55 }}>
                          {(isZh ? detailSkill.applicableScenariosZh : detailSkill.applicableScenariosEn).map(
                            (item, idx) => (
                              <li key={idx}>{item}</li>
                            ),
                          )}
                        </ul>
                      </div>
                      <div className="otv-card otv-card-pad" style={{ gap: 6 }}>
                        <div style={{ fontWeight: 600, fontSize: 12.5 }}>
                          {isZh ? '需要你提供' : 'Required Inputs'}
                        </div>
                        <ul style={{ margin: 0, paddingLeft: 16, fontSize: 12, color: 'var(--otv-text-2)', lineHeight: 1.55 }}>
                          {(isZh ? detailSkill.requiredInputsZh : detailSkill.requiredInputsEn).map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="otv-card otv-card-pad" style={{ gap: 6 }}>
                        <div style={{ fontWeight: 600, fontSize: 12.5 }}>
                          {isZh ? '你将获得' : 'Expected Deliverables'}
                        </div>
                        <ul style={{ margin: 0, paddingLeft: 16, fontSize: 12, color: 'var(--otv-text-2)', lineHeight: 1.55 }}>
                          {(isZh ? detailSkill.expectedDeliverablesZh : detailSkill.expectedDeliverablesEn).map(
                            (item, idx) => (
                              <li key={idx}>{item}</li>
                            ),
                          )}
                        </ul>
                      </div>
                    </div>

                    {/* MCP Resource URI, Bound Tools & Models */}
                    <div className="otv-grid-2">
                      <div className="otv-card otv-card-pad" style={{ gap: 8 }}>
                        <div className="otv-form-row">
                          <strong style={{ fontSize: 12.5 }}>
                            {isZh ? 'MCP 资源地址与启停状态' : 'MCP Resource & Availability'}
                          </strong>
                          <Button
                            type="button"
                            variant={detailSkill.enabled ? 'secondary' : 'primary'}
                            size="sm"
                            loading={togglingId === detailSkill.id}
                            onClick={() => void handleToggleEnabled(detailSkill)}
                            data-testid="skill-detail-toggle-btn"
                          >
                            <span>
                              {detailSkill.enabled
                                ? isZh
                                  ? '已启用（点击停用）'
                                  : 'Enabled (Disable)'
                                : isZh
                                  ? '已停用（点击启用）'
                                  : 'Disabled (Enable)'}
                            </span>
                          </Button>
                        </div>
                        <div className="otv-kv-copy">
                          <code>{detailSkill.resourceUri}</code>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            icon={
                              copiedKey === detailSkill.resourceUri ? (
                                <Check size={12} aria-hidden="true" />
                              ) : (
                                <Copy size={12} aria-hidden="true" />
                              )
                            }
                            onClick={() => void copyText(detailSkill.resourceUri, detailSkill.resourceUri)}
                          >
                            <span>{copiedKey === detailSkill.resourceUri ? t.app.copied : t.app.copy}</span>
                          </Button>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                          {detailSkill.mcpTools.map((tool) => (
                            <code key={tool} className="otv-badge" style={{ fontSize: 10.5 }}>
                              {tool}
                            </code>
                          ))}
                        </div>
                      </div>

                      <div className="otv-card otv-card-pad" style={{ gap: 8 }}>
                        <strong style={{ fontSize: 12.5 }}>
                          {isZh ? '绑定模型与本机安装状态' : 'Recommended Models & Local Install'}
                        </strong>
                        {detailSkill.recommendedModels.length > 0 ? (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                            {detailSkill.recommendedModels.map((modelId) => (
                              <code key={modelId} className="otv-badge otv-badge-cyan" style={{ fontSize: 10.5 }}>
                                {modelId}
                              </code>
                            ))}
                          </div>
                        ) : (
                          <div className="otv-subtle" style={{ fontSize: 12 }}>
                            {isZh ? '本技能不直接调用付费生成模型。' : 'No paid generation models required.'}
                          </div>
                        )}
                        <div className="otv-subtle" style={{ fontSize: 11.5 }}>
                          {detailSkill.installedHosts.length > 0
                            ? isZh
                              ? `已安装到本机目录：${detailSkill.installedHosts.join(', ')}`
                              : `Installed locally for: ${detailSkill.installedHosts.join(', ')}`
                            : isZh
                              ? '尚未安装到本机外部 Agent 技能目录'
                              : 'Not installed in local external Agent skill directories yet'}
                        </div>
                      </div>
                    </div>

                    {/* Multi-File Package Viewer (SKILL.md + references/*.md) */}
                    <div className="otv-card otv-card-pad" style={{ gap: 10 }}>
                      <div className="otv-form-row" style={{ flexWrap: 'wrap', gap: 8 }}>
                        <div className="otv-seg-tabs" role="tablist">
                          {detailSkill.files
                            .filter((fileMeta) => isSkillTextFilePath(fileMeta.path))
                            .map((fileMeta) => (
                            <Button
                              key={fileMeta.path}
                              type="button"
                              role="tab"
                              aria-selected={activeFilePath === fileMeta.path}
                              variant="plain"
                              className={`otv-seg-tab ${activeFilePath === fileMeta.path ? 'active' : ''}`}
                              onClick={() => void selectSkillFile(detailSkill.id, fileMeta.path)}
                              data-testid={`skill-file-tab-${fileMeta.path}`}
                            >
                              <span>{fileMeta.path}</span>
                              <span className="otv-subtle" style={{ fontSize: 10.5 }}>
                                {(fileMeta.bytes / 1024).toFixed(1)} KB
                              </span>
                            </Button>
                          ))}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <div className="otv-seg-tabs">
                            <Button
                              type="button"
                              variant="plain"
                              className={`otv-seg-tab ${fileViewMode === 'preview' ? 'active' : ''}`}
                              onClick={() => setFileViewMode('preview')}
                            >
                              <Eye size={12} aria-hidden="true" />
                              <span>{isZh ? '阅读视图' : 'Preview'}</span>
                            </Button>
                            <Button
                              type="button"
                              variant="plain"
                              className={`otv-seg-tab ${fileViewMode === 'raw' ? 'active' : ''}`}
                              onClick={() => setFileViewMode('raw')}
                            >
                              <Code2 size={12} aria-hidden="true" />
                              <span>{isZh ? '源码' : 'Raw'}</span>
                            </Button>
                          </div>

                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            icon={
                              copiedKey === `src:${activeFilePath}` ? (
                                <Check size={12} aria-hidden="true" />
                              ) : (
                                <Copy size={12} aria-hidden="true" />
                              )
                            }
                            onClick={() => void copyText(`src:${activeFilePath}`, activeFileContent)}
                          >
                            <span>{copiedKey === `src:${activeFilePath}` ? t.app.copied : t.app.copy}</span>
                          </Button>
                        </div>
                      </div>

                      {(() => {
                        const activeMeta = detailSkill.files.find((f) => f.path === activeFilePath);
                        return activeMeta ? (
                          <div className="otv-subtle" style={{ fontSize: 11, fontFamily: 'var(--otv-font-mono)' }}>
                            SHA-256: {activeMeta.sha256} · {activeMeta.bytes} B
                          </div>
                        ) : null;
                      })()}

                      {fileViewMode === 'raw' ? (
                        <pre
                          className="otv-code-block"
                          style={{ maxHeight: 340, overflowY: 'auto', whiteSpace: 'pre-wrap' }}
                          data-testid="skill-source-code"
                        >
                          {activeFileContent}
                        </pre>
                      ) : (
                        <div
                          style={{
                            maxHeight: 340,
                            overflowY: 'auto',
                            padding: '12px 14px',
                            borderRadius: 'var(--otv-radius-sm)',
                            background: 'var(--otv-inset)',
                            fontSize: 12.5,
                            lineHeight: 1.65,
                            whiteSpace: 'pre-wrap',
                            color: 'var(--otv-text-1)',
                          }}
                          data-testid="skill-source-preview"
                        >
                          {activeFileContent}
                        </div>
                      )}
                    </div>
                    </div>
                  </div>

                  <div className="otv-modal-footer" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <div>
                      {detailSkill.origin === 'custom' && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="lg"
                          icon={<Trash2 size={13} aria-hidden="true" />}
                          onClick={() => void handleDeleteCustom(detailSkill)}
                        >
                          <span>{isZh ? '移除自定义技能' : 'Remove Custom Skill'}</span>
                        </Button>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <Button
                        type="button"
                        variant="secondary"
                        size="lg"
                        loading={installingId === detailSkill.id}
                        icon={installingId === detailSkill.id ? undefined : <Download size={13} aria-hidden="true" />}
                        onClick={() => void handleInstallOne(detailSkill, installHost)}
                        data-testid="skill-detail-install-btn"
                      >
                        <span>
                          {isZh
                            ? `安装到 ${installHost === 'claude' ? 'Claude Code' : '本机 Agent'}`
                            : `Install to ${installHost === 'claude' ? 'Claude Code' : 'Local Agent'}`}
                        </span>
                      </Button>

                      <Button
                        type="button"
                        variant="primary"
                        size="lg"
                        disabled={!detailSkill.enabled}
                        onClick={() => handleUseInStudio(detailSkill)}
                        data-testid="skill-detail-use-btn"
                      >
                        <span>{isZh ? '挂载到对话开始创作' : 'Mount in Studio Chat'}</span>
                        <ArrowRight size={13} aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </>
              )
            )}
          </div>
        </div>
      )}

      {/* Import Custom Local Skill Folder Modal */}
      {importOpen && (
        <div
          className="otv-modal-backdrop"
          onClick={() => setImportOpen(false)}
          data-testid="skill-import-modal"
        >
          <div
            className="otv-modal otv-modal-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="skill-import-dialog-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="otv-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <FolderPlus size={16} />
                <h2 id="skill-import-dialog-title" className="otv-modal-title">
                  {t.skills.importLocal}
                </h2>
              </div>
              <IconButton
                type="button"
                variant="ghost"
                size="md"
                aria-label={t.app.close}
                icon={<X size={16} aria-hidden="true" />}
                onClick={() => setImportOpen(false)}
              />
            </div>

            <form onSubmit={(e) => void handleImportSubmit(e)}>
              <div className="otv-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="otv-subtle" style={{ fontSize: 12, lineHeight: 1.5 }}>
                  {isZh
                    ? '选择包含 SKILL.md（及可选 references/*.md）的本地文件夹，自动校验路径安全并导入到 OpenTV 技能市场与 MCP 资源中。'
                    : 'Select a local directory containing SKILL.md (and optional references/*.md). Files are validated for path safety and exposed in Marketplace & MCP.'}
                </div>

                <div className="otv-form-stack">
                  <label className="otv-muted" style={{ fontSize: 12 }}>
                    {isZh ? '本地 Skill 文件夹绝对路径' : 'Absolute Skill Directory Path'}
                  </label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      className="otv-input"
                      style={{ flex: 1 }}
                      value={importDir}
                      onChange={(e) => setImportDir(e.target.value)}
                      placeholder="/Users/you/my-skills/custom-storyboard"
                      required
                      data-testid="skill-import-dir-input"
                    />
                    {typeof (window as { opentvDesktop?: { selectFolder?: () => Promise<string | null> } }).opentvDesktop?.selectFolder === 'function' && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="lg"
                        onClick={async () => {
                          const picked = await (
                            window as { opentvDesktop?: { selectFolder?: () => Promise<string | null> } }
                          ).opentvDesktop?.selectFolder?.();
                          if (picked) setImportDir(picked);
                        }}
                      >
                        <span>{isZh ? '选择...' : 'Browse...'}</span>
                      </Button>
                    )}
                  </div>
                </div>

                <div className="otv-form-stack">
                  <label className="otv-muted" style={{ fontSize: 12 }}>
                    {isZh ? '归属分类' : 'Category'}
                  </label>
                  <select
                    className="otv-select"
                    value={importCategory}
                    onChange={(e) => setImportCategory(e.target.value as SkillCategory)}
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {isZh ? cat.labelZh : cat.labelEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="otv-form-stack">
                  <label className="otv-muted" style={{ fontSize: 12 }}>
                    {isZh ? '自定义 Skill ID（可选）' : 'Custom Skill Slug (optional)'}
                  </label>
                  <input
                    className="otv-input"
                    value={importId}
                    onChange={(e) => setImportId(e.target.value)}
                    placeholder={isZh ? '留空则读取 SKILL.md frontmatter name 或文件夹名' : 'Defaults to SKILL.md name or folder name'}
                  />
                </div>
              </div>

              <div className="otv-modal-footer">
                <Button type="button" variant="secondary" size="lg" onClick={() => setImportOpen(false)}>
                  <span>{t.app.cancel}</span>
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={importing}
                  disabled={!importDir.trim()}
                  data-testid="skill-import-submit-btn"
                >
                  <span>{importing ? t.app.loading : isZh ? '导入技能' : 'Import Skill'}</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
