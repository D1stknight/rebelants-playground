// @ts-nocheck
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
export const loader=new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
export const bone=(root,n)=>root.getObjectByName('mixamorig_'+n);
// how the rig holds a sword, learnt from its own mocap: the line from the right fist to the left fist
export function learnGrip(root,clips){
  const mixer=new THREE.AnimationMixer(root), R=bone(root,'RightHand'), L=bone(root,'LeftHand');
  const fist=(s)=>{const o=V(); for(const f of ['Index','Middle','Ring','Pinky']) for(const k of [1,2,3]) o.add(bone(root,`${s}Hand${f}${k}`).getWorldPosition(V())); return o.multiplyScalar(1/12)};
  const knuckle=()=>{const a=V(); for(const f of ['Index','Middle','Ring','Pinky']) a.add(bone(root,`RightHand${f}1`).getWorldPosition(V())); return a.multiplyScalar(.25)};
  const ax=V(), pos=V(), kn=V(), sm=[]; let n=0,m=0; const inv=new THREE.Matrix4();
  for(const c of clips){ const a=mixer.clipAction(c); a.play(); for(let t=0;t<c.duration;t+=1/15){ mixer.setTime(t); root.updateMatrixWorld(true); inv.copy(R.matrixWorld).invert(); const r=fist('Right'), l=fist('Left'), d=r.distanceTo(l); pos.add(r.clone().applyMatrix4(inv)); kn.add(knuckle().applyMatrix4(inv)); m++; sm.push([d,l.clone().sub(r).normalize().transformDirection(inv)]) } a.stop(); }
  // both fists on the hilt; wide sleeves can keep them further apart, then the closest moments count
  const near=sm.some(q=>q[0]>.03&&q[0]<.17)?.17:Math.min(...sm.map(q=>q[0]))+.05; for(const [d,v] of sm) if(d>.03&&d<near){ ax.add(v); n++ }
  mixer.uncacheRoot(root);
  pos.multiplyScalar(1/m); kn.multiplyScalar(1/m); ax.normalize();
  const edge=kn.clone().sub(pos); edge.addScaledVector(ax,-edge.dot(ax)).normalize();
  return {pos,down:ax,edge,samples:n,near};
}
// blade geometry turned so: grip at origin, blade along +Y, edge along +X, length metres
export function normSword(gltf,length,mat){
  gltf.scene.updateMatrixWorld(true); let mesh; gltf.scene.traverse(o=>{if(o.isMesh)mesh=o});
  const g=mesh.geometry.clone(); const src=g.attributes.position, p=new Float32Array(src.count*3), v=V(); for(let i=0;i<src.count;i++){v.fromBufferAttribute(src,i).applyMatrix4(mesh.matrixWorld); v.toArray(p,i*3)} g.setAttribute('position',new THREE.BufferAttribute(p,3));
  g.computeBoundingBox(); const s=g.boundingBox.getSize(V()), c=g.boundingBox.getCenter(V());
  const bins=24, rad=new Float32Array(bins), my=new Float32Array(bins), mz=new Float32Array(bins), cn=new Float32Array(bins);
  for(let i=0;i<src.count;i++){ const x=(p[i*3]-c.x)/s.x+.5, y=p[i*3+1]-c.y, z=p[i*3+2]-c.z, b=Math.min(bins-1,x*bins|0); rad[b]=Math.max(rad[b],Math.hypot(y,z)); my[b]+=y;mz[b]+=z;cn[b]++ }
  let gb=0; for(let b=0;b<bins;b++) if(rad[b]>rad[gb]) gb=b; const hiltLow=gb<bins/2;
  const guard=((gb+.5)/bins-.5)*s.x, sign=hiltLow?1:-1; const grip=guard-sign*.055*s.x/length*1.6;
  const mid=hiltLow?bins*.6|0:bins*.4|0, tipb=hiltLow?bins-2:1, hb=hiltLow?Math.max(0,gb-2):Math.min(bins-1,gb+2);
  const at=(a,b)=>a[b]/Math.max(1,cn[b]); const f=(mid-hb)/(tipb-hb); const oy=at(my,mid)-(at(my,hb)*(1-f)+at(my,tipb)*f), oz=at(mz,mid)-(at(mz,hb)*(1-f)+at(mz,tipb)*f); const e=new THREE.Vector3(0,oy,oz); if(e.length()<1e-5)e.set(0,1,0); e.normalize();
  const X=new THREE.Vector3(sign,0,0), Z=V().crossVectors(e,X); const M=new THREE.Matrix4().makeBasis(e,X,Z).transpose();
  M.multiply(new THREE.Matrix4().makeTranslation(-grip,-(c.y+at(my,hb)),-(c.z+at(mz,hb)))); const k=length/s.x; M.premultiply(new THREE.Matrix4().makeScale(k,k,k));
  const nn=g.attributes.normal; if(nn){const q=new Float32Array(nn.count*3); for(let i=0;i<nn.count;i++){v.fromBufferAttribute(nn,i).transformDirection(mesh.matrixWorld).transformDirection(M).toArray(q,i*3)} g.setAttribute('normal',new THREE.BufferAttribute(q,3))}
  g.attributes.position.applyMatrix4(M); g.computeBoundingBox(); g.computeBoundingSphere();
  const out=new THREE.Mesh(g,mat||mesh.material); out.castShadow=true; return out;
}
export function gripMatrix(gr){ const Y=gr.down.clone().negate(), X=gr.edge.clone(), Z=V().crossVectors(X,Y); return new THREE.Matrix4().makeBasis(X,Y,Z).setPosition(gr.pos) }
export function holdSword(root,sword,gr){ const h=bone(root,'RightHand'); const p=new THREE.Group(); gripMatrix(gr).decompose(p.position,p.quaternion,p.scale); const ws=h.getWorldScale(V()).x; p.scale.setScalar(1/ws); p.add(sword); h.add(p); return p }

// ---------- the second hand. The recorded moves bring the left fist near the hilt, not onto it: here it is turned until the
// weapon runs through the fist, put on the hilt, and its fingers close the way the right hand's do.
const FN=['Thumb','Index','Middle','Ring','Pinky'], Q=()=>new THREE.Quaternion();
/** where a weapon runs through the left fist, in that hand's own space: the right hand's, mirrored through the knuckles */
export function learnLeft(root,gr){ const fr=(s)=>{const L=(n)=>bone(root,s+'Hand'+n).position.clone(),i=L('Index1'),m=L('Middle1'),p=L('Pinky1'),K=i.clone().sub(p),w=K.length();K.normalize();const F=m.clone().addScaledVector(K,-m.dot(K)).normalize(),N=V().crossVectors(K,F);if(s==='Left')N.negate();return {m,K,F,N,w}};
  const R=fr('Right'),L=fr('Left'),d=gr.pos.clone().sub(R.m),y=gr.down.clone().negate(),k=L.w/R.w, mk=(v,f)=>V().addScaledVector(L.K,v.dot(R.K)*f).addScaledVector(L.F,v.dot(R.F)*f).addScaledVector(L.N,v.dot(R.N)*f);
  const rest={}; for(const s of ['Left','Right'])for(const f of FN)for(const j of [1,2,3]){const b=bone(root,s+'Hand'+f+j);if(b)rest[s+f+j]=b.quaternion.clone()} return {pos:L.m.clone().add(mk(d,k)),dir:mk(y,1).normalize(),F:L.F.clone(),fit:(()=>{const Y=mk(y,1).normalize(),Xh=L.F.clone().addScaledVector(Y,-L.F.dot(Y)).normalize(),Z=V().crossVectors(Xh,Y);return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(Xh,Y,Z).transpose())})(),bend:(()=>{const h=bone(root,'LeftHand'),v=h.position.clone().normalize().applyQuaternion(h.quaternion.clone().invert());return Math.atan2(v.dot(L.N),v.dot(L.F))})(),rest} }
export class LeftGrip{ constructor(body,lg,sw){ const B=(n)=>bone(body,n); Object.assign(this,{lg,sw,w:0,arm:B('LeftArm'),fore:B('LeftForeArm'),hand:B('LeftHand'),keep:[]}); this.f=[]; for(const f of FN)for(const j of [1,2,3]){const l=B('LeftHand'+f+j),r=B('RightHand'+f+j);if(l&&r&&lg.rest['Left'+f+j]&&lg.rest['Right'+f+j])this.f.push({l,r,lr:lg.rest['Left'+f+j],ri:lg.rest['Right'+f+j].clone().invert()})} this.all=[this.arm,this.fore,this.hand,...this.f.map(x=>x.l)]; this.sv=this.all.map(()=>Q()); this.on=false }
  /** the mixer only writes what changed since it last wrote: give it back its own pose first */
  undo(){ if(this.on){this.all.forEach((b,i)=>b.quaternion.copy(this.sv[i]));this.on=false} }
  /** lo, hi: where on the handle the fist may sit, in metres along the weapon (negative = below the right hand) */
  apply(dt,ok,lo,hi,calm){ const {arm,fore,hand,sw,lg}=this; if(!ok&&this.w<.01){this.w=0;return} hand.updateWorldMatrix(true,false);sw.updateWorldMatrix(true,false);
    const o=V().setFromMatrixPosition(sw.matrixWorld),y=V(0,1,0).transformDirection(sw.matrixWorld),t0=lg.pos.clone().applyMatrix4(hand.matrixWorld),al=t0.clone().sub(o).dot(y),off=t0.distanceTo(o.clone().addScaledVector(y,Math.min(.05,Math.max(-.45,al)))), want=ok?1-THREE.MathUtils.smoothstep(off,.17,.3):0; this.w+=(want-this.w)*Math.min(1,dt*(want<this.w?16:12)); const w=this.w; if(w<.01)return;
    this.all.forEach((b,i)=>this.sv[i].copy(b.quaternion)); this.on=true;
    const W=(b)=>b.getWorldPosition(V()),A=W(arm),B=W(fore),C=W(hand),hq=hand.getWorldQuaternion(Q()),d0=lg.dir.clone().applyQuaternion(hq); 
    // the fist has one way round the handle, given in the weapon's own space, so nothing can flip over in a swing. That way is found in the
    // guard stance (straight wrist, then 55 degrees on: the knuckles look out and all four fingers show, as in a real two handed grip); in a move it may give by 40
    const wq=sw.getWorldQuaternion(Q()), sc=hand.getWorldScale(V()).x, at=o.clone().addScaledVector(y,Math.min(hi,Math.max(lo,al))), a=A.distanceTo(B),b=B.distanceTo(C), pole0=B.clone().sub(A), flat=(v)=>v.addScaledVector(y,-v.dot(y)), X=V(1,0,0).applyQuaternion(wq), side=V().crossVectors(y,X), wrap=(x)=>Math.atan2(Math.sin(x),Math.cos(x));
    let fd=C.clone().sub(B),nq,E,T2; for(let it=0;it<3;it++){ const len=fd.length(),g=flat(fd.clone()),str=g.length()/len; g.normalize(); let ph=Math.atan2(g.dot(side),g.dot(X))+.96+lg.bend; if(lg.ph0==null){ if(it===2&&calm&&(this.n=(this.n||0)+1)>8)lg.ph0=ph; this.ph=ph }else{ const d=Math.max(-.7,Math.min(.7,wrap(ph-lg.ph0)))*THREE.MathUtils.smoothstep(str,.25,.6), was=this.ph==null?lg.ph0:this.ph0b??this.ph; if(!it)this.ph0b=was; const go=wrap(lg.ph0+d-was),mx=dt*5; ph=this.ph=was+Math.max(-mx,Math.min(mx,go)) }
      const full=wq.clone().multiply(Q().setFromAxisAngle(V(0,1,0),ph)).multiply(lg.fit); nq=hq.clone().slerp(full,w); const T=C.clone().lerp(at.clone().sub(lg.pos.clone().multiplyScalar(sc).applyQuaternion(nq)),w);
      // shoulder and elbow follow: two bones, the elbow keeps the side it is on
      const D=T.sub(A),L=Math.min(D.length(),(a+b)*.999); D.normalize(); const pole=pole0.clone();pole.addScaledVector(D,-pole.dot(D)); if(pole.lengthSq()<1e-7)pole.set(0,-1,0); pole.normalize(); const ca=Math.min(1,Math.max(-1,(a*a+L*L-b*b)/(2*a*L))); E=A.clone().addScaledVector(D,a*ca).addScaledVector(pole,a*Math.sqrt(1-ca*ca)); T2=A.clone().addScaledVector(D,L); fd=T2.clone().sub(E) } this.ph0b=null;
    const set=(n,q)=>{n.quaternion.copy(n.parent.getWorldQuaternion(Q()).invert().multiply(q));n.updateWorldMatrix(false,false)}; const swing=(n,f,t)=>set(n,Q().setFromUnitVectors(f.normalize(),t.normalize()).multiply(n.getWorldQuaternion(Q())));
    swing(arm,B.clone().sub(A),E.clone().sub(A)); fore.updateWorldMatrix(false,false); hand.updateWorldMatrix(false,false); const B2=W(fore),C2=W(hand); swing(fore,C2.sub(B2),T2.clone().sub(B2)); set(hand,nq);
    const q=Q(); for(const x of this.f){ q.copy(x.ri).multiply(x.r.quaternion); q.set(q.x,-q.y,-q.z,q.w); q.premultiply(x.lr); x.l.quaternion.slerp(q,w) } } }
