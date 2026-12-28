import assert from 'node:assert/strict';
import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';

const executablePath=[process.env.PARKSHIFT_BROWSER,'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(path=>path&&existsSync(path));
const browser=await chromium.launch({headless:true,executablePath,args:['--enable-webgl','--enable-unsafe-swiftshader']});
const directory='screenshots/afterglow';
mkdirSync(directory,{recursive:true});
const page=await browser.newPage({viewport:{width:1366,height:768}});
page.setDefaultTimeout(45000);
const report={browser:browser.version(),hdrRequests:[],errors:[],warnings:[],presets:{}};
const existingSave={car:11,level:2,daylight:5,weather:3,cash:937,owned:[0,11],results:{'0:0':{stars:3,time:25}}};
page.on('pageerror',error=>report.errors.push(error.message));
page.on('console',message=>{
  if(message.type()==='error')report.errors.push(message.text());
  if(message.type()==='warning'&&!report.warnings.includes(message.text()))report.warnings.push(message.text());
});
page.on('response',response=>{
  if(new URL(response.url()).pathname.endsWith('/afterglow.hdr'))report.hdrRequests.push(response.status());
  if(response.status()>=400)report.errors.push(response.status()+' '+response.url());
});

const frame=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
const effect=()=>page.evaluate(()=>parkshift.afterglow());
const preset=async index=>{
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByLabel('Graphics preset').selectOption(String(index));
  await page.getByRole('button',{name:'Done',exact:true}).click();
  await frame();
};

try {
  await page.addInitScript(save=>{
    if(!localStorage.getItem('parkshift.v1'))localStorage.setItem('parkshift.v1',JSON.stringify(save));
  },existingSave);
  await page.goto(process.env.PARKSHIFT_URL??'http://127.0.0.1:5180/');
  await page.waitForFunction(()=>document.querySelector('#loading')?.hidden&&window.parkshift?.visual().carModel);
  const storage=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('parkshift.v1')));
  const cameraLabel=name=>page.waitForFunction(label=>document.querySelector('#camLabel')?.textContent===label,name+' CAM');
  const startupSave=await storage();
  assert.equal(startupSave.level,2);
  assert.equal(startupSave.car,11);
  assert.deepEqual(report.hdrRequests,[]);
  assert.equal((await effect()).hdr,false);
  report.renderer=await page.evaluate(()=>{
    const gl=document.querySelector('#viewport canvas').getContext('webgl2');
    const ext=gl.getExtension('WEBGL_debug_renderer_info');
    return gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER);
  });
  await page.getByRole('button',{name:'Main menu',exact:true}).click();
  await page.getByRole('button',{name:'Afterglow Preview',exact:true}).click();
  await page.waitForFunction(()=>parkshift.afterglow().hdr&&parkshift.visual().environment.cityModules>0
    &&parkshift.visual().carModel==='nightjar-detail');
  assert((await page.evaluate(()=>parkshift.coupe().parts)).every(Boolean));
  assert.deepEqual(report.hdrRequests,[200]);
  assert.equal((await storage()).level,2);
  assert.equal((await storage()).car,11);
  assert.deepEqual((await storage()).results,startupSave.results);
  assert(await page.getByLabel('Interactive 3D street preview').isVisible());
  assert.equal(await page.locator('#waypoint').isVisible(),false);
  const visuals=await effect();
  assert(visuals.hdr&&visuals.aces&&visuals.shadows&&visuals.fog>0);
  assert(visuals.sunElevation>0&&visuals.sunElevation<20);
  assert.equal(visuals.bloom,visuals.bloomSupported);
  report.look=visuals;
  await page.evaluate(()=>parkshift.freeze());
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByLabel('Paint color').fill('#d86137');
  assert.equal((await storage()).custom[12].color,'#d86137');
  await page.getByLabel('Adaptive resolution').uncheck();
  await page.getByRole('button',{name:'Done',exact:true}).click();
  await page.keyboard.press('c');
  await cameraLabel('COCKPIT');
  await page.waitForFunction(()=>parkshift.coupe().cockpitReady);
  assert.equal((await page.evaluate(()=>parkshift.coupe())).shellVisible,false);
  await page.waitForFunction(()=>parkshift.coupe().cockpitSettled);
  await page.screenshot({path:directory+'/cockpit.png'});
  report.cameras=['COCKPIT'];
  for(const name of ['HOOD','TOP DOWN','REVERSE','ORBIT','CHASE']){
    await page.getByRole('button',{name:'Change camera',exact:true}).click();
    await cameraLabel(name);
    report.cameras.push(name);
  }
  assert.equal((await page.evaluate(()=>parkshift.coupe())).shellVisible,true);
  for(const [width,height] of [[1280,720],[1366,768],[1920,1080]]){
    await page.setViewportSize({width,height});
    await frame();
    await page.screenshot({path:`${directory}/preview-${width}x${height}.png`});
  }
  await page.setViewportSize({width:1366,height:768});
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByLabel('Adaptive resolution').check();
  await page.getByRole('button',{name:'Done',exact:true}).click();
  await page.evaluate(()=>parkshift.freeze(false));

  for(const [index,name] of ['low','medium','high'].entries()){
    await page.keyboard.press('v');
    await preset(index);
    const model=index===0?'nightjar-lite':'nightjar-detail';
    await page.waitForFunction(name=>parkshift.visual().carModel===name,model);
    const effects=await effect();
    assert.equal(effects.bloom,index>0&&effects.bloomSupported);
    assert.equal(effects.shadows,index>0);
    await page.keyboard.down('w');
    const sample=await page.evaluate(async()=>{
      const start=performance.now();
      let now=start,frames=0;
      while(now-start<2800){now=await new Promise(resolve=>requestAnimationFrame(resolve));frames++;}
      return {fps:Math.round(10000*frames/(now-start))/10,coupe:parkshift.coupe()};
    });
    await page.keyboard.up('w');
    const current=await page.evaluate(()=>parkshift.state());
    assert(current.speed>1&&current.wheels.some(Boolean));
    assert(sample.coupe.spin.every(value=>Math.abs(value)>.1));
    assert(Math.abs(sample.coupe.pitch)>.001);
    report.presets[name]={fps:sample.fps,scale:current.scale,drawCalls:current.drawCalls,bloom:effects.bloom,model};
  }
  await page.keyboard.down('a');
  await page.waitForFunction(()=>{const car=parkshift.coupe();return car.steer[0]>.05
    ||car.steer[0]<-.05;});
  const turning=await page.evaluate(()=>parkshift.coupe());
  await page.keyboard.up('a');
  assert.deepEqual(turning.steer.slice(2),[0,0]);
  const beforeBrake=await page.evaluate(()=>parkshift.state().speed);
  await page.keyboard.down('s');
  await page.waitForFunction(speed=>parkshift.visual().brake>4&&parkshift.state().speed<speed*.65,beforeBrake);
  report.braking={before:beforeBrake,after:await page.evaluate(()=>parkshift.state().speed)};
  await page.keyboard.up('s');
  await page.evaluate(()=>parkshift.freeze());
  await page.keyboard.press('v');
  await page.keyboard.press('r');
  await page.waitForFunction(()=>parkshift.visual().reverse>4);
  const reset=await page.evaluate(()=>parkshift.state());
  assert.equal(reset.signedSpeed,0);
  assert.equal(reset.gear,'R');
  await cameraLabel('REVERSE');
  await page.evaluate(()=>parkshift.freeze(false));
  await page.keyboard.down('s');
  await page.waitForFunction(()=>parkshift.visual().brake>4);
  await page.keyboard.up('s');

  await page.getByRole('button',{name:'Main menu',exact:true}).click();
  await page.getByRole('button',{name:'Parking Career',exact:true}).click();
  assert(await page.getByLabel('Interactive 3D parking course').isVisible());
  assert.equal((await effect()).hdr,false);
  assert.equal((await effect()).bloom,false);
  const parking=await page.evaluate(()=>parkshift.state());
  assert.equal(parking.level,2);
  assert.equal(parking.mode,0);
  await page.screenshot({path:directory+'/parking-career.png'});
  const after=await storage();
  for(const key of ['car','owned','cash','results','weather','daylight'])assert.deepEqual(after[key],startupSave[key]);
  await page.evaluate(()=>{
    parkshift.freeze();
    const bay=parkshift.state().bay;
    parkshift.place(bay.x,bay.z,bay.yaw,'P');
    parkshift.advance(185);
  });
  assert.equal((await page.evaluate(()=>parkshift.state())).completed,true);
  await page.reload();
  await page.waitForFunction(()=>document.querySelector('#loading')?.hidden&&window.parkshift?.visual().carModel);
  await page.getByRole('button',{name:'Main menu',exact:true}).click();
  await page.getByRole('button',{name:'Afterglow Preview',exact:true}).click();
  await page.waitForFunction(()=>parkshift.visual().carModel==='nightjar-detail');
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  assert.equal(await page.getByLabel('Paint color').inputValue(),'#d86137');
  assert.deepEqual(report.errors,[]);
  console.log('PASS Afterglow HDR and quality controls, Nightjar paint, LOD, wheels, lights, and return to the parking save');
} finally {
  writeFileSync(directory+'/verification.json',JSON.stringify(report,null,2)+'\n');
  await browser.close();
}
