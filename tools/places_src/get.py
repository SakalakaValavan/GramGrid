import fsspec,numpy as np,json,time,sys,os
from concurrent.futures import ThreadPoolExecutor,as_completed
from omfiles import OmFileReader
N=1280;dy=180/(2*N+.5);P=json.load(open('out.json'))
def cell(la,lo):
    y=round(N-1-((la-dy/2)/dy));nx=20+4*y;return 2*y*y+18*y+round(lo/(360/nx))%nx
I=[cell(p[4],p[5]) for p in P]
V=['shortwave_radiation','direct_radiation','temperature_2m','wind_u_component_10m','wind_v_component_10m','cloud_cover']
def rd(v,c):
    f=f'raw/{v}_{c}.npy'
    if os.path.exists(f): return 0
    t=time.time()
    for k in range(4):
        try:
            fs=fsspec.filesystem('s3',anon=True,client_kwargs={'region_name':'us-west-2'},skip_instance_cache=True)
            r=OmFileReader.from_fsspec(fs,f'openmeteo/data/ecmwf_ifs/{v}/chunk_{c}.om');s=r.shape
            g=lambda i:np.asarray(r[(0,i,slice(None))] if len(s)==3 else r[(i,slice(None))]).ravel()
            np.save(f,np.stack([g(i) for i in I]).astype('f4'));return time.time()-t
        except Exception as e: err=e;time.sleep(1)
    return repr(err)
if __name__=='__main__':
    os.makedirs('raw',exist_ok=True);T=[(v,c) for v in V for c in range(973,991)][:int(sys.argv[1])]
    with ThreadPoolExecutor(int(sys.argv[2])) as ex:
        F={ex.submit(rd,*a):a for a in T}
        for i,q in enumerate(as_completed(F)): print(i,F[q],q.result(),flush=True)
