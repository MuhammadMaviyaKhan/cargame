import './style.css';
import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
import R from '@dimforge/rapier3d-compat';
import {cars,maps,modes,cameras,levels,controls,save,persist,customization,keyLabel,presets,weatherOptions,daylightOptions,trafficModels,NIGHTJAR_ID,type Action,type Gear,type Level,type Preset,isDriveGear,gearRatio} from './catalog';
import {prepareEnvironment,makeMap,ground,sky,setSky,updateEnvironmentAtmosphere,signalPhase,citySurfaces} from './environment';
import {makeCar,makePhysics,STEP,chassisHeight} from './vehicle';
import {prepareAurum} from './aurum';
import {preparePlayerCar} from './playerCar';
import {prepareFleet} from './fleet';
import {VehicleDamage} from './damage';
import {VehicleSound} from './sound';
import {WeatherEffects,atmospheres,weatherProfiles} from './weather';
import {assetCounts,loadCityKit,type CityModels} from './sceneAssets';
import {element as el,hudMarkup,icon,updateTachometer} from './ui';
import {AfterglowPass,loadAfterglowSky,type AfterglowSky} from './afterglow';
import {makeAfterglowCity} from './afterglowCity';
import {cityHeight,cityRoad,citySpawn,districtAt,drawCityMap} from './cityRoute';

const AFTERGLOW_MODE=modes.length;
const afterglowCourse=10;

el('app').innerHTML=hudMarkup;
const hud=el('hud');
const damage=new VehicleDamage(el('impact-flash'));
const overlay=el('overlay');
const reverseGuide=document.createElement('canvas');
reverseGuide.className='reverse-guide';reverseGuide.width=402;reverseGuide.height=242;reverseGuide.hidden=true;
reverseGuide.setAttribute('aria-hidden','true');hud.append(reverseGuide);
const down=new Set<string>();
const audio=new VehicleSound();
const scene=new T.Scene();
scene.add(damage.sparks);
const outsideFog=new T.FogExp2(0x9da8a4,.012);
const sunDirection=new T.Vector3();
const camera=new T.PerspectiveCamera(54,1,.075,250);
const hemi=new T.HemisphereLight(0xe2ebed,0xa7a184,2.1);
const sun=new T.DirectionalLight(0xffe2b9,2.55);
const bounce=new T.DirectionalLight(0xc3cfda,.36);
bounce.position.set(3,4,-13);
sun.castShadow=true;
sun.shadow.camera.left=-19;sun.shadow.camera.right=19;sun.shadow.camera.top=19;sun.shadow.camera.bottom=-19;
sun.shadow.camera.near=.3;sun.shadow.camera.far=85;
sun.shadow.bias=-.00045;sun.shadow.normalBias=.035;
sun.shadow.radius=2;
scene.add(sky,hemi,sun,sun.target,bounce);
const headlight=new T.SpotLight(0xf8e5bc,85,44,.50,.55,1.65);
const tailSpill=new T.PointLight(0xff2415,0,4,2);
scene.add(headlight,headlight.target,tailSpill);
const shadowCanvas=document.createElement('canvas');shadowCanvas.width=128;shadowCanvas.height=128;
const sh=shadowCanvas.getContext('2d')!;
const gradient=sh.createRadialGradient(64,64,10,64,64,63);
gradient.addColorStop(0,'#171e16aa');gradient.addColorStop(.62,'#17201875');gradient.addColorStop(1,'#17201800');
sh.fillStyle=gradient;sh.fillRect(0,0,128,128);
const contact=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:new T.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));
contact.rotation.x=-Math.PI/2;scene.add(contact);
const p=new T.Vector3(), prev=new T.Vector3(), initial=new T.Vector3();
const q=new T.Quaternion(), prevQ=new T.Quaternion();
const heading=new T.Vector3(), target=new T.Vector3(), cameraGoal=new T.Vector3(), cameraFocus=new T.Vector3(), cameraLook=new T.Vector3(), pivot=new T.Vector3();
const up=new T.Vector3(0,1,0);
const carUp=new T.Vector3();
const supportNormal=new T.Vector3();
const stability=new T.Vector3();
const lookRay=new T.Vector3();
const trafficQuat=new T.Quaternion();
const puffGeometry=new T.PlaneGeometry(.72,.72);
const puffTexture=new T.CanvasTexture(shadowCanvas);
const puffs=Array.from({length:18},()=>{
  const material=new T.MeshBasicMaterial({map:puffTexture,transparent:true,depthWrite:false,color:0xe4d2af,opacity:0});
  const mesh=new T.Mesh(puffGeometry,material);mesh.visible=false;scene.add(mesh);return {mesh,material,life:0};
});
const renderer = new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.035;
el('viewport').append(renderer.domElement);
const weatherEffects=new WeatherEffects(scene,el('viewport'));
renderer.domElement.setAttribute('aria-label','Interactive 3D parking course');
const room=new RoomEnvironment();
const pmrem=new T.PMREMGenerator(renderer);
const reflections=pmrem.fromScene(room,.04);
let daylightReflections:T.WebGLRenderTarget;
let afterglowSky:AfterglowSky|undefined,afterglowPass:AfterglowPass|undefined;
let afterglowModels:CityModels|undefined;
let openingAfterglow=false;
const afterglowBloomSupported=renderer.extensions.has('EXT_color_buffer_float');
scene.environment=reflections.texture;
scene.environmentIntensity=.62;
pmrem.dispose();room.dispose();

let world:R.World;
let eventQueue:R.EventQueue;
let environment:ReturnType<typeof makeMap>;
let car:ReturnType<typeof makeCar>;
let physical:ReturnType<typeof makePhysics>;
let level:Level=levels[save.level]??levels[0];
let mode=0, cameraId=0, panel='', previewCar=save.car, selectorMap=level.map;
let gear:Gear='D', ignition=true, lights=false, signal=0, steer=0, throttle=0, brake=0;
let elapsed=0, hits=0, penalty=0, dwell=0, speed=0, signedSpeed=0, completed=false, timedOut=false, started=false, frozen=false, sensorDistance=99, activeBay=false;
let speedUnit:'kmh'|'mph'='kmh', nitro=0, handbrakeLevel=0;
let stars=0, reward=0, lastImpact=-999, lastBeep=0, lastTick=-1, pauseTime=0;
let sceneIsGarage=false, lastAt=0, accumulator=0, hudAt=0, mapAt=0, scale=1, fps=60, monitorAt=0, frameCount=0;
let orbit=0, zoom=1, garageEpoch=0, dragX:number|null=null, toastTimer=0, captureBinding:Action|null=null;
let chasePull=0;
let photoView:''|'front'|'rear'|'rear-angle'|'side'|'interior'='';
let traffic:{model:ReturnType<typeof makeCar>;body:R.RigidBody;lane:number;progress:number;speed:number}[]=[];
let staticHandles=new Set<number>();

function toast(message:string) {
  const node=el('toast');node.textContent=message;node.hidden=false;
  window.clearTimeout(toastTimer);
  toastTimer=window.setTimeout(()=>node.hidden=true,1800);
}
const active=()=>!panel&&!completed&&!timedOut&&!sceneIsGarage;
const afterglow=()=>mode===AFTERGLOW_MODE;
const afterglowWorld=()=>afterglow()&&!sceneIsGarage;
const yAt=(z:number)=>afterglowWorld()?cityHeight(z):ground(level.map,z);
const night=()=>!afterglow()&&(mode===5||save.daylight===5);
const free=()=>mode===1||afterglow();
const currentWeather=()=>weatherProfiles[afterglowWorld()?0:save.weather]??weatherProfiles[0];
const precision=()=>mode===4;
const timeLabel=(s:number)=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s%60)).padStart(2,'0');
const maxScale=(preset:Preset)=>preset==='low'?.70:preset==='medium'?(afterglowWorld()?.84:.92):preset==='high'?1:1.12;

function resize() {
  camera.aspect=innerWidth/Math.max(1,innerHeight);camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5)*scale);
  renderer.setSize(innerWidth,innerHeight);
}
function updateReverseGuide(visible:boolean) {
  reverseGuide.hidden=!visible;
  if(!visible)return;
  const guide=reverseGuide.getContext('2d')!;
  guide.clearRect(0,0,402,242);
  guide.lineWidth=3;
  guide.lineCap='round';
  for(const side of [-1,1]){
    for(const [i,color] of ['#7df0a6','#f6d66f','#f67e72'].entries()){
      const y0=39+i*63,y1=y0+58;
      const line=(y:number)=>201+side*(56+y*.48)+steer*(229-y)*.53;
      guide.strokeStyle=color;
      guide.beginPath();guide.moveTo(line(y0),y0);guide.lineTo(line(y1),y1);
      guide.lineTo(line(y1)-side*17,y1);guide.stroke();
    }
  }
}

function updateAtmosphere(time:number) {
  if(afterglowWorld()&&afterglowSky){
    renderer.shadowMap.enabled=save.preset!=='low';
    sunDirection.copy(afterglowSky.sun);
    updateEnvironmentAtmosphere(time,0,.94,sunDirection,0,save.preset,true);
    sun.position.copy(sun.target.position).addScaledVector(sunDirection,61);
    sun.color.set(0xffb16a);
    sun.intensity=2.65;
    hemi.color.set(0xb8d4ff);
    hemi.groundColor.set(0x847267);
    hemi.intensity=.91;
    bounce.intensity=.36;
    outsideFog.color.set(0xae9685);
    outsideFog.density=.0085;
    scene.environmentIntensity=.59;
    environment.updateLighting(false,elapsed,car.root.position);
    weatherEffects.update(time,0,car.root.position,false,save.preset,false);
    return;
  }
  const place=sceneIsGarage?0:mode===5?5:save.daylight;
  const atmosphere=atmospheres[place]??atmospheres[0];
  const weather=weatherProfiles[sceneIsGarage?0:save.weather]??weatherProfiles[0];
  const afterDark=place===5;
  renderer.shadowMap.enabled=save.preset==='high'||save.preset==='ultra'||save.preset==='medium'&&!afterDark;
  sunDirection.set(atmosphere.sun[0],atmosphere.sun[1],atmosphere.sun[2]).normalize();
  setSky(afterDark);
  updateEnvironmentAtmosphere(time,weather.clouds,atmosphere.warmth,sunDirection,weather.wet,save.preset);
  sun.position.copy(sun.target.position).addScaledVector(sunDirection,45);
  sun.color.set(afterDark?0x8ba3d5:sceneIsGarage?0xffe1c3:atmosphere.warmth>.48?0xffc48e:0xffe6c7);
  sun.intensity=sceneIsGarage?1.6:atmosphere.light*(1-weather.clouds*.66);
  hemi.color.set(0xe2ebed);
  hemi.groundColor.set(0xa7a184);
  hemi.intensity=sceneIsGarage?2.05:atmosphere.hemisphere*(1-weather.clouds*.24);
  bounce.intensity=afterDark?.09:.38*(1-weather.clouds*.42);
  outsideFog.color.set(atmosphere.fog);
  if(weather.clouds>0)outsideFog.color.lerp(new T.Color(afterDark?0x313a49:0x9ca6a4),weather.clouds*.67);
  outsideFog.density=sceneIsGarage?.015:weather.fog;
  scene.environmentIntensity=sceneIsGarage?.69:afterDark?.25:(save.preset==='low'?.48:save.preset==='ultra'?.76:.63)*(1-weather.clouds*.19);
  environment.updateLighting(afterDark,elapsed,car.root.position);
  weatherEffects.update(time,weather.rain,car.root.position,!sceneIsGarage&&cameraId===1,save.preset,
    !afterDark&&!sceneIsGarage&&weather.clouds<.75&&save.preset!=='low');
}
function applyGraphics() {
  scale=maxScale(save.preset);
  renderer.shadowMap.enabled=save.preset!=='low';
  if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}
  sun.shadow.mapSize.setScalar(save.preset==='ultra'?3072:save.preset==='high'?2048:1024);
  scene.environmentIntensity=night()&&!sceneIsGarage?.27:save.preset==='low'?.44:.68;
  car?.setDetail?.(save.preset);
  environment?.setGraphics(save.preset);
  if(save.preset==='low'&&afterglowPass){afterglowPass.dispose();afterglowPass=undefined;}
  resize();
}
function buildScene(asGarage=false,id=save.car) {
  damage.reset();
  if(world) {
    scene.remove(car.root,environment.root);
    car.dispose();environment.dispose();
    for(const t of traffic){scene.remove(t.model.root);t.model.dispose();}
    world.free();eventQueue.free();
  }
  sceneIsGarage=asGarage;
  const preview=afterglowWorld();
  if(!preview&&afterglowPass){afterglowPass.dispose();afterglowPass=undefined;}
  if(preview)id=NIGHTJAR_ID;
  if(asGarage)garageEpoch=performance.now();
  const current=asGarage?levels[0]:level;
  staticHandles=new Set();
  traffic=[];
  environment=preview&&afterglowModels
    ? makeAfterglowCity(save.preset,afterglowModels,citySurfaces)
    : makeMap(current,save.preset,free(),night()&&!asGarage,precision(),asGarage,mode===2);
  scene.add(environment.root);
  world=new R.World({x:0,y:-9.81,z:0});world.timestep=STEP;
  eventQueue=new R.EventQueue(true);
  for(const o of environment.obstacles) {
    const rot=new T.Quaternion().setFromEuler(new T.Euler(o.pitch??0,o.yaw??0,0,'YXZ'));
    const collider=world.createCollider(R.ColliderDesc.cuboid(o.w*.5,o.h*.5,o.l*.5).setTranslation(o.x,o.y,o.z).setRotation(rot).setFriction(o.road?1.02:.7));
    if(!o.road)staticHandles.add(collider.handle);
  }
  const tune=customization(id);
  car=makeCar(id,tune,false,save.preset);
  const spawn=asGarage?{x:0,z:0}:preview?citySpawn:current.start;
  const spawnY=asGarage?ground(current.map,spawn.z):yAt(spawn.z);
  physical=makePhysics(world,car,id,tune,spawn.x,spawnY+.052,spawn.z);
  scene.add(car.root);
  contact.scale.set(car.width*1.50,car.length*1.15,1);
  if(!asGarage && mode===1) {
    const count=save.preset==='low'?2:save.preset==='medium'?3:4;
    for(let i=0;i<count;i++){
      const lane=i%2===0?6.6:-6.6;
      const bot=makeCar(i+1,customization(i+1),true,save.preset,trafficModels[i]);
      scene.add(bot.root);
      const body=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(lane,.3,i*12+2));
      const coll=world.createCollider(R.ColliderDesc.cuboid(bot.width*.46,.36,bot.length*.47).setTranslation(0,.37,0),body);
      staticHandles.add(coll.handle);traffic.push({model:bot,body,lane,progress:i*16+9,speed:3.65});
    }
  }
  setSky(night()&&!asGarage);
  const streetSky=preview?afterglowSky:undefined;
  sky.visible=!streetSky;
  scene.background=streetSky?.background??null;
  scene.backgroundIntensity=streetSky ? .48 : 1;
  scene.environment=streetSky?.reflections.texture??(asGarage?reflections.texture:daylightReflections.texture);
  scene.backgroundRotation.set(0,streetSky?.rotation??0,0);
  scene.environmentRotation.copy(scene.backgroundRotation);
  const shadowSize=streetSky?26:19;
  sun.shadow.camera.left=sun.shadow.camera.bottom=-shadowSize;
  sun.shadow.camera.right=sun.shadow.camera.top=shadowSize;
  sun.shadow.camera.far=streetSky?124:85;
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.radius=streetSky?3.8:2;
  renderer.domElement.setAttribute('aria-label',preview?'Interactive 3D street preview':'Interactive 3D parking course');
  scene.environmentIntensity=(night()&&!asGarage)?.27:save.preset==='low'?.44:.68;
  hemi.intensity=asGarage?2.0:night()?.58:1.45;
  sun.intensity=asGarage?1.65:night()?.21:2.25;
  sun.color.set(asGarage?0xffe8d1:night()?0x809bd4:0xffddb1);
  scene.fog=outsideFog;
  car.root.position.set(spawn.x,spawnY,spawn.z);
  initial.set(spawn.x,spawnY+chassisHeight+.052,spawn.z);
  for(let i=0;i<35;i++) {
    for(let wheel=0;wheel<4;wheel++)physical.rig.setWheelBrake(wheel,65);
    physical.rig.updateVehicle(STEP,undefined,undefined,c=>c.handle!==physical.collider.handle);
    world.step();
  }
  copyPose();prev.copy(p);prevQ.copy(q);
  puffs.forEach(puff=>{puff.life=0;puff.mesh.visible=false;});
  cameraLook.copy(p);
  cameraUpdate(0,0,true);
}

function copyPose() {const a=physical.body.translation(), b=physical.body.rotation();p.set(a.x,a.y,a.z);q.set(b.x,b.y,b.z,b.w);}
function mission(newLevel=level.id,newMode=mode) {
  level=levels[newLevel]??levels[0];
  mode=newMode;
  if(!afterglow()){save.level=level.id;persist();selectorMap=level.map;}
  panel='';overlay.hidden=true;hud.hidden=false;down.clear();
  gear='D';ignition=true;lights=night();signal=0;steer=0;throttle=0;brake=0;elapsed=0;hits=0;penalty=0;dwell=0;speed=0;signedSpeed=0;
  if(import.meta.env.DEV)photoView='';
  lastImpact=-999;lastTick=-1;lastBeep=0;started=free();completed=false;timedOut=false;activeBay=false;sensorDistance=99;pauseTime=0;
  cameraId=0;orbit=0;zoom=1;chasePull=0;accumulator=0;
  buildScene();
  hud.classList.toggle('afterglow-preview',afterglow());
  el('missionIndex').textContent=afterglow()?'CITY FREE DRIVE':free()?'FREE DRIVE': 'MISSION '+String(level.id+1).padStart(2,'0')+' / 50';
  el('missionTitle').textContent=afterglow()?'Afterglow':free()?'Explore the Course':level.name;
  el('mapTitle').textContent=maps[level.map];
  el('modeTitle').textContent=afterglow()?'Afterglow':modes[mode];
  el('objective').textContent=afterglow()?'Follow Meridian Avenue to the harbor and cross Skyline Bridge.':free()?'Explore the grounds and give traffic room to pass.':mode===3?'Park inside the bay before the clock runs out.':level.reverse?'Back into the bay, align with the markings, and shift into Park.':'Drive into the designated bay, stop, and shift into Park.';
  el('mapSector').textContent=['ACADEMY','CITY','MALL','TERMINAL','SUMMIT'][level.map];
  for(const [key,action] of [['kThrottle','throttle'],['kLeft','left'],['kBrake','brake'],['kRight','right'],['kReverse','reverse'],['kPark','park']] as const) el(key).textContent=keyLabel(action);
  updateHud(0,true);
}
async function openAfterglow(button:HTMLButtonElement) {
  if(openingAfterglow)return;
  openingAfterglow=true;
  button.disabled=true;
  button.textContent='Loading Afterglow…';
  try{
    const [sky,kit]=await Promise.all([loadAfterglowSky(renderer),loadCityKit(),prepareFleet(NIGHTJAR_ID,save.preset)]);
    afterglowSky=sky;
    afterglowModels=kit;
    if(panel==='menu'&&button.isConnected)mission(afterglowCourse,AFTERGLOW_MODE);
  }catch(error){
    console.error('Afterglow could not load',error);
    if(panel==='menu')toast('Afterglow could not load. Try again.');
  }finally{
    openingAfterglow=false;
    if(button.isConnected){
      button.disabled=false;
      button.textContent='Afterglow Preview';
    }
  }
}

function isDown(action:Action,alternative?:string) {
  return down.has(save.keys[action]??controls[action][1])||(alternative!==undefined&&down.has(alternative));
}
function changeGear(next:Gear) {
  if(next===gear)return;
  const forward=isDriveGear(next);
  if((next==='P'&&speed>1)||(next==='R'&&signedSpeed>.75)||(forward&&signedSpeed<-.75)){toast('Slow down before shifting');return;}
  gear=next;audio.tone(280,.09,.08,'triangle',115);
}
function resetVehicle(repair=true) {
  if(!active())return;
  if(repair)damage.reset();
  physical.body.setTranslation(initial,true);
  physical.body.setRotation({x:0,y:0,z:0,w:1},true);
  physical.body.setLinvel({x:0,y:0,z:0},true);physical.body.setAngvel({x:0,y:0,z:0},true);
  dwell=0;penalty++;gear='D';throttle=0;brake=0;steer=0;speed=0;signedSpeed=0;
  copyPose();prev.copy(p);prevQ.copy(q);cameraUpdate(0,0,true);
  toast('Vehicle reset');
}
function rayDistance(origin:T.Vector3,direction:T.Vector3,limit:number) {
  const ray=new R.Ray(origin,direction);
  return world.castRay(ray,limit,true,undefined,undefined,physical.collider,physical.body,c=>staticHandles.has(c.handle))?.timeOfImpact??limit;
}
function bayState() {
  const b=level.bay;
  const cosine=Math.cos(b.yaw),sine=Math.sin(b.yaw);
  const meanX=p.x-b.x, meanZ=p.z-b.z;
  const lateral=cosine*meanX-sine*meanZ, longitudinal=sine*meanX+cosine*meanZ;
  heading.set(0,0,1).applyQuaternion(q);
  const align=heading.x*sine+heading.z*cosine;
  const side=Math.abs(heading.x*cosine-heading.z*sine), along=Math.abs(align);
  const halfWidth=car.width*.52,halfLength=car.length*.509;
  const width=b.w-(precision()?.28:0);
  const fits=Math.abs(lateral)+halfWidth*along+halfLength*side<=width/2 &&
    Math.abs(longitudinal)+halfLength*along+halfWidth*side<=b.l/2;
  return {fits,oriented:align>Math.cos((precision()?8:15)*Math.PI/180),error:Math.hypot(lateral,longitudinal),angle:Math.acos(T.MathUtils.clamp(align,-1,1))};
}
function succeed(error:number,angle:number) {
  if(completed)return;
  completed=true;
  stars=hits===0&&penalty===0&&elapsed<=level.par&&error<.68&&angle<.125?3:hits+penalty<=2&&elapsed<level.par*2?2:1;
  const resultKey=mode+':'+level.id;
  const previous=save.results[resultKey];
  reward=previous?Math.max(0,stars-previous.stars)*35:65+stars*35;
  save.results[resultKey]={stars:Math.max(previous?.stars??0,stars),time:Math.min(previous?.time??Infinity,elapsed)};
  save.cash+=reward;persist();
  audio.tone(525,.35,.12);window.setTimeout(()=>audio.tone(785,.42,.13),120);
  updateHud(0,true);
  openPanel('success');
}
function tick(dt:number) {
  prev.copy(p);prevQ.copy(q);
  const entrySpeed=speed;
  const input=isDown('throttle','ArrowUp')?1:0;
  const braking=isDown('brake','ArrowDown')?1:0;
  const hand=isDown('handbrake');
  handbrakeLevel=hand?1:0;
  nitro+=dt*(brake>0.5?2:throttle<0.2?1:-1.5);
  nitro=Math.max(0,Math.min(1,nitro));
  const steering=(isDown('left','ArrowLeft')?1:0)-(isDown('right','ArrowRight')?1:0);
  if(input||speed>.35||gear!=='D')started=true;
  if(started)elapsed+=dt;
  const motorized=ignition&&(isDriveGear(gear)||gear==='R');
  throttle=T.MathUtils.damp(throttle,motorized?input:0,input?8:11,dt);
  brake=T.MathUtils.damp(brake,braking,18,dt);
  const turn=steering*physical.maxSteer/(1+speed*.085);
  steer=T.MathUtils.damp(steer,turn,steering?7:10,dt);
  const limiting=gear==='R'?6.2:22;
  const force=!motorized||braking||hand||throttle<.006?0:
    physical.torque*throttle*Math.max(0,1-Math.pow(speed/limiting,1.5))*(gear==='R'?-1:1);
  const parked=gear==='P';
  const {grip,wet}=currentWeather();
  for(let i=0;i<4;i++){
    physical.rig.setWheelSteering(i,i<2?steer:0);
    physical.rig.setWheelEngineForce(i,parked?0:force*.25);
    const serviceBrake=physical.mass*(i<2?.036:.027)*brake*grip;
    physical.rig.setWheelBrake(i,parked?physical.mass*.16:(i>=2&&hand?physical.mass*.12:serviceBrake+1.25+speed*.19));
    physical.rig.setWheelFrictionSlip(i,2.65*grip);
    physical.rig.setWheelSideFrictionStiffness(i,(hand&&i>=2?.7:1.15)*grip);
  }
  const redSignal=level.map===1&&signalPhase(elapsed);
  for(const [i,bot] of traffic.entries()){
    const backwards=i%2===1;
    const span=54, stop=backwards?34.8:13.9;
    const remaining=stop-bot.progress;
    const allowed=redSignal&&remaining>=0&&remaining<5?Math.max(0,remaining*1.12):3.65;
    bot.speed=T.MathUtils.damp(bot.speed,allowed,4,dt);
    bot.progress=(bot.progress+bot.speed*dt)%span;
    const route=bot.progress;
    const z=(backwards?39-route:route-15);
    const yaw=backwards?Math.PI:0;
    trafficQuat.setFromAxisAngle(up,yaw);
    const state=bot.body.translation();
    const y=yAt(z);
    if(Math.abs(state.z-z)>20)bot.body.setTranslation({x:bot.lane,y,z},true);
    bot.body.setNextKinematicTranslation({x:bot.lane,y,z});
    bot.body.setNextKinematicRotation(trafficQuat);
    bot.model.root.position.set(bot.lane,y,z);
    bot.model.root.quaternion.copy(trafficQuat);
    bot.model.wheels.forEach(w=>w.spin.rotation.x=-elapsed*11);
  }
  physical.rig.updateVehicle(dt,undefined,undefined,c=>c.handle!==physical.collider.handle);
  // Resist excessive pitch and roll while the suspension is loaded.
  if(car.wheels.filter((_,i)=>physical.rig.wheelIsInContact(i)).length>=2){
    carUp.copy(up).applyQuaternion(q);
    supportNormal.set(0,1,-(yAt(p.z+.15)-yAt(p.z-.15))/.30).normalize();
    if(carUp.dot(supportNormal)<.98){
      stability.crossVectors(carUp,supportNormal).multiplyScalar(physical.mass*dt*14);
      physical.body.applyTorqueImpulse(stability,true);
    }
  }
  world.step(eventQueue);
  copyPose();
  const v=physical.body.linvel();
  heading.set(0,0,1).applyQuaternion(q);
  speed=Math.hypot(v.x,v.z);
  signedSpeed=v.x*heading.x+v.z*heading.z;
  eventQueue.drainContactForceEvents(e=>{
    if(e.collider1()!==physical.collider.handle&&e.collider2()!==physical.collider.handle)return;
    const other=e.collider1()===physical.collider.handle?e.collider2():e.collider1();
    if(!staticHandles.has(other)||e.totalForceMagnitude()<380||elapsed-lastImpact<.92||Math.max(speed,entrySpeed)<.4)return;
    const force=e.totalForceMagnitude();
    lastImpact=elapsed;hits++;audio.impact(force);
    const point=new T.Vector3(0,.50,car.length*(gear==='R'?-.47:.47));
    const obstacle=world.getCollider(other);
    let count=0;
    if(obstacle)world.contactPair(physical.collider,obstacle,manifold=>{
      for(let i=0;i<manifold.numSolverContacts();i++){
        if(count===0)point.set(0,0,0);
        const contact=manifold.solverContactPoint(i);
        point.x+=contact.x;point.y+=contact.y;point.z+=contact.z;
        count++;
      }
    });
    const impact=count?point.clone().divideScalar(count):point.clone().applyQuaternion(q).add(p);
    if(count)point.copy(impact).sub(p).applyQuaternion(q.clone().invert()).y+=chassisHeight;
    damage.hit(point,impact,T.MathUtils.clamp((force-380)/3900,0,1));
  });
  const outside=afterglowWorld()
    ? p.y<-1.65||Math.abs(p.x)>59||p.z<cityRoad.start-1||p.z>cityRoad.end+1
    : p.y<yAt(p.z)+.025||p.y>yAt(p.z)+6||Math.abs(p.x)>52||p.z>70||p.z<-53;
  if(outside){resetVehicle(false);return;}
  lookRay.set(heading.x,0,heading.z).normalize().multiplyScalar(gear==='R'?-1:1);
  pivot.copy(p).addScaledVector(lookRay,car.length*.48);pivot.y+=.14;
  sensorDistance=rayDistance(pivot,lookRay,5);
  if(sensorDistance<3.1&&elapsed-lastBeep>.23+sensorDistance*.16){
    lastBeep=elapsed; audio.tone(sensorDistance<.65?1050:740,.07,.062);
  }
  if(signal&&Math.floor(elapsed*3)!==lastTick){lastTick=Math.floor(elapsed*3);audio.tone(240,.055,.055,'triangle',144);}
  pauseTime+=dt;
  if((hand&&speed>2||brake>.65&&speed>6||wet>.5&&speed>4)&&pauseTime>(wet>.5?.045:.07)) {
    pauseTime=0;
    const puff=puffs.find(a=>a.life<=0);
    if(puff){puff.life=wet>.5?.40:.62;puff.material.color.set(wet>.5?0xd5e6ef:0xe4d2af);puff.mesh.position.copy(p).addScaledVector(heading,-car.length*.42);puff.mesh.position.y=yAt(p.z)+.20;puff.mesh.visible=true;if(brake>.65||hand)audio.impact(110,.12,830);}
  }
  if(free())return;
  const status=bayState();
  activeBay=status.fits;
  if(status.fits&&status.oriented&&speed<.5/3.6&&parked){
    dwell+=dt;
    if(dwell+1e-7>=2)succeed(status.error,status.angle);
  }else dwell=0;
  if(mode===3&&!completed&&elapsed>=level.par){timedOut=true;openPanel('timeout');}
}
function cameraUpdate(dt:number,alpha:number,snap=false) {
  car.root.position.copy(prev).lerp(p,alpha);car.root.position.y-=chassisHeight;
  car.root.quaternion.copy(prevQ).slerp(q,alpha);
  if(sceneIsGarage){car.root.position.set(0,.032,0);car.root.rotation.set(0,0,0);}
  for(const [i,w] of car.wheels.entries()){
    w.steer.position.y=sceneIsGarage?car.radius:chassisHeight+physical.anchorY-(physical.rig.wheelSuspensionLength(i)??physical.rest);
    w.steer.rotation.y=i<2?steer:0;
    w.spin.rotation.x=physical.rig.wheelRotation(i)??0;
  }
  if(!sceneIsGarage)car.updateBody?.(dt,speed,steer,throttle,brake);
  const blink=Math.floor(performance.now()/355)%2===0;
  const braking=brake>.19||gear==='P'&&activeBay;
  car.red.emissiveIntensity=car.brakeLight?(lights?2.0:1.1):braking?3.6:lights?1.8:1.05;
  if(car.brakeLight){
    car.brakeLight.emissiveIntensity=braking?4.1:.031;
    car.brakeLight.color.set(braking?0xff1318:0x510e15);
    car.reverse.color.set(gear==='R'?0xe0edff:0x3d3c46);
  }
  car.white.emissiveIntensity=lights?4.4:.30;
  car.reverse.emissiveIntensity=gear==='R'?4.2:.025;
  for(let i=0;i<2;i++){
    const lit=blink&&(signal===3||signal===i+1);
    car.indicators[i].emissiveIntensity=lit?4.0:.035;
    if(car.brakeLight)car.indicators[i].color.set(lit?0xf8aa27:0x4c291e);
  }
  car.updateDisplay?.(Math.round(speed*3.6),gear,steer);
  heading.set(0,0,1).applyQuaternion(car.root.quaternion);heading.y=0;heading.normalize();
  contact.position.set(car.root.position.x,(sceneIsGarage?.038:yAt(car.root.position.z))+.018,car.root.position.z);
  contact.rotation.set(-Math.PI/2-(sceneIsGarage?0:Math.atan2(yAt(car.root.position.z+.2)-yAt(car.root.position.z-.2),.4)),0,-Math.atan2(heading.x,heading.z));
  sun.target.position.set(car.root.position.x,car.root.position.y,car.root.position.z+7);
  headlight.visible=lights&&!sceneIsGarage;
  headlight.position.copy(car.root.position).addScaledVector(heading,car.length*.48);headlight.position.y+=.67;
  headlight.target.position.copy(headlight.position).addScaledVector(heading,16);headlight.target.position.y-=1.2;
  tailSpill.position.copy(car.root.position).addScaledVector(heading,-car.length*.63);
  tailSpill.position.y+=.21;
  tailSpill.intensity=!sceneIsGarage&&save.preset!=='low'?(night()?braking?4.2:lights?1.5:0:braking?.7:0):0;

  let chosen=cameraId===0&&save.reverseCam&&gear==='R'?4:cameraId;
  if(sceneIsGarage)chosen=5;
  car.setCockpit?.(chosen===1);
  const fov=chosen===1?Math.min(81,save.fov+11):save.fov;
  if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix();}
  const base=car.root.position;
  const rp=orbit+(sceneIsGarage?2.38+(performance.now()-garageEpoch)*.00016:chosen===5?performance.now()*.00014:0);
  cameraFocus.copy(base);
  if(chosen===0){
    chasePull=T.MathUtils.damp(chasePull,throttle*.13+Math.min(.23,speed*.020),5,dt);
    cameraGoal.copy(heading).applyAxisAngle(up,rp).multiplyScalar(-(5.37+chasePull)*zoom).add(base);cameraGoal.y+=1.90;
    cameraFocus.addScaledVector(heading,8.5);cameraFocus.y+=.68;
  } else if(chosen===1){
    cameraGoal.copy(base).addScaledVector(heading,.014);cameraGoal.x+=heading.z*.35*car.driverSide;cameraGoal.z-=heading.x*.35*car.driverSide;cameraGoal.y+=car.height*.82;
    cameraFocus.copy(heading).applyAxisAngle(up,rp).multiplyScalar(14).add(cameraGoal);cameraFocus.y-=1.18;
  } else if(chosen===2){
    cameraGoal.copy(heading).multiplyScalar(car.length*.31).add(base);cameraGoal.y+=car.height*.76;
    cameraFocus.copy(heading).applyAxisAngle(up,rp).multiplyScalar(15).add(cameraGoal);cameraFocus.y-=.64;
  } else if(chosen===3){
    cameraGoal.copy(base).addScaledVector(heading,-.38);cameraGoal.y+=15*zoom;
    cameraFocus.addScaledVector(heading,1.7);
  } else if(chosen===4){
    cameraGoal.copy(heading).applyAxisAngle(up,rp).multiplyScalar(-car.length*.47).add(base);cameraGoal.y+=car.height*.92;
    cameraFocus.copy(heading).multiplyScalar(-8).add(cameraGoal);cameraFocus.y-=2.5;
  } else {
    cameraGoal.set(Math.sin(rp)*7.8*zoom,sceneIsGarage?2.34:3.35,Math.cos(rp)*7.8*zoom).add(base);
    cameraFocus.y+=.72;
    if(sceneIsGarage){
      const offset=innerWidth<760?1.2:2.1;
      cameraFocus.x-=Math.cos(rp)*offset;
      cameraFocus.z+=Math.sin(rp)*offset;
    }
  }
  if(!sceneIsGarage&&[0,3,5].includes(chosen)){
    pivot.copy(base);pivot.y+=1.08;
    lookRay.copy(cameraGoal).sub(pivot);
    const distance=lookRay.length();lookRay.normalize();
    const allowed=rayDistance(pivot,lookRay,distance);
    if(allowed<distance)cameraGoal.copy(pivot).addScaledVector(lookRay,Math.max(.28,allowed-.29));
  }
  if(!sceneIsGarage){
    cameraGoal.y=Math.max(cameraGoal.y,yAt(cameraGoal.z)+.35);
  }
  if(import.meta.env.DEV&&photoView&&photoView!=='interior'){
    const offset=photoView==='front'?[4.25,1.85,5.15]:photoView==='rear'?[-.01,1.62,-5.86]:photoView==='rear-angle'?[-3.85,1.70,-5.20]:[7.25,1.51,.03];
    cameraGoal.set(offset[0],offset[1],offset[2]).applyQuaternion(car.root.quaternion).add(base);
    cameraFocus.copy(base);cameraFocus.y+=.74;
  }
  const cameraBlend=snap?1:1-Math.exp(-dt*(chosen===1?15:7));
  camera.position.lerp(cameraGoal,cameraBlend);
  if(!sceneIsGarage)camera.position.y=Math.max(camera.position.y,yAt(camera.position.z)+.35);
  cameraLook.lerp(cameraFocus,snap?1:1-Math.exp(-dt*9));
  camera.lookAt(cameraLook);
  sky.position.copy(camera.position);
  car.root.visible=chosen!==4&&chosen!==2;
  updateReverseGuide(chosen===4);
  for(const puff of puffs){
    if(!puff.mesh.visible)continue;
    puff.life-=dt;
    puff.mesh.visible=puff.life>0;
    puff.mesh.position.y+=dt*.6;
    puff.mesh.quaternion.copy(camera.quaternion);
    puff.mesh.scale.setScalar(1+(.62-puff.life)*2.2);
    puff.material.opacity=Math.max(0,puff.life*.22);
  }
}

function drawMap(canvas:HTMLCanvasElement,big=false) {
  if(afterglowWorld()){
    heading.set(0,0,1).applyQuaternion(q);
    drawCityMap(canvas,p.x,p.z,Math.atan2(heading.x,heading.z),big);
    return;
  }
  const g=canvas.getContext('2d')!;
  const size=canvas.width,k=big?4.25:4.7, mid=size/2;
  const x=(n:number)=>mid+(n-(big?0:p.x))*k;
  const z=(n:number)=>mid-(n-(big?4:p.z))*k;
  g.clearRect(0,0,size,size);
  g.fillStyle='#182320';g.fillRect(0,0,size,size);
  g.fillStyle='#333d37';g.fillRect(x(-12.6),z(48),25.2*k,90*k);
  g.strokeStyle='#a9b4a84d';g.lineWidth=1;
  for(const side of [-1,1]){
    g.beginPath();g.moveTo(x(side*8.5),z(-38));g.lineTo(x(side*8.5),z(50));g.stroke();
    for(let i=0;i<18;i++){
      g.strokeRect(x(side*11)-1.6*k,z(-29+i*4),3.2*k,3.8*k);
    }
  }
  for(const o of environment.obstacles){
    if(o.road||o.w<.31)continue;
    g.save();g.translate(x(o.x),z(o.z));g.rotate(o.yaw??0);
    g.fillStyle=o.h>1?'#57605a':'#666f5b';g.fillRect(-o.w*k/2,-o.l*k/2,o.w*k,o.l*k);
    g.restore();
  }
  if(!free()){
    g.save();g.setLineDash([3,4]);g.strokeStyle='#a6f3c977';g.beginPath();g.moveTo(x(p.x),z(p.z));g.lineTo(x(level.bay.x),z(level.bay.z));g.stroke();g.restore();
    g.save();g.translate(x(level.bay.x),z(level.bay.z));g.rotate(level.bay.yaw);
    g.fillStyle='#88eec063';g.strokeStyle='#aafbd1';g.lineWidth=1.2;
    g.fillRect(-level.bay.w*k/2,-level.bay.l*k/2,level.bay.w*k,level.bay.l*k);
    g.strokeRect(-level.bay.w*k/2,-level.bay.l*k/2,level.bay.w*k,level.bay.l*k);g.restore();
  }
  for(const bot of traffic){const pos=bot.body.translation();g.fillStyle='#d5b26e';g.fillRect(x(pos.x)-2,z(pos.z)-4,4,8);}
  heading.set(0,0,1).applyQuaternion(q);
  g.save();g.translate(x(p.x),z(p.z));g.rotate(Math.atan2(heading.x,heading.z));
  g.beginPath();g.moveTo(0,-8);g.lineTo(5,6);g.lineTo(0,3);g.lineTo(-5,6);g.closePath();g.fillStyle='#e8fff1';g.fill();
  g.restore();
  g.fillStyle='#b1edd1';g.font='10px monospace';g.fillText('N',mid-3,13);
}
const indicator=el('waypoint');
function updateHud(now:number,force=false) {
  const b=level.bay;
  const dist=Math.hypot(p.x-b.x,p.z-b.z);
  if(!free()&&!completed){
    target.set(b.x,yAt(b.z)+1.03,b.z).project(camera);
    indicator.hidden=target.z>1||Math.abs(target.x)>1.05||Math.abs(target.y)>1.05||dist<3.75;
    indicator.style.left=(target.x*.5+.5)*innerWidth+'px';
    indicator.style.top=(-target.y*.5+.5)*innerHeight+'px';
  }else indicator.hidden=true;
  if(!force&&now-hudAt<85)return;
  hudAt=now;
  if(afterglowWorld()) {
    const district=districtAt(p.z);
    el('mapTitle').textContent=district.name;
    el('mapSector').textContent=district.name;
  }
  el('timer').textContent=timeLabel(mode===3?Math.max(0,Math.ceil(level.par-elapsed)):elapsed);
  el('hits').textContent=String(hits).padStart(2,'0');
  el('distance').textContent=free()?'—':dist.toFixed(1)+' m';
  el('bayRange').textContent=Math.round(dist)+' m';
  el('damage-status').hidden=damage.value===0;
  el<HTMLMeterElement>('damage-meter').value=damage.value;
  el('damage-value').textContent=damage.value+'%';
  const speedDisplay=speedUnit==='mph'?speed*3.6/1.60934:speed*3.6;
  const ratio=gear==='R'?1:Math.abs(gearRatio(gear));
  const rpm=Math.min(10,Math.max(0,speed*3.6*0.09*ratio+throttle*1.5));
  updateTachometer({rpm,speedKmh:speedDisplay,gear,nitro,handbrake:handbrakeLevel,unit:speedUnit});
  const blink=Math.floor(now/355)%2===0;
  el('signal-left').classList.toggle('lit',blink&&(signal===1||signal===3));
  el('signal-right').classList.toggle('lit',blink&&(signal===2||signal===3));
  el('engine-light').classList.toggle('engine-on',ignition);
  el('headlight-indicator').classList.toggle('lit',lights);
  el('sensor').innerHTML=Array.from({length:5},(_,i)=>'<i class="sensor-bit '+(sensorDistance<.5+i*.62?(sensorDistance<.65?'near':'on'):'')+'"></i>').join('');
  el('camLabel').textContent=(cameraId===0&&save.reverseCam&&gear==='R'?'Reverse':cameras[cameraId]).toUpperCase()+' CAM';
  const fpsLabel=el('fps');fpsLabel.hidden=!save.fps;fpsLabel.textContent=Math.round(fps)+' FPS';
  const feedback=el('park-feedback');
  const state=free()?null:bayState();
  feedback.textContent=completed?'✓  VEHICLE PARKED':dwell>0?'HOLD POSITION  '+dwell.toFixed(1)+' / 2.0 S':activeBay&&state?.oriented?'SELECT PARK  ['+keyLabel('park')+']':activeBay?'STRAIGHTEN THE VEHICLE':mode===3?'TARGET TIME  '+timeLabel(level.par):'';
  feedback.classList.toggle('active',completed||dwell>0||activeBay);
  environment.edge.color.set(completed||dwell>0?0x69f583:0x99f7cb);
  environment.floor.opacity=completed?.25:.13;
  if(force||now-mapAt>175){mapAt=now;drawMap(el<HTMLCanvasElement>('minimap'));}
}

const action=(label:string,id:string,primary=false,disabled=false)=>'<button class="action'+(primary?' primary':'')+'" data-action="'+id+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
const checkbox=(label:string,id:string,value:boolean)=>'<label class="field"><span>'+label+'</span><input data-setting="'+id+'" type="checkbox" '+(value?'checked':'')+'></label>';
const range=(label:string,id:string,value:number,min=0,max=1,step=.05)=>'<label class="field"><span>'+label+'</span><input data-setting="'+id+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"></label>';
const select=(label:string,id:string,list:readonly string[],index:number)=>'<label class="field"><span>'+label+'</span><select aria-label="'+label+'" data-setting="'+id+'">'+list.map((s,i)=>'<option value="'+i+'" '+(i===index?'selected':'')+'>'+s+'</option>').join('')+'</select></label>';
const safe=(str:string)=>str.replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]!));
function openPanel(name:string) {
  if(name==='garage'&&panel!=='garage'){previewCar=save.car;orbit=0;}
  if(['menu','garage'].includes(name)&&!sceneIsGarage)buildScene(true,previewCar=save.car);
  panel=name;captureBinding=null;down.clear();overlay.hidden=false;hud.hidden=sceneIsGarage;
  renderPanel();
}
function renderPanel() {
  let title='', content='';
  const buttons=(...list:string[])=>'<div class="panel-buttons">'+list.join('')+'</div>';
  overlay.className=panel;
  if(panel==='pause'){
    title='Paused';content='<p>'+(afterglowWorld()?districtAt(p.z).name+' · Afterglow':level.name+' · '+maps[level.map])+'</p>'+
      buttons(action('Resume','close',true),action('Restart','restart'),action('Main Menu','menu'),action('Controls','controls'),action('Settings','settings'));
  }else if(panel==='menu'){
    title='Main Menu';content='<p>Choose a mission, explore a course, or visit the garage.</p>'+buttons(afterglow()?action('Parking Career','parking-career',true):action('Play','restart',true),action('Garage','garage'),action('Settings','settings'),action('Controls','controls'),action('Credits','credits'))+
      '<h3>Game Modes</h3><div class="mode-grid">'+action('Afterglow Preview','afterglow')+modes.map((s,i)=>action(s,'mode-'+i)).join('')+'</div>';
  }else if(panel==='levels'){
    title=modes[mode];content=select('Environment','mapSelect',maps,selectorMap)+'<div class="level-grid">'+levels.filter(l=>l.map===selectorMap&&(mode!==1||l.stage===0)).map(l=>{
      const result=save.results[mode+':'+l.id];
      return '<button class="level-button" data-action="level-'+l.id+'">'+String(l.id+1).padStart(2,'0')+'  '+l.name+'<small>'+(result?'★'.repeat(result.stars)+' · '+timeLabel(result.time):'Target '+timeLabel(l.par))+'</small></button>';
    }).join('')+'</div>'+buttons(action('Main Menu','menu'));
  }else if(panel==='settings'){
    const atmosphereOptions=afterglowWorld()
      ? '<label class="field"><span>Paint color</span><input type="color" data-setting="afterglow-paint" value="'+customization(NIGHTJAR_ID).color+'"></label>'
      : select('Weather','weather',weatherOptions,save.weather)+select('Time of day','daylight',daylightOptions,save.daylight);
    title='Settings';content=select('Graphics preset','preset',['Low','Medium','High','Ultra'],presets.indexOf(save.preset))+atmosphereOptions+range('Camera field of view','fov',save.fov,44,68,1)+checkbox('Adaptive resolution','adaptive',save.adaptive)+checkbox('Show FPS','fps',save.fps)+checkbox('Automatic reverse camera','reverseCam',save.reverseCam)+checkbox('Mute all sound','mute',save.mute)+range('Engine volume','engineVolume',save.engineVolume)+range('Effects volume','effectsVolume',save.effectsVolume)+range('Ambience volume','ambienceVolume',save.ambienceVolume)+buttons(action('Controls','controls'),action('Done','close',true));
  }else if(panel==='controls'){
    title='Controls';content='<p>Click a key to rebind it. Arrow keys also drive. Escape pauses and F11 toggles browser fullscreen.</p>'+
    Object.entries(controls).map(([k,[label]])=>'<div class="field"><span>'+label+'</span>'+action(captureBinding===k?'Press a key':keyLabel(k as Action),'bind-'+k)+'</div>').join('')+buttons(action('Reset keys','default-keys'),action('Done','close',true));
  }else if(panel==='garage'){
    title='Garage';const model=cars[previewCar], tune=customization(previewCar), owned=save.owned.includes(previewCar);
    content=select('Vehicle','preview',cars.map(c=>c[0]),previewCar)+'<h3>'+model[0]+'</h3><p>'+model[1]+' · '+model[6].toLocaleString()+' kg · '+save.cash.toLocaleString()+' credits</p>'+
    '<label class="field"><span>Paint</span><input type="color" value="'+tune.color+'" data-custom="color"></label>'+
    checkbox('Matte paint','matte',tune.matte)+select('Alloy finish','wheel',['Silver','Graphite','Bronze'],tune.wheel)+range('Window tint','tint',tune.tint)+range('Suspension height','ride',tune.ride,-.04,.09,.01)+
    '<label class="field"><span>License plate</span><input value="'+safe(tune.plate)+'" maxlength="9" data-custom="plate"></label>'+
    '<div class="field"><span>Performance upgrade</span>'+action(tune.upgrade>=3?'Max level':'Level '+tune.upgrade+' / 3 · 250 cr','upgrade',false,!owned||tune.upgrade>=3)+'</div>'+
    buttons(owned?action(save.car===previewCar?'Selected':'Select vehicle','select-car',true,save.car===previewCar):action(model[9]===0?'Claim vehicle':'Purchase · '+model[9]+' cr','buy',true),action('Main Menu','menu'));
  }else if(panel==='map'){
    title=afterglowWorld()?'Afterglow City':maps[level.map];
    content=(afterglowWorld()?'':'<p>Your vehicle and the current parking bay.</p>')+
      '<canvas id="largeMap" class="map-large" width="404" height="404" aria-label="'+(afterglowWorld()?'Map of Downtown, Industrial, Harbor and Highway':'Parking course map')+'"></canvas>'+
      buttons(action('Back to driving','close',true));
  }else if(panel==='success'){
    title='Parking complete';content='<div class="stars" aria-label="'+stars+' of 3 stars">'+'★'.repeat(stars)+'☆'.repeat(3)+'</div><p>'+level.name+' · '+timeLabel(elapsed)+' · '+hits+' hits · +'+reward+' credits</p>'+
    buttons(action('Next mission','next',true,level.id===49),action('Retry','restart'),action('Main Menu','menu'));
  }else if(panel==='timeout'){
    title='Time expired';content='<p>'+level.name+' · '+timeLabel(level.par)+' time limit</p>'+buttons(action('Retry','restart',true),action('Main Menu','menu'));
  }else if(panel==='credits'){
    title='Credits';content='<p>Aurum S and shared cockpit trim adapt <a href="https://www.fab.com/listings/427e19dd-ca86-47cd-b1b2-0b0fd01d8853" target="_blank" rel="noreferrer">Generic Sedan Car by Márcio Meireles (MMC Works)</a> under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>.</p><p>Fleet art adapts <a href="https://sketchfab.com/3d-models/generic-passenger-car-pack-20f9af9b8a404d5cb022ac6fe87f21f5" target="_blank" rel="noreferrer">Generic passenger car pack by Comrade1280</a> (CC BY 4.0) and <a href="https://rgsdev.itch.io/free-low-poly-vehicles-pack" target="_blank" rel="noreferrer">Free Low Poly Vehicles Pack by Raphael Gonçalves (RGS Dev)</a> (<a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noreferrer">CC0</a>). Parkshift adjusted the proportions, materials, lights, and mesh detail for the game.</p><p>Surface scans, HDRI, and foliage are from Poly Haven.</p>'+buttons(action('Main Menu','menu',true));
  }
  overlay.innerHTML='<section class="panel" role="dialog" aria-modal="true" aria-label="'+title+'"><header><h2>'+title+'</h2><button class="icon-btn" data-action="close" aria-label="Close">'+icon('close',17)+'</button></header>'+content+'</section>';
  if(panel==='map')drawMap(el<HTMLCanvasElement>('largeMap'),true);
}
function closePanel() {
  if(panel==='success'||panel==='timeout'){openPanel('menu');return;}
  if(sceneIsGarage){if(panel==='menu')mission();else openPanel('menu');return;}
  panel='';captureBinding=null;overlay.hidden=true;hud.hidden=false;
}
function changeCamera() {cameraId=(cameraId+1)%cameras.length;orbit=0;zoom=1;toast(cameras[cameraId]+' camera');}
const commands:Partial<Record<Action,()=>void>>={
  reverse:()=>changeGear('R'), drive:()=>changeGear('D'), park:()=>changeGear('P'), neutral:()=>changeGear('N'),
  camera:changeCamera, lights:()=>{lights=!lights;toast(lights?'Headlights on':'Headlights off');},
  horn:()=>{audio.tone(335,.27,.14,'triangle');audio.tone(412,.26,.12,'triangle');},
  signalL:()=>{signal=signal===1?0:1;started=true;},signalR:()=>{signal=signal===2?0:2;started=true;},hazard:()=>{signal=signal===3?0:3;started=true;},
  ignition:()=>{ignition=!ignition;audio.tone(ignition?113:170,.33,.09,'sawtooth',ignition?55:26);toast(ignition?'Engine started':'Engine off');},
  map:()=>openPanel('map'),reset:resetVehicle
};
function installInput() {
  addEventListener('blur',()=>{down.clear();dragX=null;});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){down.clear();accumulator=0;}});
  document.addEventListener('keydown',event=>{
    if(event.code==='F11'||event.ctrlKey||event.metaKey||event.altKey)return;
    if(captureBinding){
      event.preventDefault();
      if(event.code!=='Escape') {
        const other=Object.keys(controls).find(k=>k!==captureBinding&&(save.keys[k as Action]??controls[k as Action][1])===event.code);
        if(other||event.code.startsWith('Arrow')){toast('That key is already assigned');return;}
        save.keys[captureBinding]=event.code;persist();
      }
      captureBinding=null;renderPanel();return;
    }
    if(event.code==='Escape'){event.preventDefault();if(!event.repeat){if(panel)closePanel();else openPanel('pause');}return;}
    if(!active())return;
    const found=(Object.keys(controls) as Action[]).find(k=>(save.keys[k]??controls[k][1])===event.code);
    if(found||event.code.startsWith('Arrow')){
      event.preventDefault();audio.unlock();down.add(event.code);
      if(found&&!event.repeat)commands[found]?.();
    }
    if(/^Digit[1-6]$/.test(event.code)&&!event.repeat){event.preventDefault();audio.unlock();changeGear(event.code.slice(-1) as Gear);}
  });
  document.addEventListener('keyup',e=>down.delete(e.code));
  renderer.domElement.addEventListener('pointerdown',e=>{dragX=e.clientX;renderer.domElement.setPointerCapture(e.pointerId);audio.unlock();});
  renderer.domElement.addEventListener('pointerup',()=>dragX=null);
  renderer.domElement.addEventListener('pointercancel',()=>dragX=null);
  renderer.domElement.addEventListener('pointermove',e=>{if(dragX!==null){orbit=T.MathUtils.clamp(orbit+(e.clientX-dragX)*.008,-Math.PI,Math.PI);dragX=e.clientX;}});
  renderer.domElement.addEventListener('wheel',e=>{e.preventDefault();zoom=T.MathUtils.clamp(zoom+Math.sign(e.deltaY)*.09,.7,1.55);},{passive:false});
  document.addEventListener('click',event=>{
    const gearEl=(event.target as HTMLElement).closest<HTMLElement>('[data-gear]');
    if(gearEl){audio.unlock();changeGear(gearEl.dataset.gear as Gear);return;}
    const toggleEl=(event.target as HTMLElement).closest<HTMLElement>('#tach-toggle');
    if(toggleEl){audio.unlock();speedUnit=speedUnit==='kmh'?'mph':'kmh';return;}
    const button=(event.target as HTMLElement).closest<HTMLButtonElement>('button[data-action]');
    if(!button||button.disabled)return;
    audio.unlock();
    const id=button.dataset.action!;
    if(id.startsWith('gear-')){changeGear(id.slice(-1) as Gear);return;}
    if(id.startsWith('mode-')){mode=Number(id.slice(5));openPanel('levels');return;}
    if(id.startsWith('level-')){mission(Number(id.slice(6)),mode);return;}
    if(id.startsWith('bind-')) {
      renderPanel();captureBinding=id.slice(5) as Action;renderPanel();return;
    }
    switch(id){
      case 'close':closePanel();break;
      case 'restart':mission();break;
      case 'afterglow':void openAfterglow(button);break;
      case 'parking-career':mission(save.level,0);break;
      case 'next':mission(Math.min(49,level.id+1));break;
      case 'camera':changeCamera();break;
      case 'reset':resetVehicle();break;
      case 'fullscreen':
        void (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>toast('Fullscreen unavailable'));
        break;
      case 'select-car':save.car=previewCar;persist();renderPanel();break;
      case 'buy':{
        const cost=cars[previewCar][9];
        if(save.cash<cost){toast('Earn more credits by completing missions');break;}
        save.cash-=cost;save.owned.push(previewCar);save.car=previewCar;persist();renderPanel();toast('Vehicle purchased');break;
      }
      case 'upgrade':{
        const tune=customization(previewCar);
        if(!save.owned.includes(previewCar)||tune.upgrade>=3)break;
        if(save.cash<250){toast('250 credits required');break;}
        save.cash-=250;save.custom[previewCar]={...tune,upgrade:tune.upgrade+1};persist();renderPanel();break;
      }
      case 'default-keys':save.keys={};persist();renderPanel();break;
      default:openPanel(id);
    }
  });
  overlay.addEventListener('input',event=>{
    const input=event.target as HTMLInputElement;
    if(input.dataset.setting!=='afterglow-paint'||!afterglowWorld())return;
    save.custom[NIGHTJAR_ID]={...customization(NIGHTJAR_ID),color:input.value};
    car.setPaint?.(input.value);
    persist();
  });
  overlay.addEventListener('change',event=>{
    const input=event.target as HTMLInputElement;
    const custom=input.dataset.custom;
    const id=input.dataset.setting;
    if(custom||['matte','wheel','tint','ride'].includes(id??'')){
      const tune=customization(previewCar);
      if(custom==='color')tune.color=input.value;
      if(custom==='plate')tune.plate=input.value.toUpperCase().replace(/[^A-Z0-9 -]/g,'').slice(0,9)||'PARKSHIFT';
      if(id==='matte')tune.matte=input.checked;
      if(id==='wheel')tune.wheel=Number(input.value);
      if(id==='tint')tune.tint=Number(input.value);
      if(id==='ride')tune.ride=Number(input.value);
      save.custom[previewCar]=tune;persist();buildScene(true,previewCar);return;
    }
    switch(id){
      case 'preset':save.preset=presets[Number(input.value)];applyGraphics();break;
      case 'weather':case 'daylight':case 'fov':save[id]=Number(input.value);break;
      case 'adaptive':save.adaptive=input.checked;applyGraphics();break;
      case 'fps':save.fps=input.checked;break;
      case 'reverseCam':save.reverseCam=input.checked;break;
      case 'mute':save.mute=input.checked;break;
      case 'engineVolume':case 'effectsVolume':case 'ambienceVolume':save[id]=Number(input.value);break;
      case 'mapSelect':selectorMap=Number(input.value);renderPanel();break;
      case 'preview':previewCar=Number(input.value);buildScene(true,previewCar);renderPanel();break;
    }
    persist();
  });
}
function frame(now:number) {
  const dt=Math.min(.1,(now-(lastAt||now))/1000);
  lastAt=now;
  if(dt>0) {
    frameCount++;
    if(now-monitorAt>=1500){
      fps=frameCount*1000/Math.max(1,now-monitorAt);
      if(save.adaptive&&active()){
        const upper=maxScale(save.preset);
        const adjustment=afterglowWorld()?(fps<53?-.07:fps>58?.04:0):(fps<28?-.08:fps>53?.04:0);
        const adjusted=Math.max(.52,Math.min(upper,scale+adjustment));
        if(Math.abs(adjusted-scale)>.02){scale=adjusted;resize();}
      }
      monitorAt=now;frameCount=0;
    }
  }
  if(active()&&!frozen){
    accumulator=Math.min(accumulator+dt,STEP*5);
    while(accumulator>=STEP&&active()){tick(STEP);accumulator-=STEP;}
  }else accumulator=0;
  cameraUpdate(dt,active()&&!frozen?accumulator/STEP:1);
  damage.update(car.root,car.height,now);
  updateAtmosphere(now/1000);
  updateHud(now);
  audio.update(speed,throttle,active()&&ignition,save.mute,save.engineVolume,save.effectsVolume,save.ambienceVolume,afterglowWorld()?NIGHTJAR_ID:save.car,sceneIsGarage?0:currentWeather().rain);
  if(afterglowWorld()&&afterglowSky&&save.preset!=='low'&&afterglowBloomSupported){
    afterglowPass??=new AfterglowPass();
    afterglowPass.render(renderer,scene,camera,save.preset!=='medium');
  }else renderer.render(scene,camera);
  requestAnimationFrame(frame);
}

async function boot() {
  const progress=el<HTMLProgressElement>('loading-bar');
  await R.init();
  progress.value=55;el('loading-label').textContent='Loading course assets';
  const savedVehicle=save.car===0?Promise.resolve():prepareFleet(save.car,save.preset);
  const [,,,,photography]=await Promise.all([prepareEnvironment(renderer,save.preset),
    preparePlayerCar(save.preset),prepareAurum(save.preset),savedVehicle,new HDRLoader().loadAsync(import.meta.env.BASE_URL+'environment/sky.hdr')]);
  const outdoorPMREM=new T.PMREMGenerator(renderer);
  daylightReflections=outdoorPMREM.fromEquirectangular(photography);
  photography.dispose();outdoorPMREM.dispose();
  progress.value=85;
  installInput();applyGraphics();addEventListener('resize',resize);
  mission();
  if(car?.missing){
    toast('player-car.glb not found — using Aurum S instead. Place public/models/player-car.glb');
  }
  progress.value=100;
  el('loading').hidden=true;
  if(import.meta.env.DEV){
    Object.assign(window,{parkshift:{
      state:()=>({x:p.x,y:p.y,z:p.z,speed,signedSpeed,gear,elapsed,hits,damage:damage.value,scratches:damage.scratches,dwell,completed,activeBay,level:level.id,mode,panel,cash:save.cash,scale,fps,drawCalls:renderer.info.render.calls,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,bay:{...level.bay},wheels:car.wheels.map((_,i)=>physical.rig.wheelIsInContact(i)),upY:1-2*(q.x*q.x+q.z*q.z)}),
      mission,
      freeze:(value=true)=>{frozen=value;},
      advance:(steps:number)=>{for(let i=0;i<Math.min(3600,steps)&&active();i++)tick(STEP);updateHud(performance.now(),true);},
      place:(x:number,z:number,yaw:number,selected:Gear='P',velocity=0)=>{
        physical.body.setTranslation({x,y:yAt(z)+chassisHeight+.04,z},true);
        trafficQuat.setFromAxisAngle(up,yaw);physical.body.setRotation(trafficQuat,true);
        physical.body.setLinvel({x:Math.sin(yaw)*velocity,y:0,z:Math.cos(yaw)*velocity},true);
        physical.body.setAngvel({x:0,y:0,z:0},true);
        gear=selected;dwell=0;down.clear();copyPose();prev.copy(p);prevQ.copy(q);
      },
      input:(...keys:string[])=>{down.clear();keys.forEach(k=>down.add(k));},
      clear:()=>down.clear(),
      selectCar:(id:number)=>{save.car=id;mission(0,0);},
      photo:(view:typeof photoView)=>{
        photoView=view;cameraId=view==='interior'?1:0;orbit=0;zoom=1;hud.hidden=!!view;
        cameraUpdate(0,1,true);
      },
      afterglow:()=>({active:afterglowWorld(),hdr:!!afterglowSky&&scene.background===afterglowSky.background,
        bloom:!!afterglowPass,bloomSupported:afterglowBloomSupported,aces:renderer.toneMapping===T.ACESFilmicToneMapping,
        sunElevation:Math.asin(sunDirection.y)*180/Math.PI,fog:outsideFog.density,shadows:renderer.shadowMap.enabled}),
      coupe:()=>{
        const body=car.root.getObjectByName('VehicleBodyMount');
        return {parts:['BodyShell','Glass','Headlamps','TailLamps','BrakeLensLeft','ReverseLensLeft','Caliper','RearSpoiler']
            .map(name=>!!car.root.getObjectByName(name)),
          spin:car.wheels.map(w=>w.spin.rotation.x),steer:car.wheels.map(w=>w.steer.rotation.y),
          pitch:body?.rotation.x,roll:body?.rotation.z,cockpitReady:!!car.root.getObjectByName('Cockpit_Steer'),
          shellVisible:body?.getObjectByName('BodyShell')?.visible,
          cockpitSettled:camera.position.distanceTo(cameraGoal)<.025&&cameraLook.distanceTo(cameraFocus)<.025};
      },
      visual:()=>({roots:car.root.children.length,preset:save.preset,lights:lights,brake:car.brakeLight?.emissiveIntensity,tail:car.red.emissiveIntensity,reverse:car.reverse.emissiveIntensity,indicator:car.indicators.map(item=>item.emissiveIntensity),ride:car.wheels.map(w=>w.steer.position.y),triangles:renderer.info.render.triangles,carTriangles:car.countVisualTriangles(),carModel:car.assetModel(),trafficModels:traffic.map(item=>item.model.assetModel()),hdrLighting:scene.environment===daylightReflections.texture,softShadows:renderer.shadowMap.enabled&&renderer.shadowMap.type===T.PCFShadowMap,gpuSparks:damage.sparks.geometry.getAttribute('seed').count,weather:save.weather,daylight:save.daylight,assets:assetCounts(),environment:environment.assetState()})
    }});
  }
  monitorAt=performance.now();requestAnimationFrame(frame);
}
boot().catch(error=>{
  console.error(error);
  el('loading-label').textContent='The simulator could not load. Reload to try again.';
  el('loading-bar').hidden=true;
});
