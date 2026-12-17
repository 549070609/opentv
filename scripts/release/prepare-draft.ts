import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { partial, rollout } from './channel.ts';
import { assemble } from './assemble.ts';
import { sums, versionOf } from './manifest.ts';
import { driverError, driverStep, requireUpgradeDriver } from './check-upgrade-driver.ts';

type Run = {
  id: number; path: string; event: string; status: string; conclusion: string;
  head_branch?: string; display_title?: string; updated_at?: string; head_sha: string; head_repository: { full_name: string };
};

export function candidateCommit(run: Run, repo: string, id: string) {
  if (String(run.id) !== id || run.head_repository.full_name !== repo ||
      run.path !== '.github/workflows/desktop-candidate.yml' || run.event !== 'workflow_dispatch' ||
      run.status !== 'completed' || run.conclusion !== 'success' || !/^[0-9a-f]{40}$/.test(run.head_sha)) {
    throw new Error('Expected a successful Desktop candidates run in this repository');
  }
  return run.head_sha;
}

type Job = { conclusion: string; steps: { name: string; conclusion: string }[] };

export function checkPublication(run: Run, jobs: Job[], workflowRef: string, dryRun: boolean, prerelease = false) {
  if ((!dryRun && workflowRef !== 'refs/heads/main') || run.head_branch !== 'main') {
    throw new Error('CI publication requires a main candidate and must run from main');
  }
  // A successful candidate alone can be unsigned or skip notarization.
  const count = (...names: string[]) => jobs.filter(job => job.conclusion === 'success' &&
    names.every(name => job.steps.some(step => step.name === name && step.conclusion === 'success'))).length;
  const mac = 'Sign and notarize macOS app and DMG';
  const windows = 'Verify NSIS installer and every installed Windows executable and DLL';
  if (count(mac) !== 2 || count(windows) !== 1) {
    throw new Error('CI publication requires both notarized Macs and verified Windows signing');
  }
  if (!dryRun && (count(mac, 'Smoke test the packaged macOS UI') !== 2 ||
      count(windows, 'Smoke test the installed Windows UI') !== 1)) {
    throw new Error('Publication requires successful UI smoke tests on both notarized Macs and signed Windows');
  }
  if (!prerelease && !dryRun) {
    const packages = jobs.filter(job => job.steps.some(step =>
      step.name === 'Upload candidates and update metadata' && step.conclusion === 'success'));
    if (packages.length < 3 || packages.some(job =>
      ['Attest desktop build provenance', 'Attest desktop SBOM'].some(name =>
        !job.steps.some(step => step.name === name && step.conclusion === 'success')))) {
      throw new Error('Stable publication requires build provenance and SBOM attestations on every platform');
    }
  }
}

function checkReleaseEvidence(candidate: Run, prerelease: boolean, api: (path: string) => string) {
  const sha = candidate.head_sha;
  const requireJobs = (workflow: string, event: 'push' | 'workflow_dispatch', label: string, title?: string) => {
    // A dispatch runs at the current main tip. Its validated candidate run ID
    // identifies the exact artifacts, even if main advanced during the build.
    const query = `event=${event}&branch=main&per_page=100` + (event === 'push' ? `&head_sha=${sha}` : '');
    let latest: Run | undefined;
    for (let page = 1; ; page++) {
      const result: { workflow_runs: Run[]; total_count: number } =
        JSON.parse(api(`actions/workflows/${workflow}/runs?${query}&page=${page}`));
      // Select before checking success so an older green run cannot mask a failed rerun.
      latest = result.workflow_runs.find(run => !title || run.display_title === title);
      if (latest || result.workflow_runs.length < 100 || page * 100 >= result.total_count) break;
    }
    if (latest?.status !== 'completed' || latest.conclusion !== 'success' || (event === 'push' && latest.head_sha !== sha) ||
        latest.head_branch !== 'main' || latest.head_repository?.full_name !== candidate.head_repository.full_name ||
        latest.path !== `.github/workflows/${workflow}` || latest.event !== event) {
      throw new Error(`${label} must pass on main for candidate commit ${sha}`);
    }
    const jobs: (Job & { name: string; started_at: string })[] =
      JSON.parse(api(`actions/runs/${latest.id}/jobs?per_page=100`)).jobs;
    console.log(`Checking ${label} in run ${latest.id} at ${latest.head_sha} for candidate commit ${sha}`);
    return jobs;
  };
  const ci = requireJobs('ci.yml', 'push', 'OpenTV checks');
  if (!ci.some(job => job.name === 'OpenTV checks' && job.conclusion === 'success')) {
    throw new Error(`OpenTV checks must pass on ${sha}`);
  }
  if (prerelease) return;

  requireUpgradeDriver();
  const label = `Desktop upgrade for candidate ${candidate.id}`;
  const upgrades = requireJobs('desktop-install-check.yml', 'workflow_dispatch', label,
    `Desktop install check · ${candidate.id}`);
  const baseline = JSON.parse(api('releases/latest')).id;
  if (!Number.isSafeInteger(baseline) || baseline < 1) throw new Error('Invalid latest stable release ID');
  // A rebuilt candidate keeps its run ID. Both platforms must have tested the new build.
  // An Intel rehearsal can supplement, but cannot replace, the arm64 check.
  const checks = upgrades.filter(job => job.name.startsWith('Verify '));
  if (checks.some(job => !job.steps.some(step => step.name === driverStep && step.conclusion === 'success'))) {
    throw new Error(driverError);
  }
  if (!checks.some(job => job.name.startsWith('Verify windows-')) ||
      !checks.some(job => job.name.startsWith('Verify macos-') && !job.name.includes('-intel ')) ||
      !checks.every(job => job.name.endsWith(` from release ${baseline}`) && job.conclusion === 'success' &&
        Date.parse(job.started_at) >= Date.parse(candidate.updated_at ?? '') &&
        job.steps.some(step => step.name === 'Check installation or real upgrade' && step.conclusion === 'success'))) {
    throw new Error(`${label} must pass on Windows and macOS from release ${baseline} after the latest build at ${sha}`);
  }
}

if (import.meta.main) {
  const env = process.env;
  const percentage = rollout(env.STAGING_PERCENTAGE, env.MAC_PERCENTAGE, env.WINDOWS_PERCENTAGE);
  if (partial(percentage) && env.PUBLISH_AND_SYNC !== 'true') throw new Error('Staging requires publish_and_sync');
  const repo = env.GITHUB_REPOSITORY!;
  const id = env.CANDIDATE_RUN_ID!;
  const tag = env.RELEASE_TAG!;
  const version = versionOf(tag);
  if (!/^[1-9]\d*$/.test(id)) throw new Error('Invalid candidate run ID');
  const api = (path: string) => execFileSync('gh', ['api', `repos/${repo}/${path}`], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  const run: Run = JSON.parse(api(`actions/runs/${id}`));
  const sha = candidateCommit(run, repo, id);
  if (env.PRERELEASE !== 'true' || env.PUBLISH_AND_SYNC === 'true') {
    const { jobs } = JSON.parse(api(`actions/runs/${id}/jobs?per_page=100`));
    const dryRun = env.DRY_RUN === 'true';
    const prerelease = env.PRERELEASE === 'true';
    checkPublication(run, jobs, env.GITHUB_REF!, dryRun, prerelease);
    if (!dryRun) checkReleaseEvidence(run, prerelease, api);
  }
  const pkg = JSON.parse(api(`contents/desktop/package.json?ref=${sha}`));
  if (JSON.parse(Buffer.from(pkg.content, 'base64').toString()).version !== version) {
    throw new Error(`Desktop version at ${sha} does not match ${tag}`);
  }

  const temp = env.RUNNER_TEMP!;
  const source = join(temp, 'candidates');
  const output = join(temp, 'assets');
  if (env.NOTES_PATH) {
    // Read only a blob from the checked-out revision, never a runner file or a symlink target.
    const notes = execFileSync('git', ['cat-file', 'blob', `HEAD:${env.NOTES_PATH}`]);
    writeFileSync(join(temp, 'notes.md'), notes);
  }
  execFileSync('gh', ['run', 'download', id, '--repo', repo, '--dir', source], { stdio: 'inherit' });
  await assemble(source, output, { tag, prerelease: env.PRERELEASE === 'true', dryRun: env.DRY_RUN === 'true' });
  const checksums = readFileSync(join(output, sums), 'utf8');
  const summary = [`### ${tag} from candidate ${id} at ${sha}`, '', '```', checksums.trim(), '```', '',
    'Keep all GitHub assets for installed clients.', ''].join('\n');
  console.log(summary);
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, summary);
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `sha=${sha}\n`);
}
