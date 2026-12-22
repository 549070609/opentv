param([ValidateSet('Block','Remove')] [string]$Action, [string]$Root, [string]$Group)
$ErrorActionPreference = 'Stop'
if ($Group -notmatch '^OpenTV-Sculta-[a-f0-9-]{36}$') { throw 'Invalid rule group' }
if ($Action -eq 'Remove') {
  Get-NetFirewallRule -Group $Group -ErrorAction SilentlyContinue | Remove-NetFirewallRule
  return
}

# Windows program rules are per image, not inherited by child processes.
$programs = @(Get-ChildItem -LiteralPath $Root -Recurse -File -Filter '*.exe')
if (!$programs.Count) { throw 'No installed executables' }
$remote = @('0.0.0.0-126.255.255.255','128.0.0.0-255.255.255.255','::2-ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff')
foreach ($program in $programs) {
  New-NetFirewallRule -Group $Group -DisplayName "$Group $($program.Name)" -Profile Any -Direction Outbound -Action Block -Program $program.FullName -RemoteAddress $remote | Out-Null
  Write-Output "Blocked outbound IPv4 and IPv6 except loopback for $($program.Name)"
}
