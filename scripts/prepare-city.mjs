import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {meshopt,prune} from '@gltf-transform/functions';
import {MeshoptEncoder} from 'meshoptimizer';

await MeshoptEncoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({'meshopt.encoder':MeshoptEncoder});
const document=await io.read('assets/blender/afterglow-city.glb');
await document.transform(prune(),meshopt({encoder:MeshoptEncoder,level:'high'}));
await io.write('public/models/blender/afterglow-city.glb',document);
