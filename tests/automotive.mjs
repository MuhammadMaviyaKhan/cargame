import assert from 'node:assert/strict';
import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';

const executablePath=[
  process.env.PARKSHIFT_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].find(path=>path && existsSync(path));
const browser=await chromium.launch({headless:true,executablePath,args:['--enable-webgl','--enable-unsafe-swiftshader']});
const context=await browser.newContext({viewport:{width:1366,height:768}});
const page=await context.newPage();
const errors=[];
const output='screenshots/aurum';
mkdirSync(output,{recursive:true});
page.on('pageerror',error=>errors.push(error.message));
page.on('console',line=>{if(line.type()==='error')errors.push(line.text());});
page.on('response',response=>{if(response.status()>=400)errors.push(response.status()+' '+response.url());});
const snapshot=name=>page.screenshot({path:output+'/'+name+'.png',timeout:50000});
const visual=()=>page.evaluate(()=>parkshift.visual());
const trace={browser:browser.version()};
try{
  await page.goto(process.env.PARKSHIFT_URL??'http://127.0.0.1:5180');
  await page.waitForFunction(()=>document.querySelector('#loading')?.hidden,undefined,{timeout:60000});
  trace.renderer=await page.evaluate(()=>{
    const gl=document.querySelector('#viewport canvas').getContext('webgl2');
    const debug=gl?.getExtension('WEBGL_debug_renderer_info');
    return debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl?.getParameter(gl.RENDERER);
  });
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByLabel('Adaptive resolution').uncheck();
  await page.getByRole('button',{name:'Done',exact:true}).click();
  await page.evaluate(()=>parkshift.freeze());
  for(const view of ['front','rear','rear-angle','side','interior']){
    await page.evaluate(view=>parkshift.photo(view),view);
    await snapshot(view);
  }
  const {ride}=await visual();
  const {y,wheels}=await page.evaluate(()=>parkshift.state());
  assert(wheels.every(Boolean));
  assert(ride.every(height=>Math.abs(y-.39+height-.345)<.035));
  trace.position={chassisHeight:y,wheelBottomClearance:ride.map(height=>y-.39+height-.345)};
  await page.evaluate(()=>parkshift.photo(''));
  await page.keyboard.down('w');
  await page.evaluate(()=>parkshift.advance(83));
  await page.keyboard.up('w');
  await page.waitForTimeout(530);
  await snapshot('driving');
  assert((await page.evaluate(()=>parkshift.state())).speed>2);

  await page.keyboard.down('s');
  await page.evaluate(()=>parkshift.advance(65));
  assert((await visual()).brake>3);
  await page.keyboard.up('s');

  await page.evaluate(()=>parkshift.mission(0,5));
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await snapshot('night');
  assert.equal((await visual()).lights,true);
  await page.keyboard.press('r');
  await page.keyboard.press('e');
  await page.waitForFunction(()=>parkshift.visual().indicator.some(value=>value>1));
  assert((await visual()).reverse>3);
  await page.keyboard.press('l');
  assert.equal((await visual()).lights,false);
  trace.lamps='Headlights, brake, reverse, and blinking indicator verified';

  await page.evaluate(()=>parkshift.mission(0,0));
  await page.waitForFunction(()=>parkshift.visual().triangles>0);
  trace.medium=await visual();
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByLabel('Graphics preset').selectOption('0');
  await page.getByRole('button',{name:'Done',exact:true}).click();
  await page.waitForFunction(triangles=>parkshift.visual().carTriangles<triangles,trace.medium.carTriangles);
  trace.low=await visual();
  await page.evaluate(()=>parkshift.freeze(false));
  await page.keyboard.down('w');
  const sample=await page.evaluate(async ()=>{
    const frames=[];
    let previous=performance.now(),request=0;
    await new Promise(resolve=>{
      const collect=now=>{frames.push(now-previous);previous=now;request=requestAnimationFrame(collect);};
      request=requestAnimationFrame(collect);
      setTimeout(()=>{cancelAnimationFrame(request);resolve();},3700);
    });
    const steady=frames.slice(10);
    return {meanFps:Math.round(10000/(steady.reduce((a,b)=>a+b,0)/steady.length))/10,samples:steady.length};
  });
  await page.keyboard.up('w');
  const moving=await page.evaluate(()=>parkshift.state());
  assert(moving.speed>2);
  trace.lowDriving={...sample,speedKmh:Math.round(moving.speed*3.6),renderScale:moving.scale};
  assert.deepEqual(errors,[]);
  console.log('PASS seven Aurum views, tire contact, lighting and live LOD switch');
}catch(error){
  console.error(error);
  await snapshot('failure').catch(()=>{});
  process.exitCode=1;
}finally{
  trace.errors=errors;
  console.log(JSON.stringify(trace,null,2));
  writeFileSync(output+'/visual-checks.json',JSON.stringify(trace,null,2)+'\n');
  await browser.close();
}
