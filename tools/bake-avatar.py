"""Bake the CC0 MakeHuman fitting assets. Requires Python, NumPy, SciPy, Pillow.
Input is packages/mh_characters/assets in lolgg313/Heaven3D, commit
14bc4c5084beaecfbfef8efc1218c875c00028a1. See docs/fitting.md.
"""
import json
from pathlib import Path
import re
import struct
import sys
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

root = Path(sys.argv[1])
target = Path("app/src/main/assets")
catalog = json.loads((root / "catalog.json").read_text(encoding="utf-8"))
core = np.load(root / "core.npz", allow_pickle=False)
vertices = core["base_v"].astype(float)
body = core["body_src"][core["body_tris"]]
weights = core["w_val"].astype(float)
weights /= weights.sum(axis=1, keepdims=True)
bones = core["w_idx"]
chunks = []

def read(path):
    full = root / path
    return full if full.exists() else root / Path(path).name

def part(name):
    d = np.load(read("parts/"+name+".npz"), allow_pickle=False)
    ref = d["ref"]
    w = d["w"].astype(float)
    w /= w.sum(axis=1, keepdims=True)
    offsets = d["off"].astype(float)
    for k, (i, j, length) in enumerate(d["scale"]):
        if d["has_scale"][k]:
            offsets[:, k] *= abs(vertices[int(i), k]-vertices[int(j), k])/length
    p = (vertices[ref]*w[:, :, None]).sum(axis=1) + offsets
    wi = bones[ref].reshape(len(p), -1)
    val = (weights[ref]*w[:, :, None]).reshape(len(p), -1)
    return p, wi, val, d

def basis(direction, hint):
    axis = direction / np.linalg.norm(direction)
    side = np.cross(axis, hint)
    side /= np.linalg.norm(side)
    return np.stack((axis, np.cross(side, axis), side))

def articulate(points, wi, val):
    # Linear blend skinning in the bind pose. The same bone transforms apply
    # to the garment and the arm. Preserve the authored finger spacing.
    p = points.copy()
    sign = np.where(p[:,0]<0, -1, 1)
    p[:,0] *= sign
    labels = np.where(wi>=29, wi-23, wi)
    def weight(a,b):
        return (val*((labels>=a)&(labels<=b))).sum(axis=1)
    a, b, c = weight(7,7), weight(11,11), weight(12,27)
    # Shoulder, elbow, wrist, centre of middle knuckle in the source skeleton.
    A = np.array([1.6771,5.2458,.146])
    B = np.array([3.1294,3.4932,.132])
    C = np.array([4.3118,2.4518,1.7566])
    D = np.array([4.6083,1.8861,2.479])
    finger = np.array([-.25,.2664,.5203])
    U,V,W = np.array([[18.25,139.5,-.35],[24.6,112.5,-2.5],[26.8,88.6,4.55]])
    def pose(o,end,start,dest,src_hint,dst_hint,r):
        start_axis = basis(end-o, src_hint)
        final_axis = basis(dest-start, dst_hint)
        scale = np.linalg.norm(dest-start)/np.linalg.norm(end-o)
        return start+((p-o)@start_axis.T*[scale,r,r])@final_axis
    upper = pose(A,B,U,V,[0,0,1],[0,0,1],10.7)
    lower = pose(B,C,V,W,finger,[0,0,1],10.1)
    hand = pose(C,D,W,W+[-.42,-9.45,1.46],finger,[-.14,0,1],10.3)
    torso = p*[10.7,10.48,10.9]+[0,85.5,-4.38]
    mix = a+b+c
    q = torso*(1-mix[:,None]) + upper*a[:,None] + lower*b[:,None] + hand*c[:,None]
    q[:,0] *= sign
    return q, mix

def save(name,p,tris,extra,keep=None):
    if keep is not None:
        tris = tris[keep[tris].all(axis=1)]
    idx, remap = np.unique(tris.reshape(-1),return_inverse=True)
    data = np.column_stack((p[idx]*100,extra[idx]*10000))
    assert np.isfinite(data).all() and np.abs(data).max()<32767
    chunks.append(struct.pack("<16sII",name.encode(),len(idx),len(tris)))
    chunks.append(data.round().astype("<i2").tobytes())
    chunks.append(remap.astype("<u2").tobytes())
    print(name, len(idx),len(tris))

def cavity(p, tri, radius):
    # Bake short-range ambient occlusion into creases once at build time.
    n = np.zeros_like(p)
    a,b,c = p[tri].transpose(1,0,2)
    cross = np.cross(b-a,c-a)
    for i in range(3):
        np.add.at(n,tri[:,i],cross)
    n /= np.maximum(1e-8,np.linalg.norm(n,axis=1))[:,None]
    dist,j = cKDTree(p).query(p, k=40)
    delta = p[j]-p[:,None,:]
    proj = (delta*n[:,None,:]).sum(axis=2)
    occ = np.maximum(0,proj/np.maximum(dist,.001)-.06)*np.exp(-dist/radius)
    return np.maximum(.5,1-occ.mean(axis=1)*2.75)

posed, arm = articulate(vertices,bones,weights)
keep = (arm>.43)&(vertices[:,0]>0)
# Only exposed arms and lower legs are retained in the runtime package.
ao = cavity(posed,body,2.9)
save("arm",posed,body,np.column_stack([arm,ao]),keep)
# Cluster vertices on the small screen. Keep the high-detail wrist and
# finger groups separate so neighbouring fingers do not fuse together.
tri = body[keep[body].all(axis=1)]
src, remap = np.unique(tri.reshape(-1),return_inverse=True)
grid = np.column_stack([np.rint(posed[src]/.67),bones[src,0]])
_,groups = np.unique(grid,axis=0,return_inverse=True)
groups=groups.reshape(-1)
features=np.column_stack([posed[src],arm[src],ao[src]])
mean=np.stack([np.bincount(groups,weights=c)/np.bincount(groups) for c in features.T],axis=1)
small=groups[remap].reshape(-1,3)
small=small[(np.diff(np.sort(small,axis=1),axis=1)>0).all(axis=1)]
save("armSmall",mean[:,:3],small,mean[:,3:])
q = vertices*[10.65,10.5,10.5]+[0,85,-2.9]
q[:,0] -= np.interp(q[:,1],[5,46,80],[11,6.1,2.4])
q[:,2] += np.interp(q[:,1],[6,30,46,74],[2.5,-.8,1.2,.3])
leg = (vertices[:,0]>0)&(q[:,1]<74)&(q[:,1]>7)&(arm<.1)
save("leg",q,body,np.column_stack([arm,ao]),leg)

for name,source in (("tee","elvs_crude_t-shirt_male"),("polo","namuhekam_male_polo_shirt"),
                    ("sweater","toigo_fisherman_sweater"),("wool","toigo_wool_pants")):
    p,wi,val,d = part(source)
    tri = d["src"][d["tris"]]
    q,arm = articulate(p,wi,val)
    if name=="wool":
        q = p*[10.65,10.5,10.5]+[0,85,-2.9]
        q[:,0] -= np.sign(q[:,0])*np.interp(q[:,1],[5,46,80,87],[11,6.1,2.4,0])
        q[:,2] += np.interp(q[:,1],[6,30,46,74],[2.5,-.8,1.2,.3])
    if name=="tee":
        # Close the wide neckline into a crew neck. Diffuse the displacement
        # through neighbouring rings, leaving the sleeve edges and hem intact.
        edges=np.concatenate([tri[:,[0,1]],tri[:,[1,2]],tri[:,[2,0]]])
        pairs,n=np.unique(np.sort(edges,axis=1),axis=0,return_counts=True)
        border=np.unique(pairs[n==1])
        neck=border[q[border,1]>133]
        angle=np.arctan2(q[neck,0],q[neck,2]+1.45)
        rest=np.column_stack((7.5*np.sin(angle),148.3-2.25*np.cos(angle),7*np.cos(angle)-.86))
        delta=np.zeros_like(q)
        idx=np.concatenate([pairs[:,0],pairs[:,1]])
        other=np.concatenate([pairs[:,1],pairs[:,0]])
        counts=np.maximum(1,np.bincount(idx,minlength=len(q)))
        for _ in range(16):
            delta[neck]=rest-q[neck]
            average=np.zeros_like(q)
            np.add.at(average,idx,delta[other])
            delta=average/counts[:,None]*.91
        delta[neck]=rest-q[neck]
        q+=delta
    save(name,q,tri,np.column_stack((arm,cavity(q,tri,4.5))))

hair = []
for i,name in enumerate(["short01","short04","afro01","bob02","ponytail01","long01"]):
    p,_,_,d = part(name)
    save("cut"+str(i),p[d["src"]]*10-[0,72.84,6.48],d["tris"],d["uv"].astype(float))
    mat = catalog["parts"]["hair/"+name]["materials"][0]
    # Pack alpha and relative luminance, with the original OBJ orientation.
    tex = np.asarray(Image.open(read(mat["diffuse"])).convert("RGBA"))[::-1].astype(float)
    h,w,_=tex.shape
    alpha=tex[:,:,3]
    lum=tex[:,:,:3].mean(axis=-1)
    lum=128*lum/max(1,np.median(lum[alpha>100]))
    data=np.stack([lum.clip(0,255),alpha],axis=-1)
    hair.append(data.reshape(256,h//256,256,w//256,2).mean(axis=(1,3)).round().astype("u1").tobytes())

# The facial surface already has compact geometry. Sample only its vertices.
coords=(target/"head-data.js").read_text(encoding="utf-8").split("Int16Array([")[1].split("])")[0]
head=np.array([int(x) for x in re.findall(r"-?\d+",coords)]).reshape(-1,3)/1000+[0,7.284,.648]
ids=cKDTree(vertices).query(head)[1]
uv=np.zeros((len(vertices),2))
uv[core["body_src"]]=core["body_uv"]
uv=uv[ids]
colours=[]
for variant in ["young_caucasian_female","young_caucasian_male"]:
    tex=np.asarray(Image.open(read(catalog["skins"][variant]["diffuse"])).convert("RGB"))
    h,w,_=tex.shape
    samples=tex[((1-uv[:,1])*(h-1)).round().astype(int),(uv[:,0]*(w-1)).round().astype(int)]
    colours.append(samples/np.array([228,165,134]))
colour=np.mean(colours,axis=0).clip(.49,1.23)
headAO=cavity(vertices,body,.18)[ids]
shade=(colour*np.sqrt(headAO[:,None])*180).round().astype("u1")
(target/"avatar.bin").write_bytes(struct.pack("<II",3801,len(hair))+b"".join(chunks)+shade.tobytes())
(target/"groom.bin").write_bytes(b"".join(hair))
