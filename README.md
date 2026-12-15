<p align="center"><img src="docs/assets/readme/opentv-logo.svg" width="360" alt="OpenTV"></p>

<p align="center"><strong>Open-Source Alternative to Higgsfield &amp; LibTV — Cut AI Film, Short Drama &amp; Motion Comic Production Cost 10× to Ship 1M-View Viral Hits &amp; $100K Dramas</strong></p>

<p align="center">
  <img src="docs/assets/readme/opentv-hero.webp" width="100%" alt="OpenTV — Open-Source Alternative to Higgsfield & LibTV for AI Film, Short Dramas, and Motion Comics on an infinite canvas with BYOA agents and 1/10-cost multimodal models.">
</p>

<p align="center">
  <a href="package.json"><img src="docs/assets/readme/badges/node.svg" alt="Node.js 22.18+"></a>
  <a href="LICENSE"><img src="docs/assets/readme/badges/license.svg" alt="Apache 2.0 license"></a>
  <a href="https://github.com/nexu-io/open-design"><img src="docs/assets/readme/badges/built-by-opendesign.svg" alt="Built by OpenDesign"></a>
</p>

<p align="center">
  <a href="https://go.open-design.ai/?utm_source=github&amp;utm_medium=referral&amp;utm_campaign=opentv&amp;utm_content=readme_en"><img src="docs/assets/readme/badges/opendesign-go.svg" alt="OpenDesign Go model subscriptions" /></a>
  <a href="https://discord.com/invite/M7NnHS9gNa"><img src="docs/assets/readme/badges/discord.svg" alt="Join the OpenTV Discord" /></a>
  <a href="https://x.com/OpenDesignHQ"><img src="docs/assets/readme/badges/x-opendesignhq.svg" alt="OpenDesign on X (@OpenDesignHQ)" /></a>
  <a href="https://x.com/OpenDesignDevs"><img src="docs/assets/readme/badges/x-opendesigndevs.svg" alt="OpenDesign Developers on X (@OpenDesignDevs)" /></a>
  <a href="https://www.youtube.com/channel/UChtshixMhvtgBWzoD9R_Qfg"><img src="docs/assets/readme/badges/youtube.svg" alt="OpenDesign on YouTube" /></a>
</p>

<p align="center"><a href="#quick-start">Quick Start</a> · <a href="#agent-wall">Agents</a> · <a href="#showcase">Showcase &amp; Templates</a> · <a href="#features">Why OpenTV</a> · <a href="#cost-models">Cost &amp; Models</a> · <a href="#roadmap">Roadmap</a> · <a href="#technical-guide">Setup &amp; MCP</a> · <a href="#community">Community</a></p>

<div align="center">

**English** · [简体中文](README.zh-CN.md)

</div>

# Introducing OpenTV

> **10× lower production cost — built to ship 1M-view viral hits and $100K AI films, short dramas & motion comics.**
> From a raw novel or one-line brief to a broadcast-ready MP4: script breakdown → character & voice lock → multi-shot infinite canvas → 1/10-cost rendering → lip-sync & multi-track FFmpeg master.

| **1/10 Cost** (`$0.015/s`) | **52.8% – 76%** Saved | **$1.50 – $3.50 / Ep** | **631+** Live Models | **22** Atomic MCP Tools | **100%** Local-First |
| :---: | :---: | :---: | :---: | :---: | :---: |
| MiniMax H3 Dev vs `$0.125/s` Seedance 2.5 | Verified across live short drama & comic runs | 60s vertical drama vs `$15–$50+` cloud stacks | AtlasCloud + OpenDesign + BYOK (`52` curated) | Stdio + `/mcp` for Codex, Antigravity & Claude Code | Plain local folder + `.opentv.zip` + FFmpeg SRT |

**OpenTV** (`opendesign.tv`) is the **open-source, local-first alternative to Higgsfield & LibTV** — turning **GPT 6.3 Astra**, **Codex**, **Claude Code**, **DeepSeek**, or any local coding agent into a full industrial AI Film, short drama (短剧), and motion comic (漫剧) studio.

- 🚀 **BYOA — Direct Entire Films with Your Own Agent.** Connect coding and reasoning agents over **22 MCP tools** to extract characters, wire repeatable infinite-canvas DAGs, run LLM nodes on scripts and media, or fine-tune any single node by hand.
- 💸 **BYOK + 1/10-Cost Multimodal Models.** Connect directly to 631+ models at raw provider pricing. Mix **MiniMax H3 Dev** (`$0.015/s`), **HappyWan** (`$0.045/s`), **MAGI-2** (`$0.080/s`), and **Nano Banana 3** (`$0.017/img`) — bringing a 60s drama down to **`~$1.50–$3.50`**.
- 🎬 **Infinite Canvas ↔ Storyboard + FFmpeg Master.** Author 7 node types with 50-step Undo/Redo, A/B model branching, and `v1/v2` take history, then switch to **Storyboard Mode** for **Character & Style Consistency Lock**, multi-track timeline editing, and muxed **SRT** MP4 export.
- 💻 **Local-First Desktop App & Dual-Mode Access.** Every project lives in a plain local folder with `.opentv.zip` portability and an Electron desktop app. Run **100% login-free with BYOK** or connect **[OpenDesign Go](https://go.open-design.ai/?utm_source=github&utm_medium=referral&utm_campaign=opentv&utm_content=readme_en)** for unified multimodal plans.

### Two Industrial Workflows, One Studio

```text
[1. Idea / Novel] ──▶ [2. Entity Lock] ──▶ [3. Infinite Canvas DAG] ──▶ [4. 1/10-Cost Render] ──▶ [5. Storyboard + FFmpeg Master]
   Script & Beats      Extract Characters     Text/Script → Director       Nano Banana 3 / H3       Consistency Lock · Multi-Track
   from Raw Text       & Distinct Voices      → Image → Video → Audio      HappyWan · Lip-Sync      Timeline · Muxed mov_text SRT
```

1. **Industrial AI Film Pipeline (7-Node End-to-End Loop):** `Text / Novel` → `Script` → `Director` (shot breakdown + entity extraction) → `Image` (`Nano Banana 3` / `GPT Image 2.5`, `$0.003–$0.017/img`) → `Video` (`MiniMax H3` `$0.015/s`, `HappyWan` `$0.045/s`, `MAGI-2` `$0.08/s`, first/last frame, `Ref2V`, extend & upscale) → `Audio & Lip-Sync` (multi-speaker TTS + BGM/SFX + `VEED Lip-Sync` `$0.013`) → `Editor` (local FFmpeg normalization + muxed `mov_text` SRT master).
2. **Serialized Motion Comic & Short-Drama Factory:** Locks `StoryEntity[]` character sheets, visual styles, and speaker voices across every cut; tracks per-node `v1 / v2` take history and side-by-side A/B model benchmarks; supports 4 built-in one-click remix templates + custom saved templates for repeatable serialized episodes.

<a id="quick-start"></a>

## ⚡ Quick Start

Requires **Node.js `>= 22.18.0`** and **FFmpeg / FFprobe** (`brew install ffmpeg` on macOS).

### 1. Launch the Desktop App (macOS, Windows & Linux)

OpenTV includes a native **Electron desktop app** (`desktop/`) with a bundled local sidecar server, native folder picker, and automatic local CLI Agent discovery (prebuilt installers will be published under **[GitHub Releases](https://github.com/nexu-io/opentv/releases)**):

```sh
git clone https://github.com/nexu-io/opentv.git
cd opentv && npm install && npm run build
cd desktop && npm install && npm run dev
```

### 2. Run OpenTV Studio Locally in Your Browser

```sh
git clone https://github.com/nexu-io/opentv.git
cd opentv && npm install
cp .env.example .env.local   # Add ATLASCLOUD_API_KEY (or sign in via OpenDesign Go in Settings)
npm run build && npm start   # Open http://127.0.0.1:41730 (or `npm run dev` for HMR)
```

> **Dual-Mode Gateway:** Run **100% login-free BYOK** (AtlasCloud `631+` live models, Fal, WaveSpeed, or any OpenAI-compatible server) or sign in with one click to **[OpenDesign Go](https://go.open-design.ai/?utm_source=github&utm_medium=referral&utm_campaign=opentv&utm_content=readme_en)** (`@powerformer/vela-cli`) inside **Settings → Model Manager**.

### 3. Connect Your Local Agent (BYOA + MCP)

Follow [`install.md`](install.md) or run the one-command host installer to create a fixed managed launcher (`~/.opentv/run-mcp.mjs`), install built-in Skills, and run a real MCP handshake check:

```sh
npm run setup -- --host codex   # or: claude | agy | cursor | opencode | <agent>
npm run mcp:check
```

You can also connect directly to the built-in Streamable HTTP endpoint (`http://127.0.0.1:41730/mcp`) while Studio or Desktop is running.

<a id="agent-wall"></a>

**Works with your local coding & reasoning agents (BYOA)** · [Configure MCP](#technical-guide)

<p align="center"><a href="#technical-guide"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/agents/local-agents.mobile.png"><img src="docs/assets/readme/agents/local-agents.png" width="100%" alt="Codex CLI, Claude Code, DeepSeek, Antigravity, Cursor Agent, Gemini CLI, OpenCode, WorkBuddy, Hermes and compatible MCP agents"></picture></a></p>

> Auto-discovers **Codex CLI**, **Antigravity (`agy`)**, **Claude Code**, **OpenCode**, **Gemini CLI**, **Cursor Agent**, and custom CLIs (`server/agents/discovery.ts`), plus any MCP-compatible agent over Stdio or `/mcp`.

<a id="showcase"></a>

## 🎬 Drama Showcase & Viral Templates

### Real End-to-End Productions (`examples/`)

Generated end-to-end with real multimodal models and stitched locally via **FFmpeg** (`h264` + `aac` + `mov_text` SRT), with itemized `cost-report.json` ledgers:

<table width="100%">
<tr>
<td width="50%" valign="top">
<table width="100%"><tr>
<td width="50%"><img src="examples/short-drama-neon-rain/thumb-1.png" width="100%" alt="Neon Rain Shot 1"></td>
<td width="50%"><img src="examples/short-drama-neon-rain/thumb-2.png" width="100%" alt="Neon Rain Shot 2"></td>
</tr></table>
<strong>《霓虹雨夜 / Neon Rain》</strong> · <code>9:16 Short Drama · $0.3383 Total</code><br>
<code>DeepSeek V4.1</code> → <code>Nano Banana 3</code> → <code>MiniMax H3 Dev</code> + <code>HappyWan</code> → <code>Gemini TTS</code> → <code>FFmpeg</code>. <strong>76% cheaper</strong> than Seedance 2.5.<br>
<a href="examples/short-drama-neon-rain/final.mp4">Watch final.mp4</a> · <a href="examples/short-drama-neon-rain/cost-report.json">Inspect cost ledger →</a>
</td>
<td width="50%" valign="top">
<table width="100%"><tr>
<td width="50%"><img src="examples/comic-drama-cyber-changan/thumb-1.png" width="100%" alt="Cyber Chang'an Panel 1"></td>
<td width="50%"><img src="examples/comic-drama-cyber-changan/thumb-2.png" width="100%" alt="Cyber Chang'an Panel 2"></td>
</tr></table>
<strong>《赛博长安 / Cyber Chang'an》</strong> · <code>16:9 Motion Comic · $0.6140 Total</code><br>
Authored end-to-end by <strong>Codex CLI</strong>: <code>GPT Image 2.5</code> + <code>Nano Banana 3</code> → <code>MiniMax H3</code> + <code>MAGI-2</code> → <code>Gemini TTS</code> → <code>FFmpeg</code>. <strong>52.8% savings</strong>.<br>
<a href="examples/comic-drama-cyber-changan/final.mp4">Watch final.mp4</a> · <a href="examples/comic-drama-cyber-changan/cost-report.json">Inspect cost ledger →</a>
</td>
</tr>
</table>

### Studio Workspace Preview

<table width="100%">
<tr>
<td width="50%" valign="top">
<img src="docs/assets/canvas-workspace.png" width="100%" alt="OpenTV Infinite Canvas Workspace"><br>
<strong>Infinite Canvas</strong> · <code>7 Node Types · A/B Branching · v1/v2 Takes</code><br>
Build repeatable DAG pipelines, branch shots across competing models, and track live spend per node.
</td>
<td width="50%" valign="top">
<img src="docs/assets/storyboard-mode.png" width="100%" alt="OpenTV Storyboard Mode"><br>
<strong>Storyboard &amp; Consistency Lock</strong> · <code>Multi-Track Timeline · SRT Export</code><br>
Lock character and style identity across shots, edit dialogue inline, and stitch final MP4s with FFmpeg.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/assets/agent-mentions.png" width="100%" alt="OpenTV Agent Panel with @ Mentions"><br>
<strong>BYOA Agent Sidebar</strong> · <code>@model · @node · @asset Mentions</code><br>
Direct your canvas with natural language, stream tool calls live, or detach into a floating window.
</td>
<td width="50%" valign="top">
<img src="docs/assets/usage-analytics.png" width="100%" alt="OpenTV Usage and Cost Analytics"><br>
<strong>Usage &amp; Cost Analytics</strong> · <code>Real Spend vs. Flagship Benchmark</code><br>
Monitor exact per-project and per-model spend with real-time savings percentages.
</td>
</tr>
</table>

<details>
<summary><strong>Browse 6 more Studio screenshots (Home, Parameter Dock, Floating Agent, Model Manager, Local Agents, Light Theme)</strong></summary>

<table width="100%">
<tr>
<td width="50%" valign="top"><img src="docs/assets/home-dashboard.png" width="100%" alt="Home Dashboard"><br><strong>Home Dashboard</strong> · Agent composer, 1/10-cost banner &amp; project grid.</td>
<td width="50%" valign="top"><img src="docs/assets/node-param-dock.png" width="100%" alt="Floating Node Parameter Dock"><br><strong>Floating Parameter Dock</strong> · Lip-Sync, Extend, Ref2V &amp; 1/10-price picker.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/assets/agent-floating.png" width="100%" alt="Floating Agent Window"><br><strong>Floating Agent Window</strong> · Docked, draggable floating, or collapsed layout.</td>
<td width="50%" valign="top"><img src="docs/assets/settings-models.png" width="100%" alt="Dual-Mode Model Manager"><br><strong>Dual-Mode Model Manager</strong> · OpenDesign Go login + AtlasCloud / Fal / WaveSpeed.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/assets/settings-agents.png" width="100%" alt="Local CLI Agent Discovery"><br><strong>Local CLI Agent Discovery</strong> · Auto-detected local coding &amp; reasoning CLIs.</td>
<td width="50%" valign="top"><img src="docs/assets/canvas-light.png" width="100%" alt="Light Theme Studio"><br><strong>Light Theme Studio</strong> · Full semantic token parity across dark and light modes.</td>
</tr>
</table>

</details>

### Built-In One-Click Remix Templates

Launch any template from **Featured Creations (`创作精选`)**, or click **Save as Template (`存为模板`)** on any canvas (expanding toward **100+ viral drama & comic templates**):

| Template | Format | Pipeline |
| --- | --- | --- |
| **Urban Suspense Short Drama** (`tpl-short-drama-9x16`) | `9:16` | Premise → AI Director → `Nano Banana 3` → `MiniMax H3 Dev` + `Gemini TTS` → FFmpeg |
| **Guofeng Cyber Motion Comic** (`tpl-comic-changan-16x9`) | `16:9` | Script → `GPT Image 2.5` + `Nano Banana 3` → `H3 Dev` + `MAGI-2` + `Gemini TTS` → FFmpeg |
| **AI Presenter Lip-Sync Ad** (`tpl-digital-human-lipsync`) | `9:16` | Portrait → `H3 Dev` Base Clip + `Gemini TTS` → `veed/lipsync` → FFmpeg |
| **H3 vs. HappyWan A/B Arena** (`tpl-ab-compare-h3-happywan`) | `9:16` | Single keyframe branched to `MiniMax H3 Dev ($0.015/s)` & `HappyWan ($0.045/s)` |

<a id="features"></a>

## ✨ Why OpenTV

### 1. Open-Source Higgsfield & LibTV Alternative — Single-Node Control + Agent Auto-Canvas

OpenTV combines **visual single-node canvas control** with **local-first agent automation** across your own models and files:

| Dimension | LibTV / Higgsfield / OpenArt | OpenTV (`opendesign.tv`) |
| --- | --- | --- |
| **Agent Architecture** | Closed built-in chat only | **BYOA** — GPT 6.3 Astra, Codex, Claude Code, DeepSeek & 22 MCP tools |
| **Models & Pricing** | Proprietary credits & markups | **BYOK** (631+ models) + **OpenDesign Go** at raw rates (`$0.015/s+`) |
| **Canvas Control** | Black-box prompt box | **Single-node + Agent DAG** (`@xyflow/react`), 50-step Undo, A/B takes |
| **LLM Nodes** | Plain prompt fields | Dedicated **`script` / `director` LLM nodes** *(expanding to VLM video reading)* |
| **Ownership & Export** | Cloud-locked timelines | **Local folders** + `.opentv.zip` + built-in **FFmpeg** & muxed `.srt` |
| **License** | Closed-source SaaS | **Apache-2.0 open source** + Electron desktop app |

**Try these prompts in your connected Agent:**

```text
# 1. Produce a 9:16 Short Drama Episode (Entity Lock + SRT Subtitles)
Use opentv_create_project and opentv_extract_entities to build a 9:16 cyberpunk rain detective short drama. Lock character consistency, generate keyframes with google/nano-banana-3/text-to-image, render 5s clips with minimax/h3-developer/image-to-video and alibaba/happywan/image-to-video, synthesize dialogue with google/gemini-2.5-flash-tts, and stitch final.mp4 with embedded SRT subtitles.
```

```text
# 2. Convert a Novel Chapter into a 16:9 Motion Comic (漫剧)
Read the story chapter in assets/scripts/, extract characters and scenes with distinct speaker voices (Fenrir, Kore, Puck), generate guofeng cyber panels via openai/gpt-image-2.5-flare/text-to-image and google/nano-banana-3/text-to-image, animate with sand-ai/magi-2/image-to-video, and export a 16:9 MP4.
```

```text
# 3. Run an OpenTV Video Arena A/B Shootout (H3 vs. HappyWan)
Instantiate tpl-ab-compare-h3-happywan on a wet neon alley keyframe, run minimax/h3-developer/image-to-video ($0.015/s) and alibaba/happywan/image-to-video ($0.045/s) side by side, and compare motion fidelity vs. cost in Usage Analytics.
```

<a id="cost-models"></a>

### 2. 1/10-Cost Multimodal Stack & Video Arena (BYOK + OpenDesign Go)

Mix models per shot across price and quality tiers — using fast draft models for bulk cuts and flagship models for hero scenes:

| Stack / Platform | Representative Model | Indicative Rate | 60s Episode (12×5s) |
| --- | --- | --- | --- |
| **Artlist / Runway** *(public ref)* | Cloud flagship video | `~$0.37 – $0.50/s` | `$25 – $50+` |
| **Higgsfield / OpenArt** *(public ref)* | Seedance 2.5 / HappyWan 1080p | `~$0.12 – $0.265/s` | `$15 – $25+` |
| **Direct Flagship Baseline** | `bytedance/seedance-2.5` (I2V) | `$0.125/s` | `~$8.50` |
| **OpenTV Standard Mix** | `alibaba/happywan` · `sand-ai/magi-2` | **`$0.045 – $0.080/s`** | **`~$3.00 – $5.10`** |
| **OpenTV 1/10-Cost Mix** | `minimax/h3-developer` · `nano-banana-3` | **`$0.015/s` · `$0.017/img`** | **`~$1.50 – $3.50`** |
| **OpenTV Local H3** *(Roadmap)* | One-click local MiniMax H3 | **`$0 / s` (local GPU)** | **`$0` inference** |

<details>
<summary><strong>Browse all 52 curated models &amp; aliases in OpenTV Model Arena (631+ live via AtlasCloud)</strong></summary>

Defined in [`shared/model-presets.ts`](shared/model-presets.ts) with friendly aliases (`h3`, `h3-dev`, `happywan`, `magi2`, `kling4.5`, `seedance`, `nano-banana-3`, `lipsync`, `upscale-image`, `upscale-video`, `extend`, `ref2v`, `first-last`):

| Modality | Model ID | Unit Rate | Tier | Best Used For |
| --- | --- | --- | --- | --- |
| **Video** | `minimax/h3-developer/image-to-video` | **`$0.015/s`** | `1/10-cost` | Rapid I2V / T2V prototyping (8.3× cheaper than Seedance 2.5) |
| **Video** | `minimax/h3-max-turbo/image-to-video` | **`$0.024/s`** | `1/5-cost` | High-speed crisp I2V |
| **Video** | `minimax/h3/image-to-video` · `h3-fast/reference-to-video` | **`$0.038–$0.044/s`** | `budget` | Stable shots & character-consistent `Ref2V` |
| **Video** | `alibaba/happywan/image-to-video` · `video-extend` | **`$0.045/s`** | `budget` | Expressive acting, `Ref2V`, first/last frame & shot extension |
| **Video** | `sand-ai/magi-2/image-to-video` | **`$0.080/s`** | `standard` | Long-motion camera physics & action coherence |
| **Video** | `kwaivgi/kling-v3.0-pro/image-to-video` | **`$0.095/s`** | `standard` | Pro-grade motion & first/last frame interpolation |
| **Video** | `veed/lipsync` · `sync/lipsync-v3` | **`$0.013` / `$0.22`** | `budget` / `flagship` | Audio-driven dialogue lip-sync |
| **Video** | `atlascloud/video-upscaler` | **`$0.018/req`** | `budget` | Temporal HD/4K video upscaling |
| **Video** | `black-forest-labs/flux-3/first-last-frame-to-video` | `$0.17/req` | `flagship` | Precision start-to-end keyframe transitions |
| **Video** | `bytedance/seedance-2.5/image-to-video` | `$0.125/s` | `flagship` | Reference flagship benchmark |
| **Image** | `openai/gpt-image-2.5-flare/text-to-image` | **`$0.003/img`** | `1/10-cost` | Ultra-budget storyboard & comic panels |
| **Image** | `google/nano-banana-3/text-to-image` · `edit` | **`$0.017/img`** | `budget` | Consistent characters & multi-reference editing |
| **Image** | `atlascloud/image-upscaler` | **`$0.010/img`** | `budget` | High-clarity keyframe upscaling |
| **Text / Agent** | `deepseek-ai/deepseek-v4.1-flash` | **`$0.14 / 1M tok`** | `1/10-cost` | Bilingual script, entity extraction & director LLM |
| **Text / Agent** | `openai/gpt-6.3-astra-codex` | `$0.75 / 1M tok` | `standard` | Structured tool calling & workflow orchestration |
| **Audio** | `google/gemini-2.5-flash-tts` · `elevenlabs/sfx-v3` | **`$0.004–$0.010`** | `budget` | Multi-speaker TTS (`Zephyr`/`Puck`/`Kore`/`Fenrir`), SFX & BGM |

</details>

### 3. Production-Grade Pipeline — From Script to Muxed MP4

1. **Auto Entity Extraction & Voice Casting** — Parse scripts into persistent `StoryEntity[]` characters, scenes, and props with distinct TTS speaker voices.
2. **Character & Style Consistency Lock** — Inject locked visual identity and reference frames across downstream `image` and `video` runs (`Nano Banana 3 Edit` + `Ref2V`).
3. **A/B Branching, Multi-Take History & 50-Step Undo** — Fork any shot to compare models side by side, flip between `v1/v2` takes, and cancel live jobs cleanly via `AbortController`.
4. **Storyboard Mode & Multi-Track Timeline** — Review shots sequentially, edit prompts/voices inline, and align dialogue, SFX, and BGM stems.
5. **Local FFmpeg Mastering** — Normalize aspect ratios (`9:16` / `16:9`), mix audio tracks, and export playable `final.mp4` with embedded `mov_text` SRT subtitles.

<a id="roadmap"></a>

## 🚀 Capabilities & Roadmap

| Area | Available Today | Roadmap (In Progress) |
| --- | --- | --- |
| **Templates & Video Arena** | 4 built-in multi-node workflows + Save Any Canvas as Template + A/B model branching | **100+ Viral Short Drama & Motion Comic Templates** + live **Video Arena** benchmarks across suspense, romance, wuxia, TVC ads & UGC |
| **Advanced LLM / VLM Nodes** | `text`, `script`, and `director` LLM nodes for scriptwriting, entity extraction & voice casting | **GPT 6.3 Astra Multimodal Nodes** for frame-by-frame video reading, automatic subtitle extraction/alignment & 3D spatial checks |
| **Skill Marketplace** | 22 atomic MCP tools + 3 built-in Skills (`director`, `short-drama`, `comic-drama`) | **Community Skill Marketplace** for Casting, Micro-Expression Control, Cinema Aesthetics, Action Choreography & One-Click Drama Skills |
| **3D Assets & Computer Use** | 2D keyframes, `Ref2V`, first/last frame, lip-sync, upscale & video extend | **Computer Use + 3D Modeling Bridge** — drive **Blender** and ultra-lightweight pure-**Rust** headless 3D engines (e.g. **Sculta**) from your Agent, paired with **HappyWan** & **MAGI-2** to cut drama cost another 10× |
| **Local Video Runtime** | Dual-mode gateway (**OpenDesign Go** multimodal plans + **100% login-free BYOK**) | **One-Click Local MiniMax H3 Deployment** inside the desktop app for unlimited zero-API-cost local generation |
| **Document Plugins** | Local folder mounting (`Link Local Folder`), `fs.watch` live sync & `.opentv.zip` archives | **External Doc Plugins** to pull scripts and story bibles directly from **Feishu / Lark Docs**, Notion & team wikis |

<a id="technical-guide"></a>

## 🛠️ Setup, MCP Tools & Architecture

### Local-First Project Format

Projects live in `~/OpenTVProjects/<projectId>` (or any linked local directory) with atomic JSON writes and live `fs.watch` sync:

```text
<projectRoot>/
├── project.json                  # Metadata, StoryEntity[], aspectRatio, canvases[], totalCostUsd
├── canvases/canvas-1.canvas.json # Nodes (with takeHistory), edges, consistencyLock, viewport
├── assets/{characters,images,videos,audio,scripts}/
└── sessions/<sessionId>.json     # Per-project multi-session Agent history
```

### Connect Your Local Agent (MCP)

Use one-command setup (`npm run setup -- --host codex|claude|agy|cursor|opencode`, see [`install.md`](install.md)), Streamable HTTP while Studio is running (`http://127.0.0.1:41730/mcp`), or standalone Stdio (`npm run mcp`):

- **Claude Code (`.mcp.json`)**: `{"mcpServers":{"opentv":{"type":"http","url":"http://127.0.0.1:41730/mcp"}}}`
- **Codex CLI (`~/.codex/config.toml`)**: `[mcp_servers.opentv]` + `url = "http://127.0.0.1:41730/mcp"` + `tool_timeout_sec = 1200`
- **Antigravity (`~/.gemini/config/mcp_config.json`)**: `{"mcpServers":{"opentv":{"url":"http://127.0.0.1:41730/mcp","timeoutSeconds":1200}}}`
- **Any Stdio MCP Client**: `command: "node"`, `args: ["--experimental-strip-types", "/path/to/opentv/mcp/index.ts"]`

> Fetch ready-to-paste configs or click **One-Click Install / Verify MCP** inside **Plugins & Extensions** (or `GET /api/mcp/config`).

<details>
<summary><strong>Browse all 22 Atomic MCP Tools &amp; 4 MCP Resources</strong></summary>

- **Projects, Templates & Entities (10)**: `opentv_list_projects`, `opentv_create_project`, `opentv_open_project`, `opentv_export_project`, `opentv_list_canvases`, `opentv_create_canvas`, `opentv_get_canvas`, `opentv_extract_entities`, `opentv_list_templates`, `opentv_instantiate_template`
- **Graph Authoring (6)**: `opentv_add_node`, `opentv_update_node`, `opentv_delete_node`, `opentv_connect_nodes`, `opentv_disconnect_nodes`, `opentv_batch_build_workflow`
- **Execution, Jobs & Media (6)**: `opentv_run_node`, `opentv_run_workflow`, `opentv_cancel_job`, `opentv_list_models`, `opentv_list_assets`, `opentv_stitch_video`
- **MCP Resources (4)**: `opentv://skills/director`, `opentv://skills/short-drama`, `opentv://skills/comic-drama`, `opentv://project/current/canvas`

</details>

### Built-In Skills & Tech Stack

- **Skills (`skills/`)**: [`opentv-director`](skills/opentv-director/SKILL.md) · [`opentv-short-drama`](skills/opentv-short-drama/SKILL.md) · [`opentv-comic-drama`](skills/opentv-comic-drama/SKILL.md)
- **Specs & Tests**: [`docs/PRODUCT_SPEC.md`](docs/PRODUCT_SPEC.md) · [`docs/REFERENCES.md`](docs/REFERENCES.md) · [`docs/TEST_CASES.md`](docs/TEST_CASES.md)

| Layer | Technology | Entry Points |
| --- | --- | --- |
| **Studio UI** | React 19, TypeScript 5.9, Vite 6, `@xyflow/react` v12, Zustand | [`web/src/App.tsx`](web/src/App.tsx) · [`CanvasWorkspace.tsx`](web/src/components/canvas/CanvasWorkspace.tsx) · [`StoryboardView.tsx`](web/src/components/storyboard/StoryboardView.tsx) |
| **Backend & FFmpeg** | Node.js 22.18+, Hono 5, SSE EventBus, FFmpeg/FFprobe | [`server/index.ts`](server/index.ts) · [`server/workflows/executor.ts`](server/workflows/executor.ts) · [`server/media/ffmpeg.ts`](server/media/ffmpeg.ts) |
| **Multimodal Gateway** | OpenDesign (`vela`) + AtlasCloud (`631+`) + Fal + WaveSpeed | [`server/providers/`](server/providers/) · [`shared/model-presets.ts`](shared/model-presets.ts) |
| **MCP & Local Agents** | `@modelcontextprotocol/sdk` (Stdio + `/mcp`) + CLI Discovery | [`mcp/index.ts`](mcp/index.ts) · [`server/mcp/tools.ts`](server/mcp/tools.ts) · [`server/agents/discovery.ts`](server/agents/discovery.ts) |
| **Desktop Shell** | Electron + Loopback Sidecar + Native Folder Picker | [`desktop/src/main.ts`](desktop/src/main.ts) · [`desktop/electron-builder.yml`](desktop/electron-builder.yml) |

<details>
<summary><strong>Development &amp; Release Verification Commands</strong></summary>

```sh
npm run typecheck && npx tsc -p desktop/tsconfig.json --noEmit
npm run build
npm test && npm run test:scenarios
npm run test:e2e
npm run verify:release   # Full gate: typecheck + build + tests + Chrome E2E + secret/path hygiene
```

</details>

<a id="community"></a>

## 🤝 Build OpenTV Together

Share a viral short-drama template, a director or cinema-style Skill, a local model adapter (MiniMax H3, ComfyUI, Blender / Rust Sculta), or a Feishu/Notion document plugin:

| Contribution | What to Include |
| --- | --- |
| **Drama & Comic Templates** | Reusable multi-node canvas JSON + entity definitions in [`server/projects/templates.ts`](server/projects/templates.ts) |
| **Director & Style Skills** | Focused `SKILL.md` playbooks under [`skills/`](skills/) (casting, micro-expressions, cinema aesthetics, UGC ads) |
| **Model & Local Adapters** | New BYOK providers or local runtime integrations under [`server/providers/`](server/providers/) |
| **Plugins & 3D Bridges** | Feishu/Lark Docs, Notion, Blender, or pure-Rust Sculta 3D workflow connectors |

[Open an Issue](https://github.com/nexu-io/opentv/issues) · [Join Discord](https://discord.com/invite/M7NnHS9gNa) · [Follow @OpenDesignHQ](https://x.com/OpenDesignHQ) · [Follow @OpenDesignDevs](https://x.com/OpenDesignDevs)

**OpenDesign Open-Source Family:** [OpenDesign](https://github.com/nexu-io/open-design) · [OpenMotion](https://github.com/nexu-io/openmotion) · [OpenGame](https://github.com/nexu-io/opengame) · **OpenTV**

## 🙏 Acknowledgements

OpenTV builds on insights from the open-source AI creative tooling community (full parity matrix in [`docs/REFERENCES.md`](docs/REFERENCES.md)):

- **[OpenDesign](https://github.com/nexu-io/open-design)** & **[OpenGame](https://github.com/nexu-io/opengame)** — Dual-mode OpenDesign (`vela`) + BYOK gateway, Electron sidecar architecture, MCP patterns, and BYOA local agent orchestration.
- **LibTV** — Inspiration for the dark cinema infinite-canvas workspace, Material Square, floating Node Parameter Dock, and Storyboard ergonomics.
- **BeefTV**, **Nomi**, **Toonflow-app**, **WaooWaoo**, **Video-Canvas**, **Open-AI-Canvas**, and **Infinite-Canvas** — Pioneering AI drama pipelines, persistent character identity, comic-to-video workflows, and spatial graph editing.

## Contributors

Thanks to everyone who contributes code, drama templates, director skills, feedback, and issues.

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

## License

[Apache-2.0](LICENSE) · [NOTICE](NOTICE)
