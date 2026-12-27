import assert from 'node:assert/strict';
import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';

const installed = [
  process.env.PARKSHIFT_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].find(file=>file && existsSync(file));
const browser=await chromium.launch({headless:true,executablePath:installed,args:['--enable-webgl','--enable-unsafe-swiftshader',...(process.env.PARKSHIFT_ANGLE?['--use-angle='+process.env.PARKSHIFT_ANGLE]:[])]});
const context=await browser.newContext({viewport:{width:1366,height:768}});
const page=await context.newPage();
page.setDefaultTimeout(15000);
const issues=[];
page.on('pageerror',error=>issues.push(error.message));
page.on('console',line=>{if(line.type()==='error')issues.push(line.text());});
page.on('response',response=>{if(response.status()>=400)issues.push(response.status()+' '+response.url());});
page.on('requestfailed',request=>{if(request.failure()?.errorText!=='net::ERR_ABORTED')issues.push(request.failure()?.errorText+' '+request.url());});
const base=process.env.PARKSHIFT_URL??'http://127.0.0.1:5180';
const stats={browser:browser.version(),renderer:'',checks:[],presets:{}};
const screenshots='screenshots';
mkdirSync(screenshots,{recursive:true});
const state=()=>page.evaluate(()=>parkshift.state());
const step=(steps)=>page.evaluate(steps=>parkshift.advance(steps),steps);
const place=(x,z,yaw,gear='P',speed=0)=>page.evaluate(args=>parkshift.place(...args),[x,z,yaw,gear,speed]);
const mission=(level=0,mode=0)=>page.evaluate(args=>parkshift.mission(...args),[level,mode]);
const check=(label)=>{stats.checks.push(label);console.log('PASS',label);};
try {
  await page.goto(base);
  await page.waitForFunction(()=>document.querySelector('#loading')?.hidden,undefined,{timeout:60000});
  assert(await page.getByLabel('Interactive 3D parking course').isVisible());
  stats.renderer=await page.evaluate(()=>{
    const gl=document.querySelector('#viewport canvas').getContext('webgl2');
    const ext=gl?.getExtension('WEBGL_debug_renderer_info');
    return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl?.getParameter(gl.RENDERER);
  });
  assert(stats.renderer);
  await page.screenshot({path:screenshots+'/academy-1366x768.png'});
  for(const [width,height] of [[1280,720],[1920,1080]]) {
    await page.setViewportSize({width,height});
    await page.screenshot({path:screenshots+'/academy-'+width+'x'+height+'.png'});
    assert(await page.locator('.topbar').isVisible());
    assert(await page.locator('.speedo').isVisible());
  }
  await page.setViewportSize({width:1366,height:768});
  check('WebGL 2 and full-viewport HUD at all three requested sizes');

  await page.evaluate(()=>parkshift.freeze());
  const init=await state();
  console.log('Initial',JSON.stringify(init));
  await page.keyboard.down('w');await step(68);await page.keyboard.up('w');
  const moved=await state();
  console.log('After throttle',JSON.stringify(moved));
  assert(moved.z>init.z+.65 && moved.signedSpeed>.6);
  await page.keyboard.down('s');await step(70);await page.keyboard.up('s');
  console.log('After braking',JSON.stringify(await state()));
  assert((await state()).speed<1);
  await page.keyboard.press('r');
  assert.equal((await state()).gear,'R');
  const beforeReverse=(await state()).z;
  await page.keyboard.down('ArrowUp');await step(67);await page.keyboard.up('ArrowUp');
  assert((await state()).z<beforeReverse-.45);
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  await page.keyboard.press('c');
  await page.keyboard.press('m');
  assert(await page.getByRole('dialog',{name:'Driving Academy'}).isVisible());
  await page.keyboard.press('Escape');
  check('Keyboard throttle, brake, reverse, alternate controls, camera and map');

  await mission();
  const {bay}=await state();
  await place(bay.x+.9,bay.z,bay.yaw);await step(155);assert.equal((await state()).completed,false);
  await place(bay.x,bay.z,bay.yaw+Math.PI);await step(155);assert.equal((await state()).completed,false);
  await place(bay.x,bay.z,bay.yaw,'N');await step(155);assert.equal((await state()).completed,false);
  await place(bay.x,bay.z,bay.yaw,'P',5);await step(1);assert.equal((await state()).dwell,0);
  await place(bay.x,bay.z,bay.yaw);await step(85);assert.equal((await state()).completed,false);
  await step(52);
  const won=await state();
  assert.equal(won.completed,true);
  assert(won.cash>750);
  await page.screenshot({path:screenshots+'/parking-complete.png'});
  check('Footprint, orientation, gear, dwell, completion, and currency award');

  await page.getByRole('button',{name:'Retry',exact:true}).click();
  await place(bay.x,bay.z-3.5,bay.yaw,'D');
  await page.keyboard.down('w');await step(70);await page.keyboard.up('w');
  await page.keyboard.down('s');await step(75);await page.keyboard.up('s');
  await page.keyboard.press('p');await step(140);
  assert.equal((await state()).completed,true);
  assert.equal((await state()).cash,won.cash);
  await page.reload();
  await page.waitForFunction(()=>document.querySelector('#loading')?.hidden);
  assert.equal((await state()).cash,won.cash);
  check('Keyboard-driven parking, no duplicate first-clear reward, and credits persist on reload');

  await page.getByRole('button',{name:'Main menu',exact:true}).click();
  await page.getByRole('button',{name:'Garage',exact:true}).click();
  await page.getByLabel('Vehicle',{exact:true}).selectOption('2');
  await page.getByRole('button',{name:/Purchase/}).click();
  assert(await page.getByRole('button',{name:'Selected',exact:true}).isDisabled());
  await page.getByLabel('Alloy finish').selectOption('2');
  await page.screenshot({path:screenshots+'/garage.png'});
  await page.getByRole('button',{name:'Main Menu',exact:true}).last().click();
  await page.getByRole('button',{name:'Free Drive',exact:true}).click();
  await page.getByLabel('Environment').selectOption('3');
  await page.getByRole('button',{name:/31/}).click();
  assert.equal((await state()).mode,1);
  assert.equal((await state()).level,30);
  check('Main menu, garage purchase and customization, map and mode selection');

  await page.evaluate(()=>parkshift.freeze());
  for(const index of [0,10,20,30,40]){
    await mission(index);
    await step(38);
    assert((await state()).wheels.some(Boolean));
  }
  await page.screenshot({path:screenshots+'/mountain.png'});
  await mission(0,3);
  await place(0,-6,0,'P');await step(1950);
  assert(await page.getByRole('dialog',{name:'Time expired'}).isVisible());
  check('Time trial deadline opens a retryable result');
  await mission(0);
  await place(0,47,0,'D',7);
  await page.keyboard.down('w');await step(95);await page.keyboard.up('w');
  const hit=await state();
  console.log('Boundary',JSON.stringify(hit));
  assert(hit.z<50.5);
  assert(hit.hits>0 && hit.hits<4);
  assert(hit.y>.025 && hit.upY>.65);
  check('All five courses initialize, raycast wheels contact road, boundary collision is counted');

  await page.evaluate(()=>parkshift.freeze(false));
  for(const [i,preset] of ['low','medium','high'].entries()){
    await mission(0);
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    await page.getByLabel('Graphics preset').selectOption(String(i));
    const adaptive=page.getByLabel('Adaptive resolution');
    if(await adaptive.isChecked())await adaptive.uncheck();
    await page.getByRole('button',{name:'Done',exact:true}).click();
    const times=await page.evaluate(async ()=>{
      const values=[];
      let id=0,previous=performance.now();
      await new Promise(resolve=>{
        function sample(now){
          values.push(now-previous);previous=now;id=requestAnimationFrame(sample);
        }
        id=requestAnimationFrame(sample);
        setTimeout(()=>{cancelAnimationFrame(id);resolve();},3800);
      });
      return values.slice(1);
    });
    times.sort((a,b)=>a-b);
    const current=await state();
    stats.presets[preset]={samples:times.length,medianMs:times.length?+times[Math.floor(times.length/2)].toFixed(1):null,meanFps:times.length?+(1000/(times.reduce((a,b)=>a+b,0)/times.length)).toFixed(1):null,drawCalls:current.drawCalls,scale:current.scale,textures:current.textures,geometries:current.geometries};
  }
  assert.deepEqual(issues,[]);
  check('No uncaught errors, console errors, failed requests or HTTP error responses');
  if(process.env.PARKSHIFT_PREVIEW){
    await page.goto(process.env.PARKSHIFT_PREVIEW);
    await page.waitForFunction(()=>document.querySelector('#loading')?.hidden);
    assert(await page.getByLabel('Interactive 3D parking course').isVisible());
    assert.equal(await page.evaluate(()=>typeof window.parkshift),'undefined');
    assert.deepEqual(issues,[]);
    check('Production preview renders WebGL and omits development controls');
  }
} catch(error){
  console.error(error);
  console.error(await page.locator('#overlay').innerText({timeout:2000}).catch(()=>''));
  await page.screenshot({path:screenshots+'/failure.png',timeout:3000}).catch(()=>{});
  process.exitCode=1;
} finally{
  stats.issues=issues;
  writeFileSync(screenshots+'/measurements.json',JSON.stringify(stats,null,2)+'\n');
  console.log(JSON.stringify(stats,null,2));
  await Promise.race([browser.close(),new Promise(resolve=>setTimeout(resolve,5000).unref())]);
}
