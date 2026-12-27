import assert from 'node:assert/strict';
import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';

const base=process.env.PARKSHIFT_URL??'http://127.0.0.1:5180/';
const executablePath=[process.env.PARKSHIFT_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(path=>path&&existsSync(path));
const browser=await chromium.launch({headless:true,executablePath,args:['--enable-webgl','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1366,height:768}});
const directory='screenshots/fleet';
mkdirSync(directory,{recursive:true});
const result={browser:browser.version(),players:[],parked:[],traffic:[],errors:[],models:{}};
page.on('pageerror',error=>result.errors.push(error.message));
page.on('console',message=>{if(message.type()==='error')result.errors.push(message.text());});
page.on('requestfailed',request=>{if(!request.failure()?.errorText.includes('ERR_ABORTED'))result.errors.push(request.url());});
page.on('response',response=>{
  const path=new URL(response.url()).pathname;
  if(path.endsWith('.glb')||path.endsWith('.hdr'))result.models[path]=response.status();
  if(response.status()>=400)result.errors.push(path+' '+response.status());
});
const waitModel=()=>page.waitForFunction(()=>parkshift.visual().carModel);
const frame=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
const saveKey='parkshift.v1';
const existing={cash:3025,car:6,level:12,owned:[0,2,6],results:{'0':{stars:3,time:13}},
  custom:{'6':{color:'#20818c',matte:true,wheel:2,tint:.51,ride:.03,plate:'SAVED GT',upgrade:1}}};
const keys=['aurum','vesper','iota','sovereign','timber','cinder','flux','ridge','havoc','meridian','corolla-cross','pak-suzuki-alto'];

try {
  await page.addInitScript(({saveKey,existing})=>{
    if(!localStorage.getItem(saveKey))localStorage.setItem(saveKey,JSON.stringify(existing));
  },{saveKey,existing});
  await page.goto(base);
  await page.waitForFunction(()=>document.querySelector('#loading')?.hidden,undefined,{timeout:75000});
  await page.waitForFunction(()=>parkshift.visual().carModel==='flux-detail');
  result.renderer=await page.evaluate(()=>{
    const gl=document.querySelector('#viewport canvas').getContext('webgl2');
    const extension=gl.getExtension('WEBGL_debug_renderer_info');
    return extension?gl.getParameter(extension.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
  });
  const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),saveKey);
  for(const [key,value] of Object.entries(existing))assert.deepEqual(saved[key],value,key);
  await page.reload();
  await page.waitForFunction(()=>window.parkshift?.visual().carModel==='flux-detail',undefined,{timeout:60000});
  result.savedProgress=true;
  await page.evaluate(()=>parkshift.freeze());

  for(const [id,key] of keys.entries()){
    await page.evaluate(id=>parkshift.selectCar(id),id);
    await waitModel();
    const visual=await page.evaluate(()=>parkshift.visual());
    assert.equal(visual.carModel,id===0?key:key+'-detail');
    assert(visual.hdrLighting&&visual.softShadows&&visual.carTriangles>500&&visual.gpuSparks===34);
    await page.evaluate(()=>{
      parkshift.input('KeyW');parkshift.advance(48);parkshift.clear();
      parkshift.photo('rear-angle');
    });
    const state=await page.evaluate(()=>parkshift.state());
    assert(state.speed>1&&state.wheels.every(Boolean),key);
    result.players.push({id,model:visual.carModel,triangles:visual.carTriangles,speed:state.speed});
    await frame();
    await page.screenshot({path:directory+'/'+key+'.png'});
  }
  const cockpit=page.waitForResponse(response=>response.url().endsWith('/models/fleet/cockpit.glb')&&response.ok());
  await page.evaluate(()=>parkshift.photo('interior'));
  await cockpit;
  await frame();
  await page.screenshot({path:directory+'/cockpit.png'});

  for(const mission of [10,20,30]){
    await page.evaluate(mission=>parkshift.mission(mission,1),mission);
    await page.waitForFunction(()=>{
      const visual=parkshift.visual();
      return visual.trafficModels.length===3&&visual.trafficModels.every(Boolean)
        &&visual.environment.parkedModels.length===3&&visual.environment.parkedModels.every(Boolean);
    });
    const {trafficModels,environment}=await page.evaluate(()=>parkshift.visual());
    assert.equal(new Set([...trafficModels,...environment.parkedModels]).size,6);
    result.traffic=trafficModels;
    result.parked.push(...environment.parkedModels);
    await page.screenshot({path:directory+'/course-'+mission+'.png'});
  }
  assert.equal(new Set(result.parked).size,9);

  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByLabel('Graphics preset').selectOption('2');
  await page.getByRole('button',{name:'Done',exact:true}).click();
  await page.evaluate(()=>parkshift.mission(10,1));
  await page.waitForFunction(()=>parkshift.visual().trafficModels.length===4&&parkshift.visual().trafficModels.every(Boolean));
  result.traffic=await page.evaluate(()=>parkshift.visual().trafficModels);
  assert.equal(new Set(result.traffic).size,4);

  await page.evaluate(()=>parkshift.selectCar(1));
  await waitModel();
  for(const [width,height] of [[1280,720],[1366,768],[1920,1080]]){
    await page.setViewportSize({width,height});
    await frame();
    await page.screenshot({path:directory+'/gameplay-'+width+'x'+height+'.png'});
  }
  await page.setViewportSize({width:1366,height:768});
  await page.evaluate(()=>parkshift.freeze(false));
  await page.keyboard.down('w');
  result.highDrivingFps=await page.evaluate(async()=>{
    const start=performance.now();
    let last=start;
    const times=[];
    while(performance.now()-start<4000&&times.length<120){
      const now=await new Promise(resolve=>requestAnimationFrame(resolve));
      times.push(now-last);
      last=now;
    }
    const intervals=times.slice(8);
    return Math.round(10000*intervals.length/intervals.reduce((sum,ms)=>sum+ms,0))/10;
  });
  await page.keyboard.up('w');
  assert((await page.evaluate(()=>parkshift.state().speed))>1);
  await page.evaluate(()=>{
    parkshift.freeze();
    parkshift.mission(0);
    parkshift.place(0,47,0,'D',7);
    parkshift.input('KeyW');parkshift.advance(95);parkshift.clear();
  });
  await page.waitForFunction(()=>parkshift.state().damage>0&&parkshift.state().scratches>0);
  assert(await page.locator('#damage-status').isVisible());
  result.damage=await page.evaluate(()=>({percent:parkshift.state().damage,scratches:parkshift.state().scratches}));
  await page.screenshot({path:directory+'/damage.png'});
  await page.keyboard.press('v');
  await page.waitForFunction(()=>parkshift.state().damage===0&&parkshift.state().scratches===0);
  assert.equal(await page.locator('#damage-status').isVisible(),false);
  assert.equal(result.models['/environment/sky.hdr'],200);
  assert.deepEqual(result.errors,[]);
  console.log('PASS twelve unique playable models, NPC assets, damage and reset, HDRI, soft shadows and existing save');
} finally {
  writeFileSync(directory+'/verification.json',JSON.stringify(result,null,2)+'\n');
  await browser.close();
}
