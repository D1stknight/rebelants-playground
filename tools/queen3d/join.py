import numpy as np,json,sys
o=open('/home/claude/lab/queen.bin','wb'); L=[];a=0
for n in ['head','body','cape','armR','armL','staff']:
    p=np.fromfile(n+'.pts',np.uint8)[4:]; q=np.fromfile(n+'.att',np.float32); t=np.fromfile(n+'.idx',np.uint32); L.append([n,len(p)//12,len(t),a]); o.write(p.tobytes()+q.tobytes()+t.tobytes()); a+=len(p)+q.nbytes+t.nbytes
json.dump(L,open('/home/claude/lab/queen.json','w')); print(L)
