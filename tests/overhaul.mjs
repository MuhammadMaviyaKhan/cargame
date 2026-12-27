import assert from 'node:assert/strict';
import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';

const executablePath=[
  process.env.PARKSHIFT_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].find(path=>path && existsSync(path));
const browser=await chromium.launch({headless:true,executablePath,args:['--enable-webgl','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1366,height:768}});
const directory='screenshots/overhaul';
mkdirSync(directory,{recursive:true});
const checks={browser:browser.version(),carChecks:[],levelChecks:[],errors:[],presets:{}};
page.on('pageerror',e=>checks.errors.push(e.message));
page.on('console',message=>{if(message.type()==='error')checks.errors.push(message.text());});
page.on('response',r=>{if(r.status()>=400)checks.errors.push(r.status()+' '+r.url());});
const shot=name=>page.screenshot({path:directory+'/'+name+'.png',timeout:55000});
async function setting(label,value){
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByLabel(label,{exact:true}).selectOption(String(value));
  await page.getByRole('button',{name:'Done',exact:true}).click();
}
async function switchMission(level,mode=0) {
  await page.evaluate(([level,mode])=>parkshift.mission(level,mode),[level,mode]);
}
async function waitFrame(){
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
}
try{
  await page.goto(process.env.PARKSHIFT_URL??'http://127.0.0.1:5180');
  await page.waitForFunction(()=>document.querySelector('#loading')?.hidden,undefined,{timeout:75000});
  checks.renderer=await page.evaluate(()=>{
    const gl=document.querySelector('#viewport canvas').getContext('webgl2');
    const debug=gl?.getExtension('WEBGL_debug_renderer_info');
    return debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl?.getParameter(gl.RENDERER);
  });
  assert(checks.renderer);
  await page.evaluate(()=>parkshift.freeze());
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByLabel('Adaptive resolution').uncheck();
  await page.getByRole('button',{name:'Done',exact:true}).click();

  for(const [index,name] of ['academy','downtown','mall','airport','mountain'].entries()){
    await switchMission(index*10);
    if(index===1)await page.waitForFunction(()=>parkshift.visual().environment.cityModules>0);
    if(index===2){
      await page.evaluate(()=>parkshift.place(0,15,0,'P'));
      await page.evaluate(()=>parkshift.advance(16));
      await page.waitForTimeout(780);
    }
    await waitFrame();
    await shot('map-'+name);
  }
  console.log('PASS five map captures');

  for(let id=0;id<10;id++){
    const result=await page.evaluate(id=>{
      parkshift.selectCar(id);
      parkshift.input('KeyW');parkshift.advance(55);parkshift.clear();
      const movement=parkshift.state();
      parkshift.photo('rear-angle');
      return {id,speed:movement.speed,wheels:movement.wheels,triangles:parkshift.visual().carTriangles};
    },id);
    assert(result.speed>.5 && result.wheels.some(Boolean));
    checks.carChecks.push(result);
    await waitFrame();await shot('fleet-'+String(id+1).padStart(2,'0'));
  }
  console.log('PASS acceleration and wheel contact for all ten vehicles');

  await page.evaluate(()=>parkshift.selectCar(0));
  checks.levelChecks=await page.evaluate(()=>{
    const outcomes=[];
    for(let id=0;id<50;id++){
      parkshift.mission(id,0);
      const {bay}=parkshift.state();
      parkshift.place(bay.x,bay.z,bay.yaw,'P');
      parkshift.advance(185);
      const state=parkshift.state();
      outcomes.push({id:id+1,completed:state.completed,dwell:state.dwell,wheels:state.wheels});
    }
    return outcomes;
  });
  const failed=checks.levelChecks.filter(l=>!l.completed);
  console.log('Parking checks',50-failed.length,'of 50',JSON.stringify(failed));

  await switchMission(10,1);
  await setting('Weather',3);
  await setting('Time of day',2);
  await page.evaluate(()=>parkshift.advance(30));
  assert.equal(await page.evaluate(()=>parkshift.visual().weather),3);
  await waitFrame();await shot('rain-city');
  await page.keyboard.press('c');await waitFrame();await shot('rain-cockpit');
  await page.keyboard.press('r');await page.keyboard.press('c');
  await setting('Weather',0);
  await setting('Time of day',0);

  await switchMission(0,5);await waitFrame();await shot('night');
  await switchMission(0,0);await waitFrame();await shot('after-gameplay');
  await page.getByRole('button',{name:'Main menu',exact:true}).click();
  await page.getByRole('button',{name:'Garage',exact:true}).click();
  await waitFrame();await shot('garage');
  await page.getByRole('button',{name:'Main Menu',exact:true}).last().click();
  await page.getByRole('button',{name:'Play',exact:true}).click();

  await page.evaluate(()=>parkshift.freeze(false));
  for(const [index,name] of ['low','medium','high','ultra'].entries()){
    await switchMission(0);
    await setting('Graphics preset',index);
    const expected=index===0?20000:index===1?50000:120000;
    const lower=index===0?10000:index===1?30000:80000;
    await page.waitForFunction(([min,max])=>{const n=parkshift.visual().carTriangles;return n>=min&&n<=max;},[lower,expected]);
    await page.waitForTimeout(450);
    await page.keyboard.down('w');
    const meas=await page.evaluate(async()=>{
      const frames=[];
      let last=performance.now(),request=0;
      await new Promise(resolve=>{
        const tick=now=>{frames.push(now-last);last=now;request=requestAnimationFrame(tick);};
        request=requestAnimationFrame(tick);
        setTimeout(()=>{cancelAnimationFrame(request);resolve();},3900);
      });
      const steady=frames.slice(8).sort((a,b)=>a-b);
      return {samples:steady.length,meanFps:steady.length?+(1000*steady.length/steady.reduce((a,b)=>a+b,0)).toFixed(1):null,
        p95Ms:steady.length?+steady[Math.ceil(steady.length*.95)-1].toFixed(1):null};
    });
    await page.keyboard.up('w');
    const state=await page.evaluate(()=>({...parkshift.state(),...parkshift.visual()}));
    checks.presets[name]={...meas,drawCalls:state.drawCalls,renderedTriangles:state.triangles,carTriangles:state.carTriangles,renderScale:state.scale,speedKmh:Math.round(state.speed*3.6)};
  }
  assert.deepEqual(checks.errors,[]);
  assert.equal(failed.length,0);
  console.log('PASS weather, night, garage, four LOD presets and rendering checks');
}catch(error){
  console.error(error);
  process.exitCode=1;
}finally{
  console.log(JSON.stringify({renderer:checks.renderer,levels:checks.levelChecks.filter(l=>l.completed).length,vehicles:checks.carChecks.length,presets:checks.presets,errors:checks.errors},null,2));
  writeFileSync(directory+'/verification.json',JSON.stringify(checks,null,2)+'\n');
  await browser.close();
}
