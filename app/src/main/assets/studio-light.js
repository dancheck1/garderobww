// GGX specular, wrapped key, sky fill and a soft rim. All lighting takes place
// in linear space. A single opaque pass covers skin, fabric, hardware and print.
export const wardrobeVertex = `#version 300 es
precision highp float;
in vec3 position;
in vec3 normal;
in vec4 color;
in vec4 weave;
uniform mat4 modelViewMatrix, projectionMatrix;
uniform mat3 normalMatrix;
out vec3 N, P, dye;
out vec4 fabric;
flat out int kind, panelId;
out float garmentZ;
void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*p;
  N=normalize(normalMatrix*normal);
  P=p.xyz;
  dye=color.rgb;
  fabric=weave;
  kind=int(color.w+.5)%8;
  panelId=int(color.w+.5)/8;
  garmentZ=position.z;
}`

export const wardrobeFragment = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray swatches;
uniform sampler2D artwork;
uniform vec4 photoFit[4];
uniform float detail;
in vec3 N, P, dye;
in vec4 fabric;
flat in int kind, panelId;
in float garmentZ;
out vec4 pixel;

float gloss(vec3 n,vec3 l,float r){
  vec3 h=normalize(l+vec3(0.,0.,1.));
  float nh=max(dot(n,h),0.), nl=max(dot(n,l),0.), nv=max(n.z,.002);
  float a2=r*r*r*r;
  float d=nh*nh*(a2-1.)+1.;
  float k=(r+1.)*(r+1.)*.125;
  float masking=mix(nv,1.,k)*mix(nl,1.,k);
  return min(1.,.04*a2*nl/(4.*d*d*masking+.0001));
}
void main(){
  vec3 n=normalize(N);
  if(n.z<0.) n=-n;
  vec3 albedo=dye*dye;
  bool cloth=kind>0&&kind<=4;
  bool skin=kind==5;
  float rough=skin?.62:kind==7?.32:.77;
  float spec=skin?.34:kind==7?1.12:.45;
  float sheen=0.;
  float tile=kind==3?24.:kind==2?35.:kind==4?54.:32.;
  vec2 st=fabric.xy/tile;
  vec3 px=dFdx(P), py=dFdy(P);
  vec2 sx=dFdx(st),sy=dFdy(st);
  if(cloth){
    if(detail>0.){
      vec4 f=textureGrad(swatches,vec3(st,float(kind-1)),sx,sy);
      float strength=kind==2?.93:kind==4?.44:.68;
      float tint=clamp(f.b*2.,.57,1.46);
      albedo*=mix(1.,tint*tint,strength);
      rough=clamp(mix(kind==4?.44:.76,f.a,.44),.32,.94);
      if(detail>1.){
        vec3 a=cross(py,n), b=cross(n,px);
        vec3 t=a*sx.x+b*sy.x, u=a*sx.y+b*sy.y;
        float len=inversesqrt(max(max(dot(t,t),dot(u,u)),.000000001));
        vec2 grad=(f.xy*2.-1.)*strength;
        n=normalize(n+(t*grad.x+u*grad.y)*len);
      }
    }
    spec=kind==4?1.:.34;
    sheen=kind==3?.115:kind==4?.016:.056;
    if(panelId>0){
      // A back photo is taken facing the back, so its horizontal axis is
      // reversed in garment coordinates. Keep the two sides isolated at seams.
      float rear=step(garmentZ,0.);
      float u=.5+.5*mix(fabric.z,-fabric.z,rear);
      vec4 f=photoFit[panelId-1];
      vec2 fit=mix(f.xy,f.zw,rear);
      vec2 xy=(vec2(u,fabric.w-fit.y)-.5)/max(.5,fit.x)+.5;
      vec2 stp=clamp(xy,.002,.998);
      vec2 uv=vec2((stp.x+rear)*.5,(4.-float(panelId)+stp.y)*.25);
      vec4 panel=texture(artwork,uv);
      float seam=smoothstep(.35,3.8,abs(garmentZ));
      albedo=mix(albedo,panel.rgb*panel.rgb,panel.a*seam*.94);
    }
  }
  if(kind==6){
    float hair=sin(fabric.x*456.+fabric.y*7.5)*.045;
    albedo*=1.+hair;
    spec=.6;
    sheen=.047;
  }
  vec3 left=normalize(vec3(-.69,.86,.63));
  vec3 right=normalize(vec3(.81,.25,.58));
  vec3 back=normalize(vec3(.67,.6,-.64));
  float wrap=skin?.27:.1;
  float key=clamp((dot(n,left)+wrap)/(1.+wrap),0.,1.);
  float fill=max(dot(n,right),0.);
  float rim=max(dot(n,back),0.);
  float grazing=pow(max(0.,1.-n.z),3.);
  vec3 light=mix(vec3(.155,.147,.165),vec3(.39,.414,.48),n.y*.5+.5);
  light+=vec3(1.,.941,.862)*(.97*key)+vec3(.196,.221,.28)*fill;
  light+=vec3(.92,.878,.827)*rim;
  vec3 lit=albedo*light;
  lit+=spec*(vec3(1.,.962,.913)*gloss(n,left,rough)+vec3(.43,.48,.59)*gloss(n,right,rough));
  lit+=grazing*(sheen*(.52+key)+.088*rim);
  if(skin)lit+=vec3(.057,.012,.007)*grazing*key;
  // Soft shoulder retains the weave and stitch detail on white garments.
  vec3 excess=max(vec3(0.),lit-.76);
  lit=min(lit,vec3(.76))+.24*excess/(excess+.24);
  pixel=vec4(sqrt(max(lit,vec3(0.))),1.);
}`

// Adaptive resolution is based on sustained motion only, not wall-clock delays
// between interactions. Separate up/down thresholds keep a stable frame time.
export function fittingQuality({cores=4,memory=4,ratio=1}={}) {
  let auto=memory<=2||cores<=2?0:cores>=8&&memory>=6?2:1
  let fixed=0,previous=0,count=0,total=0
  const get=()=>fixed?fixed-1:auto
  function reset(){previous=0;count=total=0}
  return {
    get,
    set(mode){if(mode!==fixed){fixed=mode;reset()}},
    pause:reset,
    frame(time) {
      if(fixed) return false
      const elapsed=time-previous
      previous=time
      if(elapsed<4 || elapsed>170){count=total=0;return false}
      total+=elapsed
      if(++count<12)return false
      const mean=total/count,old=auto
      if(mean>32 && auto>0)auto--
      else if(count>=36 && mean<19 && memory>=4 && cores>=4 && auto<2)auto++
      if(auto!==old||count>=36){count=total=0}
      return old!==auto
    },
    size(width,height) {
      const mode=get()
      const scale=Math.min(ratio,[1.05,1.65,2.25][mode],
        Math.sqrt([280000,620000,1240000][mode]/Math.max(1,width*height)))
      return [Math.max(1,Math.floor(width*scale)),Math.max(1,Math.floor(height*scale))]
    },
  }
}
