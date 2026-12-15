<p align="center"><img src="docs/assets/readme/opentv-logo.svg" width="320" alt="OpenTV"></p>

<p align="center"><strong>开源版 Higgsfield &amp; LibTV · 基于「Code-to-Everything」的 AI 视频、短剧与漫剧无限画布工作站（<code>opendesign.tv</code>）</strong></p>

<p align="center">
  <img src="docs/assets/canvas-workspace.png" width="100%" alt="OpenTV —— 由前沿推理 Agent 与 1/10 成本多模态模型驱动的开源 AI 短剧、漫剧与视频无限画布工作站">
</p>

<p align="center">
  <a href="package.json"><img src="docs/assets/readme/badges/node.svg" alt="Node.js 22.18+"></a>
  <a href="LICENSE"><img src="docs/assets/readme/badges/license.zh-CN.svg" alt="Apache 2.0 许可证"></a>
  <a href="https://github.com/nexu-io/open-design"><img src="docs/assets/readme/badges/built-by-opendesign.zh-CN.svg" alt="OpenDesign 出品"></a>
</p>

<p align="center">
  <a href="https://go.open-design.ai/?utm_source=github&amp;utm_medium=referral&amp;utm_campaign=opentv&amp;utm_content=readme_zh"><img src="docs/assets/readme/badges/opendesign-go.svg" alt="OpenDesign Go 模型订阅" /></a>
  <a href="https://discord.com/invite/M7NnHS9gNa"><img src="docs/assets/readme/badges/discord.svg" alt="加入 OpenDesign Discord 社区" /></a>
  <a href="https://x.com/OpenDesignHQ"><img src="docs/assets/readme/badges/x-opendesignhq.svg" alt="OpenDesign 官方 X 账号 @OpenDesignHQ" /></a>
  <a href="https://x.com/OpenDesignDevs"><img src="docs/assets/readme/badges/x-opendesigndevs.svg" alt="OpenDesign 开发者 X 账号 @OpenDesignDevs" /></a>
  <a href="https://www.youtube.com/channel/UChtshixMhvtgBWzoD9R_Qfg"><img src="docs/assets/readme/badges/youtube.svg" alt="OpenDesign 的 YouTube 频道" /></a>
</p>

<p align="center"><a href="#快速开始">快速开始</a> · <a href="#agent-墙">支持的 Agent</a> · <a href="#实战案例与模板">实战案例与模板</a> · <a href="#模型竞技场与成本">模型竞技场与 1/10 成本</a> · <a href="#实测界面展示">实测界面展示</a> · <a href="#双模接入">双模接入</a> · <a href="#mcp-与架构">22工具 MCP 与架构</a></p>

<div align="center">

[English](README.md) · **简体中文**

</div>

# 认识 OpenTV

**OpenTV**（`opendesign.tv`）是开源的 **Higgsfield & LibTV** 创作工作站，以 **Code-to-Everything** 为核心理念——将前沿推理与编程 Agent（**GPT 6.3 Astra**、**Codex CLI**、**Antigravity**、**Claude Code**、**DeepSeek V4.1**）与 **1/10 成本的生产级多模态模型**（**MiniMax H3**、**HappyWan**、**MAGI-2**、**VEED Lip-Sync**、**Nano Banana 3**）结合，让个人创作者、漫剧团队与短剧工作室把一句话创意或小说章节直接变成可交付的 **9:16 短剧**、**16:9 漫剧**与商业广告片。

- 🧠 **Code-to-Everything 推理编排。** 告别单点抽卡式生视频：前沿推理 Agent 在 OpenTV 中担任制片人、分镜导演与 FFmpeg 剪辑师——自动提取角色与音色、锁定画风一致性、编排可复现的无限画布 DAG，并合成带软字幕的成品 MP4。
- 💸 **1/10 成本的生产经济性。** 导演与规划交给推理模型，关键帧、动态视频与对白渲染路由至高性价比模型：**GPT Image 2.5 Flare**（**`$0.003/张`**）、**Nano Banana 3**（**`$0.017/张`**）、**MiniMax H3 Developer**（**`$0.015/s`**）、**Alibaba HappyWan**（**`$0.045/s`**）——相比 `$0.125/s` 纯旗舰方案直接节省 **52.8%–76%** 视频成本。
- 🎨 **无限画布 ↔ 故事板双视图。** 支持 `文本 / 脚本 / 导演台 / 图片 / 视频 / 音频 / 剪辑器` 7 类节点、50 步撤销重做（`Cmd/Ctrl+Z`）、A/B 并行分支对比与 `v1/v2` 多版本历史；切换至 **故事板模式** 即可使用 **角色与画风一致性锁**、**可视化多轨时间轴** 与 **FFmpeg `mov_text` SRT 字幕封装**。
- 🔓 **双模接入 & 本地优先（`opendesign.tv` + BYOK + 22 工具 MCP）。** 支持 **OpenDesign Go**（`@powerformer/vela-cli`）一键登录，也支持完全免登录的 **BYOK**（AtlasCloud `631+` 实时模型、Fal、WaveSpeed 或任意 OpenAI 兼容端点）。项目全程落盘为本地目录，支持 `.opentv.zip` 迁移、Electron 桌面端与 **22 个原子 MCP 工具**。

### 传统云端抽卡平台 vs. OpenTV

| 对比维度 | 传统闭源云端视频平台 | OpenTV (`opendesign.tv`) |
| --- | --- | --- |
| **工作流可控性** | 单一提示词输入框，靠盲目抽卡重生成 | **Code-to-Everything** 可检视 `@xyflow/react` DAG + 故事板 |
| **Agent 联动能力** | 封闭在平台内置对话框内 | **22 个 MCP 工具**（Stdio + `/mcp`）+ **Codex / Antigravity / Claude Code** |
| **角色与画风一致性** | 每个镜头手动重复粘贴外貌描述 | 自动 **实体提取**（`StoryEntity[]`）+ **一致性锁定** + `Ref2V` / `Edit` |
| **模型成本结构** | 强绑定高溢价旗舰模型（`$0.125/s+`） | **模型竞技场**：按镜头混搭 `$0.015/s` H3 Dev、`$0.045/s` HappyWan、`$0.08/s` MAGI-2 |
| **资产与工程主权** | 时间轴和素材锁在云端沙盒 | **本地真实目录**（`project.json`、`canvases/*.canvas.json`、`assets/`）+ `.opentv.zip` |
| **成片后期交付** | 逐段下载视频再去剪映/PR 手动拼接 | 内置 **FFmpeg** 分辨率归一、多音色 TTS + BGM 混音与 `.srt` 字幕封装 |

### 5 步标准化生产链路

```text
[1. 创意 / 小说] ──▶ [2. 实体锁定] ──▶ [3. 无限画布 DAG] ──▶ [4. 1/10 成本渲染] ──▶ [5. 故事板 + FFmpeg 成片]
   剧本与分镜           提取角色与         文本/脚本 → 导演台       Nano Banana 3 / H3       一致性锁 · 多轨时间轴
   提示词输入           差异化音色         → 图片 → 视频 → 音频     HappyWan · 口型同步      内嵌 mov_text SRT 字幕
```

---

<a id="快速开始"></a>

## ⚡ 快速开始

### 环境要求

- **Node.js `>= 22.18.0`**（已在 Node `v26.13.0` + `--experimental-strip-types` 下完整验证）
- **FFmpeg & FFprobe**（macOS 可执行 `brew install ffmpeg`）

### 1. 克隆、安装依赖与配置

```sh
git clone https://github.com/nexu-io/opentv.git
cd opentv
npm install
```

任选以下一种模型接入方式：
- **模式 A（OpenDesign 账号 / `opendesign.tv`）**：启动后在 **设置 → 模型管理** 中通过 `@powerformer/vela-cli` 一键登录。
- **模式 B（完全免登录 BYOK）**：复制 `.env.example` 为 `.env.local`（已被 gitignore）并填入 `ATLASCLOUD_API_KEY`（或 Fal / WaveSpeed / OpenAI 兼容密钥）：

```sh
cp .env.example .env.local
# 编辑 .env.local，填入 ATLASCLOUD_API_KEY=你的密钥
```

### 2. 构建并启动 OpenTV Studio

```sh
npm run build
npm start
```

浏览器访问 **`http://127.0.0.1:41730`** 即可开始创作。如需前后端热更新开发模式：

```sh
npm run dev
```

### 3. 独立 MCP 服务与 Electron 桌面端

```sh
# 独立 Stdio MCP 服务（供 Claude Code / Codex / Antigravity / Cursor / OpenCode 调用）
npm run mcp

# Electron 桌面端（macOS 原生 hiddenInset 标题栏 + 本地文件夹选择器）
cd desktop && npm install && npm run dev
```

<a id="agent-墙"></a>

**原生兼容主流本地编程与推理 Agent（BYOA）** · [查看 MCP 接入配置](#mcp-与架构)

<p align="center"><a href="#mcp-与架构"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/agents/local-agents.mobile.png"><img src="docs/assets/readme/agents/local-agents.png" width="100%" alt="支持 Codex CLI, Antigravity, Claude Code, OpenCode, Gemini CLI, Cursor Agent 等本地 AI Agent"></picture></a></p>

> `server/agents/discovery.ts` 会自动探测本机已安装的 **Codex**、**Antigravity (`agy`)**、**Claude Code**、**OpenCode**、**Gemini CLI**、**Cursor Agent** 及自定义 CLI 工具。其中 **Codex CLI** 与 **Antigravity (`agy`)** 均已完成 OpenTV 本地工程真机端到端实测。

---

<a id="实战案例与模板"></a>

## 🎬 真实端到端案例与内置爆款模板

[`examples/`](examples/) 中的两个完整工程均通过**真实 AtlasCloud 多模态模型**生成素材，并由本地 **FFmpeg** 合成带 `h264 + aac + mov_text`（`.srt`）的成品 MP4，完整明细可直接在各自 `cost-report.json` 中核验。

<table width="100%">
<tr>
<td width="50%" valign="top">
<table width="100%"><tr>
<td width="50%"><img src="examples/short-drama-neon-rain/thumb-1.png" width="100%" alt="霓虹雨夜分镜一"></td>
<td width="50%"><img src="examples/short-drama-neon-rain/thumb-2.png" width="100%" alt="霓虹雨夜分镜二"></td>
</tr></table>
<strong>案例一：《霓虹雨夜 / Neon Rain》</strong> · <code>9:16 竖屏短剧</code><br>
8 节点 DAG：<code>DeepSeek V4.1</code> 剧本 → <code>Nano Banana 3</code> × 2 关键帧 → <code>MiniMax H3 Dev</code>（<code>$0.015/s</code>）+ <code>HappyWan</code>（<code>$0.045/s</code>）视频 → <code>Gemini 2.5 Flash TTS</code> → <code>FFmpeg</code>。<br>
<strong>成片规格：</strong><code>720×1280</code>，<code>10.229s</code>，<code>h264 + aac + mov_text</code>（<code>final.srt</code>），4 个锁定实体。<br>
<strong>实测成本：</strong>全片总计 <strong><code>$0.3383</code></strong>（视频 <code>$0.30</code> 对比 Seedance 2.5 <code>$1.25</code> <strong>省 76% / 仅 0.24× 成本</strong>）。<br>
<a href="examples/short-drama-neon-rain/cost-report.json">查看 cost-report.json</a> · <a href="examples/short-drama-neon-rain/final.mp4">final.mp4</a>
</td>
<td width="50%" valign="top">
<table width="100%"><tr>
<td width="50%"><img src="examples/comic-drama-cyber-changan/thumb-1.png" width="100%" alt="赛博长安分镜一"></td>
<td width="50%"><img src="examples/comic-drama-cyber-changan/thumb-2.png" width="100%" alt="赛博长安分镜二"></td>
</tr></table>
<strong>案例二：《赛博长安 / Cyber Chang'an》</strong> · <code>16:9 国风漫剧（Codex CLI 编排）</code><br>
由本地 <strong>Codex CLI</strong>（<code>sess-edded016</code>）自主编写剧本并搭图：<code>GPT Image 2.5 Flare</code>（<code>$0.003</code>）+ <code>Nano Banana 3</code>（<code>$0.017</code>）→ <code>MiniMax H3</code>（<code>$0.038/s</code>）+ <code>MAGI-2</code>（<code>$0.08/s</code>）→ <code>Gemini TTS</code> → <code>FFmpeg</code>。<br>
<strong>成片规格：</strong><code>1280×720</code>，<code>10.39s</code>，<code>h264 + aac + mov_text</code>（<code>final.srt</code>），7 个锁定实体。<br>
<strong>实测成本：</strong>全片总计 <strong><code>$0.614</code></strong>（视频 <code>$0.59</code> 对比 Seedance 2.5 <code>$1.25</code> <strong>省 52.8% / 0.47× 成本</strong>）。<br>
<a href="examples/comic-drama-cyber-changan/cost-report.json">查看 cost-report.json</a> · <a href="examples/comic-drama-cyber-changan/final.mp4">final.mp4</a>
</td>
</tr>
</table>

### 4 套内置趋势模板（`server/projects/templates.ts`）

创作者可在 **创作精选** 中一键复用以下 4 套完整工作流，也可随时将任意画布 **存为模板**：

| 模板 ID | 模板名称 | 画幅 | 工作流链路 |
| --- | --- | --- | --- |
| `tpl-short-drama-9x16` | **9:16 都市悬疑短剧模板** | `9:16` | 梗概 → AI 导演台 → `Nano Banana 3` → `MiniMax H3 Dev` + `Gemini TTS` → FFmpeg 成片 |
| `tpl-comic-changan-16x9` | **16:9 国风赛博漫剧模板** | `16:9` | 漫剧脚本 → `GPT Image 2.5` + `Nano Banana 3` → `H3 Dev` + `MAGI-2` + `Gemini TTS` → FFmpeg |
| `tpl-digital-human-lipsync` | **数字人口型同步与对白模板** | `9:16` | 形象照 → `H3 Dev` 动态底片 + `Gemini TTS` → `veed/lipsync` 精准对口型 → FFmpeg 成片 |
| `tpl-ab-compare-h3-happywan` | **H3 vs HappyWan 同镜双模型对比** | `9:16` | 同一关键帧同时分叉至 `MiniMax H3 Dev ($0.015/s)` 与 `HappyWan ($0.045/s)` A/B 盲测 |

### 4 条开箱即用 Agent 自然语言指令

```text
# 1. 一键制作 9:16 竖屏短剧（含角色锁定与内嵌字幕）
调用 opentv_create_project 与 opentv_extract_entities 创建一部 9:16 赛博雨夜侦探短剧。锁定角色与画风一致性，使用 google/nano-banana-3/text-to-image 生成关键帧，使用 minimax/h3-developer/image-to-video 与 alibaba/happywan/image-to-video 渲染 5 秒分镜，用 google/gemini-2.5-flash-tts 配音，最后合成带 SRT 字幕的 final.mp4。
```

```text
# 2. 小说章节转 16:9 国风赛博漫剧
读取 assets/scripts/ 下的故事章节，提取角色与场景并分配 Fenrir、Kore、Puck 音色，使用 openai/gpt-image-2.5-flare/text-to-image 与 google/nano-banana-3/text-to-image 绘制漫剧画格，用 sand-ai/magi-2/image-to-video 生成动态镜头并输出 16:9 成片。
```

```text
# 3. AI 数字人口播与口型同步商业短片
基于 tpl-digital-human-lipsync 模板新建项目，将 TTS 节点台词替换为产品口播稿（音色选 Kore），运行人像底片与 veed/lipsync 口型同步节点，导出 9:16 竖屏成片。
```

```text
# 4. OpenTV 模型竞技场：同镜 A/B 性价比实测
使用 tpl-ab-compare-h3-happywan 模板在雨夜霓虹关键帧上同时运行 minimax/h3-developer/image-to-video ($0.015/s) 与 alibaba/happywan/image-to-video ($0.045/s)，并在积分与成本面板对比动态表现与花费。
```

---

<a id="模型竞技场与成本"></a>

## 📊 OpenTV 模型竞技场与 1/10 成本核算

[`shared/model-presets.ts`](shared/model-presets.ts) 精选了 **52 款多模态模型** 并支持便捷别名（`h3`、`h3-dev`、`happywan`、`magi2`、`kling4.5`、`seedance`、`nano-banana-3`、`lipsync`、`upscale-image`、`upscale-video`、`extend`、`ref2v`、`first-last`），同时实时同步 AtlasCloud `631+` 模型目录与 OpenDesign Cloud：

| 模态 | 模型 ID | 单价 | 档位 | 适用场景 |
| --- | --- | --- | --- | --- |
| **视频** | `minimax/h3-developer/image-to-video` | **`$0.015/s`** | `1/10价` | 高速 I2V / T2V 批量出片（比 Seedance 2.5 便宜 8.3 倍） |
| **视频** | `minimax/h3-max-turbo/image-to-video` | **`$0.024/s`** | `1/5价` | 高速高清晰度图生视频 |
| **视频** | `minimax/h3/image-to-video` · `h3-fast/reference-to-video` | **`$0.038–$0.044/s`** | `高性价比` | 稳定运镜与角色参考生视频（`Ref2V`） |
| **视频** | `alibaba/happywan/image-to-video` · `video-extend` | **`$0.045/s`** | `高性价比` | 细腻演技、参考生视频、首尾帧与镜头续写 |
| **视频** | `sand-ai/magi-2/image-to-video` | **`$0.080/s`** | `标准` | 复杂动作与长镜头物理一致性 |
| **视频** | `kwaivgi/kling-v3.0-pro/image-to-video` | **`$0.095/s`** | `标准` | 专业级运镜与首尾帧过渡 |
| **视频** | `veed/lipsync` · `sync/lipsync-v3` | **`$0.013` / `$0.22`** | `高性价比` / `旗舰` | 音频驱动角色口型同步 |
| **视频** | `atlascloud/video-upscaler` | **`$0.018/次`** | `高性价比` | 视频时域高清/4K 超分 |
| **视频** | `black-forest-labs/flux-3/first-last-frame-to-video` | `$0.17/次` | `旗舰` | 高精度首尾帧起止画面过渡 |
| **视频** | `bytedance/seedance-2.5/image-to-video` | `$0.125/s` | `旗舰` | 旗舰参考基准 |
| **图像** | `openai/gpt-image-2.5-flare/text-to-image` | **`$0.003/张`** | `1/10价` | 极低成本分镜草图与漫剧画格 |
| **图像** | `google/nano-banana-3/text-to-image` · `edit` | **`$0.017/张`** | `高性价比` | 角色一致性与多参考图编辑 |
| **图像** | `atlascloud/image-upscaler` | **`$0.010/张`** | `高性价比` | 关键帧高清放大 |
| **文本 / Agent** | `deepseek-ai/deepseek-v4.1-flash` | **`$0.14 / 1M tok`** | `1/10价` | 中英文剧本、实体提取与导演拆解 |
| **文本 / Agent** | `openai/gpt-6.3-astra-codex` | `$0.75 / 1M tok` | `标准` | 复杂结构化工具调用与画布编排 |
| **音频** | `google/gemini-2.5-flash-tts` · `elevenlabs/sfx-v3` | **`$0.004–$0.010`** | `高性价比` | 多音色配音（`Zephyr`/`Puck`/`Kore`/`Fenrir`）、SFX 与配乐 |

### 60 秒短剧单集预算对比（12 个 5 秒镜头）

| 制作方案 | 关键帧（12 张） | 视频片段（共 60 秒） | 剧本 + 配音 + 剪辑 | 60 秒成片预估总成本 |
| --- | --- | --- | --- | --- |
| **传统纯旗舰云端方案** | `$0.40–$1.20` | `$7.50–$45.00+`（`$0.125–$0.75/s`） | 手动剪辑 / 额外积分 | **`$15.00 – $50.00+`** |
| **OpenTV 高性价比组合**（`Nano Banana 3` + `H3 Dev` / `HappyWan`） | **`$0.20`** | **`$0.90 – $2.70`**（`$0.015–$0.045/s`） | **`~$0.06`**（`DeepSeek V4.1` + `Gemini TTS` + 本地 `FFmpeg`） | **`~$1.50 – $3.50`** |

---

<a id="实测界面展示"></a>

## 🎨 实测界面展示

以下 10 张截图全部来自自动化真实 Chromium 端到端测试（`npm run test:e2e`），在 `1440×900`、`900×720` 与 `540×780` 视口下实测实现 **0 控制台报错、0 页面异常、0 HTTP 500、0 横向溢出**：

<table width="100%">
<tr>
<td width="50%" valign="top">
<img src="docs/assets/home-dashboard.png" width="100%" alt="OpenTV 首页控制台（深色主题）"><br>
<strong>首页控制台</strong> · 创作 Agent 入口、1/10 成本公告栏、最近项目列表与快捷新建卡片。
</td>
<td width="50%" valign="top">
<img src="docs/assets/usage-analytics.png" width="100%" alt="积分与成本分析面板"><br>
<strong>积分与成本分析</strong> · 实时统计总花费、对比 Seedance 2.5 节省比例、单项目与单模型明细。
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/assets/canvas-workspace.png" width="100%" alt="无限画布工作区"><br>
<strong>无限画布（Fit View）</strong> · 7 类节点、六栏素材广场、50 步撤销重做、A/B 分支与 <code>v1/v2</code> 版本切换。
</td>
<td width="50%" valign="top">
<img src="docs/assets/node-param-dock.png" width="100%" alt="悬浮节点参数控制坞"><br>
<strong>悬浮节点参数控制坞</strong> · 预设风格芯片、口型同步/续写/Ref2V 模式与 1/10 价模型选择器。
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/assets/storyboard-mode.png" width="100%" alt="故事板模式"><br>
<strong>故事板模式</strong> · 角色与画风一致性锁、多轨时间轴、行内分镜编辑与 FFmpeg SRT 成片播放器。
</td>
<td width="50%" valign="top">
<img src="docs/assets/agent-mentions.png" width="100%" alt="创作 Agent @提及补全"><br>
<strong>Agent <code>@</code> 提及补全</strong> · 实时筛选 <code>@模型</code>、<code>@节点</code>、<code>@资产</code> 芯片并流式展示工具执行过程。
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/assets/agent-floating.png" width="100%" alt="可拖拽悬浮 Agent 窗口"><br>
<strong>悬浮 Agent 窗口</strong> · 支持右侧停靠、可拖拽悬浮窗与收起三种布局自由切换。
</td>
<td width="50%" valign="top">
<img src="docs/assets/settings-models.png" width="100%" alt="模型管理设置"><br>
<strong>双模模型管理</strong> · 左侧 OpenDesign（<code>vela</code>）一键登录，右侧支持 AtlasCloud、Fal、WaveSpeed 与兼容端点。
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/assets/settings-agents.png" width="100%" alt="本地 CLI Agent 自动发现"><br>
<strong>本地 CLI Agent 自动发现</strong> · 扫描本机 Codex、Antigravity（<code>agy</code>）、Claude Code、OpenCode、Gemini CLI 与自定义 Agent。
</td>
<td width="50%" valign="top">
<img src="docs/assets/canvas-light.png" width="100%" alt="浅色主题无限画布"><br>
<strong>浅色主题工作区</strong> · 完整语义化配色 Token，深浅双主题表现一致。
</td>
</tr>
</table>

---

<a id="双模接入"></a>

## 🔌 双模接入（`opendesign.tv` / OpenDesign Go + 免登录 BYOK）

1. **模式 A — OpenDesign 账号登录（`server/providers/opendesign.ts`）**：
   - 集成 `@powerformer/vela-cli`（`vela whoami` / `vela login`），将 OpenTV（`opendesign.tv`）直接连接至 **OpenDesign Go** 多模态套餐，支持 `GPT 6.3 Astra`、`HappyWan`、`MAGI-2`、`MiniMax H3` 等模型的 365 畅用订阅与云端媒体目录。
2. **模式 B — 100% 免登录 BYOK（`server/providers/{atlascloud,compatible,fal,wavespeed}.ts`）**：
   - **AtlasCloud**：每 15 分钟缓存 `631+` 实时模型目录，统一携带 `User-Agent: OpenTV/1.0`，支持文本、图像、视频、口型同步、超分、续写、TTS、音效与音乐异步轮询及 `AbortSignal` 任务取消。
   - **OpenAI 兼容 / Fal / WaveSpeed**：可在 `~/.opentv/config.json` 或 **设置 → 模型管理** 中随时添加自定义接口地址与密钥。

---

<a id="mcp-与架构"></a>

## 🤖 22 工具 MCP、本地优先存储与 8 大参考验证

### 本地优先项目目录格式

项目默认保存在 `~/OpenTVProjects/<projectId>`，也可通过「连接本地文件夹」直接挂载现有目录；支持原子化 JSON 写入、`fs.watch` 实时画布同步与 `.opentv.zip` 导出导入：

```text
<projectRoot>/
├── project.json                  # ProjectMetadata、StoryEntity[]、画幅、画布索引、累计花费
├── canvases/
│   └── canvas-1.canvas.json      # 节点（含 takeHistory）、连线、consistencyLock 与视口
├── assets/
│   ├── characters/               # 角色设定与三视图
│   ├── images/                   # 生成或上传的关键帧 / 漫剧画格
│   ├── videos/                   # 分镜视频片段与 FFmpeg 合成成片（含 .srt）
│   ├── audio/                    # TTS 对白、SFX 音效与 BGM
│   └── scripts/                  # 剧本、分镜表与字幕文件
└── sessions/
    └── <sessionId>.json          # 项目专属多会话 Agent 历史记录
```

<details>
<summary><strong>22 个原子 MCP 工具、4 个资源与客户端接入配置（Stdio + Streamable HTTP /mcp）</strong></summary>

- **项目、模板与实体（10）**：`opentv_list_projects`, `opentv_create_project`, `opentv_open_project`, `opentv_export_project`, `opentv_list_canvases`, `opentv_create_canvas`, `opentv_get_canvas`, `opentv_extract_entities`, `opentv_list_templates`, `opentv_instantiate_template`
- **画布图编辑（6）**：`opentv_add_node`, `opentv_update_node`, `opentv_delete_node`, `opentv_connect_nodes`, `opentv_disconnect_nodes`, `opentv_batch_build_workflow`
- **执行、取消与合成（6）**：`opentv_run_node`, `opentv_run_workflow`, `opentv_cancel_job`, `opentv_list_models`, `opentv_list_assets`, `opentv_stitch_video`
- **MCP 资源（4）**：`opentv://skills/director`, `opentv://skills/short-drama`, `opentv://skills/comic-drama`, `opentv://project/current/canvas`

**Claude Code（`.mcp.json`）**：
```json
{
  "mcpServers": {
    "opentv": {
      "type": "http",
      "url": "http://127.0.0.1:41730/mcp"
    }
  }
}
```

**Codex CLI（`~/.codex/config.toml`）**：
```toml
[mcp_servers.opentv]
url = "http://127.0.0.1:41730/mcp"
```

**Antigravity（`~/.gemini/antigravity/mcp_config.json`）**：
```json
{
  "mcpServers": {
    "opentv": {
      "serverUrl": "http://127.0.0.1:41730/mcp"
    }
  }
}
```

可通过 `GET /api/mcp/config` 或前端 **插件扩展** 界面获取 **Cursor** 与 **OpenCode** 接入片段。

</details>

### 创作技能包（`skills/`）

- [`skills/opentv-director/SKILL.md`](skills/opentv-director/SKILL.md) — 用自然语言通过 22 个 MCP 工具编排无限画布。
- [`skills/opentv-short-drama/SKILL.md`](skills/opentv-short-drama/SKILL.md) — 9:16 竖屏短剧标准化生产指南（含实体提取、一致性锁、口型同步与 SRT 字幕）。
- [`skills/opentv-comic-drama/SKILL.md`](skills/opentv-comic-drama/SKILL.md) — 漫剧分格、角色一致性、多音色配音与动态合成指南。

### 8 大参考生态对齐与全量测试（`SC-01`..`SC-12`）

OpenTV 对齐并整合了 **8 个开源参考项目**（**BeefTV**、**Nomi**、**open-ai-canvas**、**infinite-canvas**、**Toonflow-app**、**waoowaoo**、**video-canvas**、**opengame**）的核心能力，并在 [`docs/TEST_CASES.md`](docs/TEST_CASES.md) 与 [`docs/REFERENCES.md`](docs/REFERENCES.md) 中映射为 12 个自动化验收场景（`SC-01`..`SC-12`）：

```sh
# 全量 TypeScript 类型检查（服务端、共享契约、MCP、测试、前端、Electron 桌面端）
npm run typecheck
npx tsc -p desktop/tsconfig.json --noEmit

# 前端生产构建
npm run build

# 自动化测试套件（5 个测试集共 16 项全通过）
npm test
npm run test:scenarios

# 真实 Chrome 浏览器端到端 UI 校验（puppeteer-core）
npm run test:e2e

# 一键发布级全量门禁（类型检查 + 桌面端 + 构建 + 16 项测试 + Chrome E2E + 隐私路径与密钥扫描）
npm run verify:release
```

---

## 🙏 致谢

OpenTV 吸收并致敬了开源 AI 创作社区的多项优秀实践（完整对比见 [`docs/REFERENCES.md`](docs/REFERENCES.md)）：

- **[OpenGame](https://github.com/nexu-io/opengame)** — OpenDesign（`vela`）+ BYOK 双模网关、Electron Sidecar 架构、Stdio/HTTP MCP 与 BYOA 本地 Agent 编排范式。
- **LibTV** — 深色影院级无限画布交互、双层浏览器导航栏、六栏素材广场、悬浮参数控制坞与故事板体验启发。
- **BeefTV**、**Nomi**、**Toonflow-app**、**WaooWaoo**、**Video-Canvas**、**Open-AI-Canvas** 与 **Infinite-Canvas** — 在短剧自动化、角色一致性、漫剧分镜、多版本故事板与空间节点工作流上的先行探索。
