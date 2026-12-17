import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { launchOptions } from './fixture.mjs';
import { launchPackaged } from './launch.mjs';
import { until } from './lifecycle.mjs';
import { mkdirSync } from 'node:fs';

export async function checkPair(installer, target) {
  const { work } = target;
  const dir = join(work, 'candidate');
  const channel = { ...launchOptions('', work).env, OPENTV_API_ENV: 'prod', OPENTV_UPDATE_CHANNEL: 'test' };
  const cwd = resolve('desktop');
  const run = (...args) => execFileSync(process.execPath,args,{cwd,env:channel,stdio:'inherit'});
  run('scripts/build.mjs');
  run('node_modules/electron-builder/cli.js','--win','nsis','--x64','--publish','never','-c.directories.output=pair');
  const setup = join(cwd,'pair',readdirSync(join(cwd,'pair')).find(f=>f.endsWith('-setup.exe')));
  const programs = join(execFileSync('pwsh',['-NoProfile','-Command','$env:APPDATA'],{encoding:'utf8'}).trim(), 'Microsoft/Windows/Start Menu/Programs');
  function check(root, name, id) {
    const exe = join(root, 'OpenTV.exe');
    const link = join(programs,name+'.lnk');
    const data = JSON.parse(execFileSync('pwsh',['-NoProfile','-Command',`
      $shell=New-Object -ComObject Shell.Application
      $item=$shell.NameSpace($env:PROGS).ParseName($env:SHORT)
      @{target=$item.GetLink.Path; id=$item.ExtendedProperty('System.AppUserModel.ID'); product=(Get-Item $env:BINARY).VersionInfo.ProductName} |ConvertTo-Json -Compress
    `],{encoding:'utf8',env:{...channel,PROGS:programs,SHORT:name+'.lnk',BINARY:exe}}));
    console.log(name,data);
    assert.equal(data.product,name);
    assert.equal(data.target.toLowerCase(),exe.toLowerCase());
    assert.equal(data.id,id);
    return [createHash('sha256').update(readFileSync(link)).digest('hex'),statSync(link).mtimeMs];
  }
  async function toast(root, label) {
    const home=join(work,label);
    const opts=launchOptions(join(root,'OpenTV.exe'),home);
    opts.env.QA_TOAST=join(home,'result.txt');
    for(const d of [home,opts.env.APPDATA,opts.env.LOCALAPPDATA]) mkdirSync(d,{recursive:true});
    const app=await launchPackaged(opts);
    try {
      mkdirSync(channel.OPENTV_E2E_SCREENSHOTS,{recursive:true});
      await app.page.screenshot({path:join(channel.OPENTV_E2E_SCREENSHOTS,label+'.png')});
      const result=await until(()=>readFileSync(opts.env.QA_TOAST,'utf8'),25000);
      console.log('TOAST',label,result);
      assert.equal(result,'shown');
    } finally { await app.close(); }
  }
  assert.equal(channel.OPENTV_DISPOSABLE_USER,'1');
  await target.install();
  const stable=()=>check(target.root,'OpenTV','io.opentv.desktop');
  const candidate=()=>check(dir,'OpenTV Candidate','io.opentv.desktop.candidate');
  console.log('NSIS stable',stable());
  execFileSync(setup,['/S','/currentuser','/D='+dir],{timeout:120000});
  console.log('NSIS candidate',candidate());
  const before=stable();
  await toast(dir,'testToast');
  const after=stable();
  console.log('STABLE before and after candidate',before,after);
  assert.deepEqual(after,before);
  const beforeCandidate=candidate();
  await toast(target.root,'stableToast');
  console.log('Stable after own registration',stable());
  assert.deepEqual(candidate(),beforeCandidate);
  console.log('PASS both installed, two native show events, peer links identical');
}
