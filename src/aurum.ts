import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import type {Custom,Gear,Preset} from './catalog';

type Detail=0|1|2;
type Part={body:T.Object3D;wheel:T.Object3D;steering:T.Object3D;triangles:number};
const filenames=['low','medium','high'] as const;
const assets:[Part?,Part?,Part?]=[];
const requests:[Promise<Part>?,Promise<Part>?,Promise<Part>?]=[];
const materialNames={
  paint:'Car_Paint_-_All_Colors',
  rim:'MetalStainlessSteelBrushedElongated005_2K',
  front:'Glass_-_Clear_-_Bumps',
  stop:'Glass_-_Red_-_Rough',
  lens:'Glass_-_Red',
  brake:'suspension-pipe-brakes'
};
const axle=4.88*.309;
const bodyLift=.03863;
const detailFor=(preset:Preset):Detail=>preset==='low'?0:preset==='medium'?1:2;

function triangleCount(root:T.Object3D) {
  let count=0;
  root.traverse(part=>{
    if(part instanceof T.Mesh)count+=(part.geometry.index?.count??part.geometry.attributes.position.count)/3;
  });
  return count;
}
function loadDetail(lod:Detail) {
  requests[lod]??=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(import.meta.env.BASE_URL+'models/licensed/aurum-'+filenames[lod]+'.glb')
    .then(({scene})=>{
      const body=scene.getObjectByName('Body'),wheel=scene.getObjectByName('Wheel'),steering=scene.getObjectByName('Cockpit_Steer');
      if(!body||!wheel||!steering)throw new Error('The licensed sedan is missing an authored node');
      return assets[lod]={body,wheel,steering,triangles:triangleCount(body)+4*triangleCount(wheel)+triangleCount(steering)};
    }).catch(error=>{requests[lod]=undefined;throw error;});
  return requests[lod]!;
}
export const prepareAurum=(preset:Preset)=>loadDetail(detailFor(preset));

function textureCanvas(width:number,height:number) {
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const context=canvas.getContext('2d')!;
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  texture.minFilter=T.LinearFilter;texture.generateMipmaps=false;
  return {context,texture};
}
function makePlate(label:string) {
  const {texture,context:g}=textureCanvas(512,128);
  g.fillStyle='#181e23';g.roundRect(0,0,512,128,13);g.fill();
  g.fillStyle='#eeeee6';g.beginPath();g.roundRect(5,5,502,118,10);g.fill();
  g.strokeStyle='#363b3d';g.lineWidth=2;g.beginPath();g.roundRect(12,12,488,104,8);g.stroke();
  g.fillStyle='#283e58';g.fillRect(13,13,72,102);
  g.textAlign='center';g.font='750 24px Arial';g.fillStyle='#e6eef4';g.fillText('PS',49,74);
  g.fillStyle='#18222b';g.font='900 60px Arial';g.fillText(label,292,86,391);
  for(const x of [23,489]){g.beginPath();g.arc(x,23,4,0,Math.PI*2);g.fill();}
  return texture;
}
function physical(original:T.MeshStandardMaterial) {
  if(original instanceof T.MeshPhysicalMaterial)return original.clone();
  const material=new T.MeshPhysicalMaterial();
  const uniforms=material.defines;
  T.MeshStandardMaterial.prototype.copy.call(material,original);
  material.defines={...uniforms,STANDARD:'',PHYSICAL:''};
  return material;
}
function flakeMap() {
  const {context,texture}=textureCanvas(64,64);
  const pixels=context.createImageData(64,64);
  let seed=6451;
  for(let i=0;i<pixels.data.length;i+=4){
    seed=(seed*1664525+1013904223)>>>0;
    pixels.data.set([128+(seed%7)-3,128+((seed>>>9)%7)-3,255,255],i);
  }
  context.putImageData(pixels,0,0);
  texture.colorSpace=T.NoColorSpace;texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.repeat.set(22,22);texture.needsUpdate=true;
  return texture;
}
const flakes=flakeMap();
const brakeShape=new T.Shape();
brakeShape.moveTo(-.070,-.060);brakeShape.quadraticCurveTo(-.086,.035,-.038,.071);
brakeShape.lineTo(.027,.052);brakeShape.quadraticCurveTo(.068,.040,.062,-.007);
brakeShape.lineTo(.027,-.065);brakeShape.quadraticCurveTo(-.018,-.079,-.070,-.060);
const caliperGeometry=new T.ExtrudeGeometry(brakeShape,{depth:.028,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.008,bevelThickness:.007,curveSegments:8});
caliperGeometry.rotateY(Math.PI/2);
const caliperMaterial=new T.MeshPhysicalMaterial({color:0x9f211c,metalness:.41,roughness:.25,clearcoat:.63});
const socketGeometry=new T.RingGeometry(.038,.053,24);
const sensorGeometry=new T.CircleGeometry(.012,14);
const lampGeometry=new T.PlaneGeometry(.072,.015,2,1);
const darkTrim=new T.MeshStandardMaterial({color:0x1d2225,roughness:.46,metalness:.18,side:T.DoubleSide});
const exhaustMetal=new T.MeshStandardMaterial({color:0x8f999f,roughness:.30,metalness:.94,side:T.DoubleSide});

export function makeAurum(tune:Custom,preset:Preset,lite=false) {
  const root=new T.Group();
  const length=4.88,width=1.91,height=1.45,radius=.345;
  const track=width*.5-.235*.45;
  const frontAxle=axle;
  const paintSlots=new Map<string,T.MeshPhysicalMaterial>();
  const wheels:{steer:T.Group;spin:T.Group;x:number;z:number}[]=[];
  const visuals:[T.Object3D[],T.Object3D[],T.Object3D[]]=[[],[],[]];
  const steeringNodes:T.Object3D[]=[];
  const preferred=lite?0:detailFor(preset);
  const available=assets.findIndex(Boolean) as Detail;
  let selected=assets[preferred]?preferred:available;
  let desired=selected,disposed=false,previousDisplay='';
  const red=new T.MeshStandardMaterial({color:0xb51419,emissive:0xb80b0f,roughness:.29,metalness:.09,emissiveIntensity:.9});
  const brakeLight=new T.MeshStandardMaterial({color:0xe02025,emissive:0xf12822,roughness:.27,metalness:.11,emissiveIntensity:.06});
  const white=new T.MeshStandardMaterial({color:0xc8d9eb,emissive:0xd0e8ff,roughness:.24,metalness:.14,emissiveIntensity:.36});
  const reverse=new T.MeshStandardMaterial({color:0x536372,emissive:0xf5f3e7,roughness:.27,emissiveIntensity:.02,side:T.DoubleSide});
  const indicators=[0,1].map(()=>new T.MeshStandardMaterial({color:0x4c291e,emissive:0xff8507,roughness:.31,emissiveIntensity:.03,side:T.DoubleSide}));
  const plateTexture=makePlate(tune.plate);
  const plateMaterial=new T.MeshStandardMaterial({map:plateTexture,emissiveMap:plateTexture,emissive:0xffffff,emissiveIntensity:.21,roughness:.72,side:T.DoubleSide});
  const panel=textureCanvas(256,68);
  const panelMaterial=new T.MeshStandardMaterial({map:panel.texture,emissiveMap:panel.texture,emissive:0xb6daf2,emissiveIntensity:1.3,roughness:.48,side:T.DoubleSide});
  const gaugeGeometry=new T.PlaneGeometry(.238,.063);
  let plateGeometry:T.BufferGeometry|undefined;
  const extras=new T.Group();extras.position.y=bodyLift;root.add(extras);
  const dash=new T.Mesh(gaugeGeometry,panelMaterial);
  dash.position.set(.373,.989,.668);dash.rotation.set(.12,Math.PI,0);extras.add(dash);

  function updateDisplay(kmh:number,gear:Gear,steer=0) {
    for(const wheel of steeringNodes)wheel.rotation.z=-steer*10;
    const label=String(kmh)+gear;
    if(label===previousDisplay)return;
    previousDisplay=label;
    const g=panel.context;
    g.fillStyle='#111d25';g.fillRect(0,0,256,68);
    g.fillStyle='#83def0';g.fillRect(9,9,Math.min(196,25+kmh*2),3);
    g.font='700 32px Arial';g.fillStyle='#ecfaff';g.fillText(String(kmh).padStart(2,'0'),85,47);
    g.font='700 11px Arial';g.fillText('km/h',134,45);
    g.fillStyle='#a6edcf';g.font='750 20px Arial';g.fillText(gear,217,46);
    g.font='700 8px Arial';g.fillStyle='#8eb9cc';g.fillText('AURUM S',11,62);
    panel.texture.needsUpdate=true;
  }
  updateDisplay(0,'D');

  function stylePart(part:T.Object3D,forWheel=false) {
    part.traverse(node=>{
      if(!(node instanceof T.Mesh))return;
      const original=node.material as T.MeshStandardMaterial;
      const key=original.name+(forWheel?'/wheel':'');
      let material=paintSlots.get(key);
      if(!material){
        material=physical(original);
        if(original.name===materialNames.paint){
          material.map=null;material.metalnessMap=null;material.roughnessMap=null;
          material.color.set(tune.color);material.metalness=tune.matte?.14:.40;material.roughness=tune.matte?.69:.37;
          material.clearcoat=tune.matte?.04:.72;material.clearcoatRoughness=.27;material.clearcoatNormalMap=flakes;
          material.clearcoatNormalScale.set(.13,.13);material.envMapIntensity=.60;
          material.side=T.DoubleSide;
        }
        if(original.name==='Glass_ext'||original.name==='Glass_ext-tinted'){
          material.color.set(original.name==='Glass_ext'?0x69828e:0x536c7b);
          material.opacity=original.name==='Glass_ext'?.19+tune.tint*.16:.29+tune.tint*.30;
          material.transparent=true;material.depthWrite=false;material.roughness=.16;
          material.metalness=.10;material.clearcoat=.76;material.envMapIntensity=.72;
        }
        if(original.name===materialNames.lens){
          material.color.set(0x78171d);material.opacity=.63;material.transparent=true;material.depthWrite=false;
          material.roughness=.14;material.clearcoat=.78;
        }
        if(forWheel&&original.name===materialNames.rim){
          material.color.set([0x434c55,0x282c31,0x89583c][tune.wheel]);
          material.metalness=.75;material.roughness=.28;material.clearcoat=.54;
        }
        if(original.name==='tire-low'){material.roughness=.88;material.metalness=.01;}
        if(original.name.startsWith('honeycomb')){material.alphaTest=.36;material.transparent=false;material.depthWrite=true;}
        paintSlots.set(key,material);
      }
      if(original.name===materialNames.stop){
        red.map=original.map;red.normalMap=original.normalMap;
        node.material=red;
      }else if(original.name===materialNames.front){
        white.map=original.map;white.normalMap=original.normalMap;
        node.material=white;
      }else node.material=material;
      node.castShadow=!lite&&!node.material.transparent;
      node.receiveShadow=false;
    });
  }

  for(const z of [frontAxle,-frontAxle])for(const side of [-1,1]){
    const steer=new T.Group(),spin=new T.Group(),x=side*track;
    steer.position.set(x,radius,z);steer.add(spin);root.add(steer);
    wheels.push({steer,spin,x,z});
    if(!lite){
      const caliper=new T.Mesh(caliperGeometry,caliperMaterial);
      caliper.position.set(side*.052,.102,-.133);caliper.scale.x=side;steer.add(caliper);
    }
  }

  function attach(asset:Part,lod:Detail) {
    const body=asset.body.clone(true),steering=asset.steering.clone(true);
    const assembly=new T.Group();assembly.position.y=bodyLift;assembly.add(body,steering);
    root.add(assembly);visuals[lod].push(assembly);
    stylePart(body);stylePart(steering);steeringNodes.push(steering);
    for(const {x,steer,spin} of wheels){
      const side=Math.sign(x);
      const unit=new T.Group();unit.scale.x=side;unit.add(asset.wheel.clone(true));
      stylePart(unit,true);spin.add(unit);visuals[lod].push(unit);
      if(lite)steer.rotation.y=0;
    }
    return body;
  }
  const shell=attach(assets[selected]!,selected);

  // Mount the extra optical and trim surfaces to the artist's bumper.
  shell.updateWorldMatrix(true,true);
  const bodywork:T.Mesh[]=[];
  shell.traverse(node=>{if(node instanceof T.Mesh&&node.material.name===materialNames.paint)bodywork.push(node);});
  const projector=new T.Raycaster();
  function back(x:number,y:number,depth=.008) {
    projector.set(new T.Vector3(x,y+bodyLift,-4),new T.Vector3(0,0,1));
    return (projector.intersectObjects(bodywork,false)[0]?.point.z??-2.36)-depth;
  }
  plateGeometry=new T.PlaneGeometry(.448,.113,8,3);
  plateGeometry.rotateY(Math.PI).translate(0,.729,0);
  const vertices=plateGeometry.attributes.position;
  for(let i=0;i<vertices.count;i++)vertices.setZ(i,back(vertices.getX(i),vertices.getY(i),.009));
  plateGeometry.computeVertexNormals();extras.add(new T.Mesh(plateGeometry,plateMaterial));

  for(const side of [-1,1]){
    for(const x of [.32,.66]){
      const sensor=new T.Mesh(sensorGeometry,darkTrim);
      sensor.position.set(side*x,.543,back(side*x,.543,.006));sensor.rotation.y=Math.PI;extras.add(sensor);
    }
    for(const x of [.515,.628]){
      const z=back(side*x,.333,.010);
      const bore=new T.Mesh(new T.CircleGeometry(.049,24),darkTrim);
      bore.position.set(side*x,.333,z+.002);bore.rotation.y=Math.PI;bore.scale.y=.66;extras.add(bore);
      const ring=new T.Mesh(socketGeometry,exhaustMetal);
      ring.position.set(side*x,.333,z);ring.rotation.y=Math.PI;
      ring.scale.y=.66;extras.add(ring);
    }
    for(const [x,y,material] of [[.46,.858,reverse],[.62,.867,indicators[side===1?0:1]],[.58,.905,brakeLight]] as const){
      const optic=new T.Mesh(lampGeometry,material);
      optic.position.set(side*x,y,back(side*x,y,.016));optic.rotation.y=Math.PI+side*.16;
      extras.add(optic);
    }
  }

  function show(lod:Detail){
    selected=lod;
    visuals.forEach((items,i)=>items.forEach(item=>item.visible=i===lod));
  }
  function setDetail(quality:Preset){
    desired=lite?0:detailFor(quality);
    const lod=desired;
    if(visuals[lod].length){show(lod);return;}
    if(assets[lod]){attach(assets[lod],lod);show(lod);return;}
    void loadDetail(lod).then(asset=>{
      if(disposed||lod!==desired)return;
      if(!visuals[lod].length)attach(asset,lod);
      show(lod);
    }).catch(error=>console.error('Could not load the licensed sedan LOD',error));
  }
  setDetail(preset);
  function dispose(){
    disposed=true;
    paintSlots.forEach(material=>material.dispose());
    [red,brakeLight,white,reverse,...indicators,plateMaterial,panelMaterial].forEach(material=>material.dispose());
    plateTexture.dispose();panel.texture.dispose();plateGeometry?.dispose();gaugeGeometry.dispose();
    extras.children.forEach(o=>{if(o instanceof T.Mesh&&o.geometry.type==='CircleGeometry'&&o.geometry!==sensorGeometry)o.geometry.dispose();});
  }
  return {root,wheels,radius,length,width,height,red,brakeLight,white,reverse,indicators,setDetail,updateDisplay,
    countVisualTriangles:()=>assets[selected]?.triangles??0,dispose};
}
