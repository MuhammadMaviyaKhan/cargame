import type {MeshPhysicalMaterial} from 'three';

/** Object-space metallic flakes beneath Three's smooth clearcoat lobe. */
export function applyMetallicFlakes(material:MeshPhysicalMaterial,maskedAtlas=false) {
  const compile=material.onBeforeCompile;
  const key=material.customProgramCacheKey();
  material.userData.metallicFlakes=true;
  material.customProgramCacheKey=()=>key+'|metallic-flakes:'+Number(maskedAtlas);
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);
    shader.vertexShader='varying vec3 vFlakePosition;\nvarying vec3 vFlakeUp;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vFlakePosition = position;
        vFlakeUp = normalize(mat3(modelViewMatrix) * vec3(0.0, 1.0, 0.0));`);
    shader.fragmentShader=`varying vec3 vFlakePosition;
      varying vec3 vFlakeUp;
      vec3 paintFlakeHash(vec3 cell) {
        vec3 p = fract(cell * vec3(0.1031, 0.1030, 0.0973));
        p += dot(p, p.yxz + 33.33);
        return fract((p.xxy + p.yxx) * p.zyx);
      }
      `+shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec3 paintCell = vFlakePosition * 91.0;
        float paintFootprint = max(length(dFdx(paintCell)), length(dFdy(paintCell)));
        float paintCoverage = 0.0;
        if (paintFootprint < 1.25) {
          vec3 paintSeed = paintFlakeHash(floor(paintCell));
          float paintGrain = 1.0 - smoothstep(0.18, 0.48, length(fract(paintCell) - 0.5));
          paintCoverage = paintGrain * step(0.60, paintSeed.x)
            * (1.0 - smoothstep(0.35, 1.25, paintFootprint));
          ${maskedAtlas?'paintCoverage *= atlas.a;':''}
          vec3 flakeAxis = normalize(vFlakeUp);
          if (abs(dot(flakeAxis, normal)) > 0.95) {
            flakeAxis = abs(normal.z) < 0.9 ? vec3(0.0,0.0,1.0) : vec3(1.0,0.0,0.0);
          }
          vec3 flakeTangent = normalize(cross(flakeAxis, normal));
          vec2 flakeTilt = (paintSeed.yz - 0.5) * 0.12 * paintCoverage;
          normal = normalize(normal + flakeTangent * flakeTilt.x + cross(normal, flakeTangent) * flakeTilt.y);
        }
        roughnessFactor *= 1.0 - paintCoverage * 0.34;`);
  };
  material.needsUpdate=true;
}
