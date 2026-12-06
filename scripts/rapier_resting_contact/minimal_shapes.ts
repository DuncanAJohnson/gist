// The NEGATIVE result: five synthetic shapes that do NOT reproduce the bug, on
// EITHER engine version. This is reason 3 in the dossier's "Why this was not
// filed" — there is no minimal synthetic repro, so an upstream report has to
// embed real sprite vertices (see repro.mjs).
//
// Tried: a single cuboid; two cuboids with exactly coplanar bottoms; two cuboids
// offset vertically by 1 mm; three cuboids (three separate footprints); and a
// single convex polygon with a shallow curved bottom. All clean at 480 Hz / 8
// iters with a 2 mm drop and e = 0.8, on core 0.30 AND core 0.36.
//
// Keep this: it is what stops the next session from re-deriving the same dead end,
// and it bounds the problem — the failure needs real irregular geometry, not just
// "more than one contact point" or "a curved bottom".
//
//   RAPIER_PATH=<abs path to rapier.mjs> npx tsx minimal_shapes.ts <variant> [hz]
//   npx tsx minimal_shapes.ts            # lists the variants
//   env: ITERS (default 8), DROP (metres, default 0.002), E (default 0.8)

const MODPATH = process.env.RAPIER_PATH!;
const MAX = 3;
type Part = {hw:number;hh:number;x:number;y:number} | {poly:[number,number][]};
const VARIANTS: Record<string,Part[]> = {
  // control: one cuboid, flat bottom
  'V1_single_cuboid':            [{hw:2.5,hh:1.2,x:0,y:0}],
  // two cuboids, bottoms exactly coplanar
  'V2_two_cuboids_coplanar':     [{hw:1.0,hh:1.2,x:-1.3,y:0},{hw:1.0,hh:1.2,x:1.3,y:0}],
  // two cuboids, right one 1 mm lower
  'V3_two_cuboids_1mm_offset':   [{hw:1.0,hh:1.2,x:-1.3,y:0},{hw:1.0,hh:1.2,x:1.3,y:-0.001}],
  // three cuboids = three separate footprints
  'V4_three_cuboids':            [{hw:0.6,hh:1.2,x:-1.7,y:0},{hw:0.6,hh:1.2,x:0,y:0},{hw:0.6,hh:1.2,x:1.7,y:0}],
  // single convex polygon with a shallow CURVED bottom (no decomposition at all)
  'V5_single_curved_bottom':     [{poly:[[-2.5,1.2],[2.5,1.2],[2.5,-1.0],[1.25,-1.18],[0,-1.2],[-1.25,-1.18],[-2.5,-1.0]]}],
};
(async () => {
  const which = process.argv[2], hz = Number(process.argv[3] ?? 480);
  const iters = Number(process.env.ITERS ?? 8);
  const DROP = Number(process.env.DROP ?? 0.002);   // metres of free fall before contact
  const E = Number(process.env.E ?? 0.8);
  const parts = VARIANTS[which]; if(!parts){console.log('variants: '+Object.keys(VARIANTS).join(' '));return;}
  const R:any = await import(MODPATH); await R.init();
  const world = new R.World({x:0,y:-9.81});
  world.integrationParameters.numSolverIterations = iters;
  const mat=(cd:any,f:number,e:number)=>{cd.setRestitution(e);cd.setFriction(f);
    cd.setRestitutionCombineRule(MAX);cd.setFrictionCombineRule(MAX);return cd;};
  // fixed floor
  const fd=R.RigidBodyDesc.fixed().setTranslation(25,-1.25); fd.setCanSleep(false);
  const floor=world.createRigidBody(fd);
  world.createCollider(mat(R.ColliderDesc.cuboid(60,1.25),0,0),floor);
  // dynamic body: lowest point sits DROP above y=0
  let lowest=0;
  for(const p of parts) lowest=Math.min(lowest,'poly' in p?Math.min(...p.poly.map(v=>v[1])):p.y-p.hh);
  const bd=R.RigidBodyDesc.dynamic().setTranslation(3,-lowest+DROP).setLinvel(6,0);
  bd.setCanSleep(false);
  const body=world.createRigidBody(bd);
  const per=1200/parts.length;
  for(const p of parts){
    let cd:any;
    if('poly' in p){ const f=new Float32Array(p.poly.length*2); p.poly.forEach((v,i)=>{f[i*2]=v[0];f[i*2+1]=v[1];}); cd=R.ColliderDesc.convexHull(f); }
    else { cd=R.ColliderDesc.cuboid(p.hw,p.hh); cd.setTranslation(p.x,p.y); }
    mat(cd,0.05,E); cd.setMass(per); world.createCollider(cd,body);
  }
  const sub=Math.max(1,Math.round((1/60)/(1/hz))), dt=(1/60)/sub;
  let yLo=Infinity,yHi=-Infinity,wMax=0;
  for(let f=0;f<601;f++){ for(let i=0;i<sub;i++){world.timestep=dt;world.step();}
    const t=body.translation(); yLo=Math.min(yLo,t.y);yHi=Math.max(yHi,t.y); wMax=Math.max(wMax,Math.abs(body.angvel())); }
  const t=body.translation(), v=body.linvel();
  const ver=MODPATH.includes('rapier021')?'0.21.0':'0.19.3';
  const ana=3+6*10-0.5*0.05*9.81*100;
  console.log(`${which.padEnd(28)} r${ver} ${String(hz).padStart(4)}Hz it=${String(iters).padStart(2)} e=${E} drop=${(DROP*1000).toFixed(0)}mm  x@10s=${t.x.toFixed(2).padStart(6)} (analytic ${ana.toFixed(2)})  vx=${v.x.toFixed(2).padStart(6)}  dY=${(yHi-yLo).toFixed(3)} |w|=${wMax.toFixed(2)}`);
})().catch(e=>console.log(`ERR: ${String(e).slice(0,160)}`));
