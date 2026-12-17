import type { SupportedMcpHost } from './hosts.ts';

export interface HostInstallRecord {
  pendingSkills?: boolean;
  // A sibling disconnected but left shared skills here. Cleanup only, never sync.
  retainedSkillsDirectory?: string;
  snapshot?: string;
  createdConfig?: boolean;
  written?: string;
  entryHash?: string;
  restoreEntry?: boolean;
  transport: 'stdio' | 'http';
  configFile?: string;
  skillsDirectory?: string;
  launcherPath: string;
  endpoint?: string;
  updatedAt: string;
}

export interface OpenTvInstallState {
  managedBy: string;
  repoRoot: string;
  launcherPath: string;
  projectsDir: string;
  appVersion?: string;
  lastSyncedAt?: string;
  lastAutoConnectAt?: string;
  autoConnectedHosts?: string[];
  dismissedHosts?: string[];
  launcherHash?: string;
  // Read-only references restored on uninstall. Never treat these as owned.
  launcherReferences?: { host: SupportedMcpHost; configFile: string }[];
  preparedHosts?: string[];
  autoConnectDisabled?: boolean;
  startupSkillConsent?: boolean;
  hosts: Record<string, HostInstallRecord>;
}

export interface BootstrapMcpHostsOptions {
  repoRoot?: string;
  home?: string;
  projectsDir?: string;
  endpoint?: string;
  appVersion?: string;
  installSkills?: boolean;
  dryRun?: boolean;
  platform?: NodeJS.Platform;
  execPath?: string;
  nodeBinary?: string;
  env?: NodeJS.ProcessEnv;
  exists?: (candidate: string) => boolean;
  isExecutable?: (candidate: string) => boolean;
  applicationsDirs?: string[];
}

export interface BootstrapMcpHostsResult {
  bootstrapped: boolean;
  dryRun?: boolean;
  skippedTranslocated?: boolean;
  skippedEphemeralMount?: boolean;
  reason?: string;
  detectedHosts: SupportedMcpHost[];
  connectedHosts: SupportedMcpHost[];
  alreadyConnectedHosts: SupportedMcpHost[];
  skippedDismissedHosts: SupportedMcpHost[];
  skippedConflictHosts: SupportedMcpHost[];
  failedHosts?: SupportedMcpHost[];
  updatedSkills: string[];
  skippedSkills: string[];
}
