import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  Layers,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { Button } from 'open-design-ui/button';
import { IconButton } from 'open-design-ui/icon-button';
import type { FeaturedCanvasCase } from '../../data/featuredCases';
import {
  CHARACTER_PRESETS,
  STYLE_PRESETS,
  VOICE_PRESETS,
  getTemplateRemixRecipe,
  type TemplateRemixSubmission,
} from '../../data/templateRemix';
import { useAppStore } from '../../store/useAppStore';
import './template-remix-modal.css';

interface TemplateRemixModalProps {
  item: FeaturedCanvasCase | null;
  busy: boolean;
  onClose: () => void;
  onSubmitRemix: (item: FeaturedCanvasCase, submission: TemplateRemixSubmission) => Promise<void>;
  onOpenCanvas: (item: FeaturedCanvasCase) => Promise<void>;
}

export function TemplateRemixModal({
  item,
  busy,
  onClose,
  onSubmitRemix,
  onOpenCanvas,
}: TemplateRemixModalProps) {
  const locale = useAppStore((s) => s.locale);
  const zh = locale === 'zh-CN';
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const recipe = useMemo(() => (item ? getTemplateRemixRecipe(item) : null), [item]);

  const [story, setStory] = useState('');
  const [characterPresetId, setCharacterPresetId] = useState('');
  const [stylePresetId, setStylePresetId] = useState('');
  const [voiceId, setVoiceId] = useState('Fenrir');
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadPreviewUrl, setUploadPreviewUrl] = useState<string | null>(null);
  const [showStyleOptions, setShowStyleOptions] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (item && recipe) {
      setStory(zh ? recipe.defaultStoryZh : recipe.defaultStoryEn);
      setCharacterPresetId(recipe.defaultCharacterId);
      setStylePresetId(recipe.defaultStyleId);
      setVoiceId(recipe.defaultVoiceId);
      setUploadedFile(null);
      setShowStyleOptions(false);
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [item, recipe, zh]);

  useEffect(() => {
    if (!uploadedFile) {
      setUploadPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(uploadedFile);
    setUploadPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [uploadedFile]);

  if (!item || !recipe) {
    return <dialog ref={dialogRef} className="otv-remix-dialog" onClose={onClose} />;
  }

  const title = zh ? item.titleZh : item.titleEn;
  const twists = zh ? recipe.storyTwistsZh : recipe.storyTwistsEn;
  const selectedStyle = STYLE_PRESETS.find((s) => s.id === stylePresetId);
  const selectedVoice = VOICE_PRESETS.find((v) => v.id === voiceId);
  const storyReady = story.trim().length > 0;
  const characterReady = Boolean(uploadedFile || characterPresetId);

  const handleSubmit = async () => {
    if (!storyReady || busy) return;
    await onSubmitRemix(item, {
      story: story.trim(),
      characterPresetId,
      stylePresetId,
      voiceId,
      uploadedFile,
    });
  };

  return (
    <dialog
      ref={dialogRef}
      className="otv-remix-dialog"
      data-testid="template-remix-modal"
      aria-labelledby="remix-modal-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) {
          dialogRef.current?.close();
        }
      }}
    >
      <div className="otv-remix-shell">
        <header className="otv-remix-header">
          <div className="otv-remix-header-title">
            <Sparkles size={16} aria-hidden="true" />
            <h2 id="remix-modal-title">
              {zh ? `做同款 · ${title}` : `Remix · ${title}`}
            </h2>
            <span className="otv-badge">{item.aspectRatio}</span>
            <span className="otv-badge otv-badge-gold">{item.estCost}</span>
          </div>
          <IconButton
            type="button"
            variant="ghost"
            size="md"
            disabled={busy}
            aria-label={zh ? '关闭' : 'Close'}
            icon={<X size={16} />}
            onClick={() => dialogRef.current?.close()}
          />
        </header>

        <div className="otv-remix-body">
          <aside className="otv-remix-aside">
            <div className="otv-remix-media" style={{ background: item.posterGradient }}>
              {item.sample ? (
                <video
                  src={item.sample.video}
                  poster={item.sample.poster}
                  controls
                  playsInline
                  muted
                  preload="none"
                />
              ) : item.coverImage ? (
                <img src={item.coverImage} alt={title} style={{ objectPosition: item.coverPosition }} />
              ) : null}
            </div>

            <div className="otv-remix-summary">
              <div className="otv-remix-summary-row">
                <span className="otv-remix-summary-label">
                  {zh ? '你需要准备' : 'What you provide'}
                </span>
                <span className="otv-remix-summary-value">
                  {zh ? recipe.needsSummaryZh : recipe.needsSummaryEn}
                </span>
              </div>
              <div className="otv-remix-summary-row">
                <span className="otv-remix-summary-label">
                  {zh ? '你将得到' : 'What you get'}
                </span>
                <span className="otv-remix-summary-value">
                  {zh ? recipe.deliverableSummaryZh : recipe.deliverableSummaryEn}
                </span>
              </div>
            </div>

            <ol className="otv-remix-steps">
              <li className="otv-remix-step" data-done="true">
                <span className="otv-remix-step-dot"><Check size={11} /></span>
                <span>{zh ? '参考模板已锁定' : 'Reference locked'}</span>
              </li>
              <li className="otv-remix-step" data-done={storyReady ? 'true' : 'false'}>
                <span className="otv-remix-step-dot">{storyReady ? <Check size={11} /> : '1'}</span>
                <span>{zh ? '故事与台词' : 'Story & script'}</span>
              </li>
              <li className="otv-remix-step" data-done={characterReady ? 'true' : 'false'}>
                <span className="otv-remix-step-dot">{characterReady ? <Check size={11} /> : '2'}</span>
                <span>{zh ? '主角与参考图' : 'Character & reference'}</span>
              </li>
              <li className="otv-remix-step" data-done="true">
                <span className="otv-remix-step-dot"><Check size={11} /></span>
                <span>{zh ? '画风与配音（已配默认）' : 'Style & voice (preset)'}</span>
              </li>
            </ol>
          </aside>

          <div className="otv-remix-form">
            <section className="otv-remix-slot">
              <div className="otv-remix-slot-head">
                <span className="otv-remix-slot-title">
                  {zh ? '1. 改故事 / 台词' : '1. Story & Dialogue'}
                </span>
                <span className="otv-remix-slot-hint">
                  {zh ? '写中文就行，AI 自动重写全部分镜' : 'Plain text—AI rewrites every shot cleanly'}
                </span>
              </div>
              <textarea
                className="otv-remix-textarea"
                data-testid="remix-story-input"
                value={story}
                onChange={(e) => setStory(e.target.value)}
                placeholder={zh ? '输入你想拍的新故事、反转或台词…' : 'Describe your story twist or dialogue…'}
                rows={3}
              />
              <div className="otv-remix-twists">
                {twists.map((twist, idx) => (
                  <Button
                    key={twist}
                    type="button"
                    variant="plain"
                    className="otv-remix-chip"
                    data-testid={`remix-twist-${idx}`}
                    data-selected={story.trim() === twist ? 'true' : 'false'}
                    onClick={() => setStory(twist)}
                  >
                    <Wand2 size={11} aria-hidden="true" />
                    <span>{twist}</span>
                  </Button>
                ))}
              </div>
            </section>

            <section className="otv-remix-slot">
              <div className="otv-remix-slot-head">
                <span className="otv-remix-slot-title">
                  {zh ? '2. 换主角 / 传参考图（可选）' : '2. Character / Reference Image (Optional)'}
                </span>
                <span className="otv-remix-slot-hint">
                  {zh ? '传 1 张图即可贯穿全剧不换脸' : '1 photo locks character identity across shots'}
                </span>
              </div>

              <div className="otv-remix-upload">
                <div className="otv-remix-upload-preview">
                  {uploadPreviewUrl ? (
                    <img
                      src={uploadPreviewUrl}
                      alt={uploadedFile?.name ?? 'reference'}
                      className="otv-remix-upload-thumb"
                    />
                  ) : (
                    <ImagePlus size={18} aria-hidden="true" />
                  )}
                  <div className="otv-remix-upload-meta">
                    <span className="otv-remix-upload-name">
                      {uploadedFile
                        ? uploadedFile.name
                        : zh
                          ? '上传主角照片 / 立绘 / 商品图（PNG / JPG / WebP）'
                          : 'Upload a character photo, portrait, or product image'}
                    </span>
                    <span className="otv-remix-slot-hint">
                      {uploadedFile
                        ? zh
                          ? '将自动存入项目资产库并锁定为主角锚点'
                          : 'Saved to project assets and locked as character anchor'
                        : zh
                          ? '不传图也可直接从下方选一个内置主角预设'
                          : 'Or pick one of the built-in character presets below'}
                    </span>
                  </div>
                </div>
                {uploadedFile ? (
                  <IconButton
                    type="button"
                    variant="ghost"
                    size="md"
                    aria-label={zh ? '移除参考图' : 'Remove reference image'}
                    icon={<Trash2 size={14} />}
                    onClick={() => setUploadedFile(null)}
                  />
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    data-testid="remix-upload-btn"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {zh ? '选择图片' : 'Choose image'}
                  </Button>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  hidden
                  onChange={(e) => {
                    const file = e.currentTarget.files?.[0] ?? null;
                    setUploadedFile(file);
                    e.currentTarget.value = '';
                  }}
                />
              </div>

              <div className="otv-remix-preset-grid">
                {CHARACTER_PRESETS.map((preset) => (
                  <Button
                    key={preset.id}
                    type="button"
                    variant="plain"
                    className="otv-remix-chip"
                    data-testid={`remix-char-${preset.id}`}
                    data-selected={characterPresetId === preset.id ? 'true' : 'false'}
                    onClick={() => setCharacterPresetId(preset.id)}
                  >
                    {zh ? preset.name : preset.nameEn}
                  </Button>
                ))}
              </div>
            </section>

            <section className="otv-remix-slot">
              <Button
                type="button"
                variant="plain"
                className="otv-remix-advanced-toggle"
                data-testid="remix-style-toggle"
                aria-expanded={showStyleOptions}
                onClick={() => setShowStyleOptions((v) => !v)}
              >
                <span>
                  {zh
                    ? `3. 画风与配音：${selectedStyle?.name ?? '原模板画风'} · ${selectedVoice?.labelZh ?? voiceId}`
                    : `3. Style & Voice: ${selectedStyle?.nameEn ?? 'Template default'} · ${selectedVoice?.labelEn ?? voiceId}`}
                </span>
                {showStyleOptions ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </Button>

              {showStyleOptions && (
                <div className="otv-remix-advanced-body">
                  <div className="otv-remix-slot">
                    <span className="otv-remix-slot-hint">
                      {zh ? '画面风格（默认已配 1/10 价最优模型）' : 'Visual style (1/10-cost models pre-configured)'}
                    </span>
                    <div className="otv-remix-preset-grid">
                      {STYLE_PRESETS.map((preset) => (
                        <Button
                          key={preset.id}
                          type="button"
                          variant="plain"
                          className="otv-remix-chip"
                          data-selected={stylePresetId === preset.id ? 'true' : 'false'}
                          onClick={() => setStylePresetId(preset.id)}
                        >
                          {zh ? preset.name : preset.nameEn}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <div className="otv-remix-slot">
                    <span className="otv-remix-slot-hint">{zh ? '配音音色' : 'Voiceover'}</span>
                    <div className="otv-remix-preset-grid">
                      {VOICE_PRESETS.map((voice) => (
                        <Button
                          key={voice.id}
                          type="button"
                          variant="plain"
                          className="otv-remix-chip"
                          data-selected={voiceId === voice.id ? 'true' : 'false'}
                          onClick={() => setVoiceId(voice.id)}
                        >
                          {zh ? voice.labelZh : voice.labelEn}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>

        <footer className="otv-remix-footer">
          <Button
            type="button"
            variant="ghost"
            size="md"
            disabled={busy}
            data-testid="remix-open-canvas"
            icon={<Layers size={14} aria-hidden="true" />}
            onClick={() => void onOpenCanvas(item)}
          >
            {zh ? '直接进画布编辑' : 'Open raw canvas'}
          </Button>
          <div className="otv-remix-footer-actions">
            <Button
              type="button"
              variant="primary"
              size="lg"
              disabled={busy || !storyReady}
              loading={busy}
              data-testid="remix-submit-btn"
              icon={busy ? undefined : <Sparkles size={14} aria-hidden="true" />}
              onClick={() => void handleSubmit()}
            >
              {zh
                ? `一键做同款 · 先出定妆图 (${recipe.previewCost})`
                : `Remix · Keyframes first (${recipe.previewCost})`}
            </Button>
          </div>
        </footer>
      </div>
    </dialog>
  );
}
