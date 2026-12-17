import {execFileSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {launchOptions} from './fixture.mjs';
import {launchPackaged} from './launch.mjs';
import {readRuntime} from './lifecycle.mjs';

export async function capture(target,label,locale,seedProject) {
const home=join(target.work,label);
const opts=launchOptions(target.executable,home);
for (const dir of ['Desktop','Downloads','Documents','Pictures','Music','Videos','Favorites','Links','Saved Games','Searches','Contacts','AppData/LocalLow']) await mkdir(join(home,dir),{recursive:true});
if (label==='before') opts.args.push('--qa-before');
for (const dir of [dirname(opts.config),opts.env.APPDATA,opts.env.LOCALAPPDATA,opts.env.OPENTV_E2E_SCREENSHOTS]) await mkdir(dir,{recursive:true});
await writeFile(opts.config,JSON.stringify({settings:{locale,telemetryEnabled:false}}));
const app=await launchPackaged(opts);
try {
const {page}=app;
await page.getByTestId('home-view').waitFor({timeout:30000});
const origin=new URL(page.url()).origin;
const runtime=await readRuntime(opts.env.OPENTV_RUNTIME_PATH,origin);
const nodes=[{id:'cut',type:'video',position:{x:320,y:130},data:{nodeType:'video',status:'completed',label:'Cut',aspectRatio:'16:9',outputAssets:[{id:'clip',kind:'video',relativePath:'assets/cut.mp4',name:'cut.mp4'}]}}];
const {project,canvas}=await seedProject(origin,runtime.apiToken,nodes);
const src=join(project.rootDir,'assets','cut.mp4');
execFileSync(join(target.root,'resources','app-server','media','ffmpeg.exe'),['-v','error','-f','lavfi','-i','color=c=teal:s=640x360:r=24:d=1','-c:v','libopenh264','-pix_fmt','yuv420p',src]);

await page.goto(origin+'/projects/'+project.id+'/canvas/'+canvas.id);
const ui=id=>page.getByTestId(id);
await ui('export-settings-btn').click({timeout:15000});
await ui('export-filename').fill('Night Ferry');
const session=await page.context().newCDPSession(page);
await session.send('Page.setDownloadBehavior',{behavior:'default'});
await ui('export-confirm').click();
await ui('export-download').waitFor({timeout:30000});
console.log('export complete');

await page.waitForTimeout(1250);
execFileSync('pwsh',['-NoProfile','-File','desktop/e2e/capture-dialog.ps1',String(app.child.pid),label],{stdio:'inherit',timeout:30000});
} finally { await app.close(); }
}
