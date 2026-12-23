import sys,unicodedata,difflib,json; sys.path.insert(0,'/root/places'); from list import S,L,CAPS
import geonamescache
C=[x for x in geonamescache.GeonamesCache(min_city_population=500).get_cities().values() if x['countrycode']=='IN']
k=lambda s:''.join(c for c in unicodedata.normalize('NFD',s.lower()) if c.isalpha() and c.isascii())
def find(names,adm):
    c=[]
    for x in C:
        if adm and x['admin1code']!=adm: continue
        ks={k(x['name'])}|{k(a) for a in x['alternatenames'] if a.isascii()}
        for i,n in enumerate(names):
            if k(n) and (k(n)==k(x['name']) or k(n) in ks): c.append((i,k(n)!=k(x['name']),-x['population'],x)); break
    return min(c,key=lambda t:t[:3])[3] if c else None
out=[];miss=[]
for st,t in L.items():
    for l in t.split('\n'):
        n,d,a=l.split('|'); a=[q for q in a.split(',') if q]; x=find([n]+a,S[st]); (out if x else miss).append([n,d or n,st,a]+([x['latitude'],x['longitude'],x['population'],x['name']] if x else []))
for l in CAPS.split('\n'):
    n,st,a=l.split('|'); a=[q for q in a.split(',') if q]; x=find([n],None); (out if x else miss).append([n,'',st,a]+([x['latitude'],x['longitude'],x['population'],x['name']] if x else []))
json.dump(out,open('/root/places/out.json','w'))
print(len(out),'MISS',[m[:3] for m in miss])
for o in out: print(o[0],'|',o[7],o[2][:3],o[4],o[5],o[6],end=' ; ')
print({x['admin1code']:x['name'] for x in C if x['population']>200000})
FIX={'Dharwad':(15.4589,75.0078),'Paderu':(18.0793,82.6672),'Virudhunagar':(9.5851,77.9579),'Hanamkonda':(18.0115,79.559),'Kamareddy':(18.3205,78.337),'Mahabubabad':(17.6032,80.0024),'Nagarkurnool':(16.4824,78.3247),'Sircilla':(18.3886,78.8105),'Sangareddy':(17.6194,78.082),'Mahe':(11.7011,75.5364),'Yanam':(16.7333,82.2133)}
for m in miss: out.append(m+[*FIX[m[0]],50000,m[0]])
for o in out:
    if o[0]=='Shamirpet': o[0]='Medchal'
json.dump(out,open('/root/places/out.json','w')); print('\nTOTAL',len(out))
