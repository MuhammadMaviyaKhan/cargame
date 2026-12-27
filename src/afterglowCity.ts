import * as T from 'three';
import {cityCrossStreets,cityGrades,cityHeight,cityRoad} from './cityRoute';
import {sceneModel,type CityModelName,type CityModels,type SceneModel} from './sceneAssets';
import type {Preset} from './catalog';
import type {Obstacle,citySurfaces} from './environment';

type SurfaceSet=typeof citySurfaces;
type Batch={geometry:T.BufferGeometry;material:T.Material;matrices:T.Matrix4[]};
type Batches=Map<T.BufferGeometry,Map<T.Material,Batch>>;
type Chunk={z:number;root:T.Group;detail:T.Group;lite:T.Group;props:T.Group;
  detailBatch:Batches;liteBatch:Batches;propBatch:Batches};
const unitBox=new T.BoxGeometry(1,1,1);
const cylinder=new T.CylinderGeometry(1,1,1,8);
const barrierShape=new T.Shape([
  new T.Vector2(-.32,0),new T.Vector2(.32,0),new T.Vector2(.25,.23),new T.Vector2(.11,.52),
  new T.Vector2(.09,.78),new T.Vector2(-.09,.78),new T.Vector2(-.11,.52),new T.Vector2(-.25,.23),
]);
const highwayBarrier=new T.ExtrudeGeometry(barrierShape,{depth:1,bevelEnabled:false});
highwayBarrier.translate(0,0,-.5);
const card=new T.PlaneGeometry(1,1);
const up=new T.Vector3(0,1,0);
const {start,end,halfWidth,bridgeStart,bridgeEnd}=cityRoad;

export function makeAfterglowCity(initialPreset:Preset,models:CityModels,surfaces:SurfaceSet) {
  const root=new T.Group();
  root.name='Afterglow connected city';
  const obstacles:Obstacle[]=[];
  const chunks=new Map<number,Chunk>();
  const ownedGeometries:T.BufferGeometry[]=[];
  const ownedMaterials:T.Material[]=[];
  const ownedTextures:T.Texture[]=[];
  let preset=initialPreset;
  let modules=0;
  const transform=new T.Object3D();
  const edge=new T.MeshBasicMaterial();
  const floor=new T.MeshBasicMaterial();
  ownedMaterials.push(edge,floor);
  const target=new T.Group();
  const material=(color:number,roughness=.84,metalness=0)=>{
    const result=new T.MeshStandardMaterial({color,roughness,metalness});
    ownedMaterials.push(result);return result;
  };
  const paint=material(0xebe1c1), amber=material(0xedb13e);
  const concrete=material(0xaaa293), charcoal=material(0x383b38,.58,.22);
  const steel=material(0x4e5d5b,.62,.39);
  const quay=material(0x727f7b);
  const plaza=material(0x85827b);
  const copper=material(0xb86139,.58,.23);
  const water=material(0x2b6574,.23,.46);
  water.envMapIntensity=1.25;
  const waveTime={value:0};
  water.onBeforeCompile=shader=>{
    shader.uniforms.waveTime=waveTime;
    shader.vertexShader='varying vec2 waterXZ;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nwaterXZ=(modelMatrix*vec4(position,1.0)).xz;');
    shader.fragmentShader='varying vec2 waterXZ; uniform float waveTime;\n'+shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      vec2 wave=vec2(sin(waterXZ.x*1.8+waterXZ.y*1.32+waveTime),cos(waterXZ.y*3.2-waterXZ.x*.57+waveTime*1.2));
      normal=normalize(normal+vec3(wave*.047,0.));`);
  };

  // Transfer only project surface maps to the authored Blender materials.
  const brickwork=surfaces.brick.clone();
  const architectureConcrete=surfaces.concrete.clone();
  brickwork.color.set(0xc39b80);
  architectureConcrete.color.set(0xbab1a2);
  ownedMaterials.push(brickwork,architectureConcrete);

  function chunk(z:number) {
    const index=Math.floor((z-start)/54);
    let result=chunks.get(index);
    if(!result){
      const group=new T.Group(), detail=new T.Group(), lite=new T.Group(), props=new T.Group();
      group.add(detail,lite,props);root.add(group);
      result={z:start+(index+.5)*54,root:group,detail,lite,props,
        detailBatch:new Map(),liteBatch:new Map(),propBatch:new Map()};
      chunks.set(index,result);
    }
    return result;
  }
  function record(batch:Batches,geometry:T.BufferGeometry,mat:T.Material) {
    let materials=batch.get(geometry);
    if(!materials){materials=new Map();batch.set(geometry,materials);}
    let item=materials.get(mat);
    if(!item){item={geometry,material:mat,matrices:[]};materials.set(mat,item);}
    item.matrices.push(transform.matrix.clone());
  }
  function place(x:number,y:number,z:number,w:number,h:number,d:number,yaw=0,pitch=0) {
    transform.position.set(x,y,z);
    transform.rotation.set(pitch,yaw,0,'YXZ');
    transform.scale.set(w,h,d);
    transform.updateMatrix();
  }
  function block(mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,yaw=0,pitch=0,solid=false) {
    place(x,y,z,w,h,d,yaw,pitch);
    record(chunk(z).propBatch,unitBox,mat);
    if(solid)obstacles.push({x,y,z,w,h,l:d,yaw,pitch});
  }
  function beam(mat:T.Material,a:T.Vector3,b:T.Vector3,radius:number) {
    const direction=b.clone().sub(a);
    transform.position.copy(a).addScaledVector(direction,.5);
    transform.scale.set(radius,direction.length(),radius);
    transform.quaternion.setFromUnitVectors(up,direction.normalize());
    transform.updateMatrix();
    record(chunk(transform.position.z).propBatch,cylinder,mat);
  }
  function instance(model:SceneModel,batch:Batches,architectural=false) {
    for(const {geometry,material:mat} of model.parts){
      const finish=architectural&&mat.name==='Brickwork'?brickwork:
        architectural&&mat.name==='Concrete'?architectureConcrete:mat;
      record(batch,geometry,finish);
    }
  }
  function building(name:CityModelName,x:number,z:number,w:number,h:number,d:number,yaw=0,solidHeight=0,y=0) {
    const area=chunk(z);
    place(x,y,z,w,h,d,yaw);
    instance(models[name].detail,area.detailBatch,true);
    instance(models[name].lite,area.liteBatch,true);
    if(solidHeight)obstacles.push({x,y:y+solidHeight/2,z,w,h:solidHeight,l:d,yaw});
    modules++;
  }
  function prop(name:'lamp'|'barrier'|'bench',x:number,y:number,z:number,w:number,h:number,d:number,yaw=0) {
    const model=sceneModel(name);
    if(!model)return;
    place(x,y,z,w,h,d,yaw);
    instance(model,chunk(z).propBatch);
  }
  function terrain(mat:T.Material,x:number,width:number,a:number,b:number,y0=0,y1=y0,solid=true) {
    const slope=Math.atan2(y1-y0,b-a);
    const length=(b-a)/Math.cos(slope);
    const geo=new T.PlaneGeometry(width,length);
    const uv=geo.getAttribute('uv');
    for(let i=0;i<uv.count;i++)uv.setXY(i,(uv.getX(i)*width+x)/3,(uv.getY(i)*length+a)/3);
    ownedGeometries.push(geo);
    const z=(a+b)/2,y=(y1+y0)/2;
    const mesh=new T.Mesh(geo,mat);
    mesh.rotation.x=-Math.PI/2-slope;
    mesh.position.set(x,y,z);
    mesh.receiveShadow=true;
    root.add(mesh);
    if(solid)obstacles.push({x,y:y-.22*Math.cos(slope),z:z+.22*Math.sin(slope),
      w:width,h:.44,l:length+.025,pitch:-slope,road:true});
  }
  function mark(mat:T.Material,x:number,z:number,w:number,d:number) {
    const slope=-Math.atan2(cityHeight(z+.1)-cityHeight(z-.1),.2);
    block(mat,x,cityHeight(z)+.018,z,w,.012,d,0,slope);
  }
  function stripes(a:number,b:number) {
    for(const x of [-8.72,8.72,-.13,.13])mark(Math.abs(x)<1?amber:paint,x,(a+b)/2,.10,b-a);
  }
  function sidewalk(side:number,a:number,b:number) {
    const z=(a+b)/2;
    block(surfaces.concrete,side*11.15,.052,z,3.9,.104,b-a,0,0,true);
    block(concrete,side*9.27,.066,z,.24,.132,b-a,0,0,true);
    block(charcoal,side*9.96,.106,z,.036,.004,b-a);
    for(let p=a+2;p<b-1;p+=2)block(charcoal,side*11.20,.107,p,3.46,.004,.015);
  }
  function tree(x:number,z:number,h:number,index:number) {
    block(concrete,x,.15,z,1.62,.30,1.62);
    block(charcoal,x,.305,z,1.36,.016,1.36);
    for(let side=0;side<2;side++){
      place(x,.31+h*.5,z,h*.88,h,1,side*Math.PI/2+.28);
      const leaves=surfaces.trees[index%3];
      if(leaves)record(chunk(z).propBatch,card,leaves);
    }
  }
  function sign(title:string,sub:string,x:number,y:number,z:number,width:number,yaw=0,tint='#244748',height=width*.28) {
    const canvas=document.createElement('canvas');
    canvas.width=512;canvas.height=144;
    const g=canvas.getContext('2d')!;
    g.fillStyle='#182626';g.fillRect(0,0,512,144);
    g.fillStyle=tint;g.fillRect(7,7,498,130);
    g.fillStyle='#bde3c9';g.fillRect(8,8,6,126);
    g.textAlign='center';
    g.fillStyle='#f0ebd4';g.font='bold 46px sans-serif';g.fillText(title,260,64,465);
    g.fillStyle='#bdd3c7';g.font='bold 22px sans-serif';g.fillText(sub,260,109,457);
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    ownedTextures.push(map);
    const face=new T.MeshStandardMaterial({map,emissive:0xd0efdd,emissiveMap:map,emissiveIntensity:.55,roughness:.78,side:T.DoubleSide});
    ownedMaterials.push(face);
    const panel=new T.Mesh(card,face);
    panel.scale.set(width,height,1);
    panel.position.set(x,y,z);panel.rotation.y=yaw;
    chunk(z).props.add(panel);
  }
  function roadsideSign(title:string,sub:string,x:number,z:number,width=7.9,tint?:string) {
    block(steel,x,1.83,z+.16,.18,3.66,.21);
    sign(title,sub,x,3.95,z,width,Math.PI,tint);
  }
  function billboard(title:string,sub:string,x:number,z:number,tint:string) {
    block(steel,x-2.65,2.95,z+.22,.28,5.9,.28);
    block(steel,x+2.65,2.95,z+.22,.28,5.9,.28);
    block(charcoal,x,6.1,z+.08,10.78,3.06,.21);
    sign(title,sub,x,6.1,z-.08,10.6,Math.PI,tint);
  }
  function lightPole(x:number,y:number,z:number,side:number) {
    prop('lamp',x,y,z,.76,4.9,1.34,side*Math.PI/2);
  }

  for(let i=1;i<cityGrades.length;i++){
    const [a,y0]=cityGrades[i-1], [b,y1]=cityGrades[i];
    // Split lengthy flat sections for frustum culling and stable repeating surface scale.
    for(let z=a;z<b;z+=46){
      const cut=Math.min(z+46,b);
      const from=T.MathUtils.lerp(y0,y1,(z-a)/(b-a)), to=T.MathUtils.lerp(y0,y1,(cut-a)/(b-a));
      terrain(surfaces.asphalt,0,halfWidth*2,z,cut,from,to);
      stripes(z,cut);
    }
  }
  for(let z=start+4;z<end-2;z+=8.4){
    for(const x of [-4.5,4.5])mark(paint,x,z,.115,3.4);
  }
  for(const side of [-1,1]){
    for(const [a,b] of [[start,114],[114,229],[229,356],[356,bridgeStart],[bridgeEnd,504],[504,end]]){
      if(side>0&&a===229)continue;
      terrain(a>=356?surfaces.grass:plaza,side*34.6,50.8,a,b,a>=356?-.085:0);
    }
    const downtownBlocks=side<0?[[88,96],[107,143]]:[[88,143]];
    for(const [a,b] of [[start,23],[31,80],...downtownBlocks,[151,200],[208,252],[260,315],[323,356]])sidewalk(side,a,b);
    for(const z of cityCrossStreets){
      if(side>0&&z>=229&&z<356)continue;
      block(surfaces.asphalt,side*21.95,.004,z,25.5,.008,8.2);
      for(let stripe=0;stripe<5;stripe++)mark(paint,side*(7.41-stripe*.58),z,.26,2.5);
    }
    for(let z=-20;z<356;z+=18){
      if(cityCrossStreets.some(cross=>Math.abs(z-cross)<5.5))continue;
      lightPole(side*9.91,.12,z,side);
      if(z<114&&z%3!==0)tree(side*11.6,z+.43,4.55+(Math.abs(z)%11)*.19,Math.abs(z));
    }
    for(const z of [-18,11,46,68,104])prop('bench',side*11.37,.11,z,.66,.94,1.9,side*Math.PI/2);
  }

  // Downtown shopfronts, two setback blocks of glass towers and an open parking structure.
  building('Spire',23,42,22,43,19,Math.PI/2,38);
  building('Tower',-37,21,16,29,16,0,27);
  building('Tower',-33,64,23,34,22,Math.PI/2,31);
  building('Tower',40,93,20,31,20,0,29);
  building('Tower',37,-10,22,32,20,.09,29);
  for(const [side,z] of [[-1,-9],[1,8],[-1,50],[1,95]]){
    building('Shops',side*20,z,21,7.4,10.6,side*Math.PI/2,7);
    for(const [i,title] of ['ORBITAL','MESA BOOKS','MERCER'].entries()){
      sign(title,['COFFEE','BOOKSHOP','MARKET'][i],side*14.02,3.28,z-side*(i-1)*7.0,4.9,-side*Math.PI/2,
        ['#405a4e','#805241','#394f5e'][i]);
    }
  }
  building('Garage',-21,103,22,10.1,14.6,-Math.PI/2,0,-.21);
  obstacles.push({x:-21,y:-.032,z:103,w:14.1,h:.16,l:21.8,road:true});
  for(const x of [-28.1,-13.9])for(const z of [93,98,103,108,113]){
    obstacles.push({x,y:1.6,z,w:.54,h:3.2,l:.65});
  }
  obstacles.push({x:-26.2,y:1.4,z:112.1,w:3.9,h:2.8,l:3.9});
  sign('CIVIC GARAGE','PARKING  •  GROUND LEVEL',-13.57,3.67,103,8.2,Math.PI/2,'#244748',.98);
  sign('MERIDIAN SPIRE','CIVIC DISTRICT',12.62,5.8,42,8,-Math.PI/2);
  billboard('MERCER MARKET','OPEN UNTIL MIDNIGHT',-16.4,81,'#6c493d');

  // Industrial loading courts, corrugated shutters and a visible foundry chimney.
  for(const [side,z,w,h] of [[-1,127,22,7.4],[1,132,24,8],[1,175,29,9.7],[-1,181,28,8.1],[-1,214,22,7.5],[1,218,20,6.8]]){
    building('Warehouse',side*23,z,w,h,16,side*Math.PI/2,h-1);
  }
  for(const offset of [-3,2.8]){
    const x=39+offset,z=173;
    beam(copper,new T.Vector3(x,0,z),new T.Vector3(x,18.6+offset*.4,z),1.07);
    beam(concrete,new T.Vector3(x,16.5+offset*.4,z),new T.Vector3(x,17.65+offset*.4,z),1.12);
    beam(charcoal,new T.Vector3(x,18.3+offset*.4,z),new T.Vector3(x,18.85+offset*.4,z),1.12);
  }
  sign('FOUNDRY WORKS','LOADING COURT  03',14.78,5.86,173,10,-Math.PI/2,'#755444');
  for(const z of [124,155,187,218]){
    beam(steel,new T.Vector3(-12.7,0,z),new T.Vector3(-12.7,8.3,z),.14);
    block(steel,-12.7,8.05,z,2.19,.15,.15);
  }
  for(const [a,b] of [[124,155],[155,187],[187,218]])for(const x of [-13.65,-11.75]){
    const mid=(a+b)/2;
    beam(charcoal,new T.Vector3(x,8.12,a),new T.Vector3(x,7.30,mid),.027);
    beam(charcoal,new T.Vector3(x,7.30,mid),new T.Vector3(x,8.12,b),.027);
  }
  for(const z of [131,183,219]){
    for(const x of [-10.89,10.89])block(amber,x,.38,z,.21,.76,.21,0,0,true);
  }

  // Harbor quay and working-scale gantry cranes over the tidal basin.
  terrain(water,70,110,229,bridgeStart,-1.51,-1.51,false);
  terrain(quay,12.04,5.68,229,356);
  block(concrete,15.05,-.52,292.5,.48,1.95,127);
  for(const [z,scale] of [[275,1],[321,.79]]){
    building('Crane',18.2,z,27*scale,25*scale,9.8*scale,0,0,-.1);
    for(const x of [9.2,18.3])for(const dz of [-4,4]){
      if(x>9.4)obstacles.push({x,y:.84,z:z+dz,w:1.4,h:1.68,l:1.55});
    }
  }
  for(const side of [-1,1]){
    for(let row=0;row<2;row++)for(let i=0;i<6;i++){
      const x=side*(side<0?17+row*3.15:17.1+row*2.6),z=side<0?249+i*9.6:287+i*7.2;
      building('Container',x,z,2.46,2.53,6.10,i%4===0?Math.PI/2:0,side<0?2.5:0,side<0?0:-.84);
      if((i+row)%3===0)building('Container',x,z,2.46,2.53,6.10,0,0,side<0?2.53:1.69);
    }
  }
  building('Warehouse',-35,320,27,8.3,15.8,-Math.PI/2,7);
  sign('TIDE GATE','BERTHS  01–04',12.3,3.95,278,7.9,Math.PI,'#315d70');
  billboard('TIDELINE','CARGO TERMINAL',-18.8,246,'#315468');
  for(let z=234;z<355;z+=4){
    block(steel,14.62,.61,z,.15,1.2,.15);
    block(steel,14.62,1.08,z,.12,.08,4.03);
    block(steel,14.62,.55,z,.10,.08,4.03);
  }
  obstacles.push({x:14.64,y:.48,z:292.5,w:.20,h:.96,l:127});

  // Highway approaches, bridge bearings and deck edge protection.
  terrain(water,0,238,bridgeStart,bridgeEnd,-1.49,-1.49,false);
  for(let i=1;i<cityGrades.length;i++){
    const [a,y0]=cityGrades[i-1], [b,y1]=cityGrades[i];
    if(a<356||a>=504)continue;
    const slope=-Math.atan2(y1-y0,b-a),length=(b-a)/Math.cos(slope),z=(a+b)/2;
    block(concrete,0,(y0+y1)/2-.51,z,19.2,.91,length,0,slope);
    for(const side of [-1,1]){
      const x=side*9.15;
      place(x,cityHeight(z),z,1,1,length,0,slope);
      record(chunk(z).propBatch,highwayBarrier,concrete);
      obstacles.push({x,y:cityHeight(z)+.34,z,w:.48,h:.71,l:length,pitch:slope});
      if(a>=394&&b<=475){
        beam(steel,new T.Vector3(x,y0+1.03,a),new T.Vector3(x,y1+1.03,b),.055);
        for(let post=a;post<b;post+=3)block(steel,x,cityHeight(post)+.89,post,.12,.73,.12);
      }
    }
  }
  for(const z of [405,453]){
    const {size}=models.BridgeTower.detail;
    building('BridgeTower',0,z,size.x,size.y,size.z,0,0,cityHeight(z)-3.4);
    for(const x of [-9.78,9.78])block(concrete,x,.52,z,2.52,4.8,3.02);
    for(const side of [-1,1]){
      for(const offset of [-23,-16,-9,9,16,23]){
        const tip=z+offset;
        beam(steel,new T.Vector3(side*9.02,cityHeight(z)+16.0,z),
          new T.Vector3(side*9.32,cityHeight(tip)+1.15,tip),.063);
      }
    }
    lightPole(-8.81,cityHeight(z),z,-1);lightPole(8.81,cityHeight(z),z,1);
  }
  building('Station',25,534,24,4.9,17,0,0,-.08);
  obstacles.push({x:25,y:-.04,z:534,w:23.9,h:.16,l:16.9,road:true});
  sign('NORTHLINE','FUEL & SERVICE',25,4.76,527.25,5.8,Math.PI);
  for(const x of [16.2,25,33.8])obstacles.push({x,y:.94,z:534,w:1.10,h:1.88,l:2.85});
  building('Shops',28,551,15,5.8,8,Math.PI,4.9);
  terrain(surfaces.asphalt,23.2,27.8,508,557,-.035,-.035,false);
  roadsideSign('NORTHLINE FUEL','SERVICE AREA  •  NEXT RIGHT',13.3,506,8.2);
  roadsideSign('DOWNTOWN','MERIDIAN AVENUE',-12.42,-21);
  roadsideSign('INDUSTRIAL','FOUNDRY WORKS AHEAD',12.47,112,8.6,'#70513e');
  roadsideSign('HARBOR','TIDE GATE  •  TERMINAL 04',-12.4,227,8.4,'#285369');
  roadsideSign('HIGHWAY','SKYLINE BRIDGE',12.9,355,8.9,'#315567');
  roadsideSign('CITY RETURN','TURN AROUND  •  DOWNTOWN',-12.3,550,8.6);
  for(const z of [start+.6,end-.6]){
    for(const x of [-8,-6,-4,-2,0,2,4,6,8])prop('barrier',x,0,z,2,.69,.60);
    obstacles.push({x:0,y:.37,z,w:18.4,h:.74,l:.61});
  }
  for(const [x,z,scale] of [[-45,91,1],[45,112,1.23],[-56,8,1.28],[-49,254,.86],[-48,305,1.14],[52,519,.78],[-46,525,.91]]){
    building('Tower',x,z,19*scale,25*scale,14.9*scale,scale*.155,0);
  }
  terrain(surfaces.grass,0,178,end,end+105,-.13,-.13,false);
  for(const side of [-1,1]){
    for(let i=0;i<6;i++){
      const z=538+i*5.8;
      tree(side*(38+(i%3)*4),z,4.3+i%4,i);
    }
  }

  function mount(group:T.Group,batches:Batches,model=false) {
    for(const materials of batches.values())for(const {geometry,material:mat,matrices} of materials.values()){
      const mesh=new T.InstancedMesh(geometry,mat,matrices.length);
      matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
      mesh.computeBoundingSphere();mesh.receiveShadow=geometry!==card;
      mesh.castShadow=model&&mat.name!=='WarmWindow';
      group.add(mesh);
    }
  }
  for(const section of chunks.values()){
    mount(section.detail,section.detailBatch,true);mount(section.lite,section.liteBatch);
    mount(section.props,section.propBatch);
  }
  function updateLighting(_dark:boolean,time:number,position:T.Vector3) {
    waveTime.value=time*.94;
    for(const section of chunks.values()){
      const distance=Math.abs(position.z-section.z);
      section.root.visible=distance<190;
      section.detail.visible=distance<(preset==='low'?0:preset==='medium'?48:75);
      section.lite.visible=!section.detail.visible;
      section.props.visible=distance<(preset==='low'?70:108);
    }
  }
  return {root,obstacles,target,edge,floor,
    setGraphics(quality:Preset){preset=quality;},
    updateLighting,
    assetState:()=>({detailedTrees:0,cityModules:modules,scannedProps:0,parkedModels:[],
      activeCityChunks:[...chunks.values()].filter(section=>section.root.visible).length,
      detailCityChunks:[...chunks.values()].filter(section=>section.root.visible&&section.detail.visible).length}),
    dispose(){
      root.traverse(object=>{if(object instanceof T.InstancedMesh)object.dispose();});
      ownedGeometries.forEach(geometry=>geometry.dispose());
      ownedMaterials.forEach(mat=>mat.dispose());
      ownedTextures.forEach(texture=>texture.dispose());
    }
  };
}
