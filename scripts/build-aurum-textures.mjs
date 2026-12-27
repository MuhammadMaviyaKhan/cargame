import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';

const executablePath = [
  process.env.PARKSHIFT_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].find(file=>file && existsSync(file));
const browser=await chromium.launch({executablePath});
try{
  const page=await browser.newPage();
  const textures=await page.evaluate(()=>{
    const output={};
    const canvas=document.createElement('canvas');
    const context=canvas.getContext('2d');
    canvas.width=128;canvas.height=128;
    for(let y=0;y<128;y++)for(let x=0;x<128;x++){
      const direction=(Math.floor(x/8)+Math.floor(y/8))%2;
      const fiber=(direction?x:y)%4;
      const lit=14*Math.sin((direction?y:x)%8*Math.PI/8);
      const value=44+lit+fiber*6+(direction?9:0);
      context.fillStyle='rgb('+value+' '+(value+2)+' '+(value+3)+')';
      context.fillRect(x,y,1,1);
    }
    output['carbon-weave.webp']=canvas.toDataURL('image/webp',.87).split(',')[1];
    canvas.width=512;canvas.height=512;
    const pixels=context.createImageData(512,512);
    let seed=3085117;
    const rand=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
    for(let y=0;y<512;y++) for(let x=0;x<512;x++){
      const id=(y*512+x)*4;
      const value=111+(rand()-.5)*44+5*Math.sin(x*.07+y*.055)+4*Math.cos(x*.084-y*.12);
      pixels.data.set([value,value*.990,value*.954,255],id);
    }
    context.putImageData(pixels,0,0);
    for(let i=0;i<16800;i++){
      const x=rand()*512,y=rand()*512,w=.38+rand()*1.55;
      context.fillStyle=i%3===0?'#d6cdb567':'#252b2761';
      context.fillRect(x,y,w,w*(.38+rand()*.47));
    }
    for(let i=0;i<5;i++){
      const x=rand()*512,y=rand()*512;
      context.beginPath();
      context.moveTo(x,y);
      let dx=x,dy=y;
      for(let j=0;j<23;j++){dx+=rand()*9-2;dy+=rand()*8-3.5;context.lineTo(dx,dy);}
      context.strokeStyle='#2226224a';context.lineWidth=.63+rand()*.6;context.stroke();
    }
    output['asphalt-aggregate.webp']=canvas.toDataURL('image/webp',.84).split(',')[1];
    return output;
  });
  mkdirSync('public/textures',{recursive:true});
  for(const [name,data] of Object.entries(textures))writeFileSync('public/textures/'+name,Buffer.from(data,'base64'));
}finally{await browser.close();}
