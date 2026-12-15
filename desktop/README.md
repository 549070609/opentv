# Unsigned Linux x64 candidate

From the repository root on Linux x64 with Node 24 and npm, run

```sh
npm ci
npm --prefix desktop ci
npm --prefix desktop run typecheck
npm --prefix desktop run pack:linux
```

This produces `desktop/release/linux-unpacked/opentv` and
`desktop/release/OpenTV-0.1.0-linux-x86_64.AppImage`. Use `pack:dir` to skip
the AppImage. The first build downloads Electron and builder tools.
No signing or publishing is required.

The main process launches the packaged Electron binary in Node mode on
loopback. The ESM server, MCP entry and their shared dependencies live
in `resources/app-server` alongside the web build and skills. No system
Node is needed to run the UI. The manual MCP **stdio** command uses Node. The managed launcher
can fall back to Electron in Node mode while the installation is available. The optional
OpenDesign account CLI and FFmpeg executables are not shipped.

## Headless verification

Use a Linux host with Electron's shared libraries (including GTK 3, NSS
and ALSA). The smoke test uses Chromium's headless Ozone backend, a
temporary home and an empty PATH. It checks the packaged renderer, folder
picker button and bridge, HTTP and stdio MCP handshakes, runtime state,
media status in Settings → Privacy, project API
and canvas, then closes the window, checks the sidecar PID and repeats
with the saved project after a full restart.

On a host without FFmpeg in the standard locations, run twice

```sh
npm --prefix desktop run smoke:linux
npm --prefix desktop run smoke:linux
```

To check the installed state, supply both absolute paths

```sh
FFMPEG_PATH=/path/to/ffmpeg FFPROBE_PATH=/path/to/ffprobe npm --prefix desktop run smoke:linux -- --media
```

On an isolated test machine that disallows unprivileged user namespaces,
append `-- --no-sandbox` to the default test or `--no-sandbox` after
`--media`. This flag applies only to the test launch. Keep sandboxing on
for distribution. The test does not interact with a native file dialog.

## Other platforms still to verify

- macOS — sign the app and helpers with Developer ID, check hardened
  runtime entitlements for Electron's JIT and the Node-mode helper,
  verify the RunAsNode fuse, notarize, staple and test both architectures.
- Windows — build and test NSIS installation, upgrade and uninstall,
  verify sidecar shutdown and paths with spaces. Unsigned packages can
  trigger SmartScreen and unknown-publisher warnings.
