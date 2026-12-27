import {mkdirSync,writeFileSync} from 'node:fs';

const vertices=[];
const indices=[];
const rings=[[-.21,.155],[-.18,.152],[.17,.04],[.21,.028]];
const segments=24;
for(const [y,radius] of rings) {
  for(let i=0;i<segments;i++) {
    const a=Math.PI*2*i/segments;
    vertices.push(Math.cos(a)*radius,y,Math.sin(a)*radius);
  }
}
for(let ring=0;ring<rings.length-1;ring++) {
  for(let i=0;i<segments;i++) {
    const a=ring*segments+i,b=ring*segments+(i+1)%segments,c=b+segments,d=a+segments;
    indices.push(a,d,b,b,d,c);
  }
}
for(let i=1;i<segments-1;i++) {
  const end=(rings.length-1)*segments;
  indices.push(0,i,i+1,end,end+i+1,end+i);
}
const normals=new Float32Array(vertices.length);
for(let i=0;i<vertices.length;i+=3){
  const x=vertices[i],z=vertices[i+2],r=Math.hypot(x,z);
  normals.set([x/r*.961,.276,z/r*.961],i);
}
const components=[new Float32Array(vertices),normals,new Uint16Array(indices)];
let offset=0;
const views=components.map((a,i)=>{
  const result={buffer:0,byteOffset:offset,byteLength:a.byteLength,target:i===2?34963:34962};
  offset+=a.byteLength;
  return result;
});
const binary=Buffer.alloc(Math.ceil(offset/4)*4);
components.forEach((a,i)=>Buffer.from(a.buffer).copy(binary,views[i].byteOffset));
const model={
  asset:{version:'2.0',generator:'Parkshift original cone generator'},
  scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],
  meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1},indices:2}]}],
  buffers:[{byteLength:binary.length}],bufferViews:views,
  accessors:[
    {bufferView:0,componentType:5126,count:vertices.length/3,type:'VEC3',min:[-.155,-.21,-.155],max:[.155,.21,.155]},
    {bufferView:1,componentType:5126,count:vertices.length/3,type:'VEC3'},
    {bufferView:2,componentType:5123,count:indices.length,type:'SCALAR'}
  ]
};
const jsonString=JSON.stringify(model);
const json=Buffer.from(jsonString.padEnd(Math.ceil(jsonString.length/4)*4,' '));
const glb=Buffer.alloc(28+json.length+binary.length);
glb.write('glTF',0);glb.writeUInt32LE(2,4);glb.writeUInt32LE(glb.length,8);
glb.writeUInt32LE(json.length,12);glb.write('JSON',16);json.copy(glb,20);
glb.writeUInt32LE(binary.length,20+json.length);glb.write('BIN\0',24+json.length);binary.copy(glb,28+json.length);
mkdirSync('public/models',{recursive:true});
writeFileSync('public/models/training-cone.glb',glb);