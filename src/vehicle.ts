import R from '@dimforge/rapier3d-compat';
import {cars,type Custom,type Preset} from './catalog';
import {makeAurum} from './aurum';
import {makePlayerCar,playerCarLoadError} from './playerCar';

import {makeFleetCar} from './fleet';

export function makeCar(id:number,tune:Custom,lite=false,preset:Preset='medium',variant?:string) {
  if(id===0&&!variant){
    const player=makePlayerCar(tune,preset,lite);
    if(player.missing){
      console.warn('[ParkShift] player-car.glb is missing or failed to load:',playerCarLoadError()?.message);
      const aurum=makeAurum(tune,preset,lite);
      return {...aurum,driverSide:1,missing:true,loadError:playerCarLoadError(),
        assetModel:()=>aurum.countVisualTriangles()>0?'aurum':null,
        setCockpit:undefined,setPaint:undefined,updateBody:undefined};
    }
    return {...player,driverSide:1,assetModel:()=>'player-car',
      setCockpit:undefined,setPaint:player.setPaint,updateBody:undefined};
  }
  return makeFleetCar(id,tune,lite,preset,variant);
}

export type CarModel=ReturnType<typeof makeCar>;

export const STEP=1/60;
export const chassisHeight=.39;
export function makePhysics(world:R.World,car:CarModel,id:number,tune:Custom,x:number,y:number,z:number) {
  const data=cars[id];
  const desc=R.RigidBodyDesc.dynamic().setTranslation(x,y+chassisHeight,z).setCcdEnabled(true).setLinearDamping(.07).setAngularDamping(2.6).setCanSleep(false);
  const body=world.createRigidBody(desc);
  const collider=world.createCollider(R.ColliderDesc.roundCuboid(car.width*.46,.205,car.length*.47,.045).setMass(data[6]).setTranslation(0,.12,0).setFriction(.7).setRestitution(.07).setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(140),body);
  const rig=world.createVehicleController(body);
  rig.indexUpAxis=1;
  rig.setIndexForwardAxis=2;
  const anchorY=.08;
  const rest=.15+tune.ride;
  for(const [i,wheel] of car.wheels.entries()) {
    rig.addWheel({x:wheel.x,y:anchorY,z:wheel.z},{x:0,y:-1,z:0},{x:-1,y:0,z:0},rest,car.radius);
    rig.setWheelSuspensionStiffness(i,34);
    rig.setWheelSuspensionCompression(i,4.7);
    rig.setWheelSuspensionRelaxation(i,5.1);
    rig.setWheelMaxSuspensionTravel(i,.15);
    rig.setWheelMaxSuspensionForce(i,data[6]*11);
    rig.setWheelFrictionSlip(i,2.65);
    rig.setWheelSideFrictionStiffness(i,1.05);
  }
  return {body,collider,rig,anchorY,rest,torque:data[7]*(1+tune.upgrade*.10),maxSteer:data[8],mass:data[6]};
}
