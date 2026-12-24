// @ts-nocheck
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
export const loader=new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const V=()=>new THREE.Vector3();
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
