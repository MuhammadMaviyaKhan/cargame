import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {meshopt,prune,simplify,textureCompress} from '@gltf-transform/functions';
import {MeshoptDecoder,MeshoptEncoder,MeshoptSimplifier} from 'meshoptimizer';
import sharp from 'sharp';
import {fleetChassis,parkedModels,playableCarModels,trafficModels} from '../src/catalog.ts';

await Promise.all([MeshoptDecoder.ready,MeshoptEncoder.ready,MeshoptSimplifier.ready]);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder});
const intermediate='assets/blender/fleet';
const output='public/models/fleet';
mkdirSync(output,{recursive:true});

const playable=new Set(playableCarModels.slice(1));
const manifest=JSON.parse(readFileSync(intermediate+'/manifest.json','utf8'));
const selected=new Set(process.argv.slice(2));
const bodyAtlases={
  vesper:'CoupeBlue',nightjar:'CoupeBlue',iota:'HatchbackYellow',sovereign:'SUVBlack',timber:'PickupGreen',
  ridge:'OffroadGreen',meridian:'SedanYellow','parked-estate':'WagonBlue','parked-minivan':'MinivanRed',
  'corolla-cross':'SUVBlack','pak-suzuki-alto':'HatchbackYellow'
};
const textures='assets/source/fleet/comrade1280/textures/';

async function colorMask(name) {
  const {data,info:{width,height}}=await sharp(textures+name+'.png').ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const metallic=name==='SUVBlack'?await sharp(textures+'SUV_Metallic.png').resize(width,height).greyscale().raw().toBuffer():null;
  for(let i=0;i<data.length;i+=4){
    const hi=Math.max(data[i],data[i+1],data[i+2]),lo=Math.min(data[i],data[i+1],data[i+2]);
    const clamp=value=>Math.max(0,Math.min(1,value));
    const mask=metallic?clamp((metallic[i/4]/255-.22)*3):clamp(((hi-lo)/Math.max(hi,12)-.31)*3.6)*clamp((hi-12)/22);
    data[i+3]=Math.round(255*mask);
  }
  return sharp(data,{raw:{width,height,channels:4}}).png().toBuffer();
}

const records=selected.size?JSON.parse(readFileSync(intermediate+'/runtime-models.json','utf8'))
  .filter(model=>!selected.has(model.id)):[];
for(const model of manifest){
  if(selected.size&&!selected.has(model.id))continue;
  const mask=bodyAtlases[model.id]?await colorMask(bodyAtlases[model.id]):null;
  for(const tier of playable.has(model.id)?['detail','lite']:['lite']){
    const detail=tier==='detail';
    const document=await io.read(intermediate+'/'+model.id+'.glb');
    const atlas=document.getRoot().listMaterials().find(item=>item.getName()==='PaintAtlas')?.getBaseColorTexture();
    if(atlas&&mask)atlas.setImage(mask).setMimeType('image/png');
    if(!detail&&model.triangles>2000){
      await document.transform(simplify({simplifier:MeshoptSimplifier,ratio:.59,error:.018,lockBorder:true}));
    }
    await document.transform(prune(),textureCompress({encoder:sharp,targetFormat:'webp',quality:detail?86:77,
      resize:detail?[768,768]:[256,256]}),meshopt({encoder:MeshoptEncoder,level:'high'}));
    const path=output+'/'+model.id+'-'+tier+'.glb';
    const binary=await io.writeBinary(document);
    writeFileSync(path,binary);
    const triangles=document.getRoot().listMeshes().flatMap(mesh=>mesh.listPrimitives())
      .reduce((sum,primitive)=>sum+(primitive.getIndices()?.getCount()??primitive.getAttribute('POSITION').getCount())/3,0);
    records.push({id:model.id,tier,triangles,bytes:binary.length});
    console.log(model.id,tier,triangles+' triangles',Math.round(binary.length/1024)+' KiB');
  }
}

// Reuse just the licensed interior surfaces and steering wheel in exterior-only models.
if(!selected.size){
const cockpit=await io.read('assets/blender/aurum.glb');
const body=cockpit.getRoot().listNodes().find(node=>node.getName()==='Body');
const trim=body.getMesh();
for(const part of trim.listPrimitives()){
  if(part.getMaterial().getName()!=='interior')part.dispose();
}
body.setName('Cabin');
cockpit.getRoot().listNodes().find(node=>node.getName()==='Wheel').dispose();
await cockpit.transform(prune());
await cockpit.transform(simplify({simplifier:MeshoptSimplifier,ratio:.60,error:.008,lockBorder:true}),
  textureCompress({encoder:sharp,targetFormat:'webp',quality:79,resize:[512,512]}),meshopt({encoder:MeshoptEncoder,level:'high'}));
await io.write(output+'/cockpit.glb',cockpit);
}
writeFileSync(intermediate+'/runtime-models.json',JSON.stringify(records,null,2)+'\n');
const layout=[
  ...playableCarModels.map((model,id)=>({model,role:'Playable',label:fleetChassis(id).name,...fleetChassis(id)})),
  ...trafficModels.map((model,i)=>({model,role:'Traffic',label:model,...fleetChassis(i+1)})),
  ...parkedModels.flatMap((row,map)=>row.map((model,i)=>({
    model,role:'Parked',label:model,...fleetChassis(((map+1)*2+i+2)%10)
  })))
];
writeFileSync(intermediate+'/garage-layout.json',JSON.stringify(layout,null,2)+'\n');
