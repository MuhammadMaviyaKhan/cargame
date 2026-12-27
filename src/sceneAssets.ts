import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import type {Preset} from './catalog';

export type SceneModel={parts:{geometry:T.BufferGeometry;material:T.Material}[];size:T.Vector3;triangles:number};
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const sharedNames=['barrier','lamp','bench','flowers'] as const;
type Shared=typeof sharedNames[number]|'broadleaf';
const shared:Partial<Record<Shared,SceneModel>>={};
const loads=new Map<string,Promise<T.Group>>();
let district:Promise<Record<'entry'|'window'|'cornice',SceneModel>>|undefined;

function load(name:string) {
  let requested=loads.get(name);
  if(!requested){
    requested=loader.loadAsync(import.meta.env.BASE_URL+'models/blender/'+name+'.glb').then(gltf=>gltf.scene);
    loads.set(name,requested);
    void requested.catch(()=>loads.delete(name));
  }
  return requested;
}

function floatAttribute(geometry:T.BufferGeometry,key:string) {
  const attribute=geometry.getAttribute(key);
  if(!attribute||attribute.array instanceof Float32Array)return;
  const data=new Float32Array(attribute.count*3);
  for(let i=0;i<attribute.count;i++){
    data[i*3]=attribute.getX(i);data[i*3+1]=attribute.getY(i);data[i*3+2]=attribute.getZ(i);
  }
  geometry.setAttribute(key,new T.BufferAttribute(data,3));
}

function normalize(root:T.Object3D):SceneModel {
  root.updateWorldMatrix(true,true);
  const bounds=new T.Box3().setFromObject(root);
  const size=bounds.getSize(new T.Vector3());
  const center=bounds.getCenter(new T.Vector3());
  const shape=new T.Matrix4().makeScale(1/Math.max(size.x,.001),1/Math.max(size.y,.001),1/Math.max(size.z,.001))
    .multiply(new T.Matrix4().makeTranslation(-center.x,-bounds.min.y,-center.z));
  const parts:SceneModel['parts']=[];
  let triangles=0;
  root.traverse(object=>{
    if(!(object instanceof T.Mesh)||Array.isArray(object.material))return;
    const transform=new T.Matrix4().multiplyMatrices(shape,object.matrixWorld);
    const geometry=object.geometry.clone();
    floatAttribute(geometry,'position');
    floatAttribute(geometry,'normal');
    geometry.applyMatrix4(transform);
    triangles+=(geometry.index?.count??geometry.attributes.position.count)/3;
    parts.push({geometry,material:object.material});
  });
  if(!parts.length)throw new Error('Blender environment model has no renderable geometry: '+root.name);
  return {parts,size,triangles};
}

async function common(name:Shared) {
  shared[name]??=normalize(await load(name));
}

export async function prepareSceneModels(preset:Preset) {
  const wanted:Shared[]=[...sharedNames];
  if(preset!=='low')wanted.push('broadleaf');
  await Promise.all(wanted.map(common));
}
export const sceneModel=(name:Shared)=>shared[name];

export function loadDistrict() {
  district??=load('apartments').then(scene=>{
    const template=(name:string)=>{
      const part=scene.getObjectByName(name);
      if(!part)throw new Error('Missing Blender façade template '+name);
      return normalize(part);
    };
    return {entry:template('ApartmentEntry'),window:template('ApartmentWindow'),cornice:template('ApartmentCornice')};
  }).catch(error=>{district=undefined;throw error;});
  return district;
}

export function assetCounts() {
  return Object.fromEntries(Object.entries(shared).map(([name,model])=>[name,model.triangles]));
}
