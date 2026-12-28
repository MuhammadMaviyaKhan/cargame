export type Gear = 'P' | 'R' | 'N' | 'D' | '1' | '2' | '3' | '4' | '5' | '6';
export function isDriveGear(gear:Gear){return gear==='D'||(gear>='1'&&gear<='6');}
export function gearRatio(gear:Gear){
  switch(gear){
    case 'P':case 'N':return 0;
    case 'R':return -1;
    case '1':return 3.6;
    case '2':return 2.5;
    case '3':return 1.75;
    case '4':return 1.25;
    case '5':return 0.9;
    case '6':return 0.65;
    default:return 1;
  }
}
export type Preset = 'low' | 'medium' | 'high' | 'ultra';
export const presets=['low','medium','high','ultra'] as const;
export const weatherOptions=['Sunny','Cloudy','Light Rain','Heavy Rain','Fog'] as const;
export const daylightOptions=['Afternoon','Sunrise','Golden Hour','Sunset','Evening','Night'] as const;
export const NIGHTJAR_ID=12;
export const cars = [
  ['Aurum S', 'Luxury sports sedan', 0xd3a638, 4.88, 1.91, 1.42, 1640, 6200, .54, 0],
  ['Vesper R', 'Performance coupe', 0xb72d42, 4.48, 1.86, 1.28, 1420, 6900, .57, 600],
  ['Iota GT', 'Compact hatchback', 0x4c8bc7, 3.92, 1.75, 1.48, 1090, 4450, .66, 450],
  ['Sovereign X', 'Luxury SUV', 0x666e78, 4.99, 2.03, 1.79, 2200, 7300, .49, 1000],
  ['Timber 4', 'Pickup truck', 0x65391f, 5.39, 2.02, 1.82, 2300, 7200, .46, 1050],
  ['Cinder V10', 'Supercar', 0xed6c2c, 4.56, 1.96, 1.16, 1370, 8300, .51, 1800],
  ['Flux E', 'Electric sedan', 0xafbec8, 4.72, 1.88, 1.42, 1960, 7800, .55, 900],
  ['Ridge 4×4', 'Off-road SUV', 0x657657, 4.69, 1.89, 1.92, 1950, 6350, .60, 1100],
  ['Havoc 69', 'Classic muscle car', 0x456552, 4.94, 1.94, 1.38, 1760, 7100, .48, 1250],
  ['Meridian L', 'Executive sedan', 0x302e4a, 5.17, 1.95, 1.55, 1990, 6400, .50, 1350],
  ['Corolla Cross', 'Pakistan-market hybrid crossover', 0x647f92, 4.46, 1.825, 1.62, 1455, 4920, .58, 0],
  ['Pak Suzuki Alto 660', 'Pakistan-market compact hatchback', 0xc8ced4, 3.395, 1.475, 1.49, 670, 3000, .66, 0],
  ['Nightjar R', 'Widebody sports coupe', 0x246881, 4.52, 2.01, 1.27, 1420, 6900, .57, 0],
] as const;
export const playableCarModels=['aurum','vesper','iota','sovereign','timber','cinder','flux','ridge','havoc','meridian','corolla-cross','pak-suzuki-alto','nightjar'] as const;
export const trafficModels=['traffic-roadster','traffic-hatch','traffic-suv','traffic-pickup'] as const;
export const parkedModels=[
  ['parked-estate','parked-taxi','parked-classic'],
  ['parked-minivan','parked-van','parked-patrol'],
  ['parked-limo','parked-response','parked-shuttle']
] as const;
export function fleetChassis(id:number) {
  const [name,,color,length,width,catalogHeight]=cars[id];
  const height=id===0?1.45:catalogHeight;
  const tall=[3,4,7].includes(id);
  const radius=id===11?.281:tall?.39:.345;
  const tireWidth=id===11?.145:[1,5,8,NIGHTJAR_ID].includes(id)?.256:.235;
  const axle=id===11?1.23:id===10?1.32:length*(tall?.324:.309);
  const track=id===11?.653:width*.5-tireWidth*(id===NIGHTJAR_ID?.62:.45);
  return {name,color,length,width,height,radius,tireWidth,axle,track,bodyLift:id===11?.064:0,driverSide:id===10||id===11?-1:1};
}
export const maps = ['Driving Academy','Modern City','Shopping Mall','Airport Parking','Mountain Parking'];
export const modes = ['Career','Free Drive','Parking Challenges','Time Trials','Precision Parking','Night Parking'];
export const lessons = ['Straight Parking','Reverse Bay','Parallel Parking','Angled Approach','Narrow Bay','Cone Slalom','Offset Entry','Tight Turn','Cross-Lot Transfer','Expert Parking'];
export const cameras = ['Chase','Cockpit','Hood','Top Down','Reverse','Orbit'];
export const levels = Array.from({length: 50}, (_,id) => {
  const map = Math.floor(id / 10);
  const stage = id % 10;
  const reverse = stage === 1 || stage === 7;
  return {
    id, map, stage, name: map === 2 && stage >= 5 ? ['Lower Ramp','Lower Level','Basement Turn','Garage Transfer','Garage Expert'][stage - 5] : map === 4 && stage >= 5 ? ['Hill Approach','Scenic Bay','Switchback','Summit Transfer','Summit Parking'][stage - 5] : lessons[stage],
    start: {x: stage === 2 ? 4.6 : stage === 0 ? 0 : (stage % 2 ? -4 : 4), z: -6 - (stage > 5 ? 7 : 0)},
    bay: {x: stage === 0 ? 0 : stage === 2 ? -4 : stage % 2 ? 5 : -5, z: 11 + stage * 2.15, yaw: reverse ? Math.PI : stage === 2 ? Math.PI / 2 : stage === 3 ? -.52 : stage === 7 ? .2 : 0, w: stage === 4 || stage === 9 ? 2.65 : 3.45, l: stage === 2 ? 7.7 : 7.1},
    reverse, par: 32 + stage * 7 + map * 5
  };
});
export type Level = typeof levels[number];
export const controls = {
  throttle: ['Accelerate','KeyW'], brake: ['Brake','KeyS'], left: ['Steer left','KeyA'], right: ['Steer right','KeyD'],
  handbrake: ['Handbrake','Space'], reverse: ['Select reverse','KeyR'], drive: ['Select drive','KeyF'], park: ['Select park','KeyP'],
  neutral: ['Select neutral','KeyN'], camera: ['Change camera','KeyC'], lights: ['Headlights','KeyL'], horn: ['Horn','KeyH'],
  signalL: ['Left indicator','KeyQ'], signalR: ['Right indicator','KeyE'], hazard: ['Hazard lights','KeyX'], ignition: ['Engine start / stop','KeyB'],
  map: ['Map','KeyM'], reset: ['Reset vehicle','KeyV']
} as const;
export type Action = keyof typeof controls;
export type Custom = {color: string; matte: boolean; wheel: number; tint: number; ride: number; plate: string; upgrade: number};
export const defaultCustom = (id: number): Custom => ({
  color: '#' + cars[id][2].toString(16).padStart(6,'0'), matte: false, wheel: 0, tint: .42, ride: 0, plate: id===0?'PARKSHIFT':id===10?'BXD 626':id===11?'LEA 660':'PS ' + String(id + 1).padStart(3,'0'), upgrade: 0
});
type Result = {stars: number; time: number};
export const save = {
  cash: 750, car: 0, level: 0, owned: [0], custom: {} as Record<number, Custom>, results: {} as Record<string, Result>,
  preset: 'medium' as Preset, reverseCam: true, fps: false, adaptive: true, mute: false, engineVolume: .45, effectsVolume: .6,
  ambienceVolume: .25, weather:0, daylight:0, fov:54, keys: {} as Partial<Record<Action, string>>
};
try {
  const previous = localStorage.getItem('parkshift.v1');
  if (previous) Object.assign(save, JSON.parse(previous));
} catch { /* Play continues when browser storage is unavailable. */ }
export function persist() {
  try { localStorage.setItem('parkshift.v1',JSON.stringify(save)); } catch { /* Session remains playable. */ }
}
export const customization = (id = save.car) => save.custom[id] ?? defaultCustom(id);
export const keyLabel = (action: Action) => (save.keys[action] ?? controls[action][1]).replace(/^(Key|Digit)/, '').replace('Arrow','');
