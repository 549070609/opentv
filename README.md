<p align="center"><img src="docs/assets/readme/opentv-logo.svg" width="320" alt="OpenTV"></p>

<p align="center"><strong>Open-Source LibTV &amp; Higgsfield Alternative — Local-First AI Video, Short Drama &amp; Motion Comic Studio (<code>opendesign.tv</code>)</strong></p>

> ✨ **Part of the [OpenDesign](https://github.com/nexu-io/open-design) Open-Source Creative Family** ([OpenDesign](https://github.com/nexu-io/open-design) · [OpenMotion](https://github.com/nexu-io/openmotion) · [OpenGame](https://github.com/nexu-io/opengame) · **OpenTV**). Run **100% login-free with your own API keys (BYOK)** or connect **[OpenDesign Go](https://go.open-design.ai/?utm_source=github&utm_medium=referral&utm_campaign=opentv&utm_content=readme_en)** for unified multimodal model plans across MiniMax H3, HappyWan, MAGI-2, Nano Banana 3, and frontier reasoning agents.

<p align="center">
  <img src="docs/assets/canvas-workspace.png" width="100%" alt="OpenTV — Open-source infinite-canvas AI video, 9:16 short drama, and motion comic studio orchestrated by BYOA reasoning agents and 1/10-cost multimodal models.">
</p>

<p align="center">
  <a href="package.json"><img src="docs/assets/readme/badges/node.svg" alt="Node.js 22.18+"></a>
  <a href="LICENSE"><img src="docs/assets/readme/badges/license.svg" alt="Apache 2.0 license"></a>
  <a href="https://github.com/nexu-io/open-design"><img src="docs/assets/readme/badges/built-by-opendesign.svg" alt="Built by OpenDesign"></a>
</p>

<p align="center">
  <a href="https://go.open-design.ai/?utm_source=github&amp;utm_medium=referral&amp;utm_campaign=opentv&amp;utm_content=readme_en"><img src="docs/assets/readme/badges/opendesign-go.svg" alt="OpenDesign Go model subscriptions" /></a>
  <a href="https://discord.com/invite/M7NnHS9gNa"><img src="docs/assets/readme/badges/discord.svg" alt="Join the OpenDesign Discord" /></a>
  <a href="https://x.com/OpenDesignHQ"><img src="docs/assets/readme/badges/x-opendesignhq.svg" alt="OpenDesign on X (@OpenDesignHQ)" /></a>
  <a href="https://x.com/OpenDesignDevs"><img src="docs/assets/readme/badges/x-opendesigndevs.svg" alt="OpenDesign Developers on X (@OpenDesignDevs)" /></a>
  <a href="https://www.youtube.com/channel/UChtshixMhvtgBWzoD9R_Qfg"><img src="docs/assets/readme/badges/youtube.svg" alt="OpenDesign on YouTube" /></a>
</p>

<p align="center">
  <a href="#quick-start">Quick Start</a> ·
  <a href="#desktop-app">Desktop App</a> ·
  <a href="#agent-wall">Agents</a> ·
  <a href="#showcase">Case Studies &amp; Templates</a> ·
  <a href="#why-opentv">Why OpenTV</a> ·
  <a href="#model-arena">1/10-Cost Arena</a> ·
  <a href="#roadmap">Roadmap</a> ·
  <a href="#ui-gallery">UI Showcase</a> ·
  <a href="#mcp-setup">MCP &amp; Architecture</a> ·
  <a href="#community">Community</a>
</p>

<div align="center">

**English** · [简体中文](README.zh-CN.md)

</div>

# Introducing OpenTV

**OpenTV** (`opendesign.tv`) is the **open-source, local-first LibTV & Higgsfield alternative** built on a **Code-to-Everything** paradigm. Pair frontier reasoning and coding agents (**GPT 6.3 Astra**, **Codex CLI**, **Claude Code**, **Antigravity**, **DeepSeek V4.1**) with **1/10-cost multimodal models** (**MiniMax H3**, **HappyWan**, **MAGI-2**, **Nano Banana 3**, **VEED Lip-Sync**) to turn a single idea or novel chapter into deliverable **9:16 Short Dramas (短剧)**, **16:9 Motion Comics (漫剧)**, and commercial videos.

- 🧠 **BYOA — Bring Your Own Agent (`Code-to-Everything` Orchestration).** Go beyond blind prompt-box slot machines. Connect your own coding and reasoning agents to act as showrunner, storyboard director, and FFmpeg editor — extracting characters and voices, wiring repeatable infinite-canvas DAGs, running dedicated LLM nodes on scripts and media files, or fine-tuning any single node manually.
- 💸 **BYOK + 1/10-Cost Production Economics (No Cloud Markup).** Stop paying 3×–10× SaaS credit markups. Route planning to reasoning models and render shots across **$0.003/img** (`GPT Image 2.5 Flare`), **$0.017/img** (`Nano Banana 3`), **$0.015/s** (`MiniMax H3 Developer`), and **$0.045/s** (`Alibaba HappyWan`) — cutting episode video spend by **52.8%–76%+** vs. `$0.125/s+` flagship-only pipelines.
- 🎨 **Infinite Canvas ↔ Storyboard Dual View.** Author 7 node types (`text`, `script`, `director`, `image`, `video`, `audio`, `editor`) with 50-step Undo/Redo, A/B parallel branching, and `v1/v2` take history. Flip to **Storyboard Mode** for **Character & Style Consistency Lock**, a **Visual Multi-Track Timeline**, and local **FFmpeg `mov_text` SRT** mastering.
- 🔓 **Local-First Ownership, Desktop App & 22 MCP Tools.** Every project lives as a plain local directory (`project.json`, `canvases/*.canvas.json`, `assets/`) with `.opentv.zip` portability, an Electron desktop shell, **22 atomic MCP tools** (Stdio + `/mcp`), and dual-mode access (**OpenDesign Go** or **100% login-free BYOK**).

### 5-Step Production Pipeline

```text
[1. Idea / Novel] ──▶ [2. Entity Lock] ──▶ [3. Infinite Canvas DAG] ──▶ [4. 1/10-Cost Render] ──▶ [5. Storyboard + FFmpeg Master]
   Text / Script       Extract Characters     Text/Script → Director       Nano Banana 3 / H3       Consistency Lock · Multi-Track
   & Shot Prompts      & Distinct Voices      → Image → Video → Audio      HappyWan · Lip-Sync      Timeline · Muxed mov_text SRT
```

---

<a id="quick-start"></a>

## ⚡ Quick Start

### Prerequisites

- **Node.js `>= 22.18.0`** (verified on Node `v26.13.0` with `--experimental-strip-types`)
- **FFmpeg & FFprobe** (e.g. `brew install ffmpeg` on macOS)

<a id="desktop-app"></a>

### 1. Desktop App (macOS, Windows & Linux)

OpenTV ships with a native **Electron desktop shell** (`desktop/`) bundling the local sidecar engine, macOS `hiddenInset` titlebar, native OS folder picker, and automatic local CLI Agent discovery:

| Platform | Target Artifacts (`desktop/electron-builder.yml`) | Notes |
| --- | --- | --- |
| **macOS (Apple Silicon · Intel)** | `OpenTV-<version>-mac-arm64.dmg` / `x64.dmg` (`.zip`) | Native `hiddenInset` titlebar + local folder picker |
| **Windows (x64 · arm64)** | `OpenTV-<version>-win-x64.exe` (NSIS & Portable) | Installer & portable builds |
| **Linux (x64 · arm64)** | `OpenTV-<version>-linux-x64.AppImage` / `.deb` | Self-contained desktop packages |

Run the desktop app directly from source today (prebuilt installers will be published on **[GitHub Releases](https://github.com/nexu-io/opentv/releases)**):

```sh
git clone https://github.com/nexu-io/opentv.git
cd opentv && npm install && npm run build
cd desktop && npm install && npm run dev
```

### 2. Run OpenTV Studio Locally in Browser

```sh
git clone https://github.com/nexu-io/opentv.git
cd opentv
npm install
```

Choose either access mode:
- **Mode A — OpenDesign Account (`opendesign.tv` / OpenDesign Go)**: Start OpenTV and sign in inside **Settings → Model Manager** via `@powerformer/vela-cli`.
- **Mode B — 100% Login-Free BYOK**: Copy `.env.example` to `.env.local` (gitignored) and add an `ATLASCLOUD_API_KEY` (or Fal / WaveSpeed / OpenAI-compatible key):

```sh
cp .env.example .env.local
# Edit .env.local and set ATLASCLOUD_API_KEY=your_key_here
```

Build and launch Studio:

```sh
npm run build
npm start
# Open http://127.0.0.1:41730 (or run `npm run dev` for live HMR development)
```

### 3. Connect Your Local Coding & Reasoning Agent (MCP / BYOA)

Run OpenTV's standalone Stdio MCP server (`npm run mcp`) or connect directly to the built-in Streamable HTTP endpoint (`http://127.0.0.1:41730/mcp`) while Studio is running.

<a id="agent-wall"></a>

**Works with Your Local Coding & Reasoning Agents (BYOA)** · [Configure MCP](#mcp-setup)

<p align="center"><a href="#mcp-setup"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/agents/local-agents.mobile.png"><img src="docs/assets/readme/agents/local-agents.png" width="100%" alt="Codex CLI, Antigravity, Claude Code, OpenCode, Gemini CLI, Cursor Agent, DeepSeek TUI, WorkBuddy, Hermes, and MCP-compatible local AI agents"></picture></a></p>

> `server/agents/discovery.ts` automatically probes installed local CLIs (**Codex CLI**, **Antigravity (`agy`)**, **Claude Code**, **OpenCode**, **Gemini CLI**, **Cursor Agent**, plus custom user CLIs), and any MCP-compatible agent (such as **DeepSeek TUI / Harness**, **WorkBuddy**, **Hermes**, **Kimi CLI**, **Windsurf**, or **Cline**) can connect over Stdio or Streamable HTTP `/mcp`. Both **Codex CLI** and **Antigravity (`agy`)** are verified end-to-end inside live OpenTV project folders.

---

<a id="showcase"></a>

## 🎬 Real E2E Drama Case Studies & Built-In Templates

Both productions below live inside [`examples/`](examples/) and were generated end-to-end against **real multimodal models** and stitched locally with **FFmpeg**, complete with `ffprobe`-verified `final.mp4` (`h264` + `aac` + `mov_text` SRT) and itemized `cost-report.json` ledgers.

<table width="100%">
<tr>
<td width="50%" valign="top">
<table width="100%"><tr>
<td width="50%"><img src="examples/short-drama-neon-rain/thumb-1.png" width="100%" alt="Neon Rain Shot 1 Keyframe"></td>
<td width="50%"><img src="examples/short-drama-neon-rain/thumb-2.png" width="100%" alt="Neon Rain Shot 2 Keyframe"></td>
</tr></table>
<strong>Case 1: 《霓虹雨夜 / Neon Rain》</strong> · <code>9:16 Vertical Short Drama</code><br>
8-node DAG: <code>DeepSeek V4.1</code> script → <code>Nano Banana 3</code> × 2 keyframes → <code>MiniMax H3 Dev</code> (<code>$0.015/s</code>) + <code>HappyWan</code> (<code>$0.045/s</code>) clips → <code>Gemini 2.5 Flash TTS</code> → <code>FFmpeg</code>.<br>
<strong>Output:</strong> <code>720×1280</code>, <code>10.23s</code>, <code>h264 + aac + mov_text</code> (<code>final.srt</code>), 4 locked entities.<br>
<strong>Verified Cost:</strong> <strong><code>$0.3383</code></strong> total (<code>$0.30</code> video vs <code>$1.25</code> Seedance 2.5 = <strong>76% savings / 0.24×</strong>).<br>
<a href="examples/short-drama-neon-rain/cost-report.json">Inspect cost-report.json</a> · <a href="examples/short-drama-neon-rain/final.mp4">final.mp4</a>
</td>
<td width="50%" valign="top">
<table width="100%"><tr>
<td width="50%"><img src="examples/comic-drama-cyber-changan/thumb-1.png" width="100%" alt="Cyber Chang'an Panel 1"></td>
<td width="50%"><img src="examples/comic-drama-cyber-changan/thumb-2.png" width="100%" alt="Cyber Chang'an Panel 2"></td>
</tr></table>
<strong>Case 2: 《赛博长安 / Cyber Chang'an》</strong> · <code>16:9 Motion Comic (Codex CLI)</code><br>
Autonomously authored end-to-end by <strong>Codex CLI</strong>: <code>GPT Image 2.5 Flare</code> (<code>$0.003</code>) + <code>Nano Banana 3</code> (<code>$0.017</code>) → <code>MiniMax H3</code> (<code>$0.038/s</code>) + <code>MAGI-2</code> (<code>$0.08/s</code>) → <code>Gemini TTS</code> → <code>FFmpeg</code>.<br>
<strong>Output:</strong> <code>1280×720</code>, <code>10.39s</code>, <code>h264 + aac + mov_text</code> (<code>final.srt</code>), 7 locked entities.<br>
<strong>Verified Cost:</strong> <strong><code>$0.6140</code></strong> total (<code>$0.59</code> video vs <code>$1.25</code> Seedance 2.5 = <strong>52.8% savings / 0.47×</strong>).<br>
<a href="examples/comic-drama-cyber-changan/cost-report.json">Inspect cost-report.json</a> · <a href="examples/comic-drama-cyber-changan/final.mp4">final.mp4</a>
</td>
</tr>
</table>

### Built-In One-Click Remix Templates (Expanding Toward 100+ Viral Workflows)

Launch any of the 4 built-in multi-node workflows from **Featured Creations (`创作精选`)**, or save your own canvas as a reusable template via **Save as Template (`存为模板`)**:

| Template ID | Title | Format | Pipeline |
| --- | --- | --- | --- |
| `tpl-short-drama-9x16` | **9:16 Urban Suspense Short Drama** | `9:16` | Premise → AI Director → `Nano Banana 3` → `MiniMax H3 Dev` + `Gemini TTS` → FFmpeg Master |
| `tpl-comic-changan-16x9` | **16:9 Guofeng Cyber Motion Comic** | `16:9` | Comic Script → `GPT Image 2.5` + `Nano Banana 3` → `H3 Dev` + `MAGI-2` + `Gemini TTS` → FFmpeg |
| `tpl-digital-human-lipsync` | **AI Presenter Lip-Sync Commercial** | `9:16` | Portrait → `H3 Dev` Base Clip + `Gemini TTS` → `veed/lipsync` → FFmpeg Master |
| `tpl-ab-compare-h3-happywan` | **H3 vs. HappyWan Side-by-Side A/B** | `9:16` | Single Keyframe branched into `MiniMax H3 Dev ($0.015/s)` & `HappyWan ($0.045/s)` |

### 4 Copy-Paste Agent Prompts

```text
# 1. Produce a 9:16 Short Drama Episode (Entity Lock + SRT Subtitles)
Use opentv_create_project and opentv_extract_entities to build a 9:16 cyberpunk rain detective short drama. Lock character consistency, generate keyframes with google/nano-banana-3/text-to-image, render 5s clips with minimax/h3-developer/image-to-video and alibaba/happywan/image-to-video, synthesize dialogue with google/gemini-2.5-flash-tts, and stitch final.mp4 with embedded SRT subtitles.
```

```text
# 2. Convert a Novel Chapter into a 16:9 Motion Comic (漫剧)
Read the story chapter in assets/scripts/, extract characters and scenes with distinct speaker voices (Fenrir, Kore, Puck), generate guofeng cyber panels via openai/gpt-image-2.5-flare/text-to-image and google/nano-banana-3/text-to-image, animate with sand-ai/magi-2/image-to-video, and export a 16:9 MP4.
```

```text
# 3. AI Presenter Lip-Sync Commercial
Instantiate tpl-digital-human-lipsync, customize the product pitch in the TTS node using Kore voice, run the base portrait and veed/lipsync node, and stitch a 9:16 vertical ad ready for social distribution.
```

```text
# 4. Run an OpenTV Model Arena A/B Shootout
Instantiate tpl-ab-compare-h3-happywan on a wet neon alley keyframe, run both minimax/h3-developer/image-to-video ($0.015/s) and alibaba/happywan/image-to-video ($0.045/s) side by side, and compare motion fidelity vs cost in Usage Analytics.
```

---

<a id="why-opentv"></a>

## ✨ Why OpenTV — vs. LibTV, Higgsfield & Closed Cloud Video Tools

Most AI video tools trap you inside a single proprietary chat box with opaque credit markups. OpenTV combines the visual ergonomics of an infinite-canvas studio with the composability of local coding agents:

| Dimension | LibTV / Higgsfield / OpenArt | OpenTV (`opendesign.tv`) |
| --- | --- | --- |
| **Agent Architecture** | Closed built-in assistant only | **BYOA**: connect **GPT 6.3 Astra**, **Codex CLI**, **Claude Code**, **Antigravity**, **DeepSeek**, or custom local CLIs over **22 MCP tools** |
| **Model Providers & Pricing** | Proprietary credit bundles & SaaS markups | **BYOK** (AtlasCloud `631+` models, Fal, WaveSpeed, OpenAI-compatible) + **OpenDesign Go** multimodal plans — pay raw model rates (`$0.015/s+`) |
| **Canvas + Single-Node Control** | Fixed black-box pipelines or prompt boxes | **Single-node precision + Agent auto-graph**: inspectable `@xyflow/react` DAG, 50-step Undo/Redo, A/B branches & `v1/v2` takes |
| **LLM / File-Processing Nodes** | Limited prompt text boxes | Dedicated **`script` / `director` LLM nodes** for entity extraction, shotlists & voice casting *(expanding to VLM frame reading & subtitle recognition)* |
| **Character Consistency** | Manual copy-paste descriptions per shot | Auto **Entity Extraction** (`StoryEntity[]`) + **Consistency Lock** + `Nano Banana 3 Edit` & `Ref2V` |
| **Project Ownership & Mastering** | Cloud-locked timelines & non-portable assets | **100% local folders** (`project.json`, `canvases/`, `assets/`) + `.opentv.zip` + built-in **FFmpeg** timeline stitcher & muxed `.srt` |
| **Extensibility & Open Source** | Closed source | **Apache-2.0 open source** — Skills, MCP tools, Electron desktop shell, and upcoming 3D / plugin / local MiniMax H3 integrations |

---

<a id="model-arena"></a>

## 📊 OpenTV Video & Model Arena — 1/10-Cost Economics

### AI Video Cost Per Second: Closed Cloud Platforms vs. OpenTV

Closed cloud video platforms commonly charge **`$0.12–$0.50/s`** depending on model tier and subscription markup. Because OpenTV lets you route each shot to the best-value model via **BYOK** or **OpenDesign Go**, your effective per-second cost drops dramatically:

| Platform / Stack | Model Tier Example | Indicative Rate / sec | Notes |
| --- | --- | --- | --- |
| **Artlist / Runway** *(reference)* | Flagship cloud video | `~$0.37 – $0.50/s` | Public subscription reference rates |
| **OpenArt / Higgsfield** *(reference)* | Seedance 2.5 / HappyWan 1080p | `~$0.12 – $0.265/s` | Credit-based cloud platform markups |
| **Flagship Direct Benchmark** | `bytedance/seedance-2.5` (I2V) | `$0.125/s` | Direct API reference baseline |
| **OpenTV · Standard Mix** | `sand-ai/magi-2` / `alibaba/happywan` | **`$0.045 – $0.080/s`** | Expressive acting, physics & shot extension |
| **OpenTV · 1/10-Cost Mix** | `minimax/h3-developer` / `h3-max-turbo` | **`$0.015 – $0.024/s`** | Rapid prototyping & high-volume short dramas (**5×–8.3× cheaper**) |
| **OpenTV · Local H3 *(Roadmap)*** | Local MiniMax H3 deployment | **`$0 / s` (local GPU)** | Unlimited local video generation on your own hardware |

### Transparent 60-Second Short-Drama Episode Budget (12 × 5s Shots)

| Stack | Keyframes (12×) | Video Clips (60s total) | Script + TTS + Stitch | Estimated 60s Episode Cost |
| --- | --- | --- | --- | --- |
| **Traditional Flagship-Only Cloud** | `$0.40 – $1.20` | `$7.50 – $45.00+` (`$0.125–$0.75/s`) | Manual / Extra Credits | **`$15.00 – $50.00+`** |
| **OpenTV Budget Mix** (`Nano Banana 3` + `H3 Dev` / `HappyWan`) | **`$0.20`** | **`$0.90 – $2.70`** (`$0.015–$0.045/s`) | **`~$0.06`** (`DeepSeek V4.1` + `Gemini TTS` + local `FFmpeg`) | **`~$1.50 – $3.50`** |

<details>
<summary><strong>Explore 52 Curated Models & Aliases in OpenTV Model Arena (631+ Live via AtlasCloud)</strong></summary>

[`shared/model-presets.ts`](shared/model-presets.ts) curates **52 production models** with friendly aliases (`h3`, `h3-dev`, `happywan`, `magi2`, `kling4.5`, `seedance`, `nano-banana-3`, `lipsync`, `upscale-image`, `upscale-video`, `extend`, `ref2v`, `first-last`), synced dynamically against AtlasCloud's `631+` live catalog and OpenDesign Cloud:

| Modality | Model ID | Unit Rate | Tier | Role in Production |
| --- | --- | --- | --- | --- |
| **Video** | `minimax/h3-developer/image-to-video` | **`$0.015/s`** | `1/10-cost` | Rapid I2V / T2V prototyping (8.3× cheaper than `$0.125/s` Seedance 2.5) |
| **Video** | `minimax/h3-max-turbo/image-to-video` | **`$0.024/s`** | `1/5-cost` | High-speed crisp I2V |
| **Video** | `minimax/h3/image-to-video` · `h3-fast/reference-to-video` | **`$0.038–$0.044/s`** | `budget` | Stable shots & character-consistent `Ref2V` |
| **Video** | `alibaba/happywan/image-to-video` · `video-extend` | **`$0.045/s`** | `budget` | Expressive acting, `Ref2V`, first/last frame & shot extension |
| **Video** | `sand-ai/magi-2/image-to-video` | **`$0.080/s`** | `standard` | Long-motion camera physics & action coherence |
| **Video** | `kwaivgi/kling-v3.0-pro/image-to-video` | **`$0.095/s`** | `standard` | Pro-grade motion & first/last frame interpolation |
| **Video** | `veed/lipsync` · `sync/lipsync-v3` | **`$0.013` / `$0.22`** | `budget` / `flagship` | Audio-driven dialogue lip-sync |
| **Video** | `atlascloud/video-upscaler` | **`$0.018/req`** | `budget` | Temporal HD/4K video upscaling |
| **Video** | `black-forest-labs/flux-3/first-last-frame-to-video` | `$0.17/req` | `flagship` | Precision start-to-end keyframe transition |
| **Video** | `bytedance/seedance-2.5/image-to-video` | `$0.125/s` | `flagship` | Reference flagship benchmark |
| **Image** | `openai/gpt-image-2.5-flare/text-to-image` | **`$0.003/img`** | `1/10-cost` | Ultra-budget storyboard & comic panels |
| **Image** | `google/nano-banana-3/text-to-image` · `edit` | **`$0.017/img`** | `budget` | Consistent characters & multi-reference editing |
| **Image** | `atlascloud/image-upscaler` | **`$0.010/img`** | `budget` | High-clarity keyframe upscaling |
| **Text / Agent** | `deepseek-ai/deepseek-v4.1-flash` | **`$0.14 / 1M tok`** | `1/10-cost` | Bilingual script, entity extraction & director LLM |
| **Text / Agent** | `openai/gpt-6.3-astra-codex` | `$0.75 / 1M tok` | `standard` | Structured tool calling & workflow orchestration |
| **Audio** | `google/gemini-2.5-flash-tts` · `elevenlabs/sfx-v3` | **`$0.004–$0.010`** | `budget` | Multi-speaker TTS (`Zephyr`/`Puck`/`Kore`/`Fenrir`), SFX & BGM |

</details>

---

<a id="roadmap"></a>

## 🗺️ Capabilities & Roadmap

| Area | Available Today | Roadmap (In Progress) |
| --- | --- | --- |
| **Infinite Canvas & Storyboard** | 7 node types, 50-step Undo/Redo, A/B branching, `v1/v2` take history, Character & Style Consistency Lock, Multi-Track Timeline & FFmpeg `mov_text` SRT export | **Advanced Multimodal LLM / VLM Nodes** powered by **GPT 6.3 Astra** for frame-by-frame video reading, automatic subtitle extraction/alignment, and 3D spatial continuity checks |
| **Viral Drama & Comic Templates** | 4 built-in multi-node workflows (`short-drama`, `comic-drama`, `lipsync`, `H3 vs HappyWan A/B`) + Save Any Canvas as Template | **100+ Viral Short Drama & Motion Comic Templates** + live **Video Arena** side-by-side model benchmarks for one-click remixing across suspense, romance, wuxia, sci-fi, TVC ads, and batch UGC |
| **Agent Skills & Marketplace** | 22 atomic MCP tools + 3 built-in Skills (`director`, `short-drama`, `comic-drama`) + BYOA local CLI agent discovery | **Community Skill Marketplace** — installable director skills for Casting, Micro-Expression Control, Cinema Aesthetics, Action Choreography, and One-Click Drama Workflows |
| **3D Assets & Computer Use** | 2D keyframe, `Ref2V`, first/last frame, lip-sync, upscale & video-extend workflows | **Computer Use + 3D Modeling Bridge** — drive **Blender** and ultra-lightweight pure-**Rust** headless 3D modeling engines (such as **Sculta**) from your Agent to block 3D scenes & props, then render with **HappyWan** & **MAGI-2** to cut drama production cost another 10× |
| **Local Video Model Runtime** | Dual-mode gateway (**OpenDesign Go** multimodal plans + **100% login-free BYOK** across AtlasCloud, Fal, WaveSpeed & custom OpenAI-compatible endpoints) | **One-Click Local MiniMax H3 Deployment** inside the desktop app for unlimited zero-API-cost local video generation |
| **External Document Plugins** | Local folder mounting (`Link Local Folder`), `fs.watch` live canvas sync & `.opentv.zip` export/import | **Plugin Ecosystem** to ingest scripts and story bibles directly from **Feishu / Lark Docs**, Notion, and team knowledge bases |

---

<a id="ui-gallery"></a>

## 🎨 Studio UI Showcase

Every view below runs in both Dark Cinema and Light Studio themes across desktop and responsive viewports:

<table width="100%">
<tr>
<td width="50%" valign="top">
<img src="docs/assets/home-dashboard.png" width="100%" alt="OpenTV Home Dashboard (Dark Theme)"><br>
<strong>Home Dashboard</strong> · Agent Creation Composer, 1/10-cost banner, recent projects &amp; quick-start cards.
</td>
<td width="50%" valign="top">
<img src="docs/assets/usage-analytics.png" width="100%" alt="Usage and Cost Analytics Dashboard"><br>
<strong>Usage &amp; Cost Analytics (<code>积分与成本</code>)</strong> · Real spend, Seedance 2.5 savings %, per-project &amp; per-model breakdowns.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/assets/canvas-workspace.png" width="100%" alt="Infinite Canvas Workspace"><br>
<strong>Infinite Canvas (Fit View)</strong> · 7 node types, 6-tab Material Square, 50-step Undo/Redo, A/B branching &amp; <code>v1/v2</code> takes.
</td>
<td width="50%" valign="top">
<img src="docs/assets/node-param-dock.png" width="100%" alt="Floating Node Parameter Dock"><br>
<strong>Floating Node Parameter Dock</strong> · Visual preset chips, Lip-Sync/Extend/Ref2V modes &amp; 1/10-price Model Picker.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/assets/storyboard-mode.png" width="100%" alt="Storyboard Mode"><br>
<strong>Storyboard Mode</strong> · Character &amp; Style Consistency Lock, Multi-Track Timeline, inline shot editor &amp; FFmpeg SRT player.
</td>
<td width="50%" valign="top">
<img src="docs/assets/agent-mentions.png" width="100%" alt="Creation Agent with @ Mentions"><br>
<strong>Agent <code>@</code> Mention Autocomplete</strong> · Live filtering across <code>@model</code>, <code>@node</code>, and <code>@asset</code> chips with streaming tool calls.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/assets/agent-floating.png" width="100%" alt="Draggable Floating Agent Window"><br>
<strong>Floating Agent Window</strong> · Switch smoothly between docked right sidebar, draggable floating window, and collapsed state.
</td>
<td width="50%" valign="top">
<img src="docs/assets/settings-models.png" width="100%" alt="Settings Model Manager"><br>
<strong>Dual-Mode Model Manager</strong> · One-click OpenDesign (<code>vela</code>) account login alongside AtlasCloud, Fal, WaveSpeed &amp; custom endpoints.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/assets/settings-agents.png" width="100%" alt="Settings Local Agent Discovery"><br>
<strong>Local CLI Agent Discovery</strong> · Auto-detected Codex, Antigravity (<code>agy</code>), Claude Code, OpenCode, Gemini CLI &amp; custom agents.
</td>
<td width="50%" valign="top">
<img src="docs/assets/canvas-light.png" width="100%" alt="Infinite Canvas Light Theme"><br>
<strong>Light Theme Studio</strong> · Full semantic token parity across dark and light themes.
</td>
</tr>
</table>

---

<a id="dual-mode"></a>

## 🔌 Dual-Mode Access (`opendesign.tv` / OpenDesign Go + Login-Free BYOK)

1. **Mode A — OpenDesign Account (`server/providers/opendesign.ts`)**:
   - Integrates `@powerformer/vela-cli` (`vela whoami` / `vela login`), connecting OpenTV (`opendesign.tv`) to **OpenDesign Go** multimodal plans — unified access to frontier reasoning and video models (`GPT 6.3 Astra`, `HappyWan`, `MAGI-2`, `MiniMax H3`, `Nano Banana 3`) without managing multiple provider billings.
2. **Mode B — 100% Login-Free BYOK (`server/providers/{atlascloud,compatible,fal,wavespeed}.ts`)**:
   - **AtlasCloud**: Live catalog sync (`631+` models cached 15 min), `User-Agent: OpenTV/1.0`, unified async polling + `AbortSignal` cancellation for Text, Image, Video, Lip-Sync, Upscale, Extend, TTS, Music & SFX.
   - **OpenAI-Compatible, Fal & WaveSpeed**: Configure any cloud or local endpoint and API key in `~/.opentv/config.json` or **Settings → Model Manager**.

---

<a id="mcp-setup"></a>

## 🛠️ 22-Tool MCP, Local-First Storage & Architecture

### Local-First Project Format

Projects default to `~/OpenTVProjects/<projectId>` (or any existing local folder connected via **Link Local Folder**) with atomic JSON writes, `fs.watch` live canvas sync, and `.opentv.zip` export/import:

```text
<projectRoot>/
├── project.json                  # ProjectMetadata, StoryEntity[], aspectRatio, canvases[], totalCostUsd
├── canvases/
│   └── canvas-1.canvas.json      # Nodes (incl. takeHistory), edges, consistencyLock, viewport
├── assets/
│   ├── characters/               # Character reference sheets
│   ├── images/                   # Generated & uploaded keyframes / comic panels
│   ├── videos/                   # Shot clips & FFmpeg-stitched final MP4s (+ .srt)
│   ├── audio/                    # TTS voiceovers, SFX & BGM stems
│   └── scripts/                  # Story bibles, scripts & SRT subtitles
└── sessions/
    └── <sessionId>.json          # Per-project multi-session Agent history
```

### Built-In Agent Skills (`skills/`)

- [`skills/opentv-director/SKILL.md`](skills/opentv-director/SKILL.md) — Natural-language infinite-canvas orchestration across all 22 MCP tools.
- [`skills/opentv-short-drama/SKILL.md`](skills/opentv-short-drama/SKILL.md) — 9:16 vertical short-drama playbook (entity extraction, consistency lock, lip-sync, SRT subtitles).
- [`skills/opentv-comic-drama/SKILL.md`](skills/opentv-comic-drama/SKILL.md) — Motion comic (漫剧) panel breakdown, multi-speaker TTS & animation pipeline.

<details>
<summary><strong>22 Atomic MCP Tools, 4 Resources &amp; Client Configurations (Stdio + Streamable HTTP /mcp)</strong></summary>

- **Projects, Templates & Entities (10)**: `opentv_list_projects`, `opentv_create_project`, `opentv_open_project`, `opentv_export_project`, `opentv_list_canvases`, `opentv_create_canvas`, `opentv_get_canvas`, `opentv_extract_entities`, `opentv_list_templates`, `opentv_instantiate_template`
- **Graph Authoring (6)**: `opentv_add_node`, `opentv_update_node`, `opentv_delete_node`, `opentv_connect_nodes`, `opentv_disconnect_nodes`, `opentv_batch_build_workflow`
- **Execution, Jobs & Media (6)**: `opentv_run_node`, `opentv_run_workflow`, `opentv_cancel_job`, `opentv_list_models`, `opentv_list_assets`, `opentv_stitch_video`
- **MCP Resources (4)**: `opentv://skills/director`, `opentv://skills/short-drama`, `opentv://skills/comic-drama`, `opentv://project/current/canvas`

**Claude Code (`.mcp.json`)**:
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

**Codex CLI (`~/.codex/config.toml`)**:
```toml
[mcp_servers.opentv]
url = "http://127.0.0.1:41730/mcp"
```

**Antigravity (`~/.gemini/antigravity/mcp_config.json`)**:
```json
{
  "mcpServers": {
    "opentv": {
      "serverUrl": "http://127.0.0.1:41730/mcp"
    }
  }
}
```

**Generic Stdio MCP (works in any MCP client without starting the web server first)**:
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

Fetch ready-to-paste configs for **Cursor** and **OpenCode** via `GET /api/mcp/config` or the in-app **Plugins & Extensions** view.

</details>

<details>
<summary><strong>Tech Stack, Source Map &amp; Automated Verification Gate</strong></summary>

| Layer | Technology | Entry Points |
| --- | --- | --- |
| **Studio UI** | React 19, TypeScript 5.9, Vite 6, `@xyflow/react` v12, Zustand | [`web/src/App.tsx`](web/src/App.tsx) · [`CanvasWorkspace.tsx`](web/src/components/canvas/CanvasWorkspace.tsx) · [`StoryboardView.tsx`](web/src/components/storyboard/StoryboardView.tsx) |
| **Backend & Workflow Engine** | Node.js 22.18+, Hono 5, SSE EventBus, FFmpeg/FFprobe | [`server/index.ts`](server/index.ts) · [`server/workflows/executor.ts`](server/workflows/executor.ts) · [`server/media/ffmpeg.ts`](server/media/ffmpeg.ts) |
| **Multimodal Gateway** | OpenDesign (`vela`) + AtlasCloud (`631+`) + Fal + WaveSpeed + OpenAI-compatible | [`server/providers/`](server/providers/) · [`shared/model-presets.ts`](shared/model-presets.ts) |
| **MCP & Local Agents** | `@modelcontextprotocol/sdk` (Stdio + Streamable HTTP `/mcp`) + CLI Discovery | [`mcp/index.ts`](mcp/index.ts) · [`server/mcp/tools.ts`](server/mcp/tools.ts) · [`server/agents/discovery.ts`](server/agents/discovery.ts) |
| **Desktop Shell** | Electron + Loopback Sidecar + Native Folder Picker | [`desktop/src/main.ts`](desktop/src/main.ts) · [`desktop/electron-builder.yml`](desktop/electron-builder.yml) |

Full verification suite (documented in [`docs/PRODUCT_SPEC.md`](docs/PRODUCT_SPEC.md), [`docs/REFERENCES.md`](docs/REFERENCES.md), and [`docs/TEST_CASES.md`](docs/TEST_CASES.md)):

```sh
# Full TypeScript checks (server, shared, mcp, tests, web, desktop)
npm run typecheck
npx tsc -p desktop/tsconfig.json --noEmit

# Production Vite build
npm run build

# Automated test suites (unit, provider-live, mcp-agent, e2e-dramas, reference-scenarios)
npm test
npm run test:scenarios

# Headless Chromium E2E UI verification (1440×900, 900×720, 540×780 — Dark & Light)
npm run test:e2e

# Complete release gate (typecheck + desktop + build + tests + Chrome E2E + hygiene/secret scans)
npm run verify:release
```

</details>

---

<a id="community"></a>

## 🤝 Build OpenTV Together

OpenTV is open source under **Apache-2.0**. Contributions of all kinds are welcome — from viral short-drama templates and director skills to local model runners and document plugins:

| Contribution | What to Include |
| --- | --- |
| **Short Drama & Motion Comic Templates** | Reusable multi-node canvas JSON + prompt & entity definitions in `server/projects/templates.ts` |
| **Director & Style Skills** | Focused `SKILL.md` playbooks under `skills/` (casting, micro-expressions, cinema aesthetics, UGC ads) |
| **Model & Local Runtime Adapters** | New BYOK providers or local inference adapters (e.g., local MiniMax H3, ComfyUI, 3D engines) |
| **Document & Ecosystem Plugins** | Connectors for Feishu/Lark Docs, Notion, or external asset/3D pipelines (Blender / Rust Sculta) |

[Open an Issue](https://github.com/nexu-io/opentv/issues) · [Join Discord](https://discord.com/invite/M7NnHS9gNa) · [Follow @OpenDesignHQ](https://x.com/OpenDesignHQ) · [Follow @OpenDesignDevs](https://x.com/OpenDesignDevs)

### OpenDesign Open-Source Creative Ecosystem

- **[OpenDesign](https://github.com/nexu-io/open-design)** — The 1st collaborative AI design agent workspace.
- **[OpenMotion](https://github.com/nexu-io/openmotion)** — The open-source Claude Motion & CapCut alternative for agentic motion graphics.
- **[OpenGame](https://github.com/nexu-io/opengame)** — The Super Game Agent for 3D games, viral mini-games & playable ads.
- **[OpenTV](https://github.com/nexu-io/opentv)** — The open-source LibTV & Higgsfield alternative for AI video, short dramas & motion comics.

---

## 🙏 Acknowledgements

OpenTV builds on insights from the open-source AI creative tooling community (full architecture comparison in [`docs/REFERENCES.md`](docs/REFERENCES.md)):

- **[OpenDesign](https://github.com/nexu-io/open-design)** & **[OpenGame](https://github.com/nexu-io/opengame)** — Dual-mode OpenDesign (`vela`) + BYOK provider gateway, Electron sidecar architecture, Stdio/HTTP MCP patterns, and BYOA local agent orchestration.
- **LibTV** — Inspiration for the dark cinema infinite-canvas workspace, dual-row browser chrome, 6-tab Material Square, floating Node Parameter Dock, and Storyboard ergonomics.
- **BeefTV**, **Nomi**, **Toonflow-app**, **WaooWaoo**, **Video-Canvas**, **Open-AI-Canvas**, and **Infinite-Canvas** — Pioneering AI drama pipelines, persistent character identity, comic-to-video workflows, multi-take storyboards, and spatial graph editing.

## Contributors

Thanks to everyone contributing code, drama templates, director skills, feedback, and issues.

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

[Apache-2.0](LICENSE)
