import * as T from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {mkdirSync,writeFileSync} from 'node:fs';

// The exporter uses FileReader for the GLB container. This adapter reads Node Blobs.
globalThis.FileReader=class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then(result=>{this.result=result;this.onloadend?.();});
  }
};

const profile=[
  // z, shoulder half-width, shoulder height, crown height, rocker, lower half-width
  [-2.42,.73,.775,.810,.43,.692],[-2.37,.821,.806,.860,.315,.770],
  [-2.24,.893,.843,.918,.275,.856],[-2.03,.924,.851,.932,.233,.886],
  [-1.74,.941,.846,.914,.221,.895],[-1.50,.946,.832,.884,.215,.888],
  [-1.23,.932,.804,.859,.218,.886],[-.89,.922,.778,.838,.224,.889],
  [-.28,.928,.763,.826,.221,.902],[.36,.929,.761,.844,.219,.900],
  [.86,.926,.771,.875,.217,.888],[1.21,.936,.788,.868,.212,.877],
  [1.52,.946,.798,.841,.213,.883],[1.75,.933,.787,.806,.215,.889],
  [1.98,.908,.758,.777,.222,.867],[2.17,.863,.712,.727,.25,.829],
  [2.33,.804,.666,.692,.284,.776],[2.42,.749,.641,.654,.323,.720]
];
const axle=4.88*.309;
const mix=T.MathUtils.lerp;
const clamp=T.MathUtils.clamp;
const vec=(a)=>new T.Vector3(...a);

function section(z,column) {
  const index=Math.max(0,profile.findIndex(row=>row[0]>=z)-1);
  const a=profile[index],b=profile[index+1],before=profile[Math.max(0,index-1)],after=profile[Math.min(profile.length-1,index+2)];
  const span=b[0]-a[0],t=clamp((z-a[0])/span,0,1),t2=t*t,t3=t2*t;
  const m0=span*(b[column]-before[column])/(b[0]-before[0]);
  const m1=span*(after[column]-a[column])/(after[0]-a[0]);
  return (2*t3-3*t2+1)*a[column]+(t3-2*t2+t)*m0+(-2*t3+3*t2)*b[column]+(t3-t2)*m1;
}
function arch(z) {
  const d=Math.abs(Math.abs(z)-axle)/.446;
  return d<1?.224+.530*Math.sqrt(1-d*d):0;
}
function top(z,u) {
  const s=Math.abs(u);
  const wide=section(z,1);
  const crown=section(z,3),shoulder=section(z,2);
  const ridge=Math.pow(Math.sin(s*Math.PI),6);
  const detail=z>.9?.014*ridge:.006*ridge;
  return [wide*u,mix(crown,shoulder,Math.pow(s,2.5))+detail,z];
}
function flank(z,t,side) {
  const width=section(z,1), sill=Math.max(section(z,4),arch(z));
  const belt=section(z,2);
  const bulge=(.027*Math.sin(t*Math.PI)-.013*Math.sin(t*Math.PI*2))*(.7+.3*Math.cos(z*1.5));
  const x=mix(section(z,5),width,t)+bulge;
  return [side*x,mix(sill,belt,t),z];
}

const standard=(name,color,metalness,roughness,extra={})=>new T.MeshStandardMaterial({name,color,metalness,roughness,side:T.DoubleSide,...extra});
const physical=(name,color,metalness,roughness,extra={})=>new T.MeshPhysicalMaterial({name,color,metalness,roughness,side:T.DoubleSide,...extra});
const paint=physical('Aurum paint',0xc99a2b,.62,.29,{clearcoat:.84,clearcoatRoughness:.22,vertexColors:true});
const paintDark=physical('Carbon clearcoat',0x24282a,.63,.31,{clearcoat:.51,clearcoatRoughness:.25});
const lacquer=physical('Piano black',0x14181a,.41,.24,{clearcoat:.67,clearcoatRoughness:.19,vertexColors:true});
const chrome=standard('Brushed chrome',0x929da5,.93,.29);
const satin=standard('Bead-blasted aluminum',0x666b71,.73,.35);
const rubber=standard('Sport rubber',0x202225,.03,.90,{vertexColors:true});
const tread=standard('Tread recess',0x0b0d0e,0,.93);
const sidewall=standard('Sidewall lettering',0x34383a,.04,.74);
const rotor=standard('Ventilated iron disc',0x7f8184,.75,.38,{vertexColors:true});
const caliper=physical('Ceramic red caliper',0xb12420,.26,.33,{clearcoat:.49});
const alloys=physical('Forged gloss alloy',0x343b43,.81,.27,{clearcoat:.42});
const vent=standard('Intake recess',0x080a0b,.05,.75);
const gasket=standard('Glass seal and seams',0x171818,.14,.66);
const smoked=physical('Smoked LED lens',0x300d12,.30,.19,{clearcoat:.81,clearcoatRoughness:.16});
const glass=physical('Tinted cabin glass',0x354b56,.16,.16,{clearcoat:.88,clearcoatRoughness:.18,transparent:true,opacity:.53,depthWrite:false});
const leather=standard('Charcoal leather',0x303337,.04,.67,{vertexColors:true});
const leatherDark=standard('Leather bolster',0x202529,.04,.72,{vertexColors:true});
const stitch=standard('Leather stitching',0x806e5c,.07,.65);
const driverDisplay=standard('Driver display',0x94c5d6,.07,.35);
const centerDisplay=standard('Center display',0x94c5d6,.07,.35);
const mirror=physical('Mirror glass',0xa5b7c2,.90,.13,{clearcoat:.36});
const ambient=standard('Cabin ambient',0x367ca8,.05,.44,{emissive:0x3daacb,emissiveIntensity:1.05});
const heat=standard('Heated glass traces',0x8b6845,.13,.56);
const lamp=(name,color,power)=>standard(name,color,.18,.25,{emissive:color,emissiveIntensity:power});
const rear=lamp('Tail signature',0xd32127,.84);
const stop=lamp('Brake signature',0xd70c12,.20);
const rev=lamp('Reverse signature',0xe2ebfc,.035);
const left=lamp('Left indicator',0xf9a01e,.05);
const right=lamp('Right indicator',0xf9a01e,.05);
const led=lamp('Headlight signature',0xd2ebff,.24);
const reflector=physical('Bumper reflectors',0xa21b11,.21,.21,{clearcoat:.81});

function geometry(position,faces,uv,color) {
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(position,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new T.Float32BufferAttribute(color,3));
  g.setIndex(faces);g.computeVertexNormals();return g;
}
function surface(a,b,sample,shade=()=>1) {
  const pos=[], faces=[], uv=[],colors=[];
  for(let row=0;row<=b;row++)for(let col=0;col<=a;col++){
    const u=col/a,v=row/b, p=sample(u,v), ao=shade(u,v,p);
    pos.push(...p);uv.push(u,v);colors.push(ao,ao,ao);
    if(col<a&&row<b){
      const i=row*(a+1)+col;
      faces.push(i,i+1,i+a+1,i+1,i+a+2,i+a+1);
    }
  }
  return geometry(pos,faces,uv,colors);
}
function mesh(group,name,g,m) {
  const o=new T.Mesh(g,m);o.name=name;group.add(o);return o;
}
function roundedOutline(points,detail) {
  const shape=new T.Shape();
  const pairs=points.map((point,i)=>{
    const a=points[(i+points.length-1)%points.length],b=points[(i+1)%points.length];
    return [point,[mix(point[0],a[0],.24),mix(point[1],a[1],.24)],[mix(point[0],b[0],.24),mix(point[1],b[1],.24)]];
  });
  shape.moveTo(...pairs[0][1]);
  for (const [point,start,end] of pairs) {shape.lineTo(...start);shape.quadraticCurveTo(...point,...end);}
  shape.closePath();
  return new T.ShapeGeometry(shape,detail);
}
function panel(group,name,points,to3,mat,detail=5) {
  const g=roundedOutline(points,detail);
  const p=g.attributes.position, colors=[];
  for(let i=0;i<p.count;i++) {
    const q=to3(p.getX(i),p.getY(i));p.setXYZ(i,...q);
    const ao=.79+.20*clamp(q[1]*1.4,0,1);colors.push(ao,ao,ao);
  }
  g.computeVertexNormals();g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return mesh(group,name,g,mat);
}
function screen(group,name,rect,to3,mat) {
  const [minX,maxX,minY,maxY]=rect;
  return mesh(group,name,surface(4,4,(u,v)=>to3(mix(minX,maxX,u),mix(minY,maxY,v))),mat);
}
function tubing(group,name,points,width,mat,segments=16,sides=5) {
  const line=new T.CatmullRomCurve3(points.map(vec));
  const g=new T.TubeGeometry(line,segments,width,sides,false);
  return mesh(group,name,g,mat);
}
function sampled(count,fn) {return Array.from({length:count},(_,i)=>fn(i/(count-1)));}
function capsule(group,name,xyz,size,mat,detail=16,power=.78) {
  const g=surface(detail,Math.ceil(detail*.65),(u,v)=>{
    const a=u*Math.PI*2,b=(v-.5)*Math.PI;
    const e=(f)=>Math.sign(f)*Math.pow(Math.abs(f),power);
    return [xyz[0]+e(Math.cos(a)*Math.cos(b))*size[0],xyz[1]+e(Math.sin(b))*size[1],xyz[2]+e(Math.sin(a)*Math.cos(b))*size[2]];
  },(u,v)=>.67+.31*Math.sin(v*1.4));
  return mesh(group,name,g,mat);
}
function revolve(group,name,rings,mat,detail,center=[0,0,0],axis='x') {
  return mesh(group,name,surface(detail,rings.length-1,(u,v)=>{
    const a=u*Math.PI*2,[x,r]=rings[Math.round(v*(rings.length-1))];
    return axis==='z'?[center[0]+r*Math.cos(a),center[1]+r*Math.sin(a),center[2]+x]:
      [center[0]+x,center[1]+r*Math.cos(a),center[2]+r*Math.sin(a)];
  },(u,v)=>.74+.24*Math.sin(Math.PI*v)),mat);
}
function mergeParts(group) {
  group.updateMatrixWorld(true);
  const groups=new Map();
  for(const o of group.children){
    if(!(o instanceof T.Mesh))continue;
    let parts=groups.get(o.material);
    if(!parts){parts=[];groups.set(o.material,parts);}
    parts.push(o);
  }
  for(const [material,parts] of groups){
    if(parts.length===1)continue;
    const geometries=parts.map(o=>{
      o.updateMatrix();
      const g=o.geometry.clone().applyMatrix4(o.matrix);
      if(!g.hasAttribute('color')){
        const c=new Float32Array(g.attributes.position.count*3).fill(1);
        g.setAttribute('color',new T.BufferAttribute(c,3));
      }
      return g;
    });
    const merged=mergeGeometries(geometries);
    if(!merged)throw new Error('Incompatible material geometry '+material.name);
    geometries.forEach(g=>g.dispose());group.remove(...parts);
    mesh(group,material.name,merged,material);
    parts.forEach(o=>o.geometry.dispose());
  }
}
function buildShell(group,high){
  const cuts=high?110:50, cross=high?28:12, belts=high?12:6;
  for(const [start,end] of [[-2.417,-1.426],[.993,2.417]]){
    mesh(group,'Sculpted hood and deck',surface(cross,high?45:23,(u,v)=>top(mix(start,end,v),u*2-1),(u,v)=>.82+.17*Math.sin(u*Math.PI)),paint);
  }
  for(const side of [-1,1]){
    mesh(group,'Exposed cabin shoulder',surface(high?8:4,high?48:24,(u,v)=>top(mix(-1.426,.993,v),mix(.75,1,u)*side),(u)=>.84+.11*u),paint);
    mesh(group,'Sculpted quarter panels',surface(cuts,belts,(u,v)=>flank(mix(-2.417,2.417,u),v,side),(u,v)=>mix(.59,1,Math.pow(v,.42))),paint);
    for(const center of [-axle,axle]){
      mesh(group,'Recessed wheel-house surround',surface(high?32:16,4,(u,v)=>{
        const z=center+mix(-.445,.445,u), a=flank(z,0,side);
        return [a[0]-side*v*.12,a[1]-.032*Math.sin(v*Math.PI/2),z];
      },(u,v)=>1-v*.46),lacquer);
      tubing(group,'Rounded painted arch lip',sampled(high?22:12,t=>{
        const z=center+mix(-.441,.441,t), [x,y]=flank(z,0,side);
        return [x+side*.008,y+.008,z];
      }),.011,paint,high?32:16,5);
    }
    const sill=[[-1.07,0],[-.91,.06],[.87,.06],[1.08,0]];
    panel(group,'Carbon side sill',sill.map(([z,y])=>[z,.208+y]),(z,y)=>[side*(.902+.027*Math.sin((z+1.1)/2.2*Math.PI)),y,z],paintDark);
    tubing(group,'Rocker seam',[[-.91,.247,-1.05],[-.942,.248,-.73],[-.947,.248,.50],[-.924,.260,1.03]].map(([x,y,z])=>[-side*x,y,z]),.006,gasket,22);
    for(const door of [-.98,-.115,.92]){
      tubing(group,'Door shut line',sampled(12,t=>{
        const z=door+(door===-.98?-.15:door===.92?.12:-.024)*Math.pow(t,1.58);
        const [x,y]=flank(z,mix(.13,.99,t),side);
        return [x+side*.007,y,z];
      }),high?.0029:.0040,gasket,high?14:8,4);
    }
    for(const [a,b] of [[-.98,-.115],[-.115,.92]]){
      tubing(group,'Lower door cut',sampled(14,t=>{
        const z=mix(a,b,t),[x,y]=flank(z,.13,side);
        return [x+side*.008,y,z];
      }),.0028,gasket,14,4);
    }
    for(const h of [-.65,.29]){
      const [x,y]=flank(h,.78,side);
      capsule(group,'Door handle aperture',[x+side*.004,y,h],[.012,.020,.100],vent,12,.5);
      const handle=new T.Group();handle.name=side===-1?'Port handles':'Starboard handles';group.add(handle);
      capsule(handle,'Flush release lever',[x+side*.013,y+.002,h+.006],[.012,.009,.075],satin,14,.52);
    }
    const mirrorRoot=[side*.908,.995,.765];
    capsule(group,'Mirror stem',[side*.877,.949,.726],[.112,.026,.065],lacquer,14,.62);
    capsule(group,'Mirror body',mirrorRoot,[.142,.058,.094],paint,high?22:13,.70);
    capsule(group,'Mirror reflective inset',[side*.92,1.001,.683],[.119,.046,.012],mirror,16,.65);
    if(high)tubing(group,'Mirror indicator',[[side*.836,.978,.831],[side*.930,.978,.849],[side*1.013,.974,.810]],.005,side===1?left:right,12);
    tubing(group,'Wing vent',[[-.91,.302,1.04],[-.925,.389,1.077],[-.932,.48,1.063]].map(([x,y,z])=>[-side*x,y,z]),.013,lacquer,12);
  }
  for(const side of [-1,1]){
    tubing(group,'Hood split line',sampled(22,t=>{
      const z=mix(.939,2.318,t), [x,y]=top(z,side*(.62+.19*t));
      return [x,y+.005,z];
    }),.0026,gasket,high?24:12,4);
    tubing(group,'Deck split line',sampled(18,t=>{
      const z=mix(-2.295,-1.24,t),[x,y]=top(z,side*(.78-.12*t));
      return [x,y+.005,z];
    }),.0026,gasket,high?22:10,4);
  }
  capsule(group,'Flat undertray',[0,.226,-.02],[.75,.077,2.20],lacquer,high?28:16,.32);
}

function buildRear(group,high){
  const depth=(x,y)=>-2.419+.244*Math.pow(Math.abs(x)/.96,3.4)+.093*Math.pow((y-.59)/.38,2);
  const rearPoint=(x,y,offset=0)=>[x,y,depth(x,y)-offset];
  const sheet=(name,points,mat,offset)=>panel(group,name,points,(x,y)=>rearPoint(x,y,offset),mat,high?8:4);
  sheet('Trunk and quarter endcap',[[-.86,.71],[-.75,.859],[-.47,.889],[.47,.889],[.75,.859],[.86,.71],[.79,.515],[-.79,.515]],paint,.000);
  sheet('Sculpted bumper endcap',[[-.881,.543],[-.80,.654],[-.56,.621],[.56,.621],[.80,.654],[.881,.543],[.824,.346],[.65,.281],[-.65,.281],[-.824,.346]],paint,.020);
  sheet('Carbon diffuser',[[-.782,.373],[-.63,.442],[-.403,.420],[-.263,.342],[.263,.342],[.403,.420],[.63,.442],[.782,.373],[.682,.250],[.39,.216],[-.39,.216],[-.682,.250]],paintDark,.046);
  sheet('Central diffuser throat',[[-.395,.328],[.395,.328],[.321,.225],[-.321,.225]],lacquer,.059);
  for(const x of [-.385,-.228,-.078,.078,.228,.385]){
    mesh(group,'Diffuser vertical vane',surface(2,5,(u,v)=>[x+u*.012,.215+v*(.072+.03*Math.abs(x)),mix(-2.16,-2.484,v*.6+.4)]),lacquer);
  }
  tubing(group,'Bumper shut line',sampled(20,t=>{
    const x=mix(-.817,.817,t), y=.617+.027*Math.pow(Math.abs(x)/.82,3);
    return rearPoint(x,y,.027);
  }),.0042,gasket,high?28:15,4);
  tubing(group,'Deck lower shut line',sampled(20,t=>{
    const x=mix(-.756,.756,t);return rearPoint(x,.824-.025*Math.pow(Math.abs(x)/.75,2),.015);
  }),.0045,gasket,high?30:16,4);

  sheet('Satin plate bracket',[[-.254,.612],[.254,.612],[.264,.474],[-.264,.474]],lacquer,.025);
  tubing(group,'Plate aperture edge',[rearPoint(-.254,.611,.032),rearPoint(0,.611,.035),rearPoint(.254,.611,.032)],.0045,satin,14);
  tubing(group,'Plate lights',[[-.156,.610,-2.47],[0,.611,-2.47],[.156,.610,-2.47]],.0027,rev,16);
  mesh(group,'Integrated deck spoiler',surface(high?36:18,9,(u,v)=>{
    const x=mix(-.868,.868,u), edge=Math.pow(Math.abs(x)/.87,4);
    return [x,.911-.055*edge+.027*Math.sin(v*Math.PI/2),mix(-2.118,-2.392,v)+.111*edge];
  },(u,v)=>.78+.18*v),paint);
  tubing(group,'Spoiler carbon trailing lip',sampled(24,t=>{
    const x=mix(-.865,.865,t), e=Math.pow(Math.abs(x)/.87,4);return [x,.94-.055*e,-2.390+.111*e];
  }),.010,paintDark,high?34:17);

  for(const side of [-1,1]){
    const flipped=points=>points.map(([x,y])=>[x*side,y]);
    sheet('Smoked wraparound tail housing',flipped([[.106,.762],[.257,.771],[.647,.789],[.833,.804],[.915,.776],[.9,.716],[.786,.682],[.434,.685],[.266,.698],[.113,.703]]),smoked,.036);
    sheet('Gloss lamp recess',flipped([[.122,.756],[.627,.775],[.817,.789],[.888,.773],[.872,.723],[.769,.700],[.465,.704],[.119,.718]]),lacquer,.042);
    const signature=[[.144,.739],[.289,.742],[.498,.754],[.709,.769],[.833,.781],[.871,.768]].map(([x,y])=>rearPoint(side*x,y,.058));
    tubing(group,'Twin blade taillight upper optic',signature,.0105,rear,high?28:16,6);
    const lower=[[.147,.725],[.351,.721],[.622,.735],[.776,.744],[.853,.763]].map(([x,y])=>rearPoint(side*x,y,.060));
    tubing(group,'Twin blade taillight lower optic',lower,.0056,rear,high?27:14,6);
    for(let i=0;i<(high?9:5);i++){
      const x=.375+i*(high?.043:.078);const y=.710+(x-.37)*.044;
      tubing(group,'Segmented brake emitter',[rearPoint(x*side,y+.016,.062),rearPoint((x+.014)*side,y+.008,.063),rearPoint((x+.026)*side,y+.008,.063)],.0047,stop,5,4);
    }
    for(let i=0;i<(high?6:4);i++){
      const x=.613+i*(high?.036:.055);
      tubing(group,'Progressive indicator optic',[rearPoint(x*side,.697,.069),rearPoint((x+.024)*side,.703,.068)],.0053,side===1?left:right,4,5);
    }
    tubing(group,'Reverse LED optics',[rearPoint(.16*side,.705,.062),rearPoint(.221*side,.702,.064),rearPoint(.266*side,.705,.061)],.0063,rev,11,5);
    sheet('Lower bumper reflector',flipped([[.59,.499],[.759,.526],[.803,.510],[.769,.484],[.602,.468]]),reflector,.037);
    for(const displacement of [0,.138]){
      const x=side*(.508+displacement),y=.285,z=depth(x,y)-.051;
      revolve(group,'Rolled chrome exhaust tip',[[.137,.059],[.086,.061],[.018,.059],[-.015,.055],[-.024,.051],[-.022,.047],[-.004,.046],[.094,.046]],chrome,high?30:18,[x,y,z],'z');
      revolve(group,'Recessed exhaust bore',[[.102,0],[.102,.047],[.020,.047]],vent,high?24:14,[x,y,z],'z');
    }
  }
}
function buildFront(group,high){
  const depth=(x,y)=>2.421-.233*Math.pow(Math.abs(x)/.96,3.1)-.073*Math.pow((y-.496)/.46,2);
  const front=(x,y,offset=0)=>[x,y,depth(x,y)+offset];
  const sheet=(name,points,mat,offset)=>panel(group,name,points,(x,y)=>front(x,y,offset),mat,high?8:4);
  sheet('Aerodynamic nose and bumper',[[-.89,.558],[-.817,.710],[-.638,.735],[.638,.735],[.817,.710],[.89,.558],[.82,.305],[.66,.244],[-.66,.244],[-.82,.305]],paint,.008);
  const upper=[[-.537,.635],[-.433,.677],[.433,.677],[.537,.635],[.480,.377],[.401,.326],[-.401,.326],[-.480,.377]];
  sheet('Recessed main grille',upper,vent,.030);
  const outer=upper.map(([x,y])=>front(x,y,.046));outer.push(outer[0]);
  tubing(group,'Machined grille surround',outer,.012,satin,high?52:30,6);
  for(let row=0;row<(high?7:4);row++){
    const y=.384+row*(high?.037:.069),extent=mix(.434,.493,row/(high?6:3));
    tubing(group,'Grille horizontal blade',sampled(9,t=>front(mix(-extent,extent,t),y,.035)),.0064,lacquer,14,4);
    if(high)for(let j=-7;j<=7;j++){
      const x=j*.059+(row%2)*.029;
      tubing(group,'Grille mesh tooth',[front(x,y-.012,.041),front(x+.013,y,.043),front(x,y+.011,.042)],.0030,satin,5,3);
    }
  }
  sheet('Carbon lower splitter',[[-.823,.319],[-.575,.295],[-.365,.305],[.365,.305],[.575,.295],[.823,.319],[.758,.230],[-.758,.230]],paintDark,.036);
  for(const side of [-1,1]){
    const flipped=points=>points.map(([x,y])=>[side*x,y]);
    sheet('Corner intake',flipped([[.554,.528],[.836,.571],[.863,.537],[.818,.401],[.747,.350],[.549,.375]]),vent,.036);
    for(let i=0;i<4;i++){
      const x=.594+i*.061;
      tubing(group,'Corner intake guide',[front(side*x,.395,.041),front(side*(x+.041),.535,.047)],.009,lacquer,6);
    }
    sheet('Shadowed projector housing',flipped([[.466,.672],[.591,.730],[.764,.745],[.861,.711],[.866,.668],[.807,.620],[.627,.622],[.486,.638]]),lacquer,.038);
    tubing(group,'Swept headlight daytime optic',[[.492,.651],[.601,.662],[.778,.662],[.848,.703]].map(([x,y])=>front(side*x,y,.053)),.0088,led,high?25:16,6);
    for(const x of [.642,.733]){
      capsule(group,'LED projector',front(side*x,.691,.058),[.044,.019,.013],led,high?14:10,.61);
    }
    tubing(group,'Front signal optic',[front(side*.768,.637,.054),front(side*.821,.650,.054),front(side*.865,.678,.053)],.0068,side===1?left:right,13);
  }
  const emblem=[[0,.704],[.062,.686],[.045,.652],[0,.641],[-.045,.652],[-.062,.686]];
  sheet('Aurum geometric badge',emblem,chrome,.050);
}

function canopy(z) {
  const guides=[[-1.59,.766,.899],[-1.37,.746,1.037],[-1.04,.701,1.252],[-.72,.652,1.406],[-.47,.641,1.433],[.23,.631,1.411],[.47,.631,1.371],[.70,.664,1.223],[.92,.704,1.042],[1.11,.751,.879]];
  const i=Math.max(0,guides.findIndex(g=>g[0]>=z)-1),a=guides[i],b=guides[i+1];
  const t=clamp((z-a[0])/(b[0]-a[0]),0,1);
  return [mix(a[1],b[1],t),mix(a[2],b[2],t)];
}
function canopyTop(z,t) {
  const [w,h]=canopy(z);
  const downturn=(.078+.028*Math.cos(z*1.4))*Math.pow(Math.abs(t),2.7);
  return [w*t,h-downturn,z];
}
function sideWindow(z,t,side) {
  const [w,h]=canopy(z), lower=.802+.046*Math.pow(Math.abs(z),1.65);
  return [side*mix(.828,w,t),mix(lower,h-.073,t),z];
}

function buildCabin(group,high){
  for(const [start,end,mat,name] of [[-1.57,-.702,glass,'Curved heated backlight'],[-.715,.480,paint,'Continuous roof panel'],[.461,1.108,glass,'Laminated windshield']]){
    mesh(group,name,surface(high?26:15,high?26:12,(u,v)=>canopyTop(mix(start,end,v),u*2-1),(u,v)=>.82+.18*Math.sin(u*Math.PI)),mat);
  }
  for(const z of [-.71,.47]){
    tubing(group,'Roof glass weatherstrip',sampled(18,t=>{
      const p=canopyTop(z,t*2-1);p[1]+=.007;return p;
    }),.011,gasket,high?25:15,5);
  }
  mesh(group,'Dark cloth headliner',surface(high?24:14,high?24:12,(u,v)=>{
    const p=canopyTop(mix(-.701,.467,v),mix(-.966,.966,u));p[1]-=.024;return p;
  },(u)=>.64+.31*Math.sin(u*Math.PI)),leatherDark);
  for(const side of [-1,1]){
    const bottom=sampled(20,t=>sideWindow(mix(-1.46,1.045,t),0,side));
    tubing(group,'Flush window sill brightwork',bottom,.011,satin,high?28:15,5);
    for(const [start,end] of [[-1.435,-.34],[-.313,1.026]]){
      mesh(group,'Tinted curved side glass',surface(high?28:15,high?9:5,(u,v)=>sideWindow(mix(start,end,u),v,side)),glass);
    }
    const rail=sampled(20,t=>canopyTop(mix(-1.57,1.105,t),side));
    tubing(group,'Painted roof cant rail',rail,.030,paint,high?27:16,8);
    tubing(group,'Cabin pillar trim',rail.map(([x,y,z])=>[x-.024*side,y-.017,z]),.027,leatherDark,high?27:16,7);
    tubing(group,'Window frame seal',rail.map(([x,y,z])=>[x+.018*side,y-.033,z]),.010,gasket,high?27:16,5);
    mesh(group,'Satin B-pillar',surface(3,high?10:6,(u,v)=>{
      const p=sideWindow(mix(-.375,-.265,u)-.071*v,v,side);p[0]+=.009*side;return p;
    },(u,v)=>.77+.14*v),lacquer);
    for(const [z0,z1] of [[-1.55,-1.39],[.987,1.106]]){
      mesh(group,'Sculpted cabin pillar',surface(7,high?14:8,(u,v)=>{
        const z=mix(mix(z0,z1,u),mix(z0,z1,u)*.79,v*.30);
        const point=sideWindow(z,v,side);
        point[0]+=.012*side;return point;
      },(u,v)=>.81+.17*v),paint);
    }
  }
  for(let i=0;i<(high?12:6);i++){
    const z=mix(-1.53,-.759,i/(high?12:6));
    const line=sampled(15,t=>{
      const p=canopyTop(z,mix(-.927,.927,t));p[1]+=.0017;return p;
    });
    tubing(group,'Rear defroster conductor',line,high?.0008:.0011,heat,high?18:10,3);
  }
  if(high){
    for(const side of [-1,1]){
      tubing(group,'Parked windshield wiper arm',[[side*.27,.925,1.056],[side*.16,.976,.958],[-side*.26,.963,1.012]],.009,gasket,12,5);
    }
  }
  capsule(group,'Carpeted cabin floor',[0,.376,-.101],[.719,.054,1.35],leatherDark,high?20:12,.35);
  capsule(group,'Rear parcel shelf',[0,.883,-1.221],[.663,.031,.251],leatherDark,high?18:12,.43);
  capsule(group,'Rear bench',[0,.564,-.871],[.713,.117,.282],leather,high?20:12,.53);
  capsule(group,'Rear upright bench',[0,.757,-1.112],[.690,.251,.093],leatherDark,high?20:12,.57);
  for(const side of [-1,1]){
    const x=side*.392;
    capsule(group,'Rear headrest',[x,1.042,-1.007],[.154,.080,.078],leather,high?17:11,.61);
    capsule(group,'Front sports bucket cushion',[x,.574,.24],[.246,.107,.25],leather,high?21:13,.52);
    capsule(group,'Sports bucket seatback',[x,.827,-.034],[.235,.270,.121],leather,high?23:13,.58);
    capsule(group,'Integrated head restraint',[x,1.117,-.09],[.141,.119,.083],leather,high?18:12,.65);
    for(const ds of [-1,1]){
      capsule(group,'Deep lateral bolster',[x+.181*ds,.802,.053],[.075,.239,.089],leatherDark,high?15:10,.78);
      if(high){
        tubing(group,'Seat seam',[[x+ds*.147,.592,.444],[x+ds*.141,.648,.298],[x+ds*.142,.654,.120],[x+ds*.150,.846,.119],[x+ds*.113,1.001,.083]],.0028,stitch,22,4);
        tubing(group,'Rear headrest mount',[[x+ds*.086,.904,-1.049],[x+ds*.086,1.019,-1.026]],.008,satin,6,5);
      }
    }
    capsule(group,'Door card',[side*.718,.746,.084],[.079,.169,1.031],leatherDark,high?24:16,.41);
    tubing(group,'Cabin ambient strip',[[side*.736,.851,-.935],[side*.756,.869,-.592],[side*.754,.874,.491],[side*.725,.900,.850]],.0043,ambient,high?28:12,4);
    tubing(group,'Satin door pull',[[side*.688,.747,.479],[side*.694,.768,.382],[side*.682,.748,.288]],.010,satin,12,5);
  }
  capsule(group,'Swept leather dashboard',[0,.891,.884],[.738,.135,.265],leatherDark,high?28:16,.45);
  capsule(group,'Driver display cowl',[.337,1.016,.756],[.229,.063,.099],lacquer,high?20:13,.52);
  capsule(group,'Center armrest',[0,.672,-.132],[.132,.066,.258],leatherDark,high?18:12,.42);
  capsule(group,'Carbon center console',[0,.645,.391],[.159,.077,.414],paintDark,high?20:12,.44);
  capsule(group,'Electronic gear selector',[0,.751,.455],[.042,.067,.056],satin,high?16:10,.61);
  capsule(group,'Shift lever top',[0,.800,.447],[.046,.021,.062],lacquer,14,.52);
  panel(group,'Instrument cluster bezel',[[.125,1.031],[.547,1.031],[.554,.950],[.128,.950]],(x,y)=>[x,y,.625+.17*(y-.97)],lacquer,6);
  screen(group,'Instrument cluster screen',[.139,.537,.957,1.024],(x,y)=>[-x+.676,y,.619+.17*(y-.97)],driverDisplay);
  panel(group,'Floating center screen bezel',[[-.357,.913],[-.064,.913],[-.059,1.082],[-.359,1.082]],(x,y)=>[x,y,.627+.21*(y-.986)],lacquer,6);
  screen(group,'Digital center screen',[-.347,-.072,.925,1.072],(x,y)=>[-x-.419,y,.622+.21*(y-.986)],centerDisplay);
  tubing(group,'Dashboard horizontal ambient strip',[[-.677,.866,.736],[-.434,.869,.682],[.012,.854,.655],[.688,.868,.725]],.0046,ambient,high?30:13,5);
  const wheel=sampled(31,t=>{
    const a=t*Math.PI*2;return [.352+.139*Math.cos(a),.920+.124*Math.sin(a),.498+.064*Math.sin(a)];
  });
  tubing(group,'Stitched flat-bottom steering rim',wheel,.020,leatherDark,high?42:22,high?9:6);
  for(const side of [-1,1]){
    tubing(group,'Steering spoke',[[.352,.912,.494],[.352+side*.052,.917,.496],[.352+side*.121,.935,.511]],.020,satin,11,6);
    if(high)tubing(group,'Column paddle',[[.352+side*.109,.904,.544],[.352+side*.111,.973,.584]],.009,satin,8,5);
  }
  capsule(group,'Steering airbag',[.352,.924,.479],[.072,.043,.024],leather,16,.49);
  capsule(group,'Interior rearview mirror',[0,1.229,.561],[.126,.039,.035],lacquer,16,.58);
  capsule(group,'Rearview mirror reflector',[0,1.229,.531],[.113,.030,.008],mirror,16,.59);
}
function wheelAsset(root,high) {
  const spin=new T.Group();spin.name='Wheel rotating';root.add(spin);
  const fixed=new T.Group();fixed.name='Wheel fixed';root.add(fixed);
  const detail=high?56:30;
  revolve(spin,'Performance tire radial carcass',[
    [-.112,.262],[-.118,.287],[-.119,.306],[-.112,.325],[-.093,.343],[-.057,.348],
    [-.018,.349],[.020,.349],[.058,.348],[.089,.342],[.109,.329],[.119,.309],[.119,.288],[.106,.258]
  ],rubber,detail);
  for(const x of [-.056,-.021,.017,.054]){
    revolve(spin,'Longitudinal tread groove',[[x-.004,.3487],[x,.350],[x+.004,.3487]],tread,detail);
  }
  if(high){
    for(let i=0;i<52;i++){
      const a=i*Math.PI*2/52;
      for(const side of [-1,1]){
        const surfacePoint=(x,angle,r)=>[x,Math.cos(angle)*r,Math.sin(angle)*r];
        tubing(spin,'Chevron shoulder sipe',[surfacePoint(side*.062,a,.350),surfacePoint(side*.079,a+.033,.346),surfacePoint(side*.102,a+.052,.335)],.0025,tread,4,4);
      }
    }
    for(let i=0;i<22;i++){
      const a=i*Math.PI*2/42+.35;
      const p=(r,d)=>[.120,Math.cos(a+d)*r,Math.sin(a+d)*r];
      tubing(spin,'Raised tire sidewall detail',[p(.282,0),p(.300,.017),p(.300,.034)],.0029,sidewall,4,4);
    }
  }
  revolve(spin,'Forged barrel',[[.065,.209],[.107,.232],[.126,.245],[.133,.241],[.131,.233],[.108,.220]],alloys,detail);
  revolve(spin,'Machined rim highlights',[[.123,.242],[.130,.244],[.134,.242],[.132,.239]],satin,detail);
  revolve(spin,'Vented brake rotor',[[.016,.08],[.027,.186],[.039,.199],[.048,.197],[.046,.09]],rotor,detail);
  if(high){
    for(let i=0;i<18;i++){
      const a=i*Math.PI*2/18;
      for(const [r,d] of [[.169,0],[.185,.034]]){
        capsule(spin,'Rotor drill bore',[.049,Math.cos(a+d)*r,Math.sin(a+d)*r],[.001,.004,.004],vent,6,.92);
      }
    }
  }
  for(let i=0;i<10;i++){
    const a=i*Math.PI*2/10;
    const point=(radius,angle,x)=>[x,Math.cos(a+angle)*radius,Math.sin(a+angle)*radius];
    for(const offset of [-1,1]){
      mesh(spin,'Tapered split forged spoke',surface(high?8:5,high?8:5,(u,v)=>{
        const r=mix(.042,.238,v), bend=offset*(.035+.072*Math.pow(v,1.4));
        const width=mix(.178,.054,v);
        return point(r,bend+mix(-width,width,u),.092+.035*v+.006*Math.sin(u*Math.PI));
      }),alloys);
      if(high)tubing(spin,'Forged spoke milled highlight',[point(.114,offset*.057,.113),point(.178,offset*.081,.125),point(.224,offset*.102,.128)],.0028,satin,7,4);
    }
  }
  revolve(spin,'Hub and center cap',[[.092,.076],[.129,.072],[.141,.049],[.142,0]],alloys,detail);
  for(let i=0;i<5;i++){
    const a=i*Math.PI*2/5;
    revolve(spin,'Recessed wheel stud',[[.128,.012],[.138,.010],[.139,0]],satin,high?12:7,[0,.046*Math.cos(a),.046*Math.sin(a)]);
  }
  capsule(fixed,'Red brake caliper',[.058,.103,-.140],[.042,.090,.048],caliper,high?22:12,.55);
  if(high){
    tubing(fixed,'Caliper bridge',[[.089,.151,-.146],[.098,.107,-.179],[.092,.052,-.158]],.008,caliper,12,6);
    tubing(fixed,'Brake hydraulic pipe',[[.030,.048,-.149],[.009,.089,-.190],[.019,.143,-.173]],.0045,satin,10,4);
  }
  mergeParts(spin);mergeParts(fixed);
}
async function make(high) {
  const root=new T.Scene();
  const body=new T.Group();body.name='Aurum chassis';root.add(body);
  buildShell(body,high);buildRear(body,high);buildFront(body,high);buildCabin(body,high);
  wheelAsset(root,high);mergeParts(body);
  root.traverse(o=>{
    if(!(o instanceof T.Mesh))return;
    const g=o.geometry,normal=g.attributes.normal;
    for(let i=0;i<normal.count;i++){
      if(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))<.6)normal.setXYZ(i,0,1,0);
    }
    g.normalizeNormals();
    if(![paintDark,driverDisplay,centerDisplay].includes(o.material))g.deleteAttribute('uv');
    if(o.material.vertexColors&&g.hasAttribute('color')){
      const values=g.attributes.color.array;
      g.setAttribute('color',new T.Uint8BufferAttribute(Uint8Array.from(values,v=>Math.round(v*255)),3,true));
    }else g.deleteAttribute('color');
  });
  const result=await new GLTFExporter().parseAsync(root,{binary:true});
  const name=high?'aurum-sport.glb':'aurum-sport-low.glb';
  writeFileSync('public/models/'+name,new Uint8Array(result));
  console.log(name, Math.round(result.byteLength/1024)+' KiB');
}
mkdirSync('public/models',{recursive:true});
await make(true);
await make(false);
