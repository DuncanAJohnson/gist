// A/B census harness for the resting-contact instability.
// See ../../Rapier_Resting_Contact_Evidence.md. Mirrors RapierAdapter's body
// creation (Max combine rules, even per-part setMass, sleep disabled) so the
// only variable is the engine module.
//
//   RAPIER_PATH=<abs path to rapier.mjs> npx tsx census_ab.ts <spriteName> [hz]
//   env: ITERS (default 8), SEAT=collider|box (default box), MU, MASS, V0
//
// ONE PROCESS PER RUN: two Rapier worlds in one Node process share the
// module-scoped wasm instance and leak bodies across worlds.
import * as fs from 'fs';
import { scaleManifestColliderToShape } from '../../src/physics/shapeHelpers';
import type { ShapeDescriptor } from '../../src/physics/types';

const FIXED_DT = 1/60;
const man = JSON.parse(fs.readFileSync(new URL('../../public/renderables/manifest.json', import.meta.url),'utf8'));
const byName = new Map(((man.items ?? man) as any[]).map(i=>[i.name,i]));

const MODPATH = process.env.RAPIER_PATH!;
const MAX = 3; // CoefficientCombineRule.Max

(async () => {
  const name = process.argv[2], hz = Number(process.argv[3] ?? 480);
  const iters = Number(process.env.ITERS ?? 8);
  const W=5, H=2.4, ppu=16, MASS=Number(process.env.MASS??1200), MU=Number(process.env.MU??0.05), V0=Number(process.env.V0??6);
  const item:any = byName.get(name); if(!item){console.log(`?? ${name}`);return;}
  const [,,vbw,vbh]=item.view_box;
  const shape: ShapeDescriptor = scaleManifestColliderToShape(item.physical_properties.collider,W,H,vbw,vbh,name,false);

  const RAPIER: any = await import(MODPATH);
  await RAPIER.init();
  const world = new RAPIER.World({x:0,y:-9.81});
  world.integrationParameters.numSolverIterations = iters;

  // --- mirror RapierAdapter.addCollidersForShape exactly ---
  const addColliders = (body:any, s:any, massOverride?:number) => {
    const mat = (cd:any) => { cd.setRestitution(s.__rest); cd.setFriction(s.__fric);
      cd.setRestitutionCombineRule(MAX); cd.setFrictionCombineRule(MAX); return cd; };
    if (s.type==='compound') {
      const per = massOverride!==undefined ? massOverride/s.parts.length : undefined;
      for (const p of s.parts){ p.__rest=s.__rest; p.__fric=s.__fric; addColliders(body,p,per); }
      return;
    }
    let cd:any;
    if (s.type==='rectangle') cd = RAPIER.ColliderDesc.cuboid(s.width/2, s.height/2);
    else if (s.type==='circle') cd = RAPIER.ColliderDesc.ball(s.radius);
    else {
      const pts = new Float32Array(s.vertices.length*2);
      s.vertices.forEach((v:any,i:number)=>{pts[i*2]=v.x;pts[i*2+1]=v.y;});
      cd = RAPIER.ColliderDesc.convexHull(pts);
      if(!cd) throw new Error('hull failed');
    }
    mat(cd);
    if (massOverride!==undefined) cd.setMass(massOverride);
    world.createCollider(cd, body);
  };
  const mkBody = (pos:any, s:any, opts:any) => {
    const bd = opts.isStatic ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic();
    bd.setTranslation(pos.x,pos.y);
    if (opts.vel) bd.setLinvel(opts.vel.x,opts.vel.y);
    bd.setCanSleep(false);
    const body = world.createRigidBody(bd);
    s.__rest=opts.restitution; s.__fric=opts.friction;
    addColliders(body, s, opts.mass);
    return body;
  };

  // walls: bottom/left/right, thickness 40/ppu, friction 0 restitution 0 (adapter parity)
  const th=40/ppu, minX=0,minY=0,maxX=800/ppu,maxY=600/ppu, wW=maxX-minX, wH=maxY-minY;
  const wallMat={isStatic:true,friction:0,restitution:0};
  mkBody({x:minX+wW/2,y:minY-th/2},{type:'rectangle',width:wW+th*2,height:th},wallMat);
  mkBody({x:minX-th/2,y:minY+wH/2},{type:'rectangle',width:th,height:wH+th*2},wallMat);
  mkBody({x:maxX+th/2,y:minY+wH/2},{type:'rectangle',width:th,height:wH+th*2},wallMat);

  const ps:any[] = shape.type==='compound'?(shape as any).parts:[shape];
  let yMin=Infinity; for(const p of ps) if(p.type==='polygon') for(const v of p.vertices) yMin=Math.min(yMin,v.y);
  const seatY = process.env.SEAT==='collider' ? -yMin : H/2;
  const b = mkBody({x:3,y:seatY}, shape, {mass:MASS,friction:MU,restitution:0.8,vel:{x:V0,y:0},isStatic:false});

  const substeps = Math.max(1, Math.round(FIXED_DT/(1/hz))), substepDt = FIXED_DT/substeps;
  let yLo=Infinity,yHi=-Infinity,wMax=0;
  for(let f=0;f<601;f++){
    for(let i=0;i<substeps;i++){ world.timestep=substepDt; world.step(); }
    const t=b.translation(); yLo=Math.min(yLo,t.y); yHi=Math.max(yHi,t.y);
    wMax=Math.max(wMax,Math.abs(b.angvel()));
  }
  const t=b.translation(), v=b.linvel();
  const ver = MODPATH.includes('rapier021') ? '0.21.0' : '0.19.3';
  console.log(`${name.padEnd(20)} rapier${ver} ${String(hz).padStart(4)}Hz it=${iters} mu=${MU} parts=${String(ps.length).padStart(2)}  x@10s=${t.x.toFixed(2).padStart(6)}  vx=${v.x.toFixed(2).padStart(6)}  dY=${(yHi-yLo).toFixed(3)}  |w|max=${wMax.toFixed(2)}`);
})().catch(e=>console.log(`ERR ${process.argv[2]}: ${String(e).slice(0,140)}`));
