const routeStart=-34;
const routeEnd=566;
export const cityRoad={start:routeStart,end:routeEnd,halfWidth:9.2,bridgeStart:394,bridgeEnd:464} as const;
export const citySpawn={x:2.25,z:-13};
export const cityCrossStreets=[27,84,147,204,256,319,527];
export const cityDistricts=[
  {name:'Downtown',start:routeStart,end:114,landmark:'Meridian Spire',landmarkZ:42,color:'#507c82'},
  {name:'Industrial',start:114,end:229,landmark:'Foundry Works',landmarkZ:173,color:'#9d704f'},
  {name:'Harbor',start:229,end:356,landmark:'Tide Gate Cranes',landmarkZ:279,color:'#4e8295'},
  {name:'Highway',start:356,end:routeEnd,landmark:'Skyline Bridge',landmarkZ:430,color:'#7b879e'},
] as const;
export const districtAt=(z:number)=>cityDistricts.find(district=>z<district.end)??cityDistricts[3];

// Rendered deck, markings, railings, suspension collision and map use the same grade.
export const cityGrades=[
  [routeStart,0],[356,0],[371,.35],[385,2.02],[394,3.39],[406,4.15],
  [453,4.15],[464,3.39],[475,2.02],[489,.35],[504,0],[routeEnd,0]
] as const;
export function cityHeight(z:number) {
  for(let i=1;i<cityGrades.length;i++){
    const [end,top]=cityGrades[i];
    if(z>end)continue;
    const [start,bottom]=cityGrades[i-1];
    const t=Math.max(0,(z-start)/(end-start));
    return bottom+(top-bottom)*t;
  }
  return 0;
}

export function drawCityMap(canvas:HTMLCanvasElement,x:number,z:number,yaw:number,big:boolean) {
  const ctx=canvas.getContext('2d')!;
  const {width,height}=canvas;
  const mid=width*.5;
  const scale=big?(height-48)/(routeEnd-routeStart):2.05;
  const center=big?(routeEnd+routeStart)*.5:z;
  const px=(value:number)=>mid+(value-(big?0:x))*scale;
  const pz=(value:number)=>height*.5-(value-center)*scale;
  ctx.fillStyle='#14201f';
  ctx.fillRect(0,0,width,height);
  for(const district of cityDistricts) {
    const top=pz(district.end), length=(district.end-district.start)*scale;
    ctx.globalAlpha=.23;
    ctx.fillStyle=district.color;
    ctx.fillRect(0,top,width,length);
    ctx.globalAlpha=1;
    ctx.fillStyle='#37423f';
    ctx.fillRect(px(-9.2),top,18.4*scale,length);
    if(!big&&top>0&&top<height) {
      ctx.strokeStyle=district.color;
      ctx.beginPath();ctx.moveTo(7,top);ctx.lineTo(width-7,top);ctx.stroke();
    }
  }
  const bridgeTop=pz(cityRoad.bridgeEnd),bridgeSize=(cityRoad.bridgeEnd-cityRoad.bridgeStart)*scale;
  ctx.fillStyle='#274754';
  ctx.fillRect(0,bridgeTop,Math.max(0,px(-9.2)),bridgeSize);
  ctx.fillRect(px(9.2),bridgeTop,Math.max(0,width-px(9.2)),bridgeSize);
  const harborTop=pz(356);
  ctx.fillRect(px(15),harborTop,Math.max(0,width-px(15)),(356-229)*scale);
  ctx.fillStyle='#404b46';
  for(const cross of cityCrossStreets){
    const right=cross>=229&&cross<356?0:33;
    ctx.fillRect(px(-33),pz(cross+3.6),(33+right)*scale,7.2*scale);
  }
  if(big)for(const district of cityDistricts) {
    const where=pz(district.landmarkZ);
    ctx.strokeStyle=district.color;
    ctx.beginPath();ctx.moveTo(mid+7,where);ctx.lineTo(mid+24,where);ctx.stroke();
    ctx.textAlign='left';
    ctx.font='bold 12px sans-serif';ctx.fillStyle='#effbf5';
    ctx.fillText(district.name,mid+28,where-2);
    ctx.font='10px sans-serif';ctx.fillStyle='#c3d8cf';
    ctx.fillText(district.landmark,mid+28,where+11);
  }

  ctx.strokeStyle='#c9d5c295';
  ctx.setLineDash([3,5]);
  ctx.beginPath();ctx.moveTo(px(0),pz(routeStart));ctx.lineTo(px(0),pz(routeEnd));ctx.stroke();
  ctx.setLineDash([]);
  ctx.save();
  ctx.translate(px(x),pz(z));ctx.rotate(yaw);
  ctx.fillStyle='#d8ffdf';
  ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(4,5);ctx.lineTo(0,3);ctx.lineTo(-4,5);ctx.closePath();ctx.fill();
  ctx.restore();
  ctx.textAlign=big?'left':'center';
  ctx.fillStyle='#d8ffdf';ctx.font='10px monospace';ctx.fillText('N',big?11:mid,15);
  if(!big){
    const label=districtAt(z).name.toUpperCase();
    const labelWidth=ctx.measureText(label).width+14;
    ctx.fillStyle='#14201f';
    ctx.fillRect(mid-labelWidth/2,height-29,labelWidth,16);
    ctx.fillStyle='#d8ffdf';
    ctx.fillText(label,mid,height-18);
  }
}
