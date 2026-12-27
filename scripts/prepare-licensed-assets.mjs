import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {meshopt,prune,simplify,textureCompress} from '@gltf-transform/functions';
import {MeshoptEncoder,MeshoptDecoder,MeshoptSimplifier} from 'meshoptimizer';
import {createDefaultContainer,write,VK_FORMAT_BC3_SRGB_BLOCK} from 'three/addons/libs/ktx-parse.module.js';
import sharp from 'sharp';

const codecs={'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder};
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready,MeshoptSimplifier.ready]);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies(codecs);
const scansOnly=process.argv.includes('--photoscans');
const scans=['boulder','moss-rocks'];
mkdirSync('public/models/licensed',{recursive:true});

function count(mesh) {
  return mesh.listPrimitives().reduce((sum,part)=>sum+(part.getIndices()?.getCount()??part.getAttribute('POSITION').getCount())/3,0);
}
function triangleCount(document) {
  return document.getRoot().listMeshes().reduce((sum,mesh)=>sum+count(mesh)*(mesh.getName()==='Wheel'?4:1),0);
}
const profiles=[
  {name:'high',ratio:1,error:0,size:1024,range:[80000,120000]},
  {name:'medium',ratio:.30,error:.022,size:768,range:[30000,50000]},
  {name:'low',ratio:.105,error:.08,size:512,range:[10000,20000]}
];
const axle=4.88*.309,heightScale=1.45/1.499;
const sourceStops=[-2.609,-1.458,0,1.458,2.369];
const fittedStops=[-2.44,-axle,0,axle,2.44];
function fitZ(z) {
  let segment=0;
  while(segment<sourceStops.length-2&&z>sourceStops[segment+1])segment++;
  const scale=(fittedStops[segment+1]-fittedStops[segment])/(sourceStops[segment+1]-sourceStops[segment]);
  return [fittedStops[segment]+scale*(z-sourceStops[segment]),scale];
}
function fitChassis(document){
  const body=document.getRoot().listMeshes().find(mesh=>mesh.getName()==='Body');
  const fitted=new Set();
  for(const part of body.listPrimitives()){
    const position=part.getAttribute('POSITION'),normal=part.getAttribute('NORMAL');
    if(fitted.has(position))continue;
    fitted.add(position);
    const p=position.getArray(),n=normal.getArray();
    for(let i=0;i<p.length;i+=3){
      const [z,scale]=fitZ(p[i+2]);p[i+1]*=heightScale;p[i+2]=z;
      n[i+1]/=heightScale;n[i+2]/=scale;
      const length=Math.hypot(n[i],n[i+1],n[i+2])||1;
      n[i]/=length;n[i+1]/=length;n[i+2]/=length;
    }
  }
  const steering=document.getRoot().listNodes().find(node=>node.getName()==='Cockpit_Steer');
  const [x,y,z]=steering.getTranslation();
  steering.setTranslation([x,y*heightScale,fitZ(z)[0]]);
}
const results=[];
for(const {name,ratio,error,size,range} of scansOnly?[]:profiles){
  const source=existsSync('assets/blender/aurum.glb')?'assets/blender/aurum.glb':'assets/source/vehicle.glb';
  const document=await io.read(source);
  fitChassis(document);
  if(ratio<1)await document.transform(simplify({simplifier:MeshoptSimplifier,ratio,error,lockBorder:false}));
  await document.transform(prune(),textureCompress({encoder:sharp,targetFormat:'webp',quality:name==='high'?86:79,resize:[size,size]}));
  const triangles=triangleCount(document);
  await document.transform(meshopt({encoder:MeshoptEncoder,level:'high'}));
  const file='public/models/licensed/aurum-'+name+'.glb';
  const binary=await io.writeBinary(document);
  writeFileSync(file,binary);
  results.push({name,triangles,bytes:binary.byteLength,withinRequestedRange:triangles>=range[0]&&triangles<=range[1]});
  console.log(name,triangles+' triangles',Math.round(binary.byteLength/1024)+' KiB');
}
mkdirSync('public/models/blender',{recursive:true});
for(const name of scansOnly?scans:['barrier','lamp','bench','apartments','broadleaf','flowers',...scans]){
  const source='assets/blender/'+name+'.glb';
  if(!existsSync(source)){
    if(scansOnly)throw new Error('Export the Blender source for '+name+' first');
    continue;
  }
  const prop=await io.read(source);
  const ratio={barrier:.29,lamp:.59,apartments:.30,flowers:.67}[name];
  if(ratio)await prop.transform(simplify({simplifier:MeshoptSimplifier,ratio,error:.036,lockBorder:false}));
  await prop.transform(prune(),textureCompress({encoder:sharp,targetFormat:'webp',quality:scans.includes(name)?87:81,resize:[768,768]}),meshopt({encoder:MeshoptEncoder,level:'high'}));
  const binary=await io.writeBinary(prop);
  writeFileSync('public/models/blender/'+name+'.glb',binary);
  console.log('Blender asset',name,Math.round(binary.byteLength/1024)+' KiB');
}
if(scansOnly)process.exit(0);

function bc3Image(file) {
  const bytes=readFileSync(file);
  if(bytes.toString('ascii',0,4)!=='DDS '||bytes.toString('ascii',84,88)!=='DXT5')throw new Error('Expected a BC3 foliage atlas');
  const width=bytes.readUInt32LE(16),height=bytes.readUInt32LE(12);
  const pixels=Buffer.alloc(width*height*4);
  const rgb=value=>[Math.round((value>>11)*255/31),Math.round(((value>>5)&63)*255/63),Math.round((value&31)*255/31)];
  const blend=(a,b,amount)=>a.map((v,i)=>Math.round(v*(1-amount)+b[i]*amount));
  for(let y=0,offset=128;y<height;y+=4)for(let x=0;x<width;x+=4,offset+=16){
    const a=bytes[offset],b=bytes[offset+1];
    const alphas=a>b?[a,b,...Array.from({length:6},(_,i)=>Math.round((a*(6-i)+b*(i+1))/7))]:
      [a,b,...Array.from({length:4},(_,i)=>Math.round((a*(4-i)+b*(i+1))/5)),0,255];
    let alphaBits=0n;
    for(let i=0;i<6;i++)alphaBits|=BigInt(bytes[offset+2+i])<<BigInt(i*8);
    const c0=rgb(bytes.readUInt16LE(offset+8)),c1=rgb(bytes.readUInt16LE(offset+10));
    const colors=[c0,c1,blend(c0,c1,1/3),blend(c0,c1,2/3)];
    const colorBits=bytes.readUInt32LE(offset+12);
    for(let i=0;i<16;i++){
      const column=x+i%4,row=y+Math.floor(i/4);
      if(column>=width||row>=height)continue;
      const base=(row*width+column)*4;
      pixels.set(colors[(colorBits>>>(2*i))&3],base);
      pixels[base+3]=alphas[Number((alphaBits>>BigInt(i*3))&7n)];
    }
  }
  return {pixels,width,height};
}

function bc3Ktx(source,destination) {
  const bytes=readFileSync(source);
  if(bytes.toString('ascii',84,88)!=='DXT5')throw new Error('Expected DXT5 foliage data');
  const texture=createDefaultContainer();
  texture.vkFormat=VK_FORMAT_BC3_SRGB_BLOCK;
  texture.pixelWidth=bytes.readUInt32LE(16);texture.pixelHeight=bytes.readUInt32LE(12);
  texture.levelCount=Math.max(1,bytes.readUInt32LE(28));
  texture.keyValue.KTXorientation='rd';
  const descriptor=texture.dataFormatDescriptor[0];
  descriptor.colorModel=130;
  descriptor.texelBlockDimension=[3,3,0,0];descriptor.bytesPlane=[16,0,0,0,0,0,0,0];
  descriptor.samples=[0,64].map((bitOffset,index)=>({bitOffset,bitLength:63,channelType:index===0?15:0,
    samplePosition:[0,0,0,0],sampleLower:0,sampleUpper:0xffffffff}));
  let offset=128;
  for(let i=0;i<texture.levelCount;i++){
    const width=Math.max(1,texture.pixelWidth>>i),height=Math.max(1,texture.pixelHeight>>i);
    const length=Math.ceil(width/4)*Math.ceil(height/4)*16;
    texture.levels.push({levelData:bytes.subarray(offset,offset+length),uncompressedByteLength:length});
    offset+=length;
  }
  writeFileSync(destination,write(texture));
}

for(const [file,out] of [['jacaranda_tree','broadleaf'],['pine_tree_01_b','pine']]){
  bc3Ktx('assets/source/'+file+'.dds','public/environment/'+out+'.ktx2');
  const {pixels,width,height}=bc3Image('assets/source/'+file+'.dds');
  const atlas=sharp(pixels,{raw:{width,height,channels:4}});
  for(let view=0;view<3;view++){
    const frameWidth=width/3;
    await atlas.clone().extract({left:view*frameWidth,top:0,width:frameWidth,height})
      .webp({quality:87,alphaQuality:87}).toFile('public/environment/'+out+'-'+view+'.webp');
  }
}
for(const name of ['asphalt_02','brushed_concrete','grass_ground','brick_wall_02']){
  for(const channel of ['color','normal','arm']){
    const source='assets/source/'+name+'_'+channel+'.jpg';
    if(!existsSync(source))continue;
    await sharp(source).resize({width:channel==='color'?1024:512,withoutEnlargement:true})
      .webp({quality:channel==='color'?81:89}).toFile('public/environment/'+name+'_'+channel+'.webp');
  }
}
mkdirSync('screenshots/overhaul',{recursive:true});
writeFileSync('screenshots/overhaul/lod-metrics.json',JSON.stringify(results,null,2)+'\n');
