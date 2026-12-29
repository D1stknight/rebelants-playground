import sys,numpy as np
from skimage.measure import marching_cubes
n=sys.argv[1]; f=open(n+'.vol','rb'); h=np.fromfile(f,np.int32,3); m=np.fromfile(f,np.float32,4); d=np.fromfile(f,np.float32).reshape(h[1],h[2],h[0])
d=np.pad(d,1,constant_values=.05); v,t,_,_=marching_cubes(d,0.); v=(v-1)*m[3]; p=np.stack([v[:,2]+m[0],v[:,0]+m[1],v[:,1]+m[2]],1).astype(np.float32)
open(n+'.pts','wb').write(np.int32(len(p)).tobytes()+p.tobytes()); t.astype(np.uint32).tofile(n+'.idx')
