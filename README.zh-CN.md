<p align="center"><img src="docs/assets/readme/opentv-logo.svg" width="360" alt="OpenTV"></p>

<p align="center"><strong>Higgsfield &amp; LibTV 开源替代 —— 成本直降 10 倍，打造百万播放爆款与 10 万美金 AI 短剧 / 漫剧</strong></p>

<p align="center">
  <img src="docs/assets/readme/opentv-hero.webp" width="100%" alt="OpenTV —— Higgsfield & LibTV 开源替代与 AI 影视工作站。用 BYOA 本地 Agent 与 1/10 成本多模态模型，在无限画布上一站式创作 9:16 短剧、漫剧与商业大片。">
</p>

<p align="center">
  <a href="package.json"><img src="docs/assets/readme/badges/node.svg" alt="Node.js 22.18+"></a>
  <a href="LICENSE"><img src="docs/assets/readme/badges/license.zh-CN.svg" alt="Apache 2.0 许可证"></a>
  <a href="https://github.com/nexu-io/open-design"><img src="docs/assets/readme/badges/built-by-opendesign.zh-CN.svg" alt="OpenDesign 出品"></a>
</p>

<p align="center">
  <a href="https://go.open-design.ai/?utm_source=github&amp;utm_medium=referral&amp;utm_campaign=opentv&amp;utm_content=readme_zh"><img src="docs/assets/readme/badges/opendesign-go.svg" alt="OpenDesign Go 模型订阅" /></a>
  <a href="https://discord.com/invite/M7NnHS9gNa"><img src="docs/assets/readme/badges/discord.svg" alt="加入 OpenTV Discord 社区" /></a>
  <a href="https://x.com/OpenDesignHQ"><img src="docs/assets/readme/badges/x-opendesignhq.svg" alt="OpenDesign 官方 X 账号 @OpenDesignHQ" /></a>
  <a href="https://x.com/OpenDesignDevs"><img src="docs/assets/readme/badges/x-opendesigndevs.svg" alt="OpenDesign 开发者 X 账号 @OpenDesignDevs" /></a>
  <a href="https://www.youtube.com/channel/UChtshixMhvtgBWzoD9R_Qfg"><img src="docs/assets/readme/badges/youtube.svg" alt="OpenDesign 的 YouTube 频道" /></a>
</p>

<p align="center"><a href="#快速开始">快速开始</a> · <a href="#agent-墙">支持的 Agent</a> · <a href="#实战案例与模板">案例与模板</a> · <a href="#为什么选择-opentv">为什么选 OpenTV</a> · <a href="#成本与模型">成本与模型</a> · <a href="#路线图">路线图</a> · <a href="#安装与-mcp">安装与 MCP</a> · <a href="#社区共建">社区共建</a></p>

<div align="center">

[English](README.md) · **简体中文**

</div>

# 认识 OpenTV

> **制作成本降低 10 倍 —— 专为打造百万播放爆款与 10 万美金 AI Film、短剧与漫剧而生的本地优先工作站。**
> 从一句话创意或小说原文直出可发行成片：剧本拆镜 → 角色/画风与音色锁定 → 无限画布多镜编排 → 1/10 成本渲染 → 口型同步与多轨 FFmpeg 字幕成片。

| **1/10 成本**（`$0.015/s`） | **实测省 52.8%–76%** | **单集 `$1.50–$3.50`** | **631+ 实时模型** | **22 个原子 MCP 工具** | **100% 本地资产主权** |
| :---: | :---: | :---: | :---: | :---: | :---: |
| MiniMax H3 Dev 对比 `$0.125/s` 旗舰价 | 两部真机生成短剧/漫剧实测账单 | 60 秒竖屏短剧对比传统云端 `$15–$50+` | AtlasCloud + OpenDesign + BYOK（52 款精选） | 原生接入 Codex / Antigravity / Claude Code | 本地文件夹即工程 + `.opentv.zip` + FFmpeg SRT |

**OpenTV**（`opendesign.tv`）是**开源、本地优先的 Higgsfield & LibTV 替代方案**——把 **GPT 6.3 Astra**、**Codex**、**Claude Code**、**DeepSeek** 或任意本地编程 Agent 变成一套完整的工业级 AI Film、短剧与漫剧生产工作站。

- 🚀 **BYOA —— 用你自己的 Agent 执导整部作品。** 通过 **22 个原子 MCP 工具** 接入本地编程/推理 Agent，自动提取角色、搭出可复现的无限画布 DAG、用高级 LLM 节点处理剧本与素材，也随时支持单节点手动精调。
- 💸 **BYOK + 1/10 成本多模态模型库。** 直连 631+ 原价多模态模型，自由混搭 **MiniMax H3 Dev**（`$0.015/s`）、**HappyWan**（`$0.045/s`）、**MAGI-2**（`$0.080/s`）与 **Nano Banana 3**（`$0.017/张`），60 秒短剧成本低至 **`~$1.50–$3.50`**。
- 🎬 **无限画布 ↔ 故事板 + FFmpeg 成片交付。** 7 类专业节点、50 步撤销重做、A/B 同镜对比与 `v1/v2` 多版本历史；一键切换 **故事板模式**，支持 **角色与画风一致性锁**、多轨时间轴与内嵌 **SRT** 字幕导出。
- 💻 **本地桌面端、双模网关与完整资产主权。** 项目全部落盘为本地目录，支持 `.opentv.zip` 迁移与 Electron 桌面端；可 **100% 免登录 BYOK** 运行，也可一键连接 **[OpenDesign Go](https://go.open-design.ai/?utm_source=github&utm_medium=referral&utm_campaign=opentv&utm_content=readme_zh)** 多模态套餐。

### 一套工作站，跑通两条工业级管线

```text
[1. 创意 / 小说] ──▶ [2. 实体锁定] ──▶ [3. 无限画布 DAG] ──▶ [4. 1/10 成本渲染] ──▶ [5. 故事板 + FFmpeg 成片]
   剧本与分镜           提取角色与         文本/脚本 → 导演台       Nano Banana 3 / H3       一致性锁 · 多轨时间轴
   节拍输入             差异化音色         → 图片 → 视频 → 音频     HappyWan · 口型同步      内嵌 mov_text SRT 字幕
```

1. **AI Film 工业级全流程（7 节点全闭环）：** `Text / Novel` → `Script` → `Director`（自动拆镜 + 实体提取）→ `Image`（`Nano Banana 3` / `GPT Image 2.5`，`$0.003–$0.017/张`）→ `Video`（`MiniMax H3` `$0.015/s`、`HappyWan` `$0.045/s`、`MAGI-2` `$0.08/s`，支持首尾帧、`Ref2V`、续写与高清放大）→ `Audio & Lip-Sync`（多音色 TTS + BGM/SFX + `VEED Lip-Sync` `$0.013`）→ `Editor`（本地 FFmpeg 分辨率归一 + 软字幕 `mov_text` SRT 成片）。
2. **漫剧 / 短剧批量流水线：** 跨镜头锁定 `StoryEntity[]` 角色三视图、画风与配音音色，避免每镜抽卡换脸；内置单节点 `v1 / v2` 多版本历史回溯与同镜双模型 A/B 对比；配合 4 套内置一键复用模板与自定义模板实现稳定量产。

<a id="快速开始"></a>

## ⚡ 快速开始

环境要求：**Node.js `>= 22.18.0`** 与 **FFmpeg / FFprobe**（macOS 执行 `brew install ffmpeg`）。

### 1. 启动桌面客户端（macOS / Windows / Linux）

OpenTV 内置原生 **Electron 桌面端**（`desktop/`），自动托管本地引擎、支持原生文件夹选择与本地 CLI Agent 自动探测（预编译安装包将发布在 **[GitHub Releases](https://github.com/nexu-io/opentv/releases)**）：

```sh
git clone https://github.com/nexu-io/opentv.git
cd opentv && npm install && npm run build
cd desktop && npm install && npm run dev
```

### 2. 本地源码启动 OpenTV Studio（浏览器模式）

```sh
git clone https://github.com/nexu-io/opentv.git
cd opentv && npm install
cp .env.example .env.local   # 填入 ATLASCLOUD_API_KEY（或在设置里一键登录 OpenDesign Go）
npm run build && npm start   # 打开 http://127.0.0.1:41730（热更新开发用 npm run dev）
```

> **双模接入：** 支持 **100% 免登录 BYOK**（AtlasCloud `631+` 实时模型、Fal、WaveSpeed 或任意 OpenAI 兼容服务），也可在 **设置 → 模型管理** 通过 `@powerformer/vela-cli` 一键登录 **[OpenDesign Go](https://go.open-design.ai/?utm_source=github&utm_medium=referral&utm_campaign=opentv&utm_content=readme_zh)**。

### 3. 接入本地编程与推理 Agent（BYOA + MCP）

查看 [`install.md`](install.md)，或一行命令写入宿主机配置（生成固定受管入口 `~/.opentv/run-mcp.mjs`、复制内置 Skill 并完成真实协议握手自检）：

```sh
npm run setup -- --host codex   # 可选：claude | agy | cursor | opencode | <agent>
npm run mcp:check
```

也可以在 Studio 或桌面端启动后直接连接固定 Streamable HTTP 端点（`http://127.0.0.1:41730/mcp`）。

<a id="agent-墙"></a>

**兼容主流本地编程与推理 Agent（BYOA）** · [查看 MCP 配置](#安装与-mcp)

<p align="center"><a href="#安装与-mcp"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/agents/local-agents.mobile.png"><img src="docs/assets/readme/agents/local-agents.png" width="100%" alt="支持 Codex CLI, Claude Code, DeepSeek, Antigravity, Cursor Agent, Gemini CLI, OpenCode, WorkBuddy, Hermes 等本地 AI Agent"></picture></a></p>

> 自动探测 **Codex CLI**、**Antigravity (`agy`)**、**Claude Code**、**OpenCode**、**Gemini CLI**、**Cursor Agent** 与自定义 CLI（`server/agents/discovery.ts`），并支持所有兼容 Stdio / `/mcp` 的本地 Agent。

<a id="实战案例与模板"></a>

## 🎬 实战案例与爆款模板

### 真实端到端成片案例（`examples/`）

均调用真实多模态模型生成并由本地 **FFmpeg** 合成（`h264` + `aac` + `mov_text` SRT），附带逐笔可核验的 `cost-report.json`：

<table width="100%">
<tr>
<td width="50%" valign="top">
<table width="100%"><tr>
<td width="50%"><img src="examples/short-drama-neon-rain/thumb-1.png" width="100%" alt="霓虹雨夜分镜一"></td>
<td width="50%"><img src="examples/short-drama-neon-rain/thumb-2.png" width="100%" alt="霓虹雨夜分镜二"></td>
</tr></table>
<strong>《霓虹雨夜 / Neon Rain》</strong> · <code>9:16 竖屏短剧 · 总成本 $0.3383</code><br>
<code>DeepSeek V4.1</code> → <code>Nano Banana 3</code> → <code>MiniMax H3 Dev</code> + <code>HappyWan</code> → <code>Gemini TTS</code> → <code>FFmpeg</code>，相比 Seedance 2.5 <strong>直省 76%</strong>。<br>
<a href="examples/short-drama-neon-rain/final.mp4">观看 final.mp4</a> · <a href="examples/short-drama-neon-rain/cost-report.json">查看成本账单 →</a>
</td>
<td width="50%" valign="top">
<table width="100%"><tr>
<td width="50%"><img src="examples/comic-drama-cyber-changan/thumb-1.png" width="100%" alt="赛博长安分镜一"></td>
<td width="50%"><img src="examples/comic-drama-cyber-changan/thumb-2.png" width="100%" alt="赛博长安分镜二"></td>
</tr></table>
<strong>《赛博长安 / Cyber Chang'an》</strong> · <code>16:9 国风漫剧 · 总成本 $0.6140</code><br>
由本地 <strong>Codex CLI</strong> 全程自主编排：<code>GPT Image 2.5</code> + <code>Nano Banana 3</code> → <code>MiniMax H3</code> + <code>MAGI-2</code> → <code>Gemini TTS</code> → <code>FFmpeg</code>，<strong>省 52.8%</strong>。<br>
<a href="examples/comic-drama-cyber-changan/final.mp4">观看 final.mp4</a> · <a href="examples/comic-drama-cyber-changan/cost-report.json">查看成本账单 →</a>
</td>
</tr>
</table>

### 工作区核心界面预览

<table width="100%">
<tr>
<td width="50%" valign="top">
<img src="docs/assets/canvas-workspace.png" width="100%" alt="OpenTV 无限画布工作区"><br>
<strong>无限画布</strong> · <code>7 类节点 · A/B 分支 · v1/v2 多版本</code><br>
搭出可复用的 DAG 生产管线，同镜分叉对比不同模型，实时显示每节点花费。
</td>
<td width="50%" valign="top">
<img src="docs/assets/storyboard-mode.png" width="100%" alt="OpenTV 故事板模式"><br>
<strong>故事板与一致性锁</strong> · <code>多轨时间轴 · SRT 字幕封装</code><br>
锁定全片角色与画风一致性，行内编辑分镜与台词，一键 FFmpeg 导出成片。
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/assets/agent-mentions.png" width="100%" alt="OpenTV 创作 Agent 侧边栏"><br>
<strong>BYOA 创作 Agent</strong> · <code>@模型 · @节点 · @资产</code><br>
用自然语言操控画布、流式展示工具执行，并支持切换为可拖拽悬浮窗。
</td>
<td width="50%" valign="top">
<img src="docs/assets/usage-analytics.png" width="100%" alt="OpenTV 积分与成本分析"><br>
<strong>积分与成本分析</strong> · <code>对比旗舰基准实时省钱比例</code><br>
按项目、模态与模型透明核算每一笔推理支出。
</td>
</tr>
</table>

<details>
<summary><strong>查看更多 6 张界面截图（首页控制台、悬浮参数坞、悬浮 Agent 窗、模型管理、本地 Agent 探测、浅色主题）</strong></summary>

<table width="100%">
<tr>
<td width="50%" valign="top"><img src="docs/assets/home-dashboard.png" width="100%" alt="首页控制台"><br><strong>首页控制台</strong> · Agent 入口、1/10 成本提示与项目网格。</td>
<td width="50%" valign="top"><img src="docs/assets/node-param-dock.png" width="100%" alt="悬浮节点参数坞"><br><strong>悬浮参数坞</strong> · 口型同步、续写、Ref2V 与 1/10 价模型切换。</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/assets/agent-floating.png" width="100%" alt="悬浮 Agent 窗口"><br><strong>悬浮 Agent 窗口</strong> · 侧边停靠 / 自由拖拽悬浮 / 收起三态切换。</td>
<td width="50%" valign="top"><img src="docs/assets/settings-models.png" width="100%" alt="双模模型管理"><br><strong>双模模型管理</strong> · OpenDesign Go 登录 + AtlasCloud / Fal / WaveSpeed。</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/assets/settings-agents.png" width="100%" alt="本地 CLI Agent 探测"><br><strong>本地 CLI Agent 自动探测</strong> · 一键发现并接入本机编程与推理 Agent。</td>
<td width="50%" valign="top"><img src="docs/assets/canvas-light.png" width="100%" alt="浅色主题工作区"><br><strong>浅色主题工作区</strong> · 深浅双主题全语义化配色一致。</td>
</tr>
</table>

</details>

### 内置一键复刻模板

在 **创作精选** 中一键启动以下 4 套完整工作流，也可随时将自定义画布 **存为模板**（持续扩充至 **100+ 爆款短漫剧模板**）：

| 模板 | 画幅 | 工作流链路 |
| --- | --- | --- |
| **都市悬疑短剧**（`tpl-short-drama-9x16`） | `9:16` | 梗概 → AI 导演 → `Nano Banana 3` → `MiniMax H3 Dev` + `Gemini TTS` → FFmpeg |
| **国风赛博漫剧**（`tpl-comic-changan-16x9`） | `16:9` | 剧本 → `GPT Image 2.5` + `Nano Banana 3` → `H3 Dev` + `MAGI-2` + `Gemini TTS` → FFmpeg |
| **数字人口播广告**（`tpl-digital-human-lipsync`） | `9:16` | 形象照 → `H3 Dev` 动态底片 + `Gemini TTS` → `veed/lipsync` → FFmpeg |
| **H3 vs HappyWan 同镜盲测**（`tpl-ab-compare-h3-happywan`） | `9:16` | 单关键帧分叉至 `MiniMax H3 Dev ($0.015/s)` 与 `HappyWan ($0.045/s)` |

<a id="为什么选择-opentv"></a>

## ✨ 为什么选择 OpenTV

### 1. Higgsfield & LibTV 开源替代 —— 单节点精调 + Agent 自动搭画布

OpenTV 将**可视化单节点画布精调**与**本地 Agent 自动编排**结合在同一套工作流中：

| 对比维度 | LibTV / Higgsfield / OpenArt | OpenTV（`opendesign.tv`） |
| --- | --- | --- |
| **Agent 架构** | 仅限平台封闭内置助手 | **BYOA** —— GPT 6.3 Astra / Codex / Claude Code / DeepSeek + 22 MCP 工具 |
| **模型与成本** | 强绑定平台积分与高溢价 | **BYOK**（631+ 模型）+ **OpenDesign Go** 原价直连（`$0.015/s` 起） |
| **画布控制** | 黑盒提示词抽卡 | **单节点 + Agent DAG**（`@xyflow/react`），50 步撤销、A/B 分支 |
| **高级 LLM 节点** | 简单文本输入框 | 独立 **`script` / `director` LLM 节点**（*持续拓展 VLM 视频读帧*） |
| **资产主权与交付** | 时间轴与素材锁在云端 | **本地真实目录** + `.opentv.zip` + 内置 **FFmpeg** 与 `.srt` 字幕 |
| **开源与形态** | 闭源 SaaS | **Apache-2.0 完全开源** + Electron 本地桌面客户端 |

**复制下面指令，直接让你的 Agent 执导成片：**

```text
# 1. 一键制作 9:16 竖屏短剧（含角色锁定与内嵌字幕）
调用 opentv_create_project 与 opentv_extract_entities 创建一部 9:16 赛博雨夜侦探短剧。锁定角色与画风一致性，使用 google/nano-banana-3/text-to-image 生成关键帧，使用 minimax/h3-developer/image-to-video 与 alibaba/happywan/image-to-video 渲染 5 秒分镜，用 google/gemini-2.5-flash-tts 配音，最后合成带 SRT 字幕的 final.mp4。
```

```text
# 2. 小说章节转 16:9 国风赛博漫剧
读取 assets/scripts/ 下的故事章节，提取角色与场景并分配 Fenrir、Kore、Puck 音色，使用 openai/gpt-image-2.5-flare/text-to-image 与 google/nano-banana-3/text-to-image 绘制漫剧画格，用 sand-ai/magi-2/image-to-video 生成动态镜头并输出 16:9 成片。
```

```text
# 3. OpenTV Video Arena：同镜 A/B 性价比盲测（H3 vs HappyWan）
使用 tpl-ab-compare-h3-happywan 模板在雨夜霓虹关键帧上同时运行 minimax/h3-developer/image-to-video ($0.015/s) 与 alibaba/happywan/image-to-video ($0.045/s)，并在积分与成本面板对比动态表现与花费。
```

<a id="成本与模型"></a>

### 2. 1/10 成本多模态矩阵与 Video Arena（BYOK + OpenDesign Go）

按镜头需求自由混搭不同档位模型，普通镜头走高性价比模型，关键镜头按需调用旗舰模型：

| 平台 / 组合 | 代表模型 | 参考单秒价格 | 60 秒短剧（12×5s） |
| --- | --- | --- | --- |
| **Artlist / Runway**（公开参考） | 云端旗舰视频 | `~$0.37 – $0.50/s` | `$25 – $50+` |
| **Higgsfield / OpenArt**（公开参考） | Seedance 2.5 / HappyWan 1080p | `~$0.12 – $0.265/s` | `$15 – $25+` |
| **纯旗舰直连基准** | `bytedance/seedance-2.5`（I2V） | `$0.125/s` | `~$8.50` |
| **OpenTV 标准混搭** | `alibaba/happywan` · `sand-ai/magi-2` | **`$0.045 – $0.080/s`** | **`~$3.00 – $5.10`** |
| **OpenTV 1/10 价混搭** | `minimax/h3-developer` · `nano-banana-3` | **`$0.015/s` · `$0.017/张`** | **`~$1.50 – $3.50`** |
| **OpenTV 本地 H3**（路线图） | 桌面端一键部署本地 MiniMax H3 | **`$0 / s`（本地算力）** | **`$0` 推理费** |

<details>
<summary><strong>查看 OpenTV 模型竞技场 52 款精选模型与别名（实时同步 AtlasCloud 631+ 目录）</strong></summary>

完整配置位于 [`shared/model-presets.ts`](shared/model-presets.ts)，内置 `h3`、`h3-dev`、`happywan`、`magi2`、`kling4.5`、`seedance`、`nano-banana-3`、`lipsync`、`upscale-image`、`upscale-video`、`extend`、`ref2v`、`first-last` 等快捷别名：

| 模态 | 模型 ID | 单价 | 档位 | 适用场景 |
| --- | --- | --- | --- | --- |
| **视频** | `minimax/h3-developer/image-to-video` | **`$0.015/s`** | `1/10价` | 高速 I2V / T2V 批量出片（比 Seedance 2.5 便宜 8.3 倍） |
| **视频** | `minimax/h3-max-turbo/image-to-video` | **`$0.024/s`** | `1/5价` | 高速高清晰度图生视频 |
| **视频** | `minimax/h3/image-to-video` · `h3-fast/reference-to-video` | **`$0.038–$0.044/s`** | `高性价比` | 稳定运镜与角色参考生视频（`Ref2V`） |
| **视频** | `alibaba/happywan/image-to-video` · `video-extend` | **`$0.045/s`** | `高性价比` | 细腻演技、`Ref2V`、首尾帧与镜头续写 |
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

### 3. 工业级成片闭环 —— 从剧本到内嵌字幕 MP4

1. **实体自动提取与角色配音** — 从剧本提取持久化 `StoryEntity[]` 角色/场景/道具，并绑定独立 TTS 音色。
2. **角色与画风一致性锁** — 自动把锁定的设定与参考图注入下游 `image` / `video` 节点（支持 `Nano Banana 3 Edit` 与 `Ref2V`）。
3. **A/B 同镜对比、`v1/v2` 多版本与 50 步撤销** — 随时分叉对比模型效果、回切历史版本，支持 `AbortController` 实时取消任务。
4. **故事板模式与多轨时间轴** — 顺序检视分镜、行内修改提示词与台词，直观对齐配音、音效与 BGM。
5. **本地 FFmpeg 合成交付** — 自动统一画幅（`9:16` / `16:9`）、混音并导出带 `mov_text` SRT 软字幕的 `final.mp4`。

<a id="路线图"></a>

## 🚀 核心能力与演进路线图

| 模块 | 当前已支持（Available Today） | 演进路线图（Roadmap） |
| --- | --- | --- |
| **爆款模板与 Video Arena** | 4 套内置工作流 + 任意画布存为模板 + A/B 同镜对比 | **100+ 爆款短剧与漫剧工作流模板** + **Video Arena** 多模型评测榜单，覆盖悬疑、男女频爽剧、武侠、TVC 广告与批量 UGC |
| **高级多模态 LLM / VLM 节点** | `text` / `script` / `director` LLM 节点负责剧本、实体提取与音色分配 | **GPT 6.3 Astra 多模态节点**：支持视频读帧、字幕自动识别补全与 3D 空间一致性校验 |
| **技能市场（Skill Marketplace）** | 22 个原子 MCP 工具 + 3 套内置 Skill（导演、短剧、漫剧） | **开放式技能市场**：汇聚选角 Casting、微表情情绪精控、电影美学、动作调度与一键爆款短剧 Skill |
| **3D 建模与 Computer Use** | 2D 关键帧、`Ref2V`、首尾帧、口型同步、超分与镜头续写 | **Computer Use + 3D 建模引擎**：Agent 驱动 **Blender** 与纯 **Rust** 超轻量无头 3D 引擎（如 **Sculta**）搭建 3D 场景参考，结合 **HappyWan** 与 **MAGI-2** 再降 10× 成本 |
| **本地视频模型部署** | 双模网关（**OpenDesign Go** 多模态套餐 + **100% 免登录 BYOK**） | **桌面端一键部署本地 MiniMax H3**：利用本地算力实现零推理费无限生视频 |
| **外部文档插件** | 本地文件夹挂载、`fs.watch` 实时同步与 `.opentv.zip` 打包迁移 | **插件扩展体系**：直连**飞书文档**、Notion 与团队知识库读取剧本与设定集 |

<a id="安装与-mcp"></a>

## 🛠️ 安装、MCP 工具与技术架构

### 本地优先工程目录

工程默认保存在 `~/OpenTVProjects/<projectId>`（或通过「连接本地文件夹」挂载任意目录），支持原子 JSON 写入与 `fs.watch` 实时画布同步：

```text
<projectRoot>/
├── project.json                  # 项目元数据、StoryEntity[]、画幅、画布索引、累计成本
├── canvases/canvas-1.canvas.json # 节点（含 takeHistory）、连线、consistencyLock、视口
├── assets/{characters,images,videos,audio,scripts}/
└── sessions/<sessionId>.json     # 项目专属多会话 Agent 历史
```

### 连接本地 Agent（MCP）

推荐使用一键安装脚本（`npm run setup -- --host codex|claude|agy|cursor|opencode`，详见 [`install.md`](install.md)），也可在 Studio 运行时直连 Streamable HTTP（`http://127.0.0.1:41730/mcp`）或使用独立 Stdio 模式（`npm run mcp`）：

- **Claude Code（`.mcp.json`）**：`{"mcpServers":{"opentv":{"type":"http","url":"http://127.0.0.1:41730/mcp"}}}`
- **Codex CLI（`~/.codex/config.toml`）**：`[mcp_servers.opentv]` + `url = "http://127.0.0.1:41730/mcp"` + `tool_timeout_sec = 1200`
- **Antigravity（`~/.gemini/config/mcp_config.json`）**：`{"mcpServers":{"opentv":{"url":"http://127.0.0.1:41730/mcp","timeoutSeconds":1200}}}`
- **通用 Stdio 客户端**：`command: "node"`, `args: ["--experimental-strip-types", "/path/to/opentv/mcp/index.ts"]`

> 可通过 `GET /api/mcp/config` 或 Studio 内的 **插件扩展** 一键写入配置并执行真实握手自检。

<details>
<summary><strong>查看全部 22 个原子 MCP 工具与 4 个 MCP 资源</strong></summary>

- **项目、模板与实体（10）**：`opentv_list_projects`, `opentv_create_project`, `opentv_open_project`, `opentv_export_project`, `opentv_list_canvases`, `opentv_create_canvas`, `opentv_get_canvas`, `opentv_extract_entities`, `opentv_list_templates`, `opentv_instantiate_template`
- **画布图编辑（6）**：`opentv_add_node`, `opentv_update_node`, `opentv_delete_node`, `opentv_connect_nodes`, `opentv_disconnect_nodes`, `opentv_batch_build_workflow`
- **执行、任务与合成（6）**：`opentv_run_node`, `opentv_run_workflow`, `opentv_cancel_job`, `opentv_list_models`, `opentv_list_assets`, `opentv_stitch_video`
- **MCP 资源（4）**：`opentv://skills/director`, `opentv://skills/short-drama`, `opentv://skills/comic-drama`, `opentv://project/current/canvas`

</details>

### 内置技能与技术栈

- **创作技能（`skills/`）**：[`opentv-director`](skills/opentv-director/SKILL.md) · [`opentv-short-drama`](skills/opentv-short-drama/SKILL.md) · [`opentv-comic-drama`](skills/opentv-comic-drama/SKILL.md)
- **规格与验收**：[`docs/PRODUCT_SPEC.md`](docs/PRODUCT_SPEC.md) · [`docs/REFERENCES.md`](docs/REFERENCES.md) · [`docs/TEST_CASES.md`](docs/TEST_CASES.md)

| 层级 | 技术栈 | 核心入口 |
| --- | --- | --- |
| **Studio 前端** | React 19, TypeScript 5.9, Vite 6, `@xyflow/react` v12, Zustand | [`web/src/App.tsx`](web/src/App.tsx) · [`CanvasWorkspace.tsx`](web/src/components/canvas/CanvasWorkspace.tsx) · [`StoryboardView.tsx`](web/src/components/storyboard/StoryboardView.tsx) |
| **服务端与 FFmpeg** | Node.js 22.18+, Hono 5, SSE EventBus, FFmpeg/FFprobe | [`server/index.ts`](server/index.ts) · [`server/workflows/executor.ts`](server/workflows/executor.ts) · [`server/media/ffmpeg.ts`](server/media/ffmpeg.ts) |
| **多模态模型网关** | OpenDesign (`vela`) + AtlasCloud (`631+`) + Fal + WaveSpeed | [`server/providers/`](server/providers/) · [`shared/model-presets.ts`](shared/model-presets.ts) |
| **MCP 与本地 Agent** | `@modelcontextprotocol/sdk`（Stdio + `/mcp`）+ CLI 自动探测 | [`mcp/index.ts`](mcp/index.ts) · [`server/mcp/tools.ts`](server/mcp/tools.ts) · [`server/agents/discovery.ts`](server/agents/discovery.ts) |
| **桌面客户端** | Electron + 本地 Sidecar + 原生文件夹选择器 | [`desktop/src/main.ts`](desktop/src/main.ts) · [`desktop/electron-builder.yml`](desktop/electron-builder.yml) |

<details>
<summary><strong>开发测试与发布门禁命令</strong></summary>

```sh
npm run typecheck && npx tsc -p desktop/tsconfig.json --noEmit
npm run build
npm test && npm run test:scenarios
npm run test:e2e
npm run verify:release   # 全量门禁：类型检查 + 构建 + 全量测试 + Chrome E2E + 隐私路径/密钥扫描
```

</details>

<a id="社区共建"></a>

## 🤝 社区共建

欢迎贡献爆款短剧/漫剧模板、导演与风格 Skill、本地模型适配器（MiniMax H3 / ComfyUI / Blender & Rust Sculta）以及飞书/Notion 文档插件：

| 贡献方向 | 建议内容 |
| --- | --- |
| **短剧与漫剧模板** | 可一键复用的多节点画布 JSON 与角色设定（[`server/projects/templates.ts`](server/projects/templates.ts)） |
| **导演与风格 Skill** | [`skills/`](skills/) 下的垂类创作指南（选角、微表情精控、电影美学、UGC 带货） |
| **模型与本地适配** | [`server/providers/`](server/providers/) 下的新 BYOK 厂商或本地推理接入 |
| **插件与 3D 连接器** | 飞书文档、Notion、Blender 或纯 Rust Sculta 3D 建模工作流插件 |

[提交 Issue](https://github.com/nexu-io/opentv/issues) · [加入 Discord](https://discord.com/invite/M7NnHS9gNa) · [关注 @OpenDesignHQ](https://x.com/OpenDesignHQ) · [关注 @OpenDesignDevs](https://x.com/OpenDesignDevs)

**OpenDesign 开源创作家族：** [OpenDesign](https://github.com/nexu-io/open-design) · [OpenMotion](https://github.com/nexu-io/openmotion) · [OpenGame](https://github.com/nexu-io/opengame) · **OpenTV**

## 🙏 致谢

OpenTV 吸收并致敬了开源 AI 创作社区的多项优秀实践（完整架构对照见 [`docs/REFERENCES.md`](docs/REFERENCES.md)）：

- **[OpenDesign](https://github.com/nexu-io/open-design)** 与 **[OpenGame](https://github.com/nexu-io/opengame)** — OpenDesign（`vela`）+ BYOK 双模网关、Electron Sidecar 架构、MCP 规范与 BYOA 本地 Agent 编排范式。
- **LibTV** — 深色影院无限画布、素材广场、悬浮参数控制坞与故事板交互启发。
- **BeefTV**、**Nomi**、**Toonflow-app**、**WaooWaoo**、**Video-Canvas**、**Open-AI-Canvas** 与 **Infinite-Canvas** — 短剧自动化、角色一致性、漫剧分镜与空间节点工作流探索。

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

[Apache-2.0](LICENSE) · [NOTICE](NOTICE)
