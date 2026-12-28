import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js';
import {defaultCustom,parkedModels,type Level,type Preset} from './catalog';
import {makeCar} from './vehicle';
import {loadDistrict,loadPhotoscans,prepareSceneModels,sceneModel,type SceneModel} from './sceneAssets';

export type Obstacle={x:number;y:number;z:number;w:number;h:number;l:number;yaw?:number;pitch?:number;road?:boolean};
export const ground=(map:number,z:number)=> map===4 ? Math.max(0,Math.min(z,35))*.12 :
  map===2 ? -Math.max(0,Math.min(z-9,12))*.23 : 0;
const standard=(color:number,roughness=.85,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
const unitBox=new T.BoxGeometry(1,1,1);
const coneGeo=new T.CylinderGeometry(.04,.16,.42,14);
const drainGeo=new T.CylinderGeometry(.33,.33,.016,24);
const treeCard=new T.PlaneGeometry(1,1,1,4);
const groundMat=new T.MeshPhysicalMaterial({color:0xbbbbbb,roughness:.92,clearcoat:0,clearcoatRoughness:.20});
const ivory=standard(0xd8d3bc);
const yellow=standard(0xf5bd52);
const skid=standard(0x4e514c);
const concrete=standard(0x99988d);
const gray=standard(0x656e70);
const iron=standard(0x363c40,.5,.5);
const black=standard(0x272b2d);
const green=standard(0x979b79);
const edgeGrass=standard(0x9a9f86);
const orange=standard(0xf38033);
const brick=standard(0x9a7760);
const glass=new T.MeshStandardMaterial({color:0x354c57,roughness:.25,metalness:.44});
const windowGlow=new T.MeshStandardMaterial({color:0x394c54,roughness:.24,metalness:.25,emissive:0xffbc73,emissiveIntensity:.05});
const fascia=standard(0xd9d3ba);
const light=new T.MeshStandardMaterial({color:0xffe2a8,emissive:0xffb95b,emissiveIntensity:.8});
const roadCover=standard(0x292d2e,.55,.46);
const asphaltRepair=standard(0x55595b);
const trafficHousing=standard(0x252927,.62,.25);
const signalRed=new T.MeshStandardMaterial({color:0xa3291c,emissive:0xe92014,emissiveIntensity:.1});
const signalAmber=new T.MeshStandardMaterial({color:0xc4892b,emissive:0xef8a11,emissiveIntensity:.1});
const signalGreen=new T.MeshStandardMaterial({color:0x2d7855,emissive:0x4bf79e,emissiveIntensity:.1});
const trees:T.Material[]=[];
export const citySurfaces={asphalt:groundMat,brick,concrete,grass:edgeGrass,trees};
const breeze={value:0};
const wetSurface={value:0};
const seedRandom=(seed:number)=>()=>{seed=(1664525*seed+1013904223)>>>0;return seed/2**32;};

async function surfaceTexture(name:string,color:boolean,repeat=1) {
  const map=await new T.TextureLoader().loadAsync(import.meta.env.BASE_URL+'environment/'+name+'.webp');
  if(color)map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.setScalar(repeat);map.anisotropy=4;
  return map;
}
async function setSurface(material:T.MeshStandardMaterial,name:string,repeat:number,pbr:boolean) {
  const [color,normal,values]=await Promise.all([surfaceTexture(name+'_color',true,repeat),
    pbr?surfaceTexture(name+'_normal',false,repeat):undefined,pbr?surfaceTexture(name+'_arm',false,repeat):undefined]);
  material.map=color;material.normalMap=normal??null;material.normalScale.set(.52,.52);
  material.roughnessMap=values??null;material.aoMap=values??null;material.aoMapIntensity=.72;
}
async function prepareTrees(renderer:T.WebGLRenderer) {
  const types=['broadleaf','pine'];
  let maps:T.Texture[];
  if(renderer.extensions.has('WEBGL_compressed_texture_s3tc')&&renderer.extensions.has('WEBGL_compressed_texture_s3tc_srgb')){
    const loader=new KTX2Loader().detectSupport(renderer);
    const atlases=await Promise.all(types.map(type=>loader.loadAsync(import.meta.env.BASE_URL+'environment/'+type+'.ktx2')));
    maps=atlases.flatMap(atlas=>[0,1,2].map((frame)=>{
      const view=frame===0?atlas:atlas.clone();
      view.repeat.set(1/3,-1);view.offset.set(frame/3,1);return view;
    }));
    loader.dispose();
  }else maps=await Promise.all(types.flatMap(type=>[0,1,2].map(frame=>surfaceTexture(type+'-'+frame,true))));
  maps.forEach(map=>{
    map.wrapS=map.wrapT=T.ClampToEdgeWrapping;
    const leaves=new T.MeshStandardMaterial({map,color:0xcad0ba,alphaTest:.43,side:T.DoubleSide,roughness:.98,envMapIntensity:.15});
    leaves.onBeforeCompile=shader=>{
      shader.uniforms.uBreeze=breeze;
      shader.vertexShader='uniform float uBreeze;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nfloat canopy = max(0.0,position.y + .45); transformed.x += sin(uBreeze * 1.5 + uv.x * 2.0) * canopy * canopy * .018;');
    };
    trees.push(leaves);
  });
}
function signTexture(title:string,sub:string) {
  const c=document.createElement('canvas');c.width=1024;c.height=256;
  const g=c.getContext('2d')!;
  g.fillStyle='#20282a';g.fillRect(0,0,1024,256);
  g.fillStyle='#e6be72';g.fillRect(30,36,10,182);
  g.font='700 71px Arial';g.fillStyle='#f3efdf';g.fillText(title,74,124,906);
  g.font='26px monospace';g.fillStyle='#d5c5a8';g.fillText(sub,77,188,880);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  return map;
}

const skyGeo=new T.SphereGeometry(160,28,16);
const skyMat=new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,
  uniforms:{night:{value:0},reflection:{value:0},cloudiness:{value:0},time:{value:0},warmth:{value:0},sun:{value:new T.Vector3(-.45,.17,.88).normalize()}},
  vertexShader:'varying vec3 direction; void main(){direction=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 direction; uniform float night; uniform float reflection; uniform float cloudiness; uniform float time; uniform float warmth; uniform vec3 sun;
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
  void main(){
    vec3 d=normalize(direction);float h=max(0.,d.y);
    vec3 grad=mix(vec3(.78,.80,.80),vec3(.19,.47,.69),pow(h,.34));
    float s=max(dot(d,sun),0.);
    grad=mix(grad,vec3(.79,.53,.37),warmth*pow(1.0-h,2.5)*.47);
    grad+=vec3(.21,.10,.014)*pow(s,12.)+vec3(1.,.74,.43)*smoothstep(.99979,.99992,s);
    vec2 p=d.xz/(h+.21)*vec2(2.75,3.5)+vec2(1.6+time*.0016,-.8);
    float n=noise(p)*.62+noise(p*2.1)*.27+noise(p*4.7)*.11;
    float clouds=smoothstep(.46-cloudiness*.21,.73-cloudiness*.23,n)*smoothstep(.015,.13,h);
    vec3 vapor=mix(vec3(.78,.83,.86),vec3(1.,.90,.79),pow(s,7.));
    grad=mix(grad,vapor,clouds*.73);
    grad=mix(grad,vec3(.48,.53,.57),cloudiness*.57);
    grad=mix(grad,vec3(.15,.17,.17),reflection*smoothstep(.0,.50,-d.y));
    grad=mix(grad,mix(vec3(.17,.21,.29),vec3(.045,.08,.16),h),night);
    gl_FragColor=vec4(grad,1.);
  }`
});
export const sky=new T.Mesh(skyGeo,skyMat);
sky.frustumCulled=false;
sky.renderOrder=-1;
export function setSky(night:boolean) {skyMat.uniforms.night.value=night?1:0;}
export function updateEnvironmentAtmosphere(time:number,cloudiness:number,warmth:number,sunDirection:T.Vector3,wet:number,preset:Preset,afterglow=false) {
  breeze.value=time;
  skyMat.uniforms.time.value=time;
  skyMat.uniforms.cloudiness.value=cloudiness;
  skyMat.uniforms.warmth.value=warmth;
  skyMat.uniforms.sun.value.copy(sunDirection);
  if(wetSurface.value!==wet||groundMat.userData.preset!==preset||groundMat.userData.afterglow!==afterglow){
    wetSurface.value=wet;groundMat.userData.preset=preset;
    groundMat.userData.afterglow=afterglow;
    groundMat.roughness=afterglow?.84:.94-wet*.62;
    groundMat.clearcoat=preset==='low'?0:wet*(preset==='ultra'?.88:.56);
    groundMat.envMapIntensity=.65+wet*.24;
    if(afterglow)groundMat.color.setRGB(.39,.41,.46);
    else groundMat.color.setRGB(.43-wet*.18,.45-wet*.19,.46-wet*.19);
  }
}
export function signalPhase(time:number) {
  const phase=time%18;
  signalRed.emissiveIntensity=phase>10.4?3.1:.11;
  signalAmber.emissiveIntensity=phase>9.2&&phase<=10.4?3.1:.11;
  signalGreen.emissiveIntensity=phase<=9.2?3.2:.10;
  return phase>9.2;
}

let coneAsset: Promise<T.BufferGeometry | undefined> | undefined;
export function loadEnvironmentAsset() {
  coneAsset ??= new GLTFLoader().loadAsync(import.meta.env.BASE_URL+'models/training-cone.glb')
    .then(g=>{let result:T.BufferGeometry|undefined;g.scene.traverse(o=>{if(o instanceof T.Mesh) result=o.geometry;});return result;});
  return coneAsset;
}
let importedCone:T.BufferGeometry|undefined;
export async function prepareEnvironment(renderer:T.WebGLRenderer,preset:Preset) {
  const [geometry]=await Promise.all([loadEnvironmentAsset(),prepareTrees(renderer),setSurface(groundMat,'asphalt_02',1,true),
    setSurface(concrete,'brushed_concrete',2,true),setSurface(brick,'brick_wall_02',3,true),
    setSurface(green,'grass_ground',10,false),setSurface(edgeGrass,'grass_ground',11,false),prepareSceneModels(preset)]);
  importedCone=geometry;
}

export function makeMap(level:Level,preset:Preset,free:boolean,night:boolean,precision:boolean,garage=false,challenge=false) {
  const map=level.map;
  const root=new T.Group();
  const obstacles:Obstacle[]=[];
  const batches=new Map<T.Material,Map<T.BufferGeometry,T.Matrix4[]>>();
  const owned:T.BufferGeometry[]=[];
  const textures:T.Texture[]=[];
  const extraMaterials:T.Material[]=[];
  const parkedCars:ReturnType<typeof makeCar>[]=[];
  const streetLights:T.PointLight[]=[];
  const gates:T.Group[]=[];
  const flags:T.BufferGeometry[]=[];
  const citySites:{x:number;y:number;z:number;w:number;h:number;l:number}[]=[];
  type AssetInstances=Map<T.BufferGeometry,{material:T.Material;matrices:T.Matrix4[]}>;
  const assetChunks=new Map<string,AssetInstances>();
  const detailedVegetation=new T.Group(),billboardVegetation=new T.Group();
  const nearTreeChunks=new Map<string,AssetInstances>();
  root.add(detailedVegetation,billboardVegetation);
  let closed=false,detailedTrees=0,cityModules=0,scannedProps=0;
  const nearbyBySide=[0,0];
  const rand=seedRandom(330+map);
  const prop=new T.Object3D();
  function batch(geo:T.BufferGeometry,mat:T.Material,x:number,y:number,z:number,w:number,h:number,l:number,yaw=0,pitch=0) {
    prop.position.set(x,y,z);prop.scale.set(w,h,l);prop.rotation.set(pitch,yaw,0);prop.updateMatrix();
    let geometries=batches.get(mat);
    if(!geometries){geometries=new Map();batches.set(mat,geometries);}
    let matrices=geometries.get(geo);
    if(!matrices){matrices=[];geometries.set(geo,matrices);}
    matrices.push(prop.matrix.clone());
  }
  function cube(mat:T.Material,x:number,y:number,z:number,w:number,h:number,l:number,solid=false,yaw=0,pitch=0) {
    batch(unitBox,mat,x,y,z,w,h,l,yaw,pitch);
    if(solid)obstacles.push({x,y,z,w,h,l,yaw,pitch});
  }
  function propModel(model:SceneModel|undefined,x:number,y:number,z:number,w:number,h:number,l:number,yaw=0,pitch=0,chunks=assetChunks) {
    if(!model)return;
    const key=Math.floor(x/25)+','+Math.floor(z/25);
    let chunk=chunks.get(key);
    if(!chunk){chunk=new Map();chunks.set(key,chunk);}
    prop.position.set(x,y,z);prop.scale.set(w,h,l);prop.rotation.set(pitch,yaw,0);prop.updateMatrix();
    for(const {geometry,material} of model.parts){
      let entry=chunk.get(geometry);
      if(!entry){entry={material,matrices:[]};chunk.set(geometry,entry);}
      entry.matrices.push(prop.matrix.clone());
    }
  }
  function mountAssetChunk(chunk:AssetInstances,destination:T.Object3D=root,castShadow=false){
    for(const [geometry,{material,matrices}] of chunk){
      const mesh=new T.InstancedMesh(geometry,material,matrices.length);
      matrices.forEach((matrix,index)=>mesh.setMatrixAt(index,matrix));
      mesh.castShadow=castShadow;mesh.receiveShadow=true;destination.add(mesh);
    }
  }
  function mark(mat:T.Material,x:number,z:number,w:number,l:number,yaw=0) {
    const pitch=-Math.atan2(ground(map,z+.1)-ground(map,z-.1),.2);
    cube(mat,x,ground(map,z)+.014,z,w,.008,l,false,yaw,pitch);
  }
  function lamp(x:number,z:number,yaw=0) {
    const y=ground(map,z);
    const model=sceneModel('lamp');
    if(model){
      const height=Math.min(4.4,Math.max(3.6,model.size.y));
      const factor=height/model.size.y;
      propModel(model,x,y,z,model.size.x*factor,height,model.size.z*factor,yaw);
    }
    if(preset!=='low'&&Math.abs(z-14)<12&&!streetLights.some(lamp=>Math.sign(lamp.position.x)===Math.sign(x))){
      const lamp=new T.PointLight(0xffcc93,36,21,2);
      lamp.position.set(x-.15,y+3.62,z);lamp.visible=night;streetLights.push(lamp);root.add(lamp);
    }
  }
  function tree(x:number,z:number,size:number) {
    const y=ground(map,z);
    const seeds=Array.from({length:16},rand);
    const pine=map===4||seeds[0]>.79;
    const frame=Math.floor(seeds[1]*3);
    const height=size*(pine?2.02:1.55);
    const width=height*(pine?.55:1.11);
    const yaw=seeds[2]*.71-.35;
    const native=sceneModel('broadleaf');
    const side=x<0?0:1;
    const limit=preset==='medium'?1:2;
    if(native&&!pine&&nearbyBySide[side]<limit&&Math.abs(z-(level.start.z+19))<12){
      detailedTrees++;
      nearbyBySide[side]++;
      const factor=height/native.size.y;
      propModel(native,x,y,z,native.size.x*factor,height,native.size.z*factor,yaw+seeds[3]*2.1,0,nearTreeChunks);
      for(let i=0;i<2;i++){
        const card=new T.Mesh(treeCard,trees[(frame+i)%3]);
        card.position.set(x,y+height*.49,z);card.scale.set(width,height,1);card.rotation.y=yaw+i*Math.PI/2;
        card.receiveShadow=true;billboardVegetation.add(card);
      }
      return;
    }
    batch(treeCard,trees[(pine?3:0)+frame],x,y+height*.49,z,width,height,1,yaw);
    if(preset!=='low'||Math.abs(z-level.start.z)<34){
      batch(treeCard,trees[(pine?3:0)+(frame+1)%3],x,y+height*.49,z,width,height,1,yaw+Math.PI/2);
    }
  }
  function board(title:string,sub:string,x:number,y:number,z:number,w:number) {
    const texture=signTexture(title,sub);textures.push(texture);
    const material=new T.MeshBasicMaterial({map:texture});extraMaterials.push(material);
    const geometry=new T.PlaneGeometry(w,w/4);owned.push(geometry);
    const face=new T.Mesh(geometry,material);face.rotation.y=Math.PI;face.position.set(x,y,z);root.add(face);
  }
  function cone(x:number,z:number) {
    const y=ground(map,z);
    cube(black,x,y+.036,z,.38,.07,.38);
    batch(importedCone??coneGeo,orange,x,y+.247,z,1,1,1);
    batch(coneGeo,ivory,x,y+.262,z,.60,.21,.60);
    obstacles.push({x,y:y+.13,z,w:.28,h:.26,l:.28});
  }
  function barrier(x:number,z:number,w:number,y:number,yaw=0) {
    obstacles.push({x,y:y+.37,z,w,h:.72,l:.37,yaw});
    const model=sceneModel('barrier');
    const pieces=Math.max(1,Math.round(w/1.55));
    const item=w/pieces;
    for(let i=0;i<pieces;i++){
      const along=(i-(pieces-1)/2)*item;
      propModel(model,x+Math.cos(yaw)*along,y+.009,z-Math.sin(yaw)*along,item*.98,.81,.52,yaw);
    }
  }
  function crossing(z:number,x:number,width:number){
    for(let i=0;i<8;i++)mark(ivory,x,z+(i-3.5)*.41,width,.19);
  }
  function directionArrow(z:number,x:number,angle=0){
    mark(ivory,x,z,.13,1.45,angle);
    for(const side of [-1,1]){
      const ox=side*.284,oz=.58;
      mark(ivory,x+ox*Math.cos(angle)+oz*Math.sin(angle),z+oz*Math.cos(angle)-ox*Math.sin(angle),.113,.77,angle-side*.65);
    }
  }
  function building(x:number,z:number,w:number,h:number,l:number,type:number) {
    const y=ground(map,z);
    cube(type===1?brick:concrete,x,y+h/2,z,w,h,l,true);
    cube(fascia,x,y+h+.22,z,w+.35,.52,l+.36);
    cube(iron,x,y+h+.52,z-.23,w*.49,.52,l*.42);
    cube(gray,x+w*.23,y+h+.92,z+.08,w*.18,.30,l*.37);
    if(map===1){citySites.push({x,y,z,w,h,l});return;}
    for(const side of [-1,1]){
      cube(gray,x+side*w*.485,y+h*.5,z-l*.5-.075,.11,h,.16);
      cube(fascia,x+side*w*.46,y+2.52,z-l*.5-.26,.14,.14,.47);
    }
    const rows=Math.max(1,Math.floor(h/2.65));
    const columns=Math.max(2,Math.floor(w/2.4));
    for(let row=0;row<rows;row++) {
      const windowY=y+1.6+row*2.6;
      cube(iron,x,windowY+.78,z-l/2-.018,w,.09,.05);
      for(let col=0;col<columns;col++){
        const dx=(col+.5-columns*.5)*w/columns;
        const zw=z-l/2-.045;
        cube(iron,x+dx,windowY,zw,w/columns*.82,1.49,.13);
        cube(((col*11+row*7+Math.round(x))%9+9)%9>5?windowGlow:glass,x+dx,windowY,zw-.072,w/columns*.75,1.33,.027);
        cube(gray,x+dx,windowY,zw-.094,.044,1.34,.025);
        cube(fascia,x+dx,windowY-.76,zw-.105,w/columns*.84,.07,.14);
        if(type===1&&row>0&&col%2===0&&map===1){
          cube(concrete,x+dx,windowY-.72,zw-.27,w/columns*.79,.13,.52);
          cube(iron,x+dx,windowY-.33,zw-.51,w/columns*.79,.047,.047);
          for(const side of [-1,1])cube(iron,x+dx+side*w/columns*.34,windowY-.52,zw-.50,.038,.40,.044);
        }
      }
    }
    cube(iron,x,y+1.29,z-l*.5-.12,1.54,2.35,.15);
    cube(glass,x,y+1.35,z-l*.5-.207,1.37,2.18,.045);
    cube(fascia,x,y+2.53,z-l*.5-.42,2.30,.18,.77);
    cube(light,x,y+2.40,z-l*.5-.51,1.4,.022,.09);
  }
  const range=[-62,-1,0,9,21,35,86];
  for(let i=1;i<range.length;i++) {
    const a=range[i-1],b=range[i];
    const z=(a+b)/2, y=ground(map,z), slope=Math.atan2(ground(map,b)-ground(map,a),b-a);
    const len=(b-a)/Math.cos(slope);
    const geo=new T.PlaneGeometry(122,len);
    const uv=geo.attributes.uv;
    for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j)*40.66,(-b+uv.getY(j)*(b-a))/3);
    owned.push(geo);
    const road=new T.Mesh(geo,groundMat);road.rotation.x=-Math.PI/2-slope;road.position.set(0,y,z);road.receiveShadow=true;root.add(road);
    obstacles.push({x:0,y:y-.30,z,w:122,h:.60,l:len,pitch:-slope,road:true});
    for(const side of [-1,1])cube(edgeGrass,side*44,y+.008,z,34,.009,len,false,0,-slope);
  }
  cube(green,0,map===2?-3.14:-.49,44,260,.30,224);
  for(const side of [-1,1]) {
    for(let i=0;i<20;i++) {
      const z=-36+i*5.9, y=ground(map,z);
      mark(yellow,side*8.5,z,.12,3.85);
      if(i%2===0) {
        cube(concrete,side*14,y+.105,z+2.3,1.27,.21,5.1);
        cube(concrete,side*15.5,y+.085,z+2.3,1.75,.16,5.11);
        for(let j=0;j<5;j++)cube(iron,side*13.09,y+.017,z+2.2+j*.089,.26,.014,.037);
        for(let j=0;j<4;j++) cube(j%2?fascia:yellow,side*13.39,y+.136,z+.54+j*1.2,.22,.28,1.18);
      }
      if(i%3===0) lamp(side*15.2,z+4.8);
    }
    for(let i=0;i<13;i++) {
      const z=-18+i*5.2;
      barrier(side*27,z,5.1,ground(map,z),Math.PI/2);
      if(preset!=='low'||i%2) tree(side*(24+rand()*9),z+rand()*3,2.8+rand()*2.4);
    }
    for(let i=0;i<11;i++) {
      const z=-21+i*4;
      mark(ivory,side*(11.05),z,4.5,.095);
    }
  }
  for(let x=-25;x<=25;x+=5) {
    barrier(x,51,5,ground(map,51));
    barrier(x,-41,5,ground(map,-41));
  }
  for(let i=0;i<6;i++){
    mark(ivory,-6,1.35+i*.31,3.5,.095);
    mark(ivory,6,1.35+i*.31,3.5,.095);
  }
  crossing(4.7,0,map===1?15.0:12.7);
  if(map===1||map===3)crossing(17.5,0,15.2);
  for(const side of [-1,1]){
    directionArrow(-10.8,side*5.8,side===1?0:Math.PI);
    directionArrow(18.3,side*6.1,side===1?0:Math.PI);
    for(let z=6;z<38;z+=8)mark(yellow,side*7.4,z,.085,1.93);
  }
  for(const z of [-12.4,8.6,21.2]){
    const pitch=-Math.atan2(ground(map,z+.1)-ground(map,z-.1),.2);
    const y=ground(map,z);
    batch(drainGeo,roadCover,7.2,y+.014,z,1,1,1,0,pitch);
    for(let i=0;i<5;i++)mark(iron,7.2,z+(i-2)*.071,.46,.017);
  }
  mark(asphaltRepair,-4.3,13.3,.95,2.1,.032);
  mark(asphaltRepair,6.2,-10.7,.57,1.77,-.27);
  mark(asphaltRepair,4.87,31,.89,2.28,.16);
  for(let i=0;i<14;i++){
    const z=-16+rand()*49, x=(rand()>.5?1:-1)*(5.6+rand()*4);
    mark(skid,x,z,.035+rand()*.035,.35+rand()*1.8,(rand()-.5)*.22);
  }
  for(let i=0;i<6;i++) cone(9.6,-13+i*2.5);
  for(let i=0;i<7;i++) cone(-10.1,6+i*2.4);
  for(let i=0;i<7;i++) {
    const x=-22+i*7, z=44;
    if(map===1)building(x,z,6.65,7+rand()*12,8, i%2);
    if(map!==1 && map!==4) {
      const h=map===3?5.8:4.6;
      building(x,z,6.93,h,6, i%3===0?1:0);
    }
  }
  if (map===0) {
    buildStand(20,15);
    buildStand(-23,23);
    board('PARKSHIFT ACADEMY','VEHICLE DYNAMICS  /  TRAINING GROUNDS',0,6.3,40.76,13.5);
    board('BAY 01','SKILLS COURSE',-10.4,1.42,7.1,2.35);
    cube(iron,-10.4,.65,7.13,.12,1.30,.12);
    for(const side of [-1,1]){
      for(let i=0;i<16;i++){
        const z=-12+i*2.78;
        cube(iron,side*18.5,.63,z,.092,1.29,.092);
        if(i>0){
          cube(iron,side*18.5,1.13,z-1.39,.042,.045,2.68);
          cube(iron,side*18.5,.46,z-1.39,.042,.045,2.68);
        }
      }
    }
    const fabric=standard(0x468a72);
    fabric.side=T.DoubleSide;extraMaterials.push(fabric);
    for(const x of [-17.3,17.3]){
      cube(iron,x,2.35,12,.10,4.7,.10);
      const panel=new T.PlaneGeometry(1.54,.88,12,5);panel.translate(.77,0,0);
      const flag=new T.Mesh(panel,fabric);flag.position.set(x,4.16,12);
      flags.push(panel);owned.push(panel);root.add(flag);
    }
    for(const side of [-1,1]){
      propModel(sceneModel('bench'),side*15.5,ground(map,9)+.14,9,1.78,.66,.71,Math.PI/2);
      for(let i=0;i<7;i++)propModel(sceneModel('flowers'),side*17.0,ground(map,12)+.035,11.0+i*.42,.43,.42,.49,i*.59);
    }
  } else if(map===1) {
    for(const side of [-1,1]) for(let i=0;i<6;i++) building(side*22,-15+i*9.2,7.8,6+rand()*9,7, i%2);
    board('CIVIC DISTRICT','PARKING ACCESS  /  SECTOR 02',0,7.5,39.8,12);
    for(const side of [-1,1]){
      cube(iron,side*8.9,2.8,2,.14,5.6,.14);
      cube(trafficHousing,side*8.9,4.9,1.94,.40,.84,.25);
      for(const [index,material] of [signalRed,signalAmber,signalGreen].entries()){
        cube(material,side*8.9,5.15-index*.246,1.796,.21,.17,.045);
      }
    }
    board('DISTRICT SERVICE','REPAIR  /  FLEET  /  DETAILING',-13.9,3.6,39.88,4.7);
    board('NORTHLINE CAFÉ','COFFEE  /  COURTYARD',13.9,3.6,39.88,4.2);
    for(const side of [-1,1]){
      const x=side*15.7;
      for(const z of [1,13,25]){
        propModel(sceneModel('bench'),x,ground(map,z)+.17,z,1.88,.72,.77,Math.PI/2);
      }
    }
  } else if(map===2) {
    const y=ground(map,23);
    cube(concrete,0,y+4.0,33,20,.56,24,true);
    for(let z=23;z<45;z+=5) for(const x of [-8.5,8.5]) cube(concrete,x,y+1.8,z,.76,3.7,.76,true);
    for(let z=23;z<45;z+=3.7) cube(light,0,y+3.67,z,2.4,.07,.12);
    board('NORTHLINE MALL','P1  /  LOWER LEVEL  /  CLEARANCE 3.6 M',0,y+4.67,20.9,9.5);
    for(let z=11;z<22;z+=2) for(const x of [-9,9])barrier(x,z,1.9,ground(map,z),Math.PI/2);
    board('EXIT','P1  /  STREET LEVEL',8.2,y+2.9,32.7,2.8);
    board('PARKING B','LIFTS  /  NORTH ENTRANCE',-6.2,y+3.19,37.8,2.7);
    const gate=new T.Group();gate.position.set(12.65,ground(map,19)+.86,19);
    cube(iron,12.65,ground(map,19)+.44,19,.37,.88,.39);
    for(let i=0;i<8;i++){
      const slat=new T.Mesh(unitBox,i%2?orange:ivory);
      slat.position.x=-.17-i*.33;slat.scale.set(.34,.106,.105);gate.add(slat);
    }
    gates.push(gate);root.add(gate);
  } else if(map===3) {
    for(let i=0;i<25;i++) cube(fascia,-21+i*1.75,6.72,42,.10,.27,4.1);
    board('NORTH TERMINAL','PARKING 03  /  ARRIVALS & TAXI',0,7.85,40.78,14.5);
    board('TAXI','PICK-UP  /  LEVEL 01',-12.9,2.3,15.5,3.0);
    board('DEPARTURES','DROP-OFF ONLY',12.9,2.3,21,3.0);
    for(let z=-17;z<25;z+=3) mark(yellow,6.1,z,.13,2);
    for(const x of [-15.6,15.6]) for(let i=0;i<7;i++)cube(iron,x,.5,-9+i*1.7,.18,1,.18,true);
  } else {
    for(let i=0;i<11;i++) for(const side of [-1,1]){
      const z=-9+i*5, y=ground(map,z);
      cube(gray,side*12.7,y+.65,z,.13,.14,4.96,true,0,-.105);
      cube(iron,side*12.7,y+.35,z,.13,.72,.15);
    }
    board('SUMMIT OVERLOOK','SCENIC PARKING  /  KEEP RIGHT',-7.3,ground(map,40)+2.1,44,8.1);
    for(let i=0;i<23;i++)tree((rand()>.5?1:-1)*(15+rand()*26),-16+rand()*64,3.2+rand()*4.1);
  }

  function buildStand(x:number,z:number) {
    const side=Math.sign(x);
    for(let i=0;i<6;i++){
      cube(concrete,x+side*i*.47,.29+i*.28,z,1.25,.55+i*.56,10.6,true);
      for(let j=0;j<16;j++)cube(j%4===0?fascia:gray,x+side*i*.5,.62+i*.56,z-4.8+j*.61,.45,.22,.49);
    }
    cube(iron,x+side*1.16,4.55,z,4.6,.13,11.3);
    for(const dz of [-5.4,5.4]) cube(iron,x+side*2.9,2.29,z+dz,.17,4.6,.17);
  }
  if ((level.stage>0||challenge) && !free && !garage) {
    for(let i=0;i<Math.min(12,level.stage+2+(challenge?4:0));i++) {
      const x=(i%2?1:-1)*(3.8+rand()*2.5), z=-.2+i*2.1;
      if(Math.hypot(x-level.bay.x,z-level.bay.z)>4.9&&Math.hypot(x-level.start.x,z-level.start.z)>3.5)cone(x,z);
    }
  }
  if(!garage&&map>0&&map<4){
    const locations=[[-12.1,-8],[12.0,19],[-11.5,29]];
    for(const [i,[x,z]] of locations.entries()){
      if(preset==='low'&&i===2)break;
      const id=(map*2+i+2)%10;
      const car=makeCar(id,defaultCustom(id),true,preset,parkedModels[map-1][i]);
      const yaw=i%2===0?Math.PI/2:-Math.PI/2;
      const y=ground(map,z);
      car.root.position.set(x,y,z);car.root.rotation.y=yaw;
      parkedCars.push(car);root.add(car.root);
      obstacles.push({x,y:y+.52,z,w:car.width,h:1.02,l:car.length,yaw});
    }
  }
  if(garage){
    const garageFloor=standard(0x444b4b,.55,.28);
    extraMaterials.push(garageFloor);
    cube(garageFloor,0,.025,0,29,.04,26);
    cube(iron,0,3.2,10.4,29,6.4,.4);
    cube(iron,0,3.2,-10.4,29,6.4,.4);
    cube(iron,11.6,3.2,0,.4,6.4,24);
    cube(iron,-11.6,3.2,0,.4,6.4,24);
    cube(iron,0,6.4,0,29,.4,26);
    for(const x of [-8,-4,0,4,8]){
      cube(light,x,6.12,0,.18,.09,13);
      for(const side of [-1,1])cube(gray,x,2.9,side*10.12,.18,5.8,.1);
    }
    for(const z of [-7.5,-4.5,-1.5,1.5,4.5,7.5])for(const side of [-1,1]){
      cube(gray,side*11.28,2.9,z,.18,5.8,.13);
      cube(light,side*11.17,2.6,z,.075,1.9,.11);
    }
    board('PARKSHIFT','VEHICLE STUDIO',-2.6,4.1,10.15,7.2);
    const key=new T.PointLight(0xdde8f0,75,16,2);
    key.position.set(0,5.6,.5);root.add(key);
  }
  for(let layer=0;layer<3;layer++){
    const verts:number[]=[],indices:number[]=[],count=112;
    for(let i=0;i<=count;i++){
      const x=-150+i*300/count;
      const z=73+layer*24+Math.sin(x*.035)*6+Math.cos(x*.080-layer)*2.6;
      const rise=(map===4?14:4)+layer*(map===4?7:2.3);
      const broad=Math.pow(.5+.5*Math.sin(x*.042+layer*2),1.65);
      const folded=.13*Math.sin(x*.132+layer)+.07*Math.sin(x*.238+layer*.4)+.036*Math.sin(x*.43);
      const summit=rise*(.40+broad*.84+folded);
      verts.push(x,-5,z-6,x,summit,z,x,-8,z+20);
      if(i<count)indices.push(i*3,i*3+1,i*3+3,i*3+3,i*3+1,i*3+4,i*3+1,i*3+2,i*3+4,i*3+4,i*3+2,i*3+5);
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setIndex(indices);geo.computeVertexNormals();owned.push(geo);
    const material=standard([0x56624b,0x64706a,0x758181][layer]);material.side=T.DoubleSide;extraMaterials.push(material);
    root.add(new T.Mesh(geo,material));
  }

  const target=new T.Group();
  const targetColor=new T.Color(0x81facd);
  const edge=new T.MeshBasicMaterial({color:targetColor});
  const floor=new T.MeshBasicMaterial({color:targetColor,transparent:true,opacity:.14,depthWrite:false});
  extraMaterials.push(edge,floor);
  if(!free&&!garage) {
    const {x,z,w:width,l,yaw}=level.bay;
    const w=width-(precision?.28:0);
    target.rotation.set(-Math.atan2(ground(map,z+.1)-ground(map,z-.1),.2),yaw,0,'XYZ');
    target.position.set(x,ground(map,z)+.04,z);
    const marker=(x:number,z:number,w:number,l:number,mat:T.Material)=>{
      const mesh=new T.Mesh(unitBox,mat);mesh.position.set(x,0,z);mesh.scale.set(w,.009,l);target.add(mesh);
    };
    marker(0,0,w,l,floor);
    marker(0,.50,.075,.89,edge);
    for(const side of [-1,1]){
      const arrow=new T.Mesh(unitBox,edge);
      arrow.position.set(side*.138,0,.88);arrow.scale.set(.063,.009,.43);arrow.rotation.y=-side*.79;
      target.add(arrow);
    }
    for(const sign of [-1,1]){
      marker(sign*w/2,0,.065,l,edge);
      marker(0,sign*l/2,w,.065,edge);
      for(const end of [-1,1]){
        marker(sign*(w/2-.27),end*l/2,.56,.12,edge);
        marker(sign*w/2,end*(l/2-.27),.12,.56,edge);
      }
    }
    root.add(target);
  }

  for(const [mat,geos] of batches) for(const [geometry,matrices] of geos) {
    if(matrices.length===1){
      const m=new T.Mesh(geometry,mat);matrices[0].decompose(m.position,m.quaternion,m.scale);m.receiveShadow=true;root.add(m);
    } else if(matrices.length>130&&geometry===unitBox) {
      const geoms=matrices.map(matrix=>geometry.clone().applyMatrix4(matrix));
      const combined=mergeGeometries(geoms)!;
      geoms.forEach(g=>g.dispose());owned.push(combined);
      const m=new T.Mesh(combined,mat);m.receiveShadow=true;root.add(m);
    } else {
      const m=new T.InstancedMesh(geometry,mat,matrices.length);
      matrices.forEach((matrix,i)=>m.setMatrixAt(i,matrix));
      m.receiveShadow=true;root.add(m);
    }
  }
  for(const chunk of assetChunks.values())mountAssetChunk(chunk);
  for(const chunk of nearTreeChunks.values())mountAssetChunk(chunk,detailedVegetation);
  function setGraphics(quality:Preset){
    detailedVegetation.visible=quality!=='low';billboardVegetation.visible=quality==='low';
  }
  setGraphics(preset);
  if(!garage&&(map===0||map===4)){
    void loadPhotoscans().then(({boulder,mossRocks})=>{
      if(closed)return;
      const scenery=new Map<string,AssetInstances>();
      const next=seedRandom(671+map);
      function scan(model:SceneModel,x:number,z:number,width:number) {
        const scale=width/model.size.x;
        const height=model.size.y*scale,depth=model.size.z*scale;
        const pitch=-Math.atan2(ground(map,z+.2)-ground(map,z-.2),.4);
        propModel(model,x,ground(map,z)-height*.14,z,width,height,depth,next()*Math.PI*2,pitch,scenery);
        scannedProps++;
      }
      for(const side of [-1,1]){
        for(let i=0;i<(map===4?10:6);i++){
          scan(mossRocks[i%3],side*(29+next()*3),-13+i*5.7+next()*2, .46+next()*1.22);
        }
        scan(boulder,side*32,map===4?8:20,map===4?4.8:2.6);
        if(map===4){
          scan(boulder,side*(8+next()*4),55+next()*2,6.3);
          scan(boulder,side*33,34+next()*3,5.9);
        }
      }
      for(const chunk of scenery.values())mountAssetChunk(chunk,root,true);
    }).catch(error=>console.error('Photoscanned scenery loading failed',error));
  }
  if(citySites.length){
    void loadDistrict().then(models=>{
      if(closed)return;
      const districtChunks=new Map<string,AssetInstances>();
      function facade(model:SceneModel,x:number,y:number,z:number,w:number,h:number,azimuth:number){
        cityModules++;
        prop.position.set(x,y,z);prop.rotation.set(0,azimuth,0);prop.scale.set(w,h,.64);prop.updateMatrix();
        const key=Math.floor(x/22)+','+Math.floor(z/22);
        let chunk=districtChunks.get(key);
        if(!chunk){chunk=new Map();districtChunks.set(key,chunk);}
        for(const {geometry,material} of model.parts){
          let instances=chunk.get(geometry);
          if(!instances){instances={material,matrices:[]};chunk.set(geometry,instances);}
          instances.matrices.push(prop.matrix.clone());
        }
      }
      for(const site of citySites){
        const {x,y,z,w,h,l}=site;
        const stories=Math.max(1,Math.floor(h/2.75));
        const pitch=h/stories;
        const facadeRows=[{x,z:z-l*.5-.37,span:w,yaw:0},{x:x-Math.sign(x||1)*(w*.5+.37),z,span:l,yaw:Math.sign(x||1)*Math.PI/2}];
        for(const wall of facadeRows){
          const bays=Math.max(2,Math.round(wall.span/2.65));
          const cell=wall.span/bays;
          for(let column=0;column<bays;column++){
            const offset=(column+.5-bays/2)*cell;
            const wx=wall.x+Math.cos(wall.yaw)*offset,wz=wall.z-Math.sin(wall.yaw)*offset;
            for(let row=0;row<stories;row++){
              const model=row===0&&column===Math.floor(bays/2)?models.entry:models.window;
              facade(model,wx,y+row*pitch,wz,cell*.993,pitch*.998,wall.yaw);
            }
            facade(models.cornice,wx,y+h-.01,wz,cell,.27,wall.yaw);
          }
        }
      }
      for(const chunk of districtChunks.values())mountAssetChunk(chunk);
    }).catch(error=>console.error('City façade loading failed',error));
  }

  return {root,obstacles,target,edge,floor,setGraphics,assetState:()=>({detailedTrees:detailedVegetation.visible?detailedTrees:0,cityModules,scannedProps,parkedModels:parkedCars.map(car=>car.assetModel())}),updateLighting(dark:boolean,time:number,position:T.Vector3){
    windowGlow.emissiveIntensity=dark?.73:.025;
    for(const lamp of streetLights)lamp.visible=dark;
    if(map===1)signalPhase(time);
    for(const gate of gates){
      const distance=Math.hypot(position.x-gate.position.x,position.z-gate.position.z);
      gate.rotation.z=T.MathUtils.lerp(gate.rotation.z,distance<5?-1.36:0,.075);
    }
    for(const flag of flags){
      const points=flag.attributes.position;
      for(let i=0;i<points.count;i++){
        const x=points.getX(i);points.setZ(i,Math.sin(breeze.value*3.2+x*5.7)*x*.15);
      }
      points.needsUpdate=true;
    }
  },dispose(){
    closed=true;
    root.traverse(o=>{if(o instanceof T.InstancedMesh)o.dispose();});
    parkedCars.forEach(car=>car.dispose());
    owned.forEach(g=>g.dispose());textures.forEach(t=>t.dispose());extraMaterials.forEach(m=>m.dispose());
  }};
}
