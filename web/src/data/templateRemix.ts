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

export interface StoryTwistOption {
  labelZh: string;
  labelEn: string;
  storyZh: string;
  storyEn: string;
}

export interface TemplateRemixRecipe {
  needsSummaryZh: string;
  needsSummaryEn: string;
  deliverableSummaryZh: string;
  deliverableSummaryEn: string;
  previewCost: string;
  defaultStoryZh: string;
  defaultStoryEn: string;
  storyTwists: StoryTwistOption[];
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
    storyTwists: [
      {
        labelZh: '十年后的自己来电',
        labelEn: 'Call from future self',
        storyZh: '霓虹雨夜街头，主角接到一通来自十年后自己的加密电话，对方急切警告：今晚千万别上末班地铁。',
        storyEn: 'On a rain-slick neon street, the lead answers an encrypted call from his future self warning him not to board the midnight train.',
      },
      {
        labelZh: '女黑客雨夜潜入',
        labelEn: 'Hacker rooftop heist',
        storyZh: '银发女黑客苏晚撑伞立于摩天楼顶，耳机里倒计时响起，她纵身跃入雨幕偷回被盗的加密记忆体。',
        storyEn: 'Silver-haired hacker Su Wan stands atop a rainy skyscraper as a countdown begins, leaping to recover a stolen memory core.',
      },
      {
        labelZh: '前任竟是新老板',
        labelEn: 'Ex returns as CEO',
        storyZh: '暴雨夜的写字楼大堂，落魄离职的主角抬头撞见撑伞走来的新任总裁——竟然是三年前不告而别的前任。',
        storyEn: 'In a stormy office lobby, a dismissed employee looks up to see the new CEO—the ex who vanished three years ago.',
      },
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
    storyTwists: [
      {
        labelZh: '女刺客截击机甲',
        labelEn: 'Assassin vs convoy',
        storyZh: '全息酒楼飞檐之上，黑衣女刺客凌空跃下，双刃划破霓虹雨幕，正面截击穿城而过的机甲车队。',
        storyEn: 'From a holographic tavern roof, a masked assassin leaps through neon rain to intercept an armored mecha convoy.',
      },
      {
        labelZh: '雷雨宗门觉醒',
        labelEn: 'Storm sect awakening',
        storyZh: '电闪雷鸣的古宗门大殿前，被废去修为的少年握紧残剑，刹那间太古剑意冲破云霄。',
        storyEn: 'Before a storm-lit mountain sect hall, a fallen disciple grips a broken blade as ancient sword aura shatters the clouds.',
      },
      {
        labelZh: '校园天台传送门',
        labelEn: 'Campus portal',
        storyZh: '放学后的黄昏天台，天空突然撕开一道金色赛博裂隙，平凡高中生被迫握住了从裂缝坠落的古剑。',
        storyEn: 'At dusk on a school rooftop, a golden cyber rift tears open the sky and drops an ancient sword at a student’s feet.',
      },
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
    storyTwists: [
      {
        labelZh: '女剑仙月下救人',
        labelEn: 'Moonlit rescue',
        storyZh: '冷月悬空，白衣女剑仙踏剑破雾而来，在万丈悬崖边稳稳接住坠落的凡人少年。',
        storyEn: 'Under a cold moon, a white-robed sword immortal pierces the mist to catch a falling mortal at the cliff edge.',
      },
      {
        labelZh: '魔尊破封对决',
        labelEn: 'Demon lord clash',
        storyZh: '锁魔塔崩裂，黑焰蔽日，师兄弟背靠背结下剑阵，迎向踏空而来的上古魔尊。',
        storyEn: 'As the seal tower shatters in dark flame, two sword siblings form a glowing array against the rising demon lord.',
      },
      {
        labelZh: '白猫化形御剑',
        labelEn: 'Spirit cat swordsman',
        storyZh: '一只看似普通的白猫跃上青崖，灵光一闪化作青衣少年，反手唤出百道灵剑击退妖兽。',
        storyEn: 'A tiny white cat leaps onto the cliff, transforms in a flash of spirit light, and summons a hundred glowing blades.',
      },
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
    storyTwists: [
      {
        labelZh: '实习生亮底牌',
        labelEn: 'Intern reveals identity',
        storyZh: '被当众退婚的实习生面色平静，抬手签下收购协议，全场这才发现她是海外顶级投行合伙人。',
        storyEn: 'Calmly signing a buyout contract in front of a stunned room, the mocked intern reveals she is the overseas VC partner.',
      },
      {
        labelZh: '晚宴压轴反转',
        labelEn: 'Gala finale twist',
        storyZh: '豪门晚宴上被泼红酒的无名设计师转身换装登台，大屏揭晓她正是全场苦等三年的神秘大师。',
        storyEn: 'After being humiliated at a luxury gala, an unknown designer takes the stage as the mystery master everyone awaited.',
      },
      {
        labelZh: '准点下班创始人',
        labelEn: 'Secret founder',
        storyZh: '每天六点准点下班被主管训斥的新人，在年会抽奖大屏上亮出了公司匿名创始人的身份。',
        storyEn: 'The rookie scolded for leaving at 6pm sharp is unveiled on the annual gala screen as the company’s anonymous founder.',
      },
    ],
    defaultCharacterId: 'char-ceo-ceo',
    defaultStyleId: 'style-urban-glossy',
    defaultVoiceId: 'Fenrir',
  },
  'case-digital-lipsync': {
    defaultStoryZh:
      '镜头正对演播室主播，她微笑开口播报今日 AI 爆款榜单：“三分钟学会用一折成本做竖屏短剧，第三步最关键。”',
    defaultStoryEn:
      'Facing the studio camera, the host smiles and delivers today’s AI creator briefing: "Here is how to cut short-drama production cost by 10x in three steps."',
    storyTwists: [
      {
        labelZh: '新品口播带货',
        labelEn: 'Product launch pitch',
        storyZh: '主播举起桌面迷你咖啡机，3 秒抛出打工痛点并口播演示一键萃取：“早八提神不用排队，十秒就能喝到现磨意式。”',
        storyEn: 'Holding up a compact espresso maker, the host opens with a morning rush hook and pitches one-touch brewing in ten seconds.',
      },
      {
        labelZh: '热点快评播报',
        labelEn: 'Trending news recap',
        storyZh: '虚拟演播厅冷光背景下，新闻主播语速干脆地拆解本周最火的 AI 短剧案例，结尾抛出互动提问。',
        storyEn: 'In a sleek studio backdrop, the anchor briskly breaks down this week’s viral AI short drama and ends with an audience question.',
      },
      {
        labelZh: '课程干货开场',
        labelEn: 'Tutorial opener',
        storyZh: '讲师直视镜头用轻松语气开场：“别再一帧一帧手动修图了，今天教你用三个节点搞定角色一致的分镜。”',
        storyEn: 'Looking straight into the lens, the instructor opens casually: "Stop fixing frames by hand—here is a three-node workflow for consistent characters."',
      },
    ],
    defaultCharacterId: 'char-suwan-hacker',
    defaultStyleId: 'style-urban-glossy',
    defaultVoiceId: 'Kore',
  },
  'case-ab-compare': {
    defaultStoryZh:
      '雨夜街头特写，主角缓缓抬头看向镜头，霓虹倒影在瞳孔与湿发间流动，用同一首帧并行对比两个视频模型的运动质感。',
    defaultStoryEn:
      'In a rain-lit street close-up, the lead slowly looks up toward the lens as neon reflections drift across wet hair, comparing two video models side by side from one keyframe.',
    storyTwists: [
      {
        labelZh: '高速动作追逐',
        labelEn: 'High-speed chase',
        storyZh: '霓虹窄巷里主角转身冲刺，风衣翻飞、水花四溅，测试不同模型在快速运镜下的主体稳定性。',
        storyEn: 'The protagonist sprints down a neon alley with flying coat tails and splashing rain to test subject stability under fast camera motion.',
      },
      {
        labelZh: '古风衣袂飘动',
        labelEn: 'Flowing robes test',
        storyZh: '孤崖狂风中白衣剑客拂袖回眸，测试丝绸衣袂与长发在慢推镜头中的细节连贯度。',
        storyEn: 'On a windy cliff, a white-robed swordsman turns back to test flowing silk and hair coherence during a slow dolly-in.',
      },
      {
        labelZh: '微表情情绪转折',
        labelEn: 'Subtle expression shift',
        storyZh: '暖光室内近景，主角从克制沉默到眼眶泛红露出冷笑，对比两款模型的面部微表情表现力。',
        storyEn: 'In a warm interior close-up, the lead shifts from quiet restraint to a chilling half-smile to compare facial micro-expressions.',
      },
    ],
    defaultCharacterId: 'char-linye-detective',
    defaultStyleId: 'style-cinematic-neon',
    defaultVoiceId: 'Zephyr',
  },
  'case-mecha-wasteland': {
    defaultStoryZh:
      '赤色沙暴席卷废弃核电铁穹，锈迹斑驳的重型机甲「赤隼-07」开启胸甲推进器，逆风迈向地平线上的巨型哨塔。',
    defaultStoryEn:
      'A crimson sandstorm sweeps across a ruined reactor dome as weathered heavy mecha "Red Falcon-07" ignites its chest thrusters and marches toward the colossal watchtower.',
    storyTwists: [
      {
        labelZh: '驾驶员紧急启动',
        labelEn: 'Emergency cockpit boot',
        storyZh: '沙暴淹没前哨站前十秒，年轻机师跃入尘封十年的旧世代机甲驾驶舱，核心反应炉骤然亮起蓝光。',
        storyEn: 'Ten seconds before the storm swallows the outpost, a young pilot boots up a decade-old mecha as its reactor core flares electric blue.',
      },
      {
        labelZh: '双机甲峡谷对峙',
        labelEn: 'Canyon mecha standoff',
        storyZh: '赤红落日下的废土峡谷，两台伤痕累累的巨型机甲隔风沙举起能量刃，地动山摇间展开最终决战。',
        storyEn: 'Under a blood-red wasteland sunset, two battle-scarred mechas raise plasma blades across the canyon for a final duel.',
      },
      {
        labelZh: '冰原巨兽苏醒',
        labelEn: 'Frozen titan awakens',
        storyZh: '极地暴风雪中，沉睡在冰川之下的古代守护机甲破冰起身，探照灯刺穿漆黑极夜。',
        storyEn: 'In an arctic blizzard, an ancient guardian mecha breaks free from the glacier, its floodlights cutting through the polar night.',
      },
    ],
    defaultCharacterId: 'char-shenqing-sword',
    defaultStyleId: 'style-guofeng-cyber-comic',
    defaultVoiceId: 'Fenrir',
  },
  'case-midnight-call': {
    defaultStoryZh:
      '凌晨三点的空荡地铁末班车，女主手机突然亮起自己发来的未读语音：“别在下一站下车，门外站着的不是你。”',
    defaultStoryEn:
      'On an empty 3 a.m. last subway train, her phone lights up with an unread voice note from herself: "Do not get off at the next stop—what is waiting outside is not you."',
    storyTwists: [
      {
        labelZh: '电梯停在不存在的楼层',
        labelEn: 'Missing floor elevator',
        storyZh: '深夜独乘写字楼电梯，数字跳到不存在的 13B 层并缓缓开门，电话那头传来自己冷静的低语：“千万别走出去。”',
        storyEn: 'Riding an office elevator alone past midnight, the display stops at floor 13B as her own voice whispers on the phone: "Do not step out."',
      },
      {
        labelZh: '监控里多出的影子',
        labelEn: 'Extra shadow on CCTV',
        storyZh: '便利店夜班员工刷手机看回放，发现两分钟前的监控画面里，自己身后一直站着一个撑黑伞的人。',
        storyEn: 'Reviewing store security footage on a quiet night shift, the clerk realizes someone with a black umbrella was standing right behind her two minutes ago.',
      },
      {
        labelZh: '暴雨老宅座机响起',
        labelEn: 'Disconnected phone rings',
        storyZh: '早已拔掉电话线的老宅客厅在雷雨夜突然响起铃声，接起后听筒里传来十年前失踪家人的呼吸声。',
        storyEn: 'During a thunderstorm, a disconnected landline in an old house starts ringing—and on the line is a relative who vanished ten years ago.',
      },
    ],
    defaultCharacterId: 'char-suwan-hacker',
    defaultStyleId: 'style-cinematic-neon',
    defaultVoiceId: 'Aoede',
  },
};

export function getTemplateRemixRecipe(item: FeaturedCanvasCase): TemplateRemixRecipe {
  const override = RECIPE_BY_ID[item.id] ?? {};
  const isComic = item.kind === 'comic-drama' || item.category === 'comic-drama';

  return {
    needsSummaryZh: '1 句话故事 + 1 张主角图（可选）',
    needsSummaryEn: '1-line story + 1 character photo (optional)',
    deliverableSummaryZh: `${item.aspectRatio} 成片 · 先出定妆图确认`,
    deliverableSummaryEn: `${item.aspectRatio} video · keyframes first`,
    previewCost: '~$0.03',
    defaultStoryZh: override.defaultStoryZh ?? '',
    defaultStoryEn: override.defaultStoryEn ?? '',
    storyTwists: override.storyTwists ?? [
      {
        labelZh: '都市逆袭反转',
        labelEn: 'Urban comeback',
        storyZh: '保留原镜头节奏，把主角换成被轻视后亮出真实身份的都市逆袭人物，3 秒抛钩子、结尾强反转。',
        storyEn: 'Keep the pacing and swap the lead into a modern urban comeback with a 3-second hook and dramatic reveal.',
      },
      {
        labelZh: '古风悬疑探案',
        labelEn: 'Ancient mystery',
        storyZh: '雨夜长安古巷，主角凭一枚神秘玉佩揭开十年前悬案真相，光影氛围拉满。',
        storyEn: 'In a rain-drenched ancient alley, the protagonist uncovers a decade-old conspiracy from a jade token.',
      },
      {
        labelZh: '轻喜剧反差萌',
        labelEn: 'Light comedy twist',
        storyZh: '高冷气场开场，下一秒画风突转成搞笑日常反差，节奏明快更有网感。',
        storyEn: 'Open with intense cinematic aura, then snap into an unexpected lighthearted comedic twist.',
      },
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
