import * as T from 'three';
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';

const sunAzimuth=Math.PI*.60;
let sunset:Promise<AfterglowSky>|undefined;

export type AfterglowSky={
  background:T.DataTexture;
  reflections:T.WebGLRenderTarget;
  rotation:number;
  sun:T.Vector3;
};

export function loadAfterglowSky(renderer:T.WebGLRenderer) {
  sunset??=new HDRLoader()
    .loadAsync(import.meta.env.BASE_URL+'environment/afterglow.hdr')
    .then(background=>{
      const {data,width,height}=background.image;
      if(!data)throw new Error('Sunset HDR has no pixel data');
      let peak=0,sunX=width/2,sunY=height/2-15;
      for(let y=0;y<height/2;y++)for(let x=0;x<width;x++){
        const offset=(y*width+x)*4;
        const light=T.DataUtils.fromHalfFloat(data[offset])*.2126+
          T.DataUtils.fromHalfFloat(data[offset+1])*.7152+T.DataUtils.fromHalfFloat(data[offset+2])*.0722;
        if(light>peak){peak=light;sunX=x+.5;sunY=y+.5;}
      }
      const azimuth=(sunX/width-.5)*Math.PI*2;
      const elevation=(.5-sunY/height)*Math.PI;
      const sun=new T.Vector3(Math.cos(sunAzimuth)*Math.cos(elevation),Math.sin(elevation),Math.sin(sunAzimuth)*Math.cos(elevation));
      background.mapping=T.EquirectangularReflectionMapping;
      const generator=new T.PMREMGenerator(renderer);
      const reflections=generator.fromEquirectangular(background);
      generator.dispose();
      return {background,reflections,rotation:azimuth-sunAzimuth,sun};
    }).catch(error=>{sunset=undefined;throw error;});
  return sunset;
}

const fullscreenVertex=`
  varying vec2 sampleUv;
  void main(){
    sampleUv=uv;
    gl_Position=vec4(position.xy,0.0,1.0);
  }`;

/** Quarter-resolution bloom. The scene stays linear until the final ACES pass. */
export class AfterglowPass {
  private sceneBuffer=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType});
  private bloomBuffer=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
  private bloomBlur=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
  private drawingSize=new T.Vector2();
  private blur=new T.ShaderMaterial({
    depthTest:false,depthWrite:false,toneMapped:false,
    uniforms:{inputBuffer:{value:null},sampleStep:{value:new T.Vector2()},prefilter:{value:true}},
    vertexShader:fullscreenVertex,
    fragmentShader:`
      varying vec2 sampleUv;
      uniform sampler2D inputBuffer;
      uniform vec2 sampleStep;
      uniform bool prefilter;
      vec3 tap(vec2 uv){
        vec3 color=texture2D(inputBuffer,uv).rgb;
        if(!prefilter)return color;
        float peak=max(max(color.r,color.g),color.b);
        return min(color,vec3(3.0))*smoothstep(0.80,1.90,peak);
      }
      void main(){
        vec3 result=tap(sampleUv)*0.36;
        result+=(tap(sampleUv-sampleStep)+tap(sampleUv+sampleStep))*0.24;
        result+=(tap(sampleUv-2.0*sampleStep)+tap(sampleUv+2.0*sampleStep))*0.08;
        gl_FragColor=vec4(result,1.0);
      }`
  });
  private output=new T.ShaderMaterial({
    depthTest:false,depthWrite:false,
    uniforms:{sceneBuffer:{value:null},bloomBuffer:{value:null},strength:{value:.15}},
    vertexShader:fullscreenVertex,
    fragmentShader:`
      varying vec2 sampleUv;
      uniform sampler2D sceneBuffer;
      uniform sampler2D bloomBuffer;
      uniform float strength;
      void main(){
        vec3 color=texture2D(sceneBuffer,sampleUv).rgb;
        color+=texture2D(bloomBuffer,sampleUv).rgb*strength;
        float light=dot(color,vec3(0.2126,0.7152,0.0722));
        vec3 grade=mix(vec3(0.87,0.96,1.14),vec3(1.12,1.0,0.86),smoothstep(0.10,0.95,light));
        gl_FragColor=vec4(max(vec3(0.0),color*grade),1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  private quad=new FullScreenQuad(this.blur);

  render(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,strong:boolean) {
    const {x:width,y:height}=renderer.getDrawingBufferSize(this.drawingSize);
    const bloomWidth=Math.max(1,Math.ceil(width/4)),bloomHeight=Math.max(1,Math.ceil(height/4));
    this.sceneBuffer.setSize(width,height);
    this.bloomBuffer.setSize(bloomWidth,bloomHeight);
    this.bloomBlur.setSize(bloomWidth,bloomHeight);

    const autoReset=renderer.info.autoReset;
    renderer.info.reset();
    renderer.info.autoReset=false;
    renderer.setRenderTarget(this.sceneBuffer);
    renderer.render(scene,camera);
    this.quad.material=this.blur;
    this.blur.uniforms.inputBuffer.value=this.sceneBuffer.texture;
    this.blur.uniforms.sampleStep.value.set(1.3/bloomWidth,0);
    this.blur.uniforms.prefilter.value=true;
    renderer.setRenderTarget(this.bloomBuffer);
    this.quad.render(renderer);

    this.blur.uniforms.inputBuffer.value=this.bloomBuffer.texture;
    this.blur.uniforms.sampleStep.value.set(0,1.3/bloomHeight);
    this.blur.uniforms.prefilter.value=false;
    renderer.setRenderTarget(this.bloomBlur);
    this.quad.render(renderer);

    this.quad.material=this.output;
    this.output.uniforms.sceneBuffer.value=this.sceneBuffer.texture;
    this.output.uniforms.bloomBuffer.value=this.bloomBlur.texture;
    this.output.uniforms.strength.value=strong?.18:.13;
    renderer.setRenderTarget(null);
    this.quad.render(renderer);
    renderer.info.autoReset=autoReset;
  }

  dispose() {
    this.sceneBuffer.dispose();
    this.bloomBuffer.dispose();
    this.bloomBlur.dispose();
    this.blur.dispose();
    this.output.dispose();
    this.quad.dispose();
  }
}
