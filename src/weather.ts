import * as T from 'three';
import type {Preset} from './catalog';

export const atmospheres=[
  {name:'afternoon',sun:[-.45,.43,.88],warmth:.14,hemisphere:1.44,light:2.38,fog:0x9da8a4},
  {name:'sunrise',sun:[.81,.11,.45],warmth:.83,hemisphere:1.08,light:1.82,fog:0xcbb39f},
  {name:'golden hour',sun:[-.76,.29,.48],warmth:.68,hemisphere:1.28,light:2.45,fog:0xb3a697},
  {name:'sunset',sun:[-.45,.12,.88],warmth:.96,hemisphere:.98,light:1.81,fog:0xbba494},
  {name:'evening',sun:[-.67,.07,.59],warmth:.51,hemisphere:.79,light:.96,fog:0x8293a6},
  {name:'night',sun:[-.45,.23,.88],warmth:0,hemisphere:.46,light:.21,fog:0x273344}
] as const;
export const weatherProfiles=[
  {clouds:0,wet:0,rain:0,fog:.009,grip:1},
  {clouds:.68,wet:0,rain:0,fog:.013,grip:1},
  {clouds:.78,wet:.59,rain:.47,fog:.017,grip:.86},
  {clouds:1,wet:.91,rain:1,fog:.026,grip:.70},
  {clouds:.86,wet:.16,rain:0,fog:.048,grip:.96}
] as const;

class Drops {
  readonly lines:T.LineSegments;
  private readonly opacity={value:0};
  private readonly seconds={value:0};
  private readonly canvas:HTMLCanvasElement;
  private readonly context:CanvasRenderingContext2D;
  private readonly random:()=>number;
  private readonly droplets: {x:number;y:number;phase:number;size:number}[];
  private viewportWidth=0;
  private viewportHeight=0;

  constructor(container:HTMLElement) {
    let seed=63021;
    this.random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
    const p: number[]=[],ends:number[]=[];
    for(let i=0;i<960;i++){
      const x=(this.random()-.5)*35,y=this.random()*13,z=(this.random()-.4)*37;
      p.push(x,y,z,x,y,z);ends.push(0,1);
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(p,3));
    geometry.setAttribute('endpoint',new T.Float32BufferAttribute(ends,1));
    const material=new T.ShaderMaterial({
      uniforms:{opacity:this.opacity,seconds:this.seconds},
      vertexShader:`
        attribute float endpoint;
        uniform float seconds;
        varying float alpha;
        void main() {
          vec3 p=position;
          p.y=mod(p.y-seconds*(10.+fract(p.x)*4.),13.);
          p.x+=p.y*.125;
          p+=vec3(.036, -.30, .025)*endpoint;
          alpha=clamp((16.-length(p.xz))*.065,0.,1.);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`
        uniform float opacity;
        varying float alpha;
        void main(){gl_FragColor=vec4(.62,.72,.79,alpha*opacity);}
      `,
      transparent:true,depthWrite:false
    });
    const lines=this.lines=new T.LineSegments(geometry,material);
    lines.frustumCulled=false;
    lines.visible=false;
    this.canvas=document.createElement('canvas');
    this.canvas.className='windscreen-rain';
    this.canvas.hidden=true;
    container.append(this.canvas);
    this.context=this.canvas.getContext('2d')!;
    this.droplets=Array.from({length:125},()=>({
      x:this.random(),y:this.random(),phase:this.random(),size:.9+this.random()*2.5
    }));
  }
  update(time:number,intensity:number,origin:T.Vector3,inside:boolean,quality:Preset) {
    this.seconds.value=time;
    this.opacity.value=intensity*(quality==='low'?.23:.39);
    this.lines.geometry.setDrawRange(0,quality==='low'?460:quality==='medium'?1060:quality==='high'?1500:1920);
    this.lines.position.copy(origin);this.lines.position.y-=1.25;
    this.lines.visible=intensity>0;
    const show=inside&&intensity>0&&quality!=='low';
    this.canvas.hidden=!show;
    if(!show)return;
    const w=innerWidth,h=innerHeight;
    if(this.viewportWidth!==w||this.viewportHeight!==h){
      this.viewportWidth=w;this.viewportHeight=h;this.canvas.width=w;this.canvas.height=h;
    }
    const g=this.context;
    g.clearRect(0,0,w,h);
    const cycle=(time*(.82+intensity*.48))%1;
    const swing=Math.sin(Math.PI*cycle);
    const sweep=.24+swing*1.30;
    for(const drop of this.droplets){
      if(drop.phase>intensity*.88)continue;
      const x=(.13+drop.x*.72)*w;
      const y=(.12+((drop.y+time*.021)%1)*.54)*h;
      const angle=Math.atan2(.68*h-y,Math.abs(x-.32*w));
      if(cycle>.1&&cycle<.91&&angle<sweep&&angle>sweep-.42)continue;
      g.strokeStyle='rgba(212,232,242,.41)';g.fillStyle='rgba(32,49,54,.28)';
      g.beginPath();g.ellipse(x,y,drop.size,drop.size*1.5,.34,0,Math.PI*2);g.fill();g.stroke();
    }
    if(cycle>.08&&cycle<.94){
      const x=w*.29,y=h*.68,l=w*.41;
      g.strokeStyle='rgba(23,30,32,.88)';g.lineWidth=5.3;
      g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(sweep)*l,y-Math.sin(sweep)*l);g.stroke();
      g.lineWidth=1.3;g.strokeStyle='rgba(158,173,174,.37)';g.stroke();
    }
  }
}
export class WeatherEffects {
  readonly drops:Drops;
  private readonly birds:T.LineSegments;
  private readonly positions:T.BufferAttribute;

  constructor(scene:T.Scene,container:HTMLElement) {
    this.drops=new Drops(container);
    scene.add(this.drops.lines);
    const geometry=new T.BufferGeometry();
    this.positions=new T.BufferAttribute(new Float32Array(8*4*3),3);
    this.positions.setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('position',this.positions);
    this.birds=new T.LineSegments(geometry,new T.LineBasicMaterial({color:0x364244,transparent:true,opacity:.65}));
    this.birds.frustumCulled=false;scene.add(this.birds);
  }
  update(time:number,intensity:number,origin:T.Vector3,inside:boolean,quality:Preset,birds:boolean) {
    this.drops.update(time,intensity,origin,inside,quality);
    this.birds.visible=birds;
    if(!birds)return;
    for(let i=0;i<8;i++){
      const angle=time*.032+i*.064;
      const x=Math.cos(angle)*63+i*.9,z=46+Math.sin(angle)*43+i*2.6;
      const y=13+i*.64+Math.sin(time*.37+i)*1.6;
      const flap=Math.sin(time*6.8+i*.65)*.29+.08;
      const index=i*4;
      this.positions.setXYZ(index,x-.57,y+flap,z-.08);
      this.positions.setXYZ(index+1,x,y,z);
      this.positions.setXYZ(index+2,x,y,z);
      this.positions.setXYZ(index+3,x+.57,y+flap,z-.08);
    }
    this.positions.needsUpdate=true;
  }
}
