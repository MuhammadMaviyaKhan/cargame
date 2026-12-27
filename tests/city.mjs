import assert from 'node:assert/strict';
import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';

const executablePath=[process.env.PARKSHIFT_BROWSER,'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(path=>path&&existsSync(path));
const browser=await chromium.launch({headless:true,executablePath,args:['--enable-webgl','--enable-unsafe-swiftshader']});
const directory='screenshots/city';
const page=await browser.newPage({viewport:{width:1366,height:768}});
const report={browser:browser.version(),errors:[],checkpoints:[],assets:[],performance:{}};
const seed={car:11,level:2,cash:937,owned:[0,11],weather:3,daylight:5,mute:true,
  results:{'0:0':{stars:3,time:25}}};
mkdirSync(directory,{recursive:true});
page.setDefaultTimeout(45000);
page.on('pageerror',error=>report.errors.push(error.message));
page.on('console',message=>{if(message.type()==='error')report.errors.push(message.text());});
page.on('response',response=>{
  if(response.url().endsWith('/afterglow-city.glb'))report.assets.push(response.status());
  if(response.status()>=400)report.errors.push(response.status()+' '+response.url());
});

const button=name=>page.getByRole('button',{name,exact:true});
const frame=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
const readSave=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('parkshift.v1')));
const cityState=()=>page.evaluate(()=>({
  ...window.parkshift.state(),...window.parkshift.visual().environment,
  district:document.querySelector('#mapSector').textContent,
}));
async function photo(name) {
  await frame();
  await page.screenshot({path:directory+'/'+name+'.png'});
}
async function quality(tier) {
  await button('Settings').click();
  await page.getByLabel('Graphics preset').selectOption(String(tier));
  await button('Done').click();
  await frame();
}

try{
  await page.addInitScript(save=>{
    if(!localStorage.getItem('parkshift.v1'))localStorage.setItem('parkshift.v1',JSON.stringify(save));
  },seed);
  await page.goto(process.env.PARKSHIFT_URL??'http://127.0.0.1:5180/');
  await page.waitForFunction(()=>window.parkshift?.visual().carModel&&document.querySelector('#loading')?.hidden);
  const startup=await readSave();
  report.gpu=await page.evaluate(()=>{
    const gl=document.querySelector('#viewport canvas').getContext('webgl2');
    const debug=gl.getExtension('WEBGL_debug_renderer_info');
    return gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL??gl.RENDERER);
  });
  await button('Main menu').click();
  await button('Afterglow Preview').click();
  await page.waitForFunction(()=>window.parkshift?.visual().environment.cityModules>20&&window.parkshift.visual().carModel==='nightjar-detail');
  assert.deepEqual(report.assets,[200]);
  assert.equal((await cityState()).district,'Downtown');
  for(const [width,height] of [[1280,720],[1366,768],[1920,1080]]){
    await page.setViewportSize({width,height});
    await photo('downtown-'+width+'x'+height);
  }
  await page.setViewportSize({width:1366,height:768});
  await page.keyboard.press('m');
  assert(await page.getByLabel('Map of Downtown, Industrial, Harbor and Highway').isVisible());
  await photo('district-map');
  await button('Back to driving').click();

  // The route is traversed by actual browser keyboard input. Freeze only to capture each checkpoint.
  await page.keyboard.down('w');
  for(const [threshold,district,file] of [
    [139,'Industrial','industrial'],[247,'Harbor','harbor'],[409,'Highway','skyline-bridge'],
    [517,'Highway','northline-fuel'],
  ]){
    await page.waitForFunction(z=>{
      if(window.parkshift.state().z<z)return false;
      window.parkshift.freeze();
      return true;
    },threshold,{timeout:70000});
    await frame();
    const state=await cityState();
    assert.equal(state.district,district);
    assert(state.speed>4);
    assert.equal(state.hits,0);
    assert(state.wheels.some(Boolean));
    if(file==='skyline-bridge')assert(state.y>4);
    report.checkpoints.push({district,file,z:state.z,y:state.y,speed:state.speed,drawCalls:state.drawCalls,
      activeChunks:state.activeCityChunks,detailChunks:state.detailCityChunks});
    await photo(file);
    await page.evaluate(()=>window.parkshift.freeze(false));
  }
  await page.keyboard.up('w');
  await page.keyboard.down('s');
  await page.waitForFunction(()=>window.parkshift.state().speed<.35);
  await page.keyboard.up('s');

  // Place at the entrance lanes, then use the normal controls to verify both driveways.
  for(const [name,z,yaw,edge] of [['northline-driveway',527,Math.PI/2,19],['garage-driveway',100.25,-Math.PI/2,-17.5]]){
    await page.evaluate(({z,yaw})=>window.parkshift.place(0,z,yaw,'D'),{z,yaw});
    const before=(await cityState()).hits;
    await page.keyboard.down('w');
    await page.waitForFunction(target=>{
      const x=window.parkshift.state().x;
      return target>0?x>=target:x<=target;
    },edge,{timeout:15000});
    await page.keyboard.up('w');
    const arrival=await cityState();
    assert.equal(arrival.hits,before);
    assert(arrival.wheels.some(Boolean));
    await photo(name);
  }

  for(const [tier,name] of ['low','medium','high'].entries()){
    await page.keyboard.press('v');
    await quality(tier);
    if(tier===0)assert.equal((await cityState()).detailCityChunks,0);
    else assert((await cityState()).detailCityChunks>0);
    await page.keyboard.down('w');
    const sample=await page.evaluate(async()=>{
      const begin=performance.now();
      let previous=begin;
      const frames=[];
      while(previous-begin<4200){
        const next=await new Promise(resolve=>requestAnimationFrame(resolve));
        frames.push(next-previous);previous=next;
      }
      const ordered=frames.toSorted((a,b)=>a-b);
      return {fps:Math.round(frames.length*10000/(previous-begin))/10,p95ms:ordered[Math.floor(ordered.length*.95)]};
    });
    await page.keyboard.up('w');
    const state=await cityState();
    report.performance[name]={...sample,scale:state.scale,drawCalls:state.drawCalls};
  }

  await button('Main menu').click();
  await button('Parking Career').click();
  assert(await page.getByLabel('Interactive 3D parking course').isVisible());
  const parking=await cityState();
  assert.equal(parking.level,2);
  assert.equal(parking.mode,0);
  assert.deepEqual(parking.parkedModels,[]);
  const returned=await readSave();
  for(const key of ['level','car','owned','cash','results','daylight','weather'])assert.deepEqual(returned[key],startup[key]);
  await photo('parking-career');
  await page.evaluate(()=>{
    const game=window.parkshift;
    const bay=game.state().bay;
    game.freeze();
    game.place(bay.x,bay.z,bay.yaw,'P');
    game.advance(185);
  });
  assert((await cityState()).completed);
  assert.deepEqual(report.errors,[]);
  console.log('PASS keyboard route through all four districts and across the bridge, presets, and Parking Career save and completion');
} finally {
  writeFileSync(directory+'/verification.json',JSON.stringify(report,null,2)+'\n');
  await browser.close();
}
