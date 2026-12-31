import numpy as np
from PIL import Image
from scipy import ndimage as nd
H='/Users/robbmorgan/WorkSpace/GitHub/robbmorgan.com/artifacts/apartment/bedroom/'
im=Image.open(H+'map-photo.jpg').convert('RGB'); a=np.asarray(im).astype(float); print(a.shape)
G=nd.gaussian_filter; h,w=a.shape[:2]; l=a@[.3,.59,.11]
# the light on the paper: from the SEA (the pale, unprinted paper), carried smoothly across the land
hi=nd.percentile_filter(nd.zoom(l,.125,order=1),88,size=41); hi=nd.zoom(hi,(h/hi.shape[0],w/hi.shape[1]),order=1)
sea=(l>hi*.86)&(nd.uniform_filter(np.abs(l-G(l,2)),7)<5); sea=nd.binary_erosion(sea,iterations=3)
def light(c,s):
    n=np.zeros((h,w)); d=np.zeros((h,w))
    small=lambda z:nd.zoom(nd.uniform_filter(z,8),.125,order=0)
    N,D=small(c*sea),small(sea.astype(float)); o=None
    for q in (6,12,25,50,100):
        k=G(N,q)/np.maximum(G(D,q),1e-5); ok=np.clip((G(D,q)-.08)/.15,0,1); o=(k,ok) if o is None else o; 
        if q==6: out,left=k*ok,1-ok
        else: out,left=out+left*ok*k,left*(1-ok)
    out+=left*k; out=G(out,s); return nd.zoom(out,(h/out.shape[0],w/out.shape[1]),order=1)
L=np.dstack([light(a[...,k],9) for k in range(3)])
flat=a/L*np.array([214,204,187.]); flat=np.clip(flat,0,255)
Image.fromarray(flat.astype('uint8')).save(H+'map-flat.png'); o=Image.new('RGB',(1600,460)); o.paste(im.resize((798,449)),(0,0)); o.paste(Image.fromarray(flat.astype('uint8')).resize((798,449),Image.LANCZOS),(802,0)); o.save('/private/tmp/claude-501/bd/map.png')
