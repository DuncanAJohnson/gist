// A/B census harness for the resting-contact instability.
// See ../../Rapier_Resting_Contact_Evidence.md. Mirrors RapierAdapter's body
// creation (Max combine rules, one shared density for a compound's mass since
// 2026-12-10, sleep disabled) so the only variable is the engine module.
//
//   RAPIER_PATH=<abs path to rapier.mjs> npx tsx census_ab.ts <spriteName> [hz]
//   env: ITERS (default 8), SEAT=collider|box (default box), MU, MASS, V0,
//        SPLIT=area|count (default area = what RapierAdapter ships since 2026-12-10,
//        one density = mass / total area; count = the old even split by part count),
//        BOUNCE_THRESHOLD=<m/s> (default off; added 2026-12-10). Emulates the Box2D /
//        Planck rule that a contact approaching slower than this does not bounce:
//        before each step, a collider whose fastest-descending vertex is slower than
//        the threshold gets restitution 0, otherwise the authored value. On this
//        scene's flat floor the contact normal is vertical, so that is the per-contact
//        rule. Planck's Settings.velocityThreshold is 1 m/s; Rapier has no equivalent.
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

  const partArea = (p:any):number => p.type==='rectangle' ? p.width*p.height : p.type==='circle' ? Math.PI*p.radius**2
    : p.type==='compound' ? p.parts.reduce((t:number,q:any)=>t+partArea(q),0)
    : Math.abs(p.vertices.reduce((t:number,v:any,i:number,a:any[])=>{const q=a[(i+1)%a.length];return t+v.x*q.y-q.x*v.y;},0)/2);
  // --- mirror RapierAdapter.addCollidersForShape exactly ---
  const addColliders = (body:any, s:any, massOverride?:number, density?:number) => {
    const mat = (cd:any) => { cd.setRestitution(s.__rest); cd.setFriction(s.__fric);
      cd.setRestitutionCombineRule(MAX); cd.setFrictionCombineRule(MAX); return cd; };
    if (s.type==='compound') {
      const total = s.parts.reduce((t:number,p:any)=>t+partArea(p),0);
      for (const p of s.parts){
        p.__rest=s.__rest; p.__fric=s.__fric;
        if (massOverride===undefined) addColliders(body,p,undefined);
        else if (process.env.SPLIT==='count') addColliders(body,p,massOverride/s.parts.length);
        else addColliders(body,p,undefined,massOverride/total); // shipped: shared density
      }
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
    if (density!==undefined) cd.setDensity(density);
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
  // Bounce threshold (see header). Body-frame vertices of each collider, so the
  // fastest-descending point can be found from the body's v and ω each step.
  const VT = process.env.BOUNCE_THRESHOLD ? Number(process.env.BOUNCE_THRESHOLD) : undefined;
  const cols:any[] = Array.from({length: b.numColliders()}, (_, i) => b.collider(i));
  const local = ps.map((p:any) => p.type==='polygon' ? p.vertices
    : p.type==='rectangle' ? [{x:-p.width/2,y:-p.height/2},{x:p.width/2,y:-p.height/2},{x:p.width/2,y:p.height/2},{x:-p.width/2,y:p.height/2}] : []);
  let damped = 0, steps = 0;
  const applyThreshold = () => {
    const v=b.linvel(), w=b.angvel(), a=b.rotation(), c=Math.cos(a), sn=Math.sin(a), com=b.worldCom(), t=b.translation();
    cols.forEach((col, i) => {
      let vyMin = v.y;
      for (const q of local[i] ?? []) {
        const rx = t.x + q.x*c - q.y*sn - com.x; // lever arm from the COM, world frame
        vyMin = Math.min(vyMin, v.y + w*rx);
      }
      const slow = -vyMin < VT!;
      col.setRestitution(slow ? 0 : 0.8);
      if (slow) damped++;
    });
    steps += cols.length;
  };
  let yLo=Infinity,yHi=-Infinity,wMax=0;
  for(let f=0;f<601;f++){
    for(let i=0;i<substeps;i++){ if (VT!==undefined) applyThreshold(); world.timestep=substepDt; world.step(); }
    const t=b.translation(); yLo=Math.min(yLo,t.y); yHi=Math.max(yHi,t.y);
    wMax=Math.max(wMax,Math.abs(b.angvel()));
  }
  const t=b.translation(), v=b.linvel();
  // Version from the package beside the module (2026-12-09; the old path test
  // labelled an in-repo 0.21.0 run as 0.19.3).
  // 0.21 keeps rapier.mjs under dist/, so look one level up as well.
  const pj = ['package.json', '../package.json'].map((r) => new URL(r, 'file://' + MODPATH)).find((u) => fs.existsSync(u))!;
  const ver = JSON.parse(fs.readFileSync(pj, 'utf8')).version;
  console.log(`${name.padEnd(20)} rapier${ver} ${String(hz).padStart(4)}Hz it=${iters} mu=${MU} parts=${String(ps.length).padStart(2)}  x@10s=${t.x.toFixed(2).padStart(6)}  vx=${v.x.toFixed(2).padStart(6)}  dY=${(yHi-yLo).toFixed(3)}  |w|max=${wMax.toFixed(2)}`);
})().catch(e=>console.log(`ERR ${process.argv[2]}: ${String(e).slice(0,140)}`));
