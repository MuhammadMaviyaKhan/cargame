import * as T from 'three';
import {DecalGeometry} from 'three/addons/geometries/DecalGeometry.js';

function scrapeTexture() {
  const canvas=document.createElement('canvas');
  canvas.width=256;
  canvas.height=128;
  const g=canvas.getContext('2d')!;
  let seed=31509;
  const random=()=>{
    seed=(1664525*seed+1013904223)>>>0;
    return seed/0x100000000;
  };
  for(let i=0;i<75;i++){
    const x=14+random()*163,y=44+random()*40;
    const length=9+random()*83;
    g.strokeStyle=i%4===0?'#e3d9c085':'#302e2a95';
    g.lineWidth=.7+random()*2.5;
    g.beginPath();
    g.moveTo(x,y);
    g.lineTo(Math.min(245,x+length),y-7-random()*15);
    g.stroke();
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  return map;
}

function scrapeAlphaMap() {
  const canvas=document.createElement('canvas');
  canvas.width=32;
  canvas.height=32;
  const g=canvas.getContext('2d')!;
  const fade=g.createRadialGradient(16,16,6,16,16,21);
  fade.addColorStop(0,'#fff');
  fade.addColorStop(1,'#000');
  g.fillStyle=fade;
  g.fillRect(0,0,32,32);
  return new T.CanvasTexture(canvas);
}

type Hit={point:T.Vector3; severity:number};

function impactParticles() {
  const geometry=new T.BufferGeometry();
  const count=34;
  geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3));
  geometry.setAttribute('seed',new T.Float32BufferAttribute(Array.from({length:count},(_,i)=>i+.47),1));
  const material=new T.ShaderMaterial({
    uniforms:{age:{value:1},force:{value:0}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float age;
      uniform float force;
      attribute float seed;
      varying float life;
      float variation(float n) { return fract(sin(n * 91.7) * 4383.71); }
      void main() {
        float angle = variation(seed) * 6.283185;
        float speed = (0.7 + variation(seed+7.0)*2.5) * (0.5 + force);
        vec3 velocity = vec3(sin(angle)*speed, 0.6+variation(seed+12.0)*2.7, cos(angle)*speed);
        vec3 projectile = position + velocity*age - vec3(0.0, 4.9*age*age, 0.0);
        vec4 cameraPoint = modelViewMatrix * vec4(projectile, 1.0);
        gl_Position = projectionMatrix * cameraPoint;
        life = clamp(1.0 - age/(0.17 + variation(seed+4.0)*0.46), 0.0, 1.0);
        gl_PointSize = clamp(90.0 / max(1.0, -cameraPoint.z), 1.0, 4.7) * sqrt(life);
      }`,
    fragmentShader:`
      varying float life;
      void main() {
        float falloff = 1.0 - smoothstep(0.04, 0.5, length(gl_PointCoord - vec2(0.5)));
        gl_FragColor = vec4(mix(vec3(1.0,0.22,0.02),vec3(1.0,0.93,0.53),life), falloff*life);
        #include <colorspace_fragment>
      }`
  });
  const points=new T.Points(geometry,material);
  points.frustumCulled=false;
  points.visible=false;
  return points;
}

export class VehicleDamage {
  private marks:T.Mesh<T.BufferGeometry>[]=[];
  private pending:Hit[]=[];
  private material=new T.MeshStandardMaterial({map:scrapeTexture(),alphaMap:scrapeAlphaMap(),roughness:.88,
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,alphaTest:.05});
  private ray=new T.Raycaster();
  private flashUntil=0;
  private sparkAt=0;
  sparks=impactParticles();
  value=0;

  constructor(private flash:HTMLElement) {}

  get scratches(){return this.marks.length;}

  hit(point:T.Vector3,worldPoint:T.Vector3,severity:number) {
    this.value=Math.min(100,this.value+Math.round(4+severity*21));
    this.pending.push({point,severity});
    this.flashUntil=performance.now()+390;
    this.sparkAt=performance.now();
    this.sparks.position.copy(worldPoint);
    this.sparks.material.uniforms.force.value=severity;
    this.sparks.visible=true;
  }

  private addMark(root:T.Group,hit:Hit,height:number) {
    root.updateWorldMatrix(true,true);
    const direction=new T.Vector3(hit.point.x,0,hit.point.z).normalize();
    if(direction.lengthSq()<.1)direction.z=1;
    hit.point.y=T.MathUtils.clamp(hit.point.y,.36,height*.65);
    const origin=root.localToWorld(hit.point.clone().addScaledVector(direction,1.5));
    direction.transformDirection(root.matrixWorld).negate();
    this.ray.set(origin,direction);
    const intersection=this.ray.intersectObjects(root.children,true).find(({object})=>{
      const material=object instanceof T.Mesh ? object.material as T.Material : undefined;
      return material?.name.startsWith('Paint')||material?.name.startsWith('Car_Paint')||material?.name.startsWith('Trim_');
    });
    if(!intersection?.face||!(intersection.object instanceof T.Mesh))return;
    const normal=intersection.face.normal.clone().applyNormalMatrix(new T.Matrix3().getNormalMatrix(intersection.object.matrixWorld));
    const rotation=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),normal));
    const size=.26+hit.severity*.37;
    const geometry=new DecalGeometry(intersection.object,intersection.point,rotation,new T.Vector3(size,size*.58,.075));
    if(!geometry.attributes.position.count){geometry.dispose();return;}
    geometry.applyMatrix4(root.matrixWorld.clone().invert());
    const mark=new T.Mesh(geometry,this.material);
    mark.renderOrder=2;
    root.add(mark);
    this.marks.push(mark);
    if(this.marks.length>6)this.remove(this.marks.shift()!);
  }

  update(root:T.Group,height:number,now:number) {
    if(this.pending.length){
      for(const hit of this.pending)this.addMark(root,hit,height);
      this.pending=[];
    }
    if(this.flashUntil){
      const remaining=Math.max(0,(this.flashUntil-now)/390);
      this.flash.style.opacity=String(remaining*.76);
      if(!remaining)this.flashUntil=0;
    }
    if(this.sparks.visible){
      const age=Math.max(0,(now-this.sparkAt)/1000);
      this.sparks.material.uniforms.age.value=age;
      this.sparks.visible=age<.64;
    }
  }

  reset() {
    this.value=0;
    this.pending=[];
    this.flashUntil=0;
    this.sparks.visible=false;
    this.flash.style.opacity='0';
    this.marks.forEach(mark=>this.remove(mark));
    this.marks=[];
  }

  private remove(mark:T.Mesh<T.BufferGeometry>) {
    mark.removeFromParent();
    mark.geometry.dispose();
  }
}
