<p align="center"><img src="docs/assets/readme/opentv-logo.svg" width="320" alt="OpenTV"></p>

<p align="center"><strong>开源版 LibTV &amp; Higgsfield（Open-Source LibTV Alternative）· 本地优先 AI 视频、短剧与漫剧无限画布工作站（<code>opendesign.tv</code>）</strong></p>

> ✨ **[OpenDesign](https://github.com/nexu-io/open-design) 开源创作家族成员**（[OpenDesign](https://github.com/nexu-io/open-design) · [OpenMotion](https://github.com/nexu-io/openmotion) · [OpenGame](https://github.com/nexu-io/opengame) · **OpenTV**）。支持 **100% 免登录自带密钥（BYOK）**，也可一键接入 **[OpenDesign Go](https://go.open-design.ai/?utm_source=github&utm_medium=referral&utm_campaign=opentv&utm_content=readme_zh)** 多模态套餐，一站式调用 MiniMax H3、HappyWan、MAGI-2、Nano Banana 3 与前沿推理 Agent。

<p align="center">
  <img src="docs/assets/canvas-workspace.png" width="100%" alt="OpenTV —— 由 BYOA 前沿推理 Agent 与 1/10 成本多模态模型驱动的开源 AI 短剧、漫剧与视频无限画布工作站">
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

<p align="center">
  <a href="#快速开始">快速开始</a> ·
  <a href="#桌面端下载">桌面端</a> ·
  <a href="#agent-墙">支持的 Agent</a> ·
  <a href="#实战案例与模板">实战案例与模板</a> ·
  <a href="#为什么选择-opentv">为什么选 OpenTV</a> ·
  <a href="#模型竞技场与成本">1/10 成本比价</a> ·
  <a href="#能力与路线图">路线图</a> ·
  <a href="#实测界面展示">界面展示</a> ·
  <a href="#mcp-与架构">MCP 与架构</a> ·
  <a href="#社区共建">社区共建</a>
</p>

<div align="center">

[English](README.md) · **简体中文**

</div>

# 认识 OpenTV

**OpenTV**（`opendesign.tv`）是**开源、本地优先的 LibTV & Higgsfield 替代方案**，以 **Code-to-Everything** 为核心范式——将前沿推理与编程 Agent（**GPT 6.3 Astra**、**Codex CLI**、**Claude Code**、**Antigravity**、**DeepSeek V4.1**）与 **1/10 成本的生产级多模态模型**（**MiniMax H3**、**HappyWan**、**MAGI-2**、**Nano Banana 3**、**VEED Lip-Sync**）合为一体，让个人创作者、漫剧团队与短剧工作室把一句话创意或小说章节直接转化为可交付的 **9:16 竖屏短剧**、**16:9 漫剧**与商业广告片。

- 🧠 **BYOA — 自带你的推理与编程 Agent（Code-to-Everything）。** 告别盲目抽卡式生视频：接入你本地的 GPT 6.3 Astra、Codex CLI、Claude Code、Antigravity 或 DeepSeek，让 Agent 担任制片人、分镜导演与 FFmpeg 剪辑师——自动提取角色与音色、一键搭出可复现的无限画布 DAG、通过高级 LLM 节点处理剧本与素材，也随时支持单节点手动精调。
- 💸 **BYOK + 1/10 成本生产经济性（拒绝云端高溢价）。** 摆脱闭源平台 3×–10× 积分抽成：编排交给推理模型，关键帧与动态镜头按需路由至 **$0.003/张**（`GPT Image 2.5 Flare`）、**$0.017/张**（`Nano Banana 3`）、**$0.015/s**（`MiniMax H3 Developer`）与 **$0.045/s**（`Alibaba HappyWan`）——相比 `$0.125/s+` 纯旗舰云端方案直接节省 **52.8%–76%+** 视频成本。
- 🎨 **无限画布 ↔ 故事板双视图。** 原生提供 7 类节点（`文本 / 脚本 / 导演台 / 图片 / 视频 / 音频 / 剪辑器`）、50 步撤销重做、A/B 并行分支对比与 `v1/v2` 多版本历史；一键切换 **故事板模式**，直接管理 **角色与画风一致性锁**、**可视化多轨时间轴** 与本地 **FFmpeg `mov_text` SRT 字幕封装**。
- 🔓 **本地优先主权、桌面客户端与 22 工具 MCP。** 所有工程均落盘为本地真实目录（`project.json`、`canvases/*.canvas.json`、`assets/`），支持 `.opentv.zip` 便携迁移、Electron 桌面端、**22 个原子 MCP 工具**（Stdio + `/mcp`）以及双模接入（**OpenDesign Go 多模态套餐** 或 **100% 免登录 BYOK**）。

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
- **FFmpeg & FFprobe**（macOS 可直接执行 `brew install ffmpeg`）

<a id="桌面端下载"></a>

### 1. 桌面端应用（macOS / Windows / Linux）

OpenTV 提供原生 **Electron 桌面客户端**（`desktop/`），内置本地 Sidecar 引擎、macOS `hiddenInset` 标题栏、原生本地文件夹选择器与本地 CLI Agent 自动发现：

| 平台 | 构建产物（`desktop/electron-builder.yml`） | 说明 |
| --- | --- | --- |
| **macOS（Apple Silicon · Intel）** | `OpenTV-<version>-mac-arm64.dmg` / `x64.dmg`（`.zip`） | 原生 `hiddenInset` 标题栏 + 本地文件夹直连 |
| **Windows（x64 · arm64）** | `OpenTV-<version>-win-x64.exe`（安装版 & 便携版） | NSIS 安装包与 Portable 免安装版 |
| **Linux（x64 · arm64）** | `OpenTV-<version>-linux-x64.AppImage` / `.deb` | 开箱即用桌面包 |

今日可直接从源码启动桌面端（预编译安装包将发布至 **[GitHub Releases](https://github.com/nexu-io/opentv/releases)**）：

```sh
git clone https://github.com/nexu-io/opentv.git
cd opentv && npm install && npm run build
cd desktop && npm install && npm run dev
```

### 2. 本地源码启动 OpenTV Studio（浏览器模式）

```sh
git clone https://github.com/nexu-io/opentv.git
cd opentv
npm install
```

任选一种模型接入方式：
- **模式 A — OpenDesign 账号（`opendesign.tv` / OpenDesign Go）**：启动后在 **设置 → 模型管理** 中通过 `@powerformer/vela-cli` 一键登录。
- **模式 B — 100% 免登录 BYOK**：复制 `.env.example` 为 `.env.local`（已被 gitignore）并填入 `ATLASCLOUD_API_KEY`（或 Fal / WaveSpeed / 任意 OpenAI 兼容密钥）：

```sh
cp .env.example .env.local
# 编辑 .env.local，填入 ATLASCLOUD_API_KEY=你的密钥
```

构建并启动 Studio：

```sh
npm run build
npm start
# 浏览器访问 http://127.0.0.1:41730（开发热更新请运行 npm run dev）
```

### 3. 连接本地编程与推理 Agent（MCP / BYOA）

运行独立 Stdio MCP 服务（`npm run mcp`），或在 Studio 启动后直接连接内置 Streamable HTTP 端点（`http://127.0.0.1:41730/mcp`）。

<a id="agent-墙"></a>

**原生兼容主流本地编程与推理 Agent（BYOA）** · [查看 MCP 接入配置](#mcp-与架构)

<p align="center"><a href="#mcp-与架构"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/agents/local-agents.mobile.png"><img src="docs/assets/readme/agents/local-agents.png" width="100%" alt="支持 Codex CLI, Antigravity, Claude Code, OpenCode, Gemini CLI, Cursor Agent, DeepSeek TUI, WorkBuddy, Hermes 等本地 AI Agent"></picture></a></p>

> `server/agents/discovery.ts` 会自动探测本机已安装的 **Codex CLI**、**Antigravity (`agy`)**、**Claude Code**、**OpenCode**、**Gemini CLI**、**Cursor Agent** 及自定义 CLI；同时任何支持 MCP 协议的本地 Agent（如 **DeepSeek TUI / Harness**、**WorkBuddy**、**Hermes**、**Kimi CLI**、**Windsurf**、**Cline** 等）均可通过 Stdio 或 Streamable HTTP `/mcp` 无缝接入。其中 **Codex CLI** 与 **Antigravity (`agy`)** 均已完成本地项目真机端到端实测。

---

<a id="实战案例与模板"></a>

## 🎬 真实端到端案例与内置爆款模板

[`examples/`](examples/) 中的两个完整工程均通过**真实多模态模型**生成素材，并由本地 **FFmpeg** 合成带 `h264 + aac + mov_text`（`.srt`）的成品 MP4，每一笔推理花费均可在各自 `cost-report.json` 中逐项核验。

<table width="100%">
<tr>
<td width="50%" valign="top">
<table width="100%"><tr>
<td width="50%"><img src="examples/short-drama-neon-rain/thumb-1.png" width="100%" alt="霓虹雨夜分镜一"></td>
<td width="50%"><img src="examples/short-drama-neon-rain/thumb-2.png" width="100%" alt="霓虹雨夜分镜二"></td>
</tr></table>
<strong>案例一：《霓虹雨夜 / Neon Rain》</strong> · <code>9:16 竖屏短剧</code><br>
8 节点 DAG：<code>DeepSeek V4.1</code> 剧本 → <code>Nano Banana 3</code> × 2 关键帧 → <code>MiniMax H3 Dev</code>（<code>$0.015/s</code>）+ <code>HappyWan</code>（<code>$0.045/s</code>）视频 → <code>Gemini 2.5 Flash TTS</code> → <code>FFmpeg</code>。<br>
<strong>成片规格：</strong><code>720×1280</code>，<code>10.23s</code>，<code>h264 + aac + mov_text</code>（<code>final.srt</code>），4 个锁定实体。<br>
<strong>实测成本：</strong>全片总计 <strong><code>$0.3383</code></strong>（视频 <code>$0.30</code> 对比 Seedance 2.5 <code>$1.25</code> <strong>省 76% / 仅 0.24× 成本</strong>）。<br>
<a href="examples/short-drama-neon-rain/cost-report.json">查看 cost-report.json</a> · <a href="examples/short-drama-neon-rain/final.mp4">final.mp4</a>
</td>
<td width="50%" valign="top">
<table width="100%"><tr>
<td width="50%"><img src="examples/comic-drama-cyber-changan/thumb-1.png" width="100%" alt="赛博长安分镜一"></td>
<td width="50%"><img src="examples/comic-drama-cyber-changan/thumb-2.png" width="100%" alt="赛博长安分镜二"></td>
</tr></table>
<strong>案例二：《赛博长安 / Cyber Chang'an》</strong> · <code>16:9 国风漫剧（Codex CLI 编排）</code><br>
由本地 <strong>Codex CLI</strong> 全程自主编写剧本并搭图：<code>GPT Image 2.5 Flare</code>（<code>$0.003</code>）+ <code>Nano Banana 3</code>（<code>$0.017</code>）→ <code>MiniMax H3</code>（<code>$0.038/s</code>）+ <code>MAGI-2</code>（<code>$0.08/s</code>）→ <code>Gemini TTS</code> → <code>FFmpeg</code>。<br>
<strong>成片规格：</strong><code>1280×720</code>，<code>10.39s</code>，<code>h264 + aac + mov_text</code>（<code>final.srt</code>），7 个锁定实体。<br>
<strong>实测成本：</strong>全片总计 <strong><code>$0.6140</code></strong>（视频 <code>$0.59</code> 对比 Seedance 2.5 <code>$1.25</code> <strong>省 52.8% / 0.47× 成本</strong>）。<br>
<a href="examples/comic-drama-cyber-changan/cost-report.json">查看 cost-report.json</a> · <a href="examples/comic-drama-cyber-changan/final.mp4">final.mp4</a>
</td>
</tr>
</table>

### 内置一键复刻模板（持续扩充至 100+ 爆款短漫剧工作流）

创作者可在 **创作精选** 中一键复用以下 4 套完整多节点工作流，也可随时将任意自定义画布 **存为模板**：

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

<a id="为什么选择-opentv"></a>

## ✨ 为什么选择 OpenTV — 对比 LibTV、Higgsfield 与闭源云平台

大多数 AI 视频工具把创作者锁在封闭对话框和高溢价积分体系里。OpenTV 把无限画布的直观创作体验与本地编程 Agent 的极致可控性合二为一：

| 对比维度 | LibTV / Higgsfield / OpenArt | OpenTV（`opendesign.tv`） |
| --- | --- | --- |
| **Agent 架构** | 仅限平台内置封闭助手 | **BYOA**：自由接入 **GPT 6.3 Astra**、**Codex CLI**、**Claude Code**、**Antigravity**、**DeepSeek** 等本地 Agent，原生开放 **22 个 MCP 工具** |
| **多模态 Provider 与成本** | 强绑定平台积分套餐与高溢价抽成 | **BYOK**（AtlasCloud `631+` 模型、Fal、WaveSpeed、OpenAI 兼容）+ **OpenDesign Go** 多模态套餐，按真实底价出片（低至 `$0.015/s`） |
| **画布控制粒度** | 单一提示词抽卡或黑盒流水线 | **单节点精调 + Agent 自动搭画布**：可检视 `@xyflow/react` DAG、50 步撤销重做、A/B 分支与 `v1/v2` 多版本历史 |
| **高级语言模型节点** | 仅支持简单文本提示词 | 内置 **`script` / `director` 高级 LLM 节点**处理剧本、实体与配音，并持续扩展 **视频读帧与字幕识别** 节点 |
| **角色与画风一致性** | 每个分镜手动重复复制外貌描述 | 自动 **实体提取**（`StoryEntity[]`）+ **一致性锁** + `Nano Banana 3 Edit` / `Ref2V` |
| **工程主权与成片交付** | 时间轴和素材锁在云端，需导出再剪辑 | **100% 本地文件夹**（`project.json`、`canvases/`、`assets/`）+ `.opentv.zip` + 内置 **FFmpeg** 多轨混音与 `.srt` 封装 |
| **开源与扩展生态** | 闭源商业 SaaS | **Apache-2.0 完全开源**，支持自定义 Skill、MCP、Electron 桌面端及后续 3D/插件/本地 MiniMax H3 扩展 |

---

<a id="模型竞技场与成本"></a>

## 📊 OpenTV Video Arena & 模型竞技场（1/10 成本核算）

### AI 视频单秒成本对比：闭源平台 vs. OpenTV

主流闭源视频平台按档位与订阅折算，常见单秒价格在 **`$0.12–$0.50/s`**。借助 OpenTV 的 **BYOK 直连** 与 **OpenDesign Go 多模态套餐**，你可以按镜头重要性自由混搭模型，把单秒成本打到行业底价：

| 平台 / 方案 | 代表模型档位 | 参考单秒价格 | 说明 |
| --- | --- | --- | --- |
| **Artlist / Runway**（参考） | 旗舰云端视频 | `~$0.37 – $0.50/s` | 公开订阅参考价 |
| **OpenArt / Higgsfield**（参考） | Seedance 2.5 / HappyWan 1080p | `~$0.12 – $0.265/s` | 含云端平台积分溢价 |
| **纯旗舰直连基准** | `bytedance/seedance-2.5`（I2V） | `$0.125/s` | 旗舰 API 参考基准线 |
| **OpenTV · 标准混搭** | `sand-ai/magi-2` / `alibaba/happywan` | **`$0.045 – $0.080/s`** | 细腻演技、复杂运镜与镜头续写 |
| **OpenTV · 1/10 价混搭** | `minimax/h3-developer` / `h3-max-turbo` | **`$0.015 – $0.024/s`** | 高速试片与批量短剧/漫剧生产（**便宜 5×–8.3×**） |
| **OpenTV · 本地 H3（路线图）** | 本地一键部署 MiniMax H3 | **`$0 / s`（本地算力）** | 本地硬件无限制免费生视频 |

### 60 秒短剧单集预算对比（12 个 5 秒镜头）

| 制作方案 | 关键帧（12 张） | 视频片段（共 60 秒） | 剧本 + 配音 + 剪辑 | 60 秒成片预估总成本 |
| --- | --- | --- | --- | --- |
| **传统纯旗舰云端方案** | `$0.40 – $1.20` | `$7.50 – $45.00+`（`$0.125–$0.75/s`） | 手动剪辑 / 额外积分 | **`$15.00 – $50.00+`** |
| **OpenTV 高性价比组合**（`Nano Banana 3` + `H3 Dev` / `HappyWan`） | **`$0.20`** | **`$0.90 – $2.70`**（`$0.015–$0.045/s`） | **`~$0.06`**（`DeepSeek V4.1` + `Gemini TTS` + 本地 `FFmpeg`） | **`~$1.50 – $3.50`** |

<details>
<summary><strong>查看 OpenTV 模型竞技场 52 款精选模型与别名（实时同步 AtlasCloud 631+ 目录）</strong></summary>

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

</details>

---

<a id="能力与路线图"></a>

## 🗺️ 核心能力与演进路线图

| 模块 | 当前已支持（Available Today） | 演进路线图（Roadmap） |
| --- | --- | --- |
| **无限画布与故事板** | 7 类节点、50 步撤销重做、A/B 分支对比、`v1/v2` 版本历史、角色与画风一致性锁、多轨时间轴、FFmpeg `mov_text` SRT 字幕合成 | **高级多模态 LLM / VLM 节点**：深度结合 **GPT 6.3 Astra** 视频读帧、字幕自动识别与补全、3D 空间一致性校验，直接对音视频与文档文件做定向优化 |
| **爆款短漫剧模板与 Video Arena** | 4 套内置多节点模板（都市悬疑短剧、国风赛博漫剧、数字人口型同步、H3 vs HappyWan 对比）+ 任意画布存为模板 | **100+ 爆款短剧与漫剧工作流模板** + **Video Arena** 多模型同镜盲测与性价比榜单，覆盖悬疑、女频/男频爽剧、古风武侠、剧情 TVC、批量 UGC 带货，一键复刻 |
| **技能市场与 Agent 编排** | 22 个原子 MCP 工具 + 3 套内置创作 Skill（导演、短剧、漫剧）+ BYOA 本地 CLI Agent 自动发现 | **开放式技能市场（Skill Marketplace）**：汇聚影视分镜自动调度、选角 Casting、微表情情绪精控、电影美学等社区 Skill，结合 Agent 操作画布做深度定制 |
| **3D 建模与 Computer Use** | 2D 关键帧、`Ref2V`、首尾帧、口型同步、超分与镜头续写全链路 | **Computer Use + 3D 建模引擎联动**：通过 Agent 驱动 **Blender** 与超轻量级纯 **Rust** 无头 3D 建模引擎（如 **Sculta**），快速搭建 3D 场景与道具参考，再结合 **HappyWan** 与 **MAGI-2** 渲染，把短漫剧创作成本再降 10× |
| **本地模型部署与双模网关** | **OpenDesign Go** 多模态套餐 + **100% 免登录 BYOK**（AtlasCloud `631+`、Fal、WaveSpeed 及任意 OpenAI 兼容/本地接口） | **桌面端一键部署本地 MiniMax H3**：在本地硬件实现无限制免费调用视频模型 |
| **插件与外部文档协同** | 本地文件夹挂载、`fs.watch` 实时画布同步、`.opentv.zip` 打包迁移 | **插件扩展体系**：支持直接读取**飞书文档**、Notion 等外部协同剧本与设定集 |

---

<a id="实测界面展示"></a>

## 🎨 界面展示

全部界面均支持深色影院与浅色工作区双主题，完整适配桌面端与不同尺寸视口：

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
   - 集成 `@powerformer/vela-cli`（`vela whoami` / `vela login`），将 OpenTV（`opendesign.tv`）直接连接至 **OpenDesign Go** 多模态套餐，一站式畅用 `GPT 6.3 Astra`、`HappyWan`、`MAGI-2`、`MiniMax H3`、`Nano Banana 3` 等模型，免去多平台充值与密钥管理烦恼。
2. **模式 B — 100% 免登录 BYOK（`server/providers/{atlascloud,compatible,fal,wavespeed}.ts`）**：
   - **AtlasCloud**：每 15 分钟缓存 `631+` 实时模型目录，统一携带 `User-Agent: OpenTV/1.0`，支持文本、图像、视频、口型同步、超分、续写、TTS、音效与音乐异步轮询及 `AbortSignal` 任务取消。
   - **OpenAI 兼容 / Fal / WaveSpeed**：可在 `~/.opentv/config.json` 或 **设置 → 模型管理** 中随时添加任意云端或本地推理端点。

---

<a id="mcp-与架构"></a>

## 🛠️ 22 工具 MCP、本地优先存储与技术架构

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

### 内置创作技能包（`skills/`）

- [`skills/opentv-director/SKILL.md`](skills/opentv-director/SKILL.md) — 用自然语言通过 22 个 MCP 工具编排无限画布。
- [`skills/opentv-short-drama/SKILL.md`](skills/opentv-short-drama/SKILL.md) — 9:16 竖屏短剧标准化生产指南（含实体提取、一致性锁、口型同步与 SRT 字幕）。
- [`skills/opentv-comic-drama/SKILL.md`](skills/opentv-comic-drama/SKILL.md) — 漫剧分格、角色一致性、多音色配音与动态合成指南。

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

**通用 Stdio MCP 配置（无需预先启动 Web 服务，兼容任意 MCP 客户端）**：
```json
{
  "mcpServers": {
    "opentv": {
      "command": "node",
      "args": ["--experimental-strip-types", "/path/to/opentv/mcp/index.ts"]
    }
  }
}
```

可通过 `GET /api/mcp/config` 或前端 **插件扩展** 界面获取 **Cursor** 与 **OpenCode** 接入片段。

</details>

<details>
<summary><strong>技术栈、源码索引与全量自动化验证</strong></summary>

| 层级 | 技术栈 | 核心入口 |
| --- | --- | --- |
| **Studio 前端** | React 19, TypeScript 5.9, Vite 6, `@xyflow/react` v12, Zustand | [`web/src/App.tsx`](web/src/App.tsx) · [`CanvasWorkspace.tsx`](web/src/components/canvas/CanvasWorkspace.tsx) · [`StoryboardView.tsx`](web/src/components/storyboard/StoryboardView.tsx) |
| **服务端与工作流引擎** | Node.js 22.18+, Hono 5, SSE EventBus, FFmpeg/FFprobe | [`server/index.ts`](server/index.ts) · [`server/workflows/executor.ts`](server/workflows/executor.ts) · [`server/media/ffmpeg.ts`](server/media/ffmpeg.ts) |
| **多模态模型网关** | OpenDesign (`vela`) + AtlasCloud (`631+`) + Fal + WaveSpeed + OpenAI 兼容 | [`server/providers/`](server/providers/) · [`shared/model-presets.ts`](shared/model-presets.ts) |
| **MCP 与本地 Agent** | `@modelcontextprotocol/sdk`（Stdio + Streamable HTTP `/mcp`）+ CLI 自动发现 | [`mcp/index.ts`](mcp/index.ts) · [`server/mcp/tools.ts`](server/mcp/tools.ts) · [`server/agents/discovery.ts`](server/agents/discovery.ts) |
| **桌面客户端** | Electron + 本地 Sidecar + 原生文件夹选择器 | [`desktop/src/main.ts`](desktop/src/main.ts) · [`desktop/electron-builder.yml`](desktop/electron-builder.yml) |

完整产品规格与自动化验证体系见 [`docs/PRODUCT_SPEC.md`](docs/PRODUCT_SPEC.md)、[`docs/REFERENCES.md`](docs/REFERENCES.md) 与 [`docs/TEST_CASES.md`](docs/TEST_CASES.md)：

```sh
# 全量 TypeScript 类型检查（服务端、共享契约、MCP、测试、前端、Electron 桌面端）
npm run typecheck
npx tsc -p desktop/tsconfig.json --noEmit

# 前端生产构建
npm run build

# 自动化测试套件（unit, provider-live, mcp-agent, e2e-dramas, reference-scenarios）
npm test
npm run test:scenarios

# 真实 Chrome 浏览器端到端 UI 校验（1440×900 / 900×720 / 540×780 深浅主题）
npm run test:e2e

# 一键发布级全量门禁（类型检查 + 桌面端 + 构建 + 全量测试 + Chrome E2E + 隐私路径与密钥扫描）
npm run verify:release
```

</details>

---

<a id="社区共建"></a>

## 🤝 社区共建

OpenTV 基于 **Apache-2.0** 协议完全开源，欢迎社区创作者与开发者一起参与建设：

| 贡献方向 | 建议内容 |
| --- | --- |
| **爆款短剧与漫剧模板** | 可一键复用的多节点画布 JSON、剧本结构与角色设定（`server/projects/templates.ts`） |
| **导演与风格 Skill** | `skills/` 下的垂类创作指南（选角、微表情精控、电影美学、UGC 带货、分镜调度等） |
| **模型与本地推理适配** | 新增 BYOK 模型 Provider 或本地推理接入（如本地 MiniMax H3、ComfyUI、3D 引擎） |
| **文档与生态插件** | 飞书文档、Notion 剧本读取插件，以及 Blender / Rust Sculta 3D 工作流连接器 |

[提交 Issue](https://github.com/nexu-io/opentv/issues) · [加入 Discord](https://discord.com/invite/M7NnHS9gNa) · [关注 @OpenDesignHQ](https://x.com/OpenDesignHQ) · [关注 @OpenDesignDevs](https://x.com/OpenDesignDevs)

### OpenDesign 开源创作家族

- **[OpenDesign](https://github.com/nexu-io/open-design)** — 首个协同式 AI 设计 Agent 工作空间。
- **[OpenMotion](https://github.com/nexu-io/openmotion)** — 开源版 Claude Motion & CapCut 动效视频工作站。
- **[OpenGame](https://github.com/nexu-io/opengame)** — 超级游戏 Agent，一站式打造 3D 游戏、爆款小游戏与可玩广告。
- **[OpenTV](https://github.com/nexu-io/opentv)** — 开源版 LibTV & Higgsfield，AI 短剧、漫剧与视频无限画布工作站。

---

## 🙏 致谢

OpenTV 吸收并致敬了开源 AI 创作社区的多项优秀实践（完整架构对照见 [`docs/REFERENCES.md`](docs/REFERENCES.md)）：

- **[OpenDesign](https://github.com/nexu-io/open-design)** 与 **[OpenGame](https://github.com/nexu-io/opengame)** — OpenDesign（`vela`）+ BYOK 双模网关、Electron Sidecar 架构、Stdio/HTTP MCP 与 BYOA 本地 Agent 编排范式。
- **LibTV** — 深色影院级无限画布交互、双层浏览器导航栏、六栏素材广场、悬浮参数控制坞与故事板体验启发。
- **BeefTV**、**Nomi**、**Toonflow-app**、**WaooWaoo**、**Video-Canvas**、**Open-AI-Canvas** 与 **Infinite-Canvas** — 在短剧自动化、角色一致性、漫剧分镜、多版本故事板与空间节点工作流上的先行探索。

## 贡献者

感谢所有参与代码、短剧模板、创作 Skill、问题反馈与社区建设的贡献者。

<a href="https://github.com/nexu-io/opentv/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=nexu-io/opentv&amp;max=500&amp;columns=20&amp;anon=1" alt="OpenTV contributors" />
</a>

## Star History

<a href="https://www.star-history.com/#nexu-io/opentv&amp;Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=nexu-io%2Fopentv&amp;type=Date&amp;theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=nexu-io%2Fopentv&amp;type=Date" />
    <img alt="OpenTV Star History" src="https://api.star-history.com/svg?repos=nexu-io%2Fopentv&amp;type=Date" />
  </picture>
</a>

## 开源协议

[Apache-2.0](LICENSE)
