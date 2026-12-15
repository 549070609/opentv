import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ImagePlus,
  Layers,
  Sparkles,
  Trash2,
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

type RemixStep = 'story' | 'character' | 'style';

interface TemplateRemixModalProps {
  item: FeaturedCanvasCase | null;
  busy: boolean;
  onClose: () => void;
  onSubmitRemix: (item: FeaturedCanvasCase, submission: TemplateRemixSubmission) => Promise<void>;
  onOpenCanvas: (item: FeaturedCanvasCase) => Promise<void>;
}

const STEP_ORDER: RemixStep[] = ['story', 'character', 'style'];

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

  const [step, setStep] = useState<RemixStep>('story');
  const [story, setStory] = useState('');
  const [characterPresetId, setCharacterPresetId] = useState('');
  const [stylePresetId, setStylePresetId] = useState('');
  const [voiceId, setVoiceId] = useState('Fenrir');
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadPreviewUrl, setUploadPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (item && recipe) {
      setStep('story');
      setStory(zh ? recipe.defaultStoryZh : recipe.defaultStoryEn);
      setCharacterPresetId(recipe.defaultCharacterId);
      setStylePresetId(recipe.defaultStyleId);
      setVoiceId(recipe.defaultVoiceId);
      setUploadedFile(null);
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
  const coverSrc = item.sample?.poster ?? item.coverImage;
  const stepIndex = STEP_ORDER.indexOf(step);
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

  const goPrev = () => {
    if (stepIndex > 0) setStep(STEP_ORDER[stepIndex - 1]);
  };

  const goNext = () => {
    if (stepIndex < STEP_ORDER.length - 1) setStep(STEP_ORDER[stepIndex + 1]);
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
            <h2 id="remix-modal-title">
              {zh ? '做同款' : 'Remix Template'}
            </h2>
            <span className="otv-remix-header-meta">
              {title} · {item.aspectRatio}
            </span>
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
          <aside className="otv-remix-rail">
            <div className="otv-remix-thumb" style={{ background: item.posterGradient }}>
              {coverSrc && (
                <img
                  src={coverSrc}
                  alt={title}
                  style={{ objectPosition: item.coverPosition }}
                />
              )}
              <span className="otv-remix-thumb-cost">{item.estCost}</span>
            </div>

            <nav className="otv-remix-steps" aria-label={zh ? '步骤' : 'Steps'}>
              <div className="otv-remix-step-btn" data-done="true" data-locked="true">
                <span className="otv-remix-step-indicator">
                  <Check size={10} strokeWidth={2.6} />
                </span>
                <span>{zh ? '参考' : 'Reference'}</span>
              </div>

              <Button
                type="button"
                variant="plain"
                className="otv-remix-step-btn"
                data-testid="remix-step-story"
                data-active={step === 'story' ? 'true' : 'false'}
                data-done={step !== 'story' && storyReady ? 'true' : 'false'}
                onClick={() => setStep('story')}
              >
                <span className="otv-remix-step-indicator">
                  {step !== 'story' && storyReady ? <Check size={10} strokeWidth={2.6} /> : null}
                </span>
                <span>{zh ? '故事' : 'Story'}</span>
              </Button>

              <Button
                type="button"
                variant="plain"
                className="otv-remix-step-btn"
                data-testid="remix-step-character"
                data-active={step === 'character' ? 'true' : 'false'}
                data-done={step === 'style' && characterReady ? 'true' : 'false'}
                onClick={() => setStep('character')}
              >
                <span className="otv-remix-step-indicator">
                  {step === 'style' && characterReady ? <Check size={10} strokeWidth={2.6} /> : null}
                </span>
                <span>{zh ? '主角' : 'Character'}</span>
              </Button>

              <Button
                type="button"
                variant="plain"
                className="otv-remix-step-btn"
                data-testid="remix-step-style"
                data-active={step === 'style' ? 'true' : 'false'}
                onClick={() => setStep('style')}
              >
                <span className="otv-remix-step-indicator" />
                <span>{zh ? '画风' : 'Style'}</span>
              </Button>
            </nav>
          </aside>

          <main className="otv-remix-stage">
            {step === 'story' && (
              <>
                <div className="otv-remix-stage-head">
                  <h3>{zh ? '写一句新故事' : 'Write your story'}</h3>
                  <p>{zh ? '直接改写，或点下方灵感一键换剧情' : 'Edit below or pick a quick twist'}</p>
                </div>

                <textarea
                  className="otv-remix-textarea"
                  data-testid="remix-story-input"
                  value={story}
                  onChange={(e) => setStory(e.target.value)}
                  placeholder={zh ? '输入你想拍的新故事、反转或台词…' : 'Describe your story or dialogue…'}
                  rows={4}
                />

                <div className="otv-remix-chips-wrap">
                  <span className="otv-remix-field-label">{zh ? '一键换脑洞' : 'Quick twists'}</span>
                  <div className="otv-remix-chips">
                    {recipe.storyTwists.map((twist, idx) => {
                      const nextStory = zh ? twist.storyZh : twist.storyEn;
                      return (
                        <Button
                          key={twist.labelZh}
                          type="button"
                          variant="plain"
                          className="otv-remix-chip"
                          data-testid={`remix-twist-${idx}`}
                          data-selected={story.trim() === nextStory ? 'true' : 'false'}
                          onClick={() => setStory(nextStory)}
                        >
                          {zh ? twist.labelZh : twist.labelEn}
                        </Button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {step === 'character' && (
              <>
                <div className="otv-remix-stage-head">
                  <h3>{zh ? '选一个主角' : 'Choose your character'}</h3>
                  <p>{zh ? '传 1 张图即可全剧锁脸，或直接用内置角色' : 'Upload 1 photo to lock likeness, or pick a preset'}</p>
                </div>

                <div className="otv-remix-dropzone">
                  {uploadedFile && uploadPreviewUrl ? (
                    <div className="otv-remix-uploaded">
                      <div className="otv-remix-uploaded-left">
                        <img
                          src={uploadPreviewUrl}
                          alt={uploadedFile.name}
                          className="otv-remix-uploaded-thumb"
                        />
                        <div>
                          <div className="otv-remix-uploaded-name">{uploadedFile.name}</div>
                          <div className="otv-remix-dropzone-sub">
                            {zh ? '已锁定为全剧主角锚点' : 'Locked as character anchor'}
                          </div>
                        </div>
                      </div>
                      <IconButton
                        type="button"
                        variant="ghost"
                        size="md"
                        aria-label={zh ? '移除图片' : 'Remove image'}
                        icon={<Trash2 size={15} />}
                        onClick={() => setUploadedFile(null)}
                      />
                    </div>
                  ) : (
                    <>
                      <div className="otv-remix-dropzone-icon">
                        <ImagePlus size={20} aria-hidden="true" />
                      </div>
                      <div className="otv-remix-dropzone-title">
                        {zh ? '上传主角图（可选）' : 'Upload character photo (optional)'}
                      </div>
                      <div className="otv-remix-dropzone-sub">
                        {zh ? '支持 PNG、JPG、WebP' : 'PNG, JPG, or WebP'}
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="md"
                        data-testid="remix-upload-btn"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        {zh ? '选择图片' : 'Browse file'}
                      </Button>
                    </>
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

                <div className="otv-remix-chips-wrap">
                  <span className="otv-remix-field-label">{zh ? '内置角色' : 'Built-in characters'}</span>
                  <div className="otv-remix-chips">
                    {CHARACTER_PRESETS.map((preset) => {
                      const shortName = (zh ? preset.name : preset.nameEn).split('·')[0].trim();
                      return (
                        <Button
                          key={preset.id}
                          type="button"
                          variant="plain"
                          className="otv-remix-chip"
                          data-testid={`remix-char-${preset.id}`}
                          data-selected={characterPresetId === preset.id ? 'true' : 'false'}
                          onClick={() => setCharacterPresetId(preset.id)}
                        >
                          {shortName}
                        </Button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {step === 'style' && (
              <>
                <div className="otv-remix-stage-head">
                  <h3>{zh ? '画风与配音' : 'Style & Voice'}</h3>
                  <p>{zh ? '已默认匹配 1/10 价模型，先出定妆图确认' : '1/10-cost models pre-configured · keyframes first'}</p>
                </div>

                <div className="otv-remix-chips-wrap">
                  <span className="otv-remix-field-label">{zh ? '画面风格' : 'Visual style'}</span>
                  <div className="otv-remix-style-grid">
                    {STYLE_PRESETS.map((preset) => (
                      <Button
                        key={preset.id}
                        type="button"
                        variant="plain"
                        className="otv-remix-style-card"
                        data-testid={`remix-style-${preset.id}`}
                        data-selected={stylePresetId === preset.id ? 'true' : 'false'}
                        onClick={() => setStylePresetId(preset.id)}
                      >
                        <span className="otv-remix-style-card-title">
                          {zh ? preset.name : preset.nameEn}
                        </span>
                        <span className="otv-remix-style-card-tag">
                          {preset.tags.slice(0, 2).join(' · ')}
                        </span>
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="otv-remix-chips-wrap">
                  <span className="otv-remix-field-label">{zh ? '配音音色' : 'Voiceover'}</span>
                  <div className="otv-remix-chips">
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
              </>
            )}
          </main>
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
            {zh ? '直接进画布' : 'Open canvas'}
          </Button>

          <div className="otv-remix-footer-actions">
            {stepIndex > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="lg"
                disabled={busy}
                onClick={goPrev}
              >
                {zh ? '返回' : 'Back'}
              </Button>
            )}

            {step !== 'style' ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="md"
                  disabled={busy || !storyReady}
                  onClick={() => void handleSubmit()}
                >
                  {zh ? '直接生成' : 'Generate now'}
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  disabled={busy || (step === 'story' && !storyReady)}
                  data-testid="remix-next-btn"
                  onClick={goNext}
                >
                  {zh ? '继续' : 'Continue'}
                </Button>
              </>
            ) : (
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
                  ? `一键做同款 · ${recipe.previewCost}`
                  : `Remix now · ${recipe.previewCost}`}
              </Button>
            )}
          </div>
        </footer>
      </div>
    </dialog>
  );
}
