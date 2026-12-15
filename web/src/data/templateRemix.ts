import { OFFICIAL_MATERIAL_PRESETS } from '@shared/material-presets';
import type { AspectRatio, MaterialPreset, ProjectMetadata } from '@shared/types';
import type { FeaturedCanvasCase } from './featuredCases';

export interface HomeStarterPreset {
  id: string;
  labelZh: string;
  labelEn: string;
  kind: ProjectMetadata['kind'];
  aspectRatio: AspectRatio;
  promptZh: string;
  promptEn: string;
}

export interface VoicePresetOption {
  id: string;
  labelZh: string;
  labelEn: string;
}

export interface TemplateRemixRecipe {
  needsSummaryZh: string;
  needsSummaryEn: string;
  deliverableSummaryZh: string;
  deliverableSummaryEn: string;
  previewCost: string;
  defaultStoryZh: string;
  defaultStoryEn: string;
  storyTwistsZh: string[];
  storyTwistsEn: string[];
  defaultCharacterId: string;
  defaultStyleId: string;
  defaultVoiceId: string;
}

export interface TemplateRemixSubmission {
  story: string;
  characterPresetId: string;
  stylePresetId: string;
  voiceId: string;
  uploadedFile?: File | null;
}

export const CHARACTER_PRESETS: MaterialPreset[] = OFFICIAL_MATERIAL_PRESETS.filter(
  (preset) => preset.category === 'character',
);

export const STYLE_PRESETS: MaterialPreset[] = OFFICIAL_MATERIAL_PRESETS.filter(
  (preset) => preset.category === 'style',
);

export const VOICE_PRESETS: VoicePresetOption[] = [
  { id: 'Fenrir', labelZh: '低沉磁性男声', labelEn: 'Deep Male (Fenrir)' },
  { id: 'Kore', labelZh: '清冽知性女声', labelEn: 'Crisp Female (Kore)' },
  { id: 'Zephyr', labelZh: '自然旁白男声', labelEn: 'Warm Narrator (Zephyr)' },
  { id: 'Aoede', labelZh: '温柔情感女声', labelEn: 'Soft Emotional (Aoede)' },
  { id: 'Puck', labelZh: '明快年轻声线', labelEn: 'Lively Youth (Puck)' },
];

export const HOME_STARTER_PRESETS: HomeStarterPreset[] = [
  {
    id: 'starter-urban-twist',
    labelZh: '9:16 都市反转短剧',
    labelEn: '9:16 Urban Twist Drama',
    kind: 'short-drama',
    aspectRatio: '9:16',
    promptZh:
      '拍一条 9:16 竖屏都市反转短剧：暴雨夜咖啡馆里，被前任嘲讽落魄的主角亮出黑卡与收购合同，3 秒抓人钩子 + 强情绪特写反转，先出定妆关键帧给我确认。',
    promptEn:
      'Create a 9:16 vertical urban twist short drama: on a rainy night in a cafe, a dismissed protagonist reveals a buyout contract in a dramatic close-up reversal. Generate keyframe previews first for confirmation.',
  },
  {
    id: 'starter-guofeng-comic',
    labelZh: '16:9 国风仙侠漫剧',
    labelEn: '16:9 Xianxia Motion Comic',
    kind: 'comic-drama',
    aspectRatio: '16:9',
    promptZh:
      '做一条 16:9 国风仙侠动态漫剧：云海孤崖之上，白衣剑修独面漫天雷劫，拔剑引动万剑破云，配霸气旁白与古风音效，先出分镜定妆图给我确认。',
    promptEn:
      'Create a 16:9 Chinese xianxia motion comic: a white-robed swordsman faces crimson storm clouds atop a misty cliff and summons spirit blades to part the sky. Generate keyframe previews first.',
  },
  {
    id: 'starter-noir-monologue',
    labelZh: '9:16 悬疑独白短片',
    labelEn: '9:16 Suspense Monologue',
    kind: 'short-drama',
    aspectRatio: '9:16',
    promptZh:
      '制作一条 9:16 赛博悬疑短片：霓虹雨夜街头，侦探接到一通来自十年前自己的加密电话，电影感慢推镜头 + 低沉男声独白，先出关键帧给我确认。',
    promptEn:
      'Create a 9:16 neon-noir suspense short: a detective on a rain-soaked street answers an encrypted call from his past self ten years ago, slow dolly-in with deep voiceover. Generate keyframes first.',
  },
  {
    id: 'starter-product-ugc',
    labelZh: '9:16 剧情种草广告',
    labelEn: '9:16 Story Product Ad',
    kind: 'video',
    aspectRatio: '9:16',
    promptZh:
      '拍一条 9:16 剧情种草短视频：加班到深夜的打工人被桌上发光的便携咖啡机唤醒，3 秒痛点开场 + 产品微距特写 + 轻快口播，先出分镜图给我确认。',
    promptEn:
      'Create a 9:16 story-driven product video: a late-night worker is rescued by a sleek portable espresso maker, 3s hook + macro hero shot + upbeat voiceover. Generate keyframe previews first.',
  },
];

const RECIPE_BY_ID: Record<string, Partial<TemplateRemixRecipe>> = {
  'case-neon-rain': {
    defaultStoryZh:
      '霓虹雨夜的旧城天台，侦探林夜撑伞接通匿名来电，听筒里传出失踪搭档的声音：“别回头，真相藏在你口袋里的芯片里。”',
    defaultStoryEn:
      'On a neon rain-slick rooftop, detective Lin Ye answers an anonymous call from his missing partner: "Do not turn around. The truth is on the chip in your coat."',
    storyTwistsZh: [
      '把来电者改成来自十年后的自己，警告今晚别上地铁',
      '主角换成女黑客苏晚，雨夜潜入摩天楼偷回加密记忆体',
      '改成都市情感反转：雨夜偶遇分手三年的前任竟是新任老板',
    ],
    storyTwistsEn: [
      'Make the caller his future self warning him not to board the train',
      'Swap the lead to hacker Su Wan infiltrating a rainy skyscraper',
      'Turn it into an urban romance twist with an ex returning as CEO',
    ],
    defaultCharacterId: 'char-linye-detective',
    defaultStyleId: 'style-cinematic-neon',
    defaultVoiceId: 'Fenrir',
  },
  'case-cyber-changan': {
    defaultStoryZh:
      '赛博长安夜幕降临，剑客沈清立于全息朱雀门下，青铜光纹佩剑出鞘，一剑震散漫天巡逻无人机。',
    defaultStoryEn:
      'Under the neon night of Cyber Chang-an, swordsman Shen Qing stands beneath the holographic Vermilion Gate and draws a bronze-glowing blade against swarming drones.',
    storyTwistsZh: [
      '把剑客换成女刺客，从全息酒楼飞檐跃下截击机甲车队',
      '改成古风玄幻破境：少年在雷雨宗门大殿觉醒太古剑意',
      '改成现代校园异能漫剧：放学后的天台突然裂开赛博传送门',
    ],
    storyTwistsEn: [
      'Swap to a female assassin leaping from a holographic tavern roof',
      'Shift to a xianxia breakthrough inside a storm-lit mountain sect',
      'Reimagine as a modern campus anime portal opening at dusk',
    ],
    defaultCharacterId: 'char-shenqing-sword',
    defaultStyleId: 'style-guofeng-cyber-comic',
    defaultVoiceId: 'Zephyr',
  },
  'case-xianxia-sword': {
    defaultStoryZh:
      '云海悬崖之巅，白衣剑修孤身挡在护山大阵前，漫天赤雷压境，他抬手御剑破开云海、万剑归宗。',
    defaultStoryEn:
      'At the edge of a sea of clouds, a white-robed swordsman defends the mountain array against crimson lightning, summoning hundreds of spirit blades.',
    storyTwistsZh: [
      '改成女剑仙月下御剑，救下坠崖的凡人少年',
      '改成双雄对决：魔尊破封降临，师兄弟联手结阵迎战',
      '改成萌宠修仙反差：一只白猫化形御剑击退妖兽',
    ],
    storyTwistsEn: [
      'Make it a female immortal rescuing a mortal under moonlight',
      'Turn it into a dual-hero showdown against an awakened demon lord',
      'Give it a playful twist: a white spirit cat summoning flying swords',
    ],
    defaultCharacterId: 'char-shenqing-sword',
    defaultStyleId: 'style-guofeng-cyber-comic',
    defaultVoiceId: 'Fenrir',
  },
  'case-twist-revenge': {
    defaultStoryZh:
      '顶层会议室里，所有人都以为他只是来送外卖的穷小子；直到大屏亮起，新任集团最大股东的照片正是他本人。',
    defaultStoryEn:
      'In a penthouse boardroom, everyone mocks him as a broke courier—until the giant screen reveals he is the new majority shareholder.',
    storyTwistsZh: [
      '主角换成大女主：被退婚的实习生当场亮出海外投行合伙人身份',
      '场景换成豪门晚宴：被泼红酒的设计师下一秒成为全场压轴大师',
      '改成轻松职场喜剧：每天准点下班的新人竟然是匿名创始人',
    ],
    storyTwistsEn: [
      'Swap to a female lead unveiling herself as the overseas VC partner',
      'Move to a luxury gala where a mocked designer steals the finale',
      'Light office comedy: the 6pm-sharp intern is the secret founder',
    ],
    defaultCharacterId: 'char-ceo-ceo',
    defaultStyleId: 'style-urban-glossy',
    defaultVoiceId: 'Fenrir',
  },
};

export function getTemplateRemixRecipe(item: FeaturedCanvasCase): TemplateRemixRecipe {
  const override = RECIPE_BY_ID[item.id] ?? {};
  const isComic = item.kind === 'comic-drama' || item.category === 'comic-drama';

  return {
    needsSummaryZh: '1 句话新剧情 + 1 张主角图（可选）',
    needsSummaryEn: '1-line story + 1 character photo (optional)',
    deliverableSummaryZh: `${item.aspectRatio} 成片 · 先出分镜定妆图确认，支持单镜重抽`,
    deliverableSummaryEn: `${item.aspectRatio} video · keyframe preview first, per-shot redraw`,
    previewCost: '~$0.03',
    defaultStoryZh: override.defaultStoryZh ?? item.subtitleZh,
    defaultStoryEn: override.defaultStoryEn ?? item.subtitleEn,
    storyTwistsZh: override.storyTwistsZh ?? [
      '保留镜头节奏，把主角换成现代都市逆袭人物',
      '改成古风悬疑反转：3 秒抛钩子 + 结尾惊天揭秘',
      '改成轻喜剧反差萌风格，节奏更快更有网感',
    ],
    storyTwistsEn: override.storyTwistsEn ?? [
      'Keep the pacing, swap the lead into a modern urban comeback',
      'Shift to a suspense twist with a 3-second opening hook',
      'Turn it into a punchy light-comedy short with faster beats',
    ],
    defaultCharacterId:
      override.defaultCharacterId ?? (isComic ? 'char-shenqing-sword' : 'char-linye-detective'),
    defaultStyleId:
      override.defaultStyleId ?? (isComic ? 'style-guofeng-cyber-comic' : 'style-cinematic-neon'),
    defaultVoiceId: override.defaultVoiceId ?? (isComic ? 'Zephyr' : 'Fenrir'),
  };
}

export function buildTemplateRemixPrompt(params: {
  item: FeaturedCanvasCase;
  submission: TemplateRemixSubmission;
  uploadedAssetPath?: string;
  locale: 'zh-CN' | 'en-US';
}): string {
  const { item, submission, uploadedAssetPath, locale } = params;
  const zh = locale === 'zh-CN';
  const charPreset = CHARACTER_PRESETS.find((p) => p.id === submission.characterPresetId);
  const stylePreset = STYLE_PRESETS.find((p) => p.id === submission.stylePresetId);
  const voicePreset = VOICE_PRESETS.find((v) => v.id === submission.voiceId);

  const templateName = zh ? item.titleZh : item.titleEn;
  const templateDesc = zh ? item.subtitleZh : item.subtitleEn;

  if (zh) {
    const lines = [
      `请基于精选模板「${templateName}」（${item.aspectRatio}，参考结构：${templateDesc}）为我做一条全新的同款作品。`,
      `注意：不要照搬原模板的旧故事内容，请完全按以下 3 个槽位重写干净的分镜与节点（建议 5–6 个核心节点，保持角色一致性）：`,
      `1. 【新故事与台词】：${submission.story.trim()}`,
      uploadedAssetPath
        ? `2. 【主角参考图】：我已上传主角/主体参考图到项目资产 \`${uploadedAssetPath}\`，请将其作为所有分镜的核心角色锚点保持一致。${charPreset ? `（同时参考气质：${charPreset.name}）` : ''}`
        : `2. 【主角设定】：${charPreset ? `${charPreset.name}（${charPreset.description}）` : '沿用模板风格并生成统一的主角定妆形象'}`,
      `3. 【画风与配音】：画风选用「${stylePreset?.name ?? '沿用原模板画风'}」${stylePreset ? `（${stylePreset.promptSnippet}）` : ''}；配音选用「${voicePreset?.labelZh ?? submission.voiceId}」（voice: ${submission.voiceId}）；默认优先使用 1/10 价高性价比模型（如 Nano Banana 3 / GPT Image 2.5 + MiniMax H3 / HappyWan）。`,
      `【执行要求】：请先帮我搭好干净的画布节点，并**优先只生成主角定妆与分镜关键帧静态图**让我确认角色和画面无误；等我确认后再运行视频生成、配音和 FFmpeg 拼接成片。`,
    ];
    return lines.join('\n');
  }

  const lines = [
    `Remix the featured template "${templateName}" (${item.aspectRatio}, reference structure: ${templateDesc}) into a brand-new original video.`,
    `Important: do NOT leave old story details from the original template—rebuild a clean 5–6 node canvas strictly from my 3 slots below with consistent character identity:`,
    `1. [Story & Dialogue]: ${submission.story.trim()}`,
    uploadedAssetPath
      ? `2. [Character Reference]: Use my uploaded asset at \`${uploadedAssetPath}\` as the consistent character anchor across all shots.${charPreset ? ` (Vibe reference: ${charPreset.nameEn})` : ''}`
      : `2. [Character Preset]: ${charPreset ? `${charPreset.nameEn} (${charPreset.promptSnippet})` : 'Create a consistent lead character matching this template.'}`,
    `3. [Visual Style & Voice]: Style "${stylePreset?.nameEn ?? 'Keep template style'}"${stylePreset ? ` (${stylePreset.promptSnippet})` : ''}; Voice "${voicePreset?.labelEn ?? submission.voiceId}" (voice: ${submission.voiceId}); use 1/10-cost models by default (Nano Banana 3 / GPT Image 2.5 + MiniMax H3 / HappyWan).`,
    `[Two-Stage Execution]: First wire the clean canvas and generate ONLY the keyframe still images so I can confirm character likeness and framing before running video clips, TTS, and final FFmpeg stitch.`,
  ];
  return lines.join('\n');
}
