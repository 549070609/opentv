import { useState } from 'react';
import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Plug,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { Button } from 'open-design-ui/button';
import { cn } from 'open-design-ui/cn';
import { api, type McpCheckResponse } from '../../api/client';
import { useAppStore, useI18n } from '../../store/useAppStore';

const BUILT_IN_SKILLS = [
  {
    id: 'opentv-director',
    name: 'opentv-director',
    titleZh: 'OpenTV 无限画布导演技能',
    titleEn: 'OpenTV Canvas Director Skill',
    descZh: '将自然语言创意直接转化为画布节点工作流（文本 -> 分镜 -> 关键帧 -> 视频 -> 配音 -> FFmpeg 合成）。',
    descEn: 'Convert natural language ideas into wired canvas DAG workflows and run generation via MCP.',
  },
  {
    id: 'opentv-short-drama',
    name: 'opentv-short-drama',
    titleZh: '9:16 竖屏短剧全流程技能',
    titleEn: '9:16 Vertical Short Drama Playbook',
    descZh: '3秒黄金钩子开场、角色一致性、H3/HappyWan 低成本生视频与竖屏字幕安全区排版。',
    descEn: 'End-to-end vertical short drama pipeline with 3s viral hooks, H3/HappyWan clips, and FFmpeg merge.',
  },
  {
    id: 'opentv-comic-drama',
    name: 'opentv-comic-drama',
    titleZh: '国风/二次元漫剧制作技能',
    titleEn: 'Motion Comic Production Playbook',
    descZh: '小说/脚本拆解 -> Nano Banana 3 / GPT Image 2.6 定妆与条漫帧 -> 动效视频与旁白成片。',
    descEn: 'Novel-to-comic pipeline using Nano Banana 3 character sheets, dynamic panels, and voiceover.',
  },
];

export function PluginsView() {
  const t = useI18n();
  const locale = useAppStore((s) => s.locale);
  const mcpConfig = useAppStore((s) => s.mcpConfig);
  const localAgents = useAppStore((s) => s.localAgents);
  const refreshAgents = useAppStore((s) => s.refreshAgents);
  const refreshMcpConfig = useAppStore((s) => s.refreshMcpConfig);
  const openModal = useAppStore((s) => s.openModal);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [checkingMcp, setCheckingMcp] = useState(false);
  const [mcpCheck, setMcpCheck] = useState<McpCheckResponse | null>(null);
  const [mcpCheckError, setMcpCheckError] = useState<string | null>(null);
  const [setupTransport, setSetupTransport] = useState<'stdio' | 'http'>('stdio');
  const [installingHostId, setInstallingHostId] = useState<string | null>(null);
  const [hostInstallStatus, setHostInstallStatus] = useState<
    Record<string, { ok: boolean; message: string }>
  >({});

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // ignore
    }
  };

  const runMcpSelfCheck = async () => {
    setCheckingMcp(true);
    setMcpCheckError(null);
    try {
      const result = await api.checkMcpConnection('both');
      setMcpCheck(result);
    } catch (error) {
      setMcpCheckError(error instanceof Error ? error.message : String(error));
    } finally {
      setCheckingMcp(false);
    }
  };

  const installToHost = async (clientId: string, hostId: string) => {
    setInstallingHostId(clientId);
    try {
      const res = await api.setupMcpHost({
        host: hostId,
        transport: setupTransport,
        installSkills: true,
        verify: true,
      });
      const verified = res.verification?.ok;
      const toolCount = res.verification?.toolCount;
      const target = res.setup.configFile ?? res.setup.launcherPath;
      setHostInstallStatus((prev) => ({
        ...prev,
        [clientId]: {
          ok: res.setup.ok && verified !== false,
          message:
            locale === 'zh-CN'
              ? verified
                ? `已写入 ${target}（真实握手通过，${toolCount ?? 22} 个工具）`
                : `已写入 ${target}${res.verification?.error ? `；握手提示：${res.verification.error}` : ''}`
              : verified
                ? `Configured ${target} (handshake verified, ${toolCount ?? 22} tools)`
                : `Configured ${target}${res.verification?.error ? `; probe: ${res.verification.error}` : ''}`,
        },
      }));
    } catch (error) {
      setHostInstallStatus((prev) => ({
        ...prev,
        [clientId]: {
          ok: false,
          message: error instanceof Error ? error.message : String(error),
        },
      }));
    } finally {
      setInstallingHostId(null);
    }
  };

  const clients = mcpConfig?.clients ?? [
    {
      id: 'claude-code',
      hostId: 'claude',
      name: 'Claude Code',
      format: 'json' as const,
      pathHint: '~/.claude.json',
      setupCommand: 'npm run setup -- --host claude',
      configText: JSON.stringify(
        {
          mcpServers: {
            opentv: {
              type: 'http',
              url: mcpConfig?.endpoint ?? 'http://127.0.0.1:41730/mcp',
            },
          },
        },
        null,
        2,
      ),
    },
    {
      id: 'codex',
      hostId: 'codex',
      name: 'Codex CLI',
      format: 'toml' as const,
      pathHint: '~/.codex/config.toml',
      setupCommand: 'npm run setup -- --host codex',
      configText: `[mcp_servers.opentv]\nurl = "${mcpConfig?.endpoint ?? 'http://127.0.0.1:41730/mcp'}"\ntool_timeout_sec = 1200`,
    },
    {
      id: 'antigravity',
      hostId: 'agy',
      name: 'Antigravity',
      format: 'json' as const,
      pathHint: '~/.gemini/config/mcp_config.json',
      setupCommand: 'npm run setup -- --host agy',
      configText: JSON.stringify(
        {
          mcpServers: {
            opentv: {
              url: mcpConfig?.endpoint ?? 'http://127.0.0.1:41730/mcp',
              timeoutSeconds: 1200,
            },
          },
        },
        null,
        2,
      ),
    },
    {
      id: 'cursor',
      hostId: 'cursor',
      name: 'Cursor',
      format: 'json' as const,
      pathHint: '~/.cursor/mcp.json',
      setupCommand: 'npm run setup -- --host cursor',
      configText: JSON.stringify(
        {
          mcpServers: {
            opentv: {
              url: mcpConfig?.endpoint ?? 'http://127.0.0.1:41730/mcp',
            },
          },
        },
        null,
        2,
      ),
    },
  ];

  const [activeClientId, setActiveClientId] = useState<string>(clients[0]?.id ?? 'claude-code');
  const activeClient = clients.find((c) => c.id === activeClientId) ?? clients[0];

  const endpointUrl = mcpConfig?.endpoint ?? 'http://127.0.0.1:41730/mcp';
  const stdioCmd = mcpConfig?.stdioCommand ?? 'npm run mcp --silent';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }} data-testid="plugins-view">
      <div className="otv-page-header">
        <div>
          <h1 className="otv-page-title">{t.plugins.title}</h1>
          <div className="otv-page-subtitle">{t.plugins.subtitle}</div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexShrink: 0, flexWrap: 'wrap' }}>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            loading={checkingMcp}
            icon={checkingMcp ? undefined : <ShieldCheck size={14} aria-hidden="true" />}
            onClick={() => void runMcpSelfCheck()}
            data-testid="mcp-self-check-btn"
          >
            <span>
              {locale === 'zh-CN'
                ? checkingMcp
                  ? '握手中...'
                  : '真实握手自检'
                : checkingMcp
                  ? 'Checking...'
                  : 'Verify MCP'}
            </span>
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            icon={<RefreshCw size={14} aria-hidden="true" />}
            onClick={() => {
              void refreshAgents();
              void refreshMcpConfig();
            }}
          >
            <span>{t.app.refresh}</span>
          </Button>
          <Button
            type="button"
            variant="primary"
            size="lg"
            icon={<Bot size={14} aria-hidden="true" />}
            onClick={() => openModal('settings', 'agents')}
          >
            <span>{t.settings.creativeAgent}</span>
          </Button>
        </div>
      </div>

      {/* Real Handshake Self-Check Result */}
      {(mcpCheck || mcpCheckError) && (
        <div className="otv-card otv-card-pad" style={{ gap: 10 }} data-testid="mcp-self-check-result">
          <div className="otv-form-row">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {mcpCheck?.ok && !mcpCheckError ? (
                <CheckCircle2 size={15} style={{ color: 'var(--otv-success)' }} />
              ) : (
                <AlertCircle size={15} style={{ color: 'var(--otv-danger)' }} />
              )}
              <strong>
                {locale === 'zh-CN'
                  ? mcpCheck?.ok && !mcpCheckError
                    ? 'MCP 真实协议握手自检通过（initialize → tools/list → resources/list → probe）'
                    : 'MCP 自检发现异常（敏感凭据已自动脱敏）'
                  : mcpCheck?.ok && !mcpCheckError
                    ? 'MCP Real Handshake Passed (initialize → tools/list → resources/list → probe)'
                    : 'MCP Self-Check Failed (secrets redacted)'}
              </strong>
            </div>
            {mcpCheck?.checkedAt && (
              <span className="otv-subtle" style={{ fontSize: 11 }}>
                {new Date(mcpCheck.checkedAt).toLocaleTimeString()}
              </span>
            )}
          </div>
          {mcpCheckError && (
            <div className="otv-muted" style={{ fontSize: 12, color: 'var(--otv-danger)' }}>
              {mcpCheckError}
            </div>
          )}
          {mcpCheck && (
            <div className="otv-grid-2">
              {(['http', 'stdio'] as const).map((kind) => {
                const probe = mcpCheck[kind];
                if (!probe) return null;
                return (
                  <div
                    key={kind}
                    style={{
                      padding: 10,
                      borderRadius: 8,
                      background: 'var(--otv-surface-2)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                      fontSize: 12,
                    }}
                  >
                    <div className="otv-form-row">
                      <strong>{kind === 'http' ? 'Streamable HTTP (/mcp)' : 'Stdio MCP (mcp/index.ts)'}</strong>
                      <span className={`otv-badge ${probe.ok ? 'otv-badge-success' : ''}`}>
                        {probe.ok
                          ? `${probe.toolCount ?? 0} tools · ${probe.latencyMs}ms`
                          : probe.code ?? 'FAILED'}
                      </span>
                    </div>
                    {probe.ok ? (
                      <div className="otv-subtle" style={{ fontSize: 11 }}>
                        {probe.serverName} {probe.serverVersion ?? ''} · {probe.resourceCount ?? 0} resources
                        {typeof probe.projectCount === 'number' ? ` · ${probe.projectCount} projects` : ''}
                      </div>
                    ) : (
                      <div style={{ fontSize: 11, color: 'var(--otv-danger)', wordBreak: 'break-word' }}>
                        {probe.error}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Compact Endpoint & Stdio Bar */}
      <div className="otv-grid-2">
        <div className="otv-card otv-card-pad" style={{ gap: 10 }}>
          <div style={{ fontWeight: 600, fontSize: 13 }}>{t.plugins.mcpEndpoint}</div>
          <div className="otv-kv-copy">
            <code title={endpointUrl}>{endpointUrl}</code>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              icon={copiedId === 'endpoint' ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
              onClick={() => void copyText('endpoint', endpointUrl)}
            >
              <span>{copiedId === 'endpoint' ? t.app.copied : t.app.copy}</span>
            </Button>
          </div>
        </div>

        <div className="otv-card otv-card-pad" style={{ gap: 10 }}>
          <div style={{ fontWeight: 600, fontSize: 13 }}>{t.plugins.stdioCommand}</div>
          <div className="otv-kv-copy">
            <code title={stdioCmd}>{stdioCmd}</code>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              icon={copiedId === 'stdio' ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
              onClick={() => void copyText('stdio', stdioCmd)}
            >
              <span>{copiedId === 'stdio' ? t.app.copied : t.app.copy}</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Unified Tabbed MCP Client Setup Card */}
      {activeClient && (
        <section className="otv-card otv-card-pad" style={{ gap: 14 }}>
          <div className="otv-form-row" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <Plug size={15} className="otv-accent-text" aria-hidden="true" />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>
                  {locale === 'zh-CN' ? '一键接入外部编码 Agent (MCP)' : 'Connect External Coding Agents (MCP)'}
                </div>
                {activeClient.pathHint && (
                  <div className="otv-subtle" style={{ fontSize: 11.5, marginTop: 1 }}>
                    {locale === 'zh-CN' ? '配置文件：' : 'Config file: '}
                    <span style={{ fontFamily: 'var(--otv-font-mono)' }}>{activeClient.pathHint}</span>
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <Button
                type="button"
                variant={setupTransport === 'stdio' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setSetupTransport('stdio')}
              >
                {locale === 'zh-CN' ? '受管 Stdio' : 'Managed Stdio'}
              </Button>
              <Button
                type="button"
                variant={setupTransport === 'http' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setSetupTransport('http')}
              >
                HTTP (:41730)
              </Button>
              <Button
                type="button"
                variant="primary"
                size="lg"
                loading={installingHostId === activeClient.id}
                disabled={installingHostId !== null}
                icon={installingHostId === activeClient.id ? undefined : <Download size={13} aria-hidden="true" />}
                onClick={() => void installToHost(activeClient.id, activeClient.hostId ?? activeClient.id)}
                data-testid="mcp-install-host-btn"
              >
                <span>
                  {locale === 'zh-CN'
                    ? installingHostId === activeClient.id
                      ? '写入中...'
                      : '一键写入配置'
                    : installingHostId === activeClient.id
                      ? 'Installing...'
                      : 'One-Click Install'}
                </span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                icon={copiedId === activeClient.id ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                onClick={() => void copyText(activeClient.id, activeClient.configText)}
              >
                <span>{copiedId === activeClient.id ? t.app.copied : t.plugins.copyConfig}</span>
              </Button>
            </div>
          </div>

          <div className="otv-seg-tabs" role="tablist" aria-label="MCP Clients">
            {clients.map((client) => (
              <Button
                key={client.id}
                type="button"
                variant="plain"
                role="tab"
                aria-selected={client.id === activeClient.id}
                className={cn('otv-seg-tab', client.id === activeClient.id && 'active')}
                onClick={() => setActiveClientId(client.id)}
              >
                {client.name}
              </Button>
            ))}
          </div>

          {hostInstallStatus[activeClient.id] && (
            <div
              style={{
                fontSize: 12,
                padding: '7px 10px',
                borderRadius: 6,
                background: hostInstallStatus[activeClient.id]!.ok
                  ? 'var(--otv-success-soft)'
                  : 'var(--otv-danger-soft)',
                color: hostInstallStatus[activeClient.id]!.ok
                  ? 'var(--otv-success)'
                  : 'var(--otv-danger)',
                wordBreak: 'break-word',
              }}
            >
              {hostInstallStatus[activeClient.id]!.message}
            </div>
          )}

          <pre className="otv-code-block">{activeClient.configText}</pre>
        </section>
      )}

      {/* Local Agent CLI Status */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{t.plugins.localAgents}</h2>
        <div className="otv-grid-3">
          {localAgents.map((agent) => (
            <div key={agent.id} className="otv-card otv-card-pad" style={{ gap: 8 }}>
              <div className="otv-form-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <Terminal size={15} className="otv-muted" />
                  <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {agent.label}
                  </strong>
                </div>
                <span className={`otv-badge ${agent.installed ? 'otv-badge-success' : ''}`}>
                  {agent.installed ? t.plugins.installed : t.plugins.notInstalled}
                </span>
              </div>
              <div
                className="otv-subtle"
                style={{
                  fontSize: 11,
                  fontFamily: 'var(--otv-font-mono)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {agent.bin} {agent.version ? `· ${agent.version}` : ''}
              </div>
              {agent.description && (
                <div className="otv-muted" style={{ fontSize: 12, lineHeight: 1.5 }}>{agent.description}</div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Built-in Skills */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{t.plugins.builtInSkills}</h2>
        <div className="otv-grid-3">
          {BUILT_IN_SKILLS.map((sk) => (
            <div key={sk.id} className="otv-card otv-card-pad" style={{ gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={15} style={{ color: 'var(--otv-cyan)', flexShrink: 0 }} />
                <strong style={{ fontSize: 13 }}>{locale === 'zh-CN' ? sk.titleZh : sk.titleEn}</strong>
              </div>
              <div className="otv-subtle" style={{ fontSize: 11, fontFamily: 'var(--otv-font-mono)' }}>
                skills/{sk.name}/SKILL.md
              </div>
              <div className="otv-muted" style={{ fontSize: 12, lineHeight: 1.5 }}>
                {locale === 'zh-CN' ? sk.descZh : sk.descEn}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
