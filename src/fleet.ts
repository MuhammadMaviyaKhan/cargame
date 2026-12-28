import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {fleetChassis,playableCarModels,type Custom,type Preset} from './catalog';
import {applyMetallicFlakes} from './carPaint';
const wheelNames = ['Wheel_00', 'Wheel_01', 'Wheel_20', 'Wheel_21'];
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const requests = new Map<string, Promise<T.Group>>();

function load(name: string) {
  let request = requests.get(name);
  if (!request) {
    request = loader.loadAsync(import.meta.env.BASE_URL + 'models/fleet/' + name + '.glb')
      .then(gltf => gltf.scene)
      .catch(error => { requests.delete(name); throw error; });
    requests.set(name, request);
  }
  return request;
}

const modelFile = (key: string, preset: Preset, lite: boolean) =>
  key + (lite || preset === 'low' ? '-lite' : '-detail');
export const prepareFleet = (id: number, preset: Preset) => load(modelFile(playableCarModels[id], preset, false));

function plate(label: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e6e9de';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#1b3742';
  ctx.fillRect(0, 0, 31, 64);
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px monospace';
  ctx.fillStyle = '#fff';
  ctx.fillText('PS', 15, 37);
  ctx.fillStyle = '#18232a';
  ctx.font = 'bold 33px monospace';
  ctx.fillText(label, 144, 43, 206);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

const plateGeometry = new T.PlaneGeometry(.40, .105);
const indicatorGeometry = new T.PlaneGeometry(.069, .026);
const lightMaterial = (color: number, emissive: number, emissiveIntensity: number) =>
  new T.MeshStandardMaterial({color, emissive, emissiveIntensity, roughness: .3});

function paintNormalMap() {
  const size=64;
  const bytes=new Uint8Array(size*size*4);
  const heights=new Float32Array(size*size);
  let seed=8192;
  for(let i=0;i<heights.length;i++){
    seed=(seed*1664525+1013904223)>>>0;
    heights[i]=(seed>>>24)/255;
  }
  const at=(x:number,y:number)=>heights[((y+size)%size)*size+(x+size)%size];
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4;
    bytes[i]=128+(at(x-1,y)-at(x+1,y))*32;
    bytes[i+1]=128+(at(x,y-1)-at(x,y+1))*32;
    bytes[i+2]=255;
    bytes[i+3]=255;
  }
  const map=new T.DataTexture(bytes,size,size);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.set(3,3);
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}
const paintNormal=paintNormalMap();

function tintAtlas(material: T.MeshPhysicalMaterial, color: T.Color) {
  material.onBeforeCompile = shader => {
    shader.uniforms.vehiclePaint = {value: color};
    shader.fragmentShader = 'uniform vec3 vehiclePaint;\n' + shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
        vec4 atlas = texture2D(map, vMapUv);
        float shade = pow(max(max(atlas.r, atlas.g), atlas.b), .27);
        diffuseColor.rgb *= mix(atlas.rgb, vehiclePaint * mix(.43, 1., shade), atlas.a);
      #endif`);
  };
  material.customProgramCacheKey = () => 'parkshift-fleet-paint-atlas';
}

export function makeFleetCar(id: number, tune: Custom, lite: boolean, preset: Preset, variant?: string) {
  const key = variant ?? playableCarModels[id];
  const nightjar = key === 'nightjar';
  const {length,width,height,radius,tireWidth,axle,track,driverSide,bodyLift} = fleetChassis(id);
  const root = new T.Group();
  const bodyAnchor = new T.Group();
  bodyAnchor.name = 'VehicleBodyMount';
  bodyAnchor.position.y=bodyLift;
  const cabin = new T.Group();
  cabin.visible = false;
  root.add(bodyAnchor, cabin);

  const wheels: {steer:T.Group; spin:T.Group; caliper:T.Group; x:number; z:number}[] = [];
  for (const z of [axle, -axle]) {
    for (const x of [-track, track]) {
      const steer = new T.Group(), spin = new T.Group(), caliper = new T.Group();
      steer.position.set(x, radius, z);
      steer.add(spin, caliper);
      root.add(steer);
      wheels.push({steer, spin, caliper, x, z});
    }
  }
  const red = lightMaterial(0x8c1418, 0xea1412, .7);
  const white = lightMaterial(0xc2d1da, 0xe9edff, .23);
  const reverse = lightMaterial(0x53616d, 0xf9f2e5, .035);
  const brakeLight = nightjar ? lightMaterial(0x510e15, 0xff151b, .031) : undefined;
  const indicators = [0,1].map(() => lightMaterial(0x563722, 0xff8707, .035));
  const paint = new T.Color(tune.color);
  const plateMap = lite ? undefined : plate(tune.plate);
  const plateMaterial = plateMap ? new T.MeshStandardMaterial({map: plateMap, roughness: .64}) : undefined;
  let materialCopies = new Map<T.Material,T.Material>();
  let desired = '', loaded = '', count = 0, disposed = false;
  let cockpitWheel: T.Object3D | undefined;
  let exteriorShell: T.Object3D | undefined;
  let loadingCockpit = false;
  let cockpitView = false;

  function updateCockpitShell() {
    if (nightjar && exteriorShell) exteriorShell.visible = !cockpitView || cabin.children.length === 0;
  }

  function appearance(original: T.MeshStandardMaterial) {
    if (materialCopies.has(original)) return materialCopies.get(original)!;
    const name = original.name;
    let next: T.MeshStandardMaterial;
    if (name.startsWith('Paint')) {
      const topcoat = new T.MeshPhysicalMaterial({
        color: name === 'PaintAtlas' ? 0xffffff : paint,
        map: original.map,
        roughness: tune.matte ? .68 : nightjar ? .24 : .35,
        metalness: tune.matte ? .12 : .33,
        clearcoat: tune.matte ? .045 : nightjar ? .95 : .63,
        clearcoatRoughness: nightjar ? .15 : .26,
        envMapIntensity: nightjar ? 1.05 : .67
      });
      if (!lite && original.map) {
        topcoat.normalMap=paintNormal;
        topcoat.normalScale.set(.15,.15);
      }
      if (name === 'PaintAtlas') tintAtlas(topcoat, paint);
      if (!lite && !tune.matte) applyMetallicFlakes(topcoat, name==='PaintAtlas' && !!original.map);
      next = topcoat;
    } else if (name === 'Glass') {
      next = original.clone();
      next.color.set(lite ? 0x213038 : 0x526b79);
      next.roughness = .16;
      next.transparent = !lite;
      next.opacity = lite ? 1 : (nightjar ? .55 : .29) + tune.tint * .40;
      next.depthWrite = lite;
      next.side = T.DoubleSide;
    } else if (name.startsWith('Headlamp') || name.startsWith('Taillamp')) {
      next = name.startsWith('Headlamp') ? white : red;
      next.color.copy(original.color);
      next.map = original.map;
      next.emissiveMap = original.map;
      next.needsUpdate = true;
      return next;
    } else {
      next = original.clone();
      if (name === 'Rim' || name === 'WheelAtlas') {
        next.color.set([0xffffff,0x747a82,0xba9472][tune.wheel] ?? 0xffffff);
      }
    }
    next.name = name;
    materialCopies.set(original, next);
    return next;
  }

  function attach(source: T.Group, file: string) {
    const sourceBody = source.getObjectByName('Body');
    const sourceWheels = wheelNames.map(name => source.getObjectByName(name));
    if (!sourceBody || sourceWheels.some(item => !item)) throw new Error(key + ' is missing a body or wheel');
    materialCopies.forEach(item => item.dispose());
    materialCopies = new Map();
    bodyAnchor.clear();
    wheels.forEach(wheel => {wheel.spin.clear();wheel.caliper.clear();});
    let triangles = 0;
    const rearLenses = new T.Box3();
    function prepare(part: T.Object3D, collectLenses = false) {
      part.traverse(node => {
        if (!(node instanceof T.Mesh)) return;
        const original = node.material as T.MeshStandardMaterial;
        if (collectLenses && original.name.startsWith('Taillamp')) rearLenses.expandByObject(node, true);
        node.material = brakeLight && original.name === 'BrakeLens' ? brakeLight :
          original.name === 'ReverseLens' ? reverse :
          original.name === 'IndicatorLens' ? indicators[node.name.endsWith('Left') ? 0 : 1] :
          appearance(original);
        node.castShadow = (collectLenses || !lite) && !node.material.transparent;
        node.receiveShadow = !node.material.transparent;
        triangles += (node.geometry.index?.count ?? node.geometry.attributes.position.count) / 3;
      });
    }
    const body = new T.Group();
    body.scale.set(width,height,length);
    body.add(sourceBody.clone(true));
    exteriorShell = body.getObjectByName('BodyShell');
    updateCockpitShell();
    body.updateMatrixWorld(true);
    prepare(body, true);
    bodyAnchor.add(body);
    const sourceCaliper = source.getObjectByName('Caliper');
    for (const [i,wheel] of wheels.entries()) {
      const unit = new T.Group();
      unit.scale.set(tireWidth, radius, radius);
      unit.add(sourceWheels[i]!.clone(true));
      prepare(unit);
      wheel.spin.add(unit);
      if (sourceCaliper) {
        const mount = new T.Group();
        mount.scale.set(wheel.x < 0 ? -tireWidth : tireWidth, radius, radius);
        mount.add(sourceCaliper.clone(true));
        prepare(mount);
        wheel.caliper.add(mount);
      }
    }
    if (plateMaterial && !rearLenses.isEmpty()) {
      const center = rearLenses.getCenter(new T.Vector3());
      const tag = new T.Mesh(plateGeometry, plateMaterial);
      const shell = new T.Box3().setFromObject(body, true);
      tag.position.set(0, Math.max(.34, center.y - .14), shell.min.z - .009);
      tag.rotation.y = Math.PI;
      bodyAnchor.add(tag);
      for (const [i,side] of (nightjar ? [] : [-1,1]).entries()) {
        for (const [offset,optic] of [[.045, reverse],[-.075, indicators[i]]] as const) {
          const lens = new T.Mesh(indicatorGeometry, optic);
          const x = Math.max(Math.abs(rearLenses.min.x),rearLenses.max.x) * .77 + offset;
          lens.position.set(side*x, center.y, rearLenses.min.z - .011);
          lens.rotation.y = Math.PI;
          bodyAnchor.add(lens);
        }
      }
    }
    loaded = file;
    count = triangles;
  }

  function setDetail(quality: Preset) {
    const file = modelFile(key, quality, lite);
    if (desired === file) return;
    desired = file;
    if (loaded === file) return;
    void load(file).then(source => {
      if (!disposed && desired === file) attach(source, file);
    }).catch(error => console.error('Could not load the licensed vehicle ' + key, error));
  }
  function setCockpit(active: boolean) {
    if (cockpitView !== active) {
      cockpitView = active;
      updateCockpitShell();
    }
    cabin.visible = active || nightjar && !loaded.endsWith('-lite');
    if (!cabin.visible || loadingCockpit || lite) return;
    loadingCockpit = true;
    void load('cockpit').then(source => {
      if (disposed) return;
      const fitted = source.clone(true);
      fitted.scale.set(driverSide*width / 2.02, height / 1.45, length / 5.03);
      fitted.position.set(0, .012, -.025);
      cockpitWheel = fitted.getObjectByName('Cockpit_Steer');
      cabin.add(fitted);
      updateCockpitShell();
    }).catch(error => { loadingCockpit = false; console.error('Could not load the licensed cockpit', error); });
  }
  setDetail(preset);
  return {
    root, wheels, radius, length, width, height, driverSide, red, white, reverse, indicators,
    brakeLight, setDetail, setCockpit,
    setPaint(color: string) {
      paint.set(color);
      materialCopies.forEach(material => {
        if (material instanceof T.MeshPhysicalMaterial && material.name === 'Paint') material.color.copy(paint);
      });
    },
    updateBody: nightjar ? (dt: number, speed: number, steer: number, pedal: number, braking: number) => {
      bodyAnchor.rotation.z = T.MathUtils.damp(bodyAnchor.rotation.z,
        -steer * Math.min(Math.abs(speed)/11,1) * .095, 8, dt);
      bodyAnchor.rotation.x = T.MathUtils.damp(bodyAnchor.rotation.x,
        (braking*.018 - pedal*.014) * Math.min(Math.abs(speed)/3,1), 9, dt);
      cabin.rotation.copy(bodyAnchor.rotation);
    } : undefined,
    updateDisplay: (_kmh: number, _gear: string, steer = 0) => {
      if (cockpitWheel) cockpitWheel.rotation.z = -steer * 10;
    },
    countVisualTriangles: () => count,
    assetModel: () => loaded || null,
    dispose() {
      disposed = true;
      materialCopies.forEach(item => item.dispose());
      [red,white,reverse,brakeLight,...indicators].forEach(item => item?.dispose());
      plateMap?.dispose();
      plateMaterial?.dispose();
    },
    missing:false,
    loadError:undefined
  };
}
