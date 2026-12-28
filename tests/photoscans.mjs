import assert from 'node:assert/strict';
import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';

const executablePath=[process.env.PARKSHIFT_BROWSER,'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(path=>path&&existsSync(path));
const browser=await chromium.launch({headless:true,executablePath,args:['--enable-webgl','--enable-unsafe-swiftshader']});
const directory='screenshots/photoscans';
mkdirSync(directory,{recursive:true});
const base=process.env.PARKSHIFT_URL??'http://127.0.0.1:5180/';
const result={browser:browser.version(),errors:[],requests:{}};

async function open(matte) {
  const page=await browser.newPage({viewport:{width:1366,height:768}});
  await page.addInitScript(matte=>{
    window.flakeShaders={plain:0,masked:0};
    const proto=WebGL2RenderingContext.prototype;
    const original=proto.shaderSource;
    proto.shaderSource=function(shader,source){
      if(source.includes('paintFlakeHash')){
        window.flakeShaders[source.includes('paintCoverage *= atlas.a')?'masked':'plain']++;
      }
      return original.call(this,shader,source);
    };
    if(matte)localStorage.setItem('parkshift.v1',JSON.stringify({
      custom:{0:{color:'#d3a638',matte:true,wheel:0,tint:.42,ride:0,plate:'PARKSHIFT',upgrade:0}}
    }));
  },matte);
  page.on('pageerror',error=>result.errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')result.errors.push(message.text());});
  page.on('response',response=>{
    const path=new URL(response.url()).pathname;
    if(path.endsWith('/boulder.glb')||path.endsWith('/moss-rocks.glb'))result.requests[path]=response.status();
    if(response.status()>=400)result.errors.push(path+' '+response.status());
  });
  await page.goto(base);
  await page.waitForFunction(()=>document.querySelector('#loading')?.hidden&&parkshift.visual().environment.scannedProps===14);
  await page.evaluate(()=>parkshift.freeze());
  await page.evaluate(()=>parkshift.photo('front'));
  return page;
}

try{
  const page=await open(false);
  await page.waitForFunction(()=>window.flakeShaders.plain>0);
  result.renderer=await page.evaluate(()=>{
    const gl=document.querySelector('#viewport canvas').getContext('webgl2');
    const info=gl.getExtension('WEBGL_debug_renderer_info');
    return gl.getParameter(info?.UNMASKED_RENDERER_WEBGL??gl.RENDERER);
  });
  await page.screenshot({path:directory+'/aurum-gloss.png'});
  await page.evaluate(()=>{parkshift.selectCar(1);parkshift.photo('front');});
  await page.waitForFunction(()=>parkshift.visual().carModel==='vesper-detail'&&window.flakeShaders.masked>0);
  await page.screenshot({path:directory+'/vesper-gloss.png'});
  result.shaders=await page.evaluate(()=>window.flakeShaders);
  await page.evaluate(()=>{parkshift.mission(40);parkshift.place(21,28,1.48,'P');});
  await page.waitForFunction(()=>parkshift.visual().environment.scannedProps===26);
  result.mountainScannedProps=await page.evaluate(()=>parkshift.visual().environment.scannedProps);
  for(const [width,height] of [[1280,720],[1366,768],[1920,1080]]){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await page.screenshot({path:directory+'/mountain-'+width+'x'+height+'.png'});
  }
  await page.setViewportSize({width:1366,height:768});
  result.mountainSample=await page.evaluate(async()=>{
    const start=performance.now();
    let frames=0;
    let time=start;
    while(time-start<2200){
      time=await new Promise(resolve=>requestAnimationFrame(resolve));
      frames++;
    }
    const state=parkshift.state(),visual=parkshift.visual();
    return {fps:Math.round(frames*10000/(time-start))/10,preset:visual.preset,
      scale:state.scale,drawCalls:state.drawCalls,triangles:visual.triangles};
  });
  await page.close();
  const matte=await open(true);
  await matte.screenshot({path:directory+'/aurum-matte.png'});
  result.matteShaders=await matte.evaluate(()=>window.flakeShaders);
  assert.deepEqual(result.matteShaders,{plain:0,masked:0});
  assert.deepEqual(result.requests,{'/models/blender/boulder.glb':200,'/models/blender/moss-rocks.glb':200});
  assert.deepEqual(result.errors,[]);
  console.log('PASS real scan GLBs, scene instances, gloss and masked flake shading, and matte paint');
} finally {
  writeFileSync(directory+'/verification.json',JSON.stringify(result,null,2)+'\n');
  await browser.close();
}
