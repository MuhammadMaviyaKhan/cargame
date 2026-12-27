import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import type {Custom,Gear,Preset} from './catalog';

const PLAYER_MODEL=import.meta.env.BASE_URL+'models/player-car.glb';
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
let asset:T.Group|null=null;
let loadError:Error|undefined;
let loaded=false;

type WheelMesh={mesh:T.Mesh;x:number;z:number;side:number};

function triangleCount(root:T.Object3D){
  let count=0;
  root.traverse(part=>{if(part instanceof T.Mesh)count+=(part.geometry.index?.count??part.geometry.attributes.position.count)/3;});
  return count;
}

export function preparePlayerCar(preset:Preset){
  if(loaded)return Promise.resolve(loadError);
  loaded=true;
  return loader.loadAsync(PLAYER_MODEL).then(({scene})=>{
    asset=scene.clone(true);
    // Normalise to metres with +Z forward, sized to the player chassis below.
    const box=new T.Box3().setFromObject(asset);
    const size=new T.Vector3();box.getSize(size);
    const targetLength=4.88,targetWidth=1.91,targetHeight=1.45;
    const scale=Math.min(targetLength/Math.max(size.z,.01),targetWidth/Math.max(size.x,.01),targetHeight/Math.max(size.y,.01));
    asset.scale.setScalar(scale);
    asset.updateMatrixWorld(true);
  }).catch(error=>{
    loadError=error;
    console.error('[ParkShift] player-car.glb could not be loaded:',PLAYER_MODEL,error);
  });
}

function findWheels(root:T.Object3D):WheelMesh[]{
  const wheels:WheelMesh[]=[];
  root.traverse(node=>{
    if(!(node instanceof T.Mesh))return;
    const name=(node.name??'').toLowerCase();
    if(!(/wheel|tire|tyre|rim/.test(name)))return;
    const pos=new T.Vector3();node.getWorldPosition(pos);
    wheels.push({mesh:node,x:pos.x,z:pos.z,side:pos.x<0?-1:1});
  });
  wheels.sort((a,b)=>Math.abs(b.z)-Math.abs(a.z)||Math.abs(b.x)-Math.abs(a.x));
  return wheels.slice(0,4);
}

export function makePlayerCar(tune:Custom,preset:Preset,lite=false){
  const radius=.345,length=4.88,width=1.91,height=1.45;
  const axle=length*.309;
  const track=width*.5-.235*.45;
  const root=new T.Group();
  const wheels:{steer:T.Group;spin:T.Group;x:number;z:number}[]=[];
  const red=new T.MeshStandardMaterial({color:0xb51419,emissive:0xb80b0f,roughness:.29,metalness:.09,emissiveIntensity:.9});
  const brakeLight=new T.MeshStandardMaterial({color:0xe02025,emissive:0xf12822,roughness:.27,metalness:.11,emissiveIntensity:.06});
  const white=new T.MeshStandardMaterial({color:0xc8d9eb,emissive:0xd0e8ff,roughness:.24,metalness:.14,emissiveIntensity:.36});
  const reverse=new T.MeshStandardMaterial({color:0x536372,emissive:0xf5f3e7,roughness:.27,emissiveIntensity:.02,side:T.DoubleSide});
  const indicators=[0,1].map(()=>new T.MeshStandardMaterial({color:0x4c291e,emissive:0xff8507,roughness:.31,emissiveIntensity:.03,side:T.DoubleSide}));
  const paintMaterials:T.Material[]=[];

  for(const z of [axle,-axle])for(const side of [-1,1]){
    const x=side*track;
    const steer=new T.Group();steer.position.set(x,radius,z);
    const spin=new T.Group();steer.add(spin);root.add(steer);
    wheels.push({steer,spin,x,z});
  }

  if(asset){
    const clone=asset.clone(true);
    clone.updateWorldMatrix(true,true);
    const authored=findWheels(clone);
    // Remove authored wheels from the scene clone so they are only drawn once, on the spin groups.
    for(const w of authored){const p=w.mesh.parent;if(p)p.remove(w.mesh);}
    root.add(clone);
    const bodyMeshes:T.Mesh[]=[];
    clone.traverse(node=>{
      if(!(node instanceof T.Mesh))return;
      bodyMeshes.push(node);
    });
    bodyMeshes.forEach(mesh=>{
      const material=mesh.material;
      if(material instanceof T.MeshStandardMaterial||material instanceof T.MeshPhysicalMaterial){
        const copy=material.clone();
        if((material.name||'').toLowerCase().includes('paint')||paintMaterials.length===0){
          copy.color.set(tune.color);
          if(copy instanceof T.MeshPhysicalMaterial){copy.metalness=tune.matte?.14:.40;copy.roughness=tune.matte?.69:.37;copy.clearcoat=tune.matte?.04:.72;}
        }
        mesh.material=copy;paintMaterials.push(copy);
      }
      mesh.castShadow=true;
    });
    // Attach the nearest authored wheel to each steer/spin group so wheels steer and spin.
    for(const wheel of wheels){
      let best:WheelMesh|null=null,bestDist=1/0;
      for(const w of authored){
        const d=Math.abs(w.x-wheel.x)+Math.abs(w.z-wheel.z);
        if(d<bestDist){bestDist=d;best=w;}
      }
      if(best&&best.mesh){const visual=best.mesh.clone(true);visual.scale.x=Math.sign(wheel.x)*Math.abs(visual.scale.x);wheel.spin.add(visual);authored.splice(authored.indexOf(best),1);}
    }
  }

  function setPaint(color:string){
    tune.color=color;
    paintMaterials.forEach(m=>{
      if(m instanceof T.MeshStandardMaterial||m instanceof T.MeshPhysicalMaterial)m.color.set(color);
    });
  }

  function updateDisplay(_kmh:number,_gear:Gear,steer=0){
    for(const wheel of wheels)wheel.steer.rotation.y=0;
  }

  return {
    root,wheels,radius,length,width,height,red,brakeLight,white,reverse,indicators,
    setPaint,setDetail:()=>{},updateDisplay,
    countVisualTriangles:()=>triangleCount(root),
    dispose(){
      paintMaterials.forEach(m=>m.dispose());
      [red,brakeLight,white,reverse,...indicators].forEach(m=>m.dispose());
    },
    assetModel:()=>asset?'player-car':null,
    missing:!!loadError,
    loadError
  };
}

export function playerCarMissing(){return !!loadError;}
export function playerCarLoadError(){return loadError;}
