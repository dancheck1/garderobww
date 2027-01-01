// GGX specular, wrapped key, sky fill and a soft rim. All lighting takes place
// in linear space. A single opaque pass covers skin, fabric, hardware and print.
export const wardrobeVertex = `#version 300 es
precision highp float;
in vec3 position;
in vec3 normal;
in vec4 color;
in vec4 weave, sleeveMap;
uniform mat4 modelViewMatrix, projectionMatrix;
uniform mat3 normalMatrix;
uniform float breath, bodyHeight;
uniform vec4 baseLight;
out vec3 N, P, dye;
out vec4 fabric;
flat out int kind, panelId;
out float garmentZ, panelLight;
out vec4 sleeveUV;
void main(){
  vec3 point=position;
  float lift=smoothstep(.53,.79,point.y/bodyHeight);
  float chest=lift*(1.-smoothstep(bodyHeight-35.,bodyHeight-23.,point.y));
  point.y+=breath*(lift*.24+chest*.17);
  point.z*=1.+.017*chest*breath;
  point.x*=1.+.004*chest*breath;
  vec4 p=modelViewMatrix*vec4(point,1.);
  gl_Position=projectionMatrix*p;
  N=normalize(normalMatrix*normal);
  P=p.xyz;
  dye=color.rgb;
  fabric=weave;
  kind=int(color.w+.5)%8;
  panelId=int(color.w+.5)/8;
  garmentZ=position.z;
  sleeveUV=sleeveMap;
  panelLight=1.;
  float luminance=panelId==1?baseLight.x:panelId==2?baseLight.y:panelId==3?baseLight.z:baseLight.w;
  if(panelId>0&&luminance>.005){
    float value=dot(dye,vec3(.299,.587,.114))/luminance;
    panelLight=clamp(value*value,.27,1.22);
  }
  if(kind==6&&weave.z>.5){
    vec3 radial=vec3(position.x,position.y-bodyHeight+11.,position.z);
    float crown=smoothstep(-7.,.5,radial.y);
    N=normalize(mix(N,normalize(normalMatrix*radial),crown*(weave.z==3.?.86:.33)));
  }
}`

export const wardrobeFragment = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray swatches,groom;
uniform sampler2D artwork;
uniform vec4 photoFit[4];
uniform vec3 photoTune[8];
uniform vec4 photoDye[24];
uniform float detail, lighting;
in vec3 N, P, dye;
in vec4 fabric;
flat in int kind, panelId;
in float garmentZ, panelLight;
in vec4 sleeveUV;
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
  float rough=skin?.65:kind==7?.32:.77;
  float spec=skin?.29:kind==7?1.12:.45;
  float sheen=0.;
  float tile=kind==3?24.:kind==2?35.:kind==4?54.:32.;
  vec2 st=fabric.xy/tile;
  vec3 px=dFdx(P), py=dFdy(P);
  vec2 sx=dFdx(st),sy=dFdy(st);
  if(cloth){
    float sleeve=sleeveUV.x;
    float shoulder=smoothstep(.38,.54,abs(sleeve));
    float weaveLight=1.;
    if(detail>0.){
      vec4 f=textureGrad(swatches,vec3(st,float(kind-1)),sx,sy);
      float strength=kind==2?.93:kind==4?.44:.68;
      float tint=clamp(f.b*2.,.57,1.46);
      weaveLight=mix(1.,tint*tint,strength);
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
      float depth=mix(garmentZ,sleeveUV.w*32.,shoulder);
      float rear=step(depth,0.);
      int slot=panelId-1;
      int face=slot*2+int(rear);
      vec3 tune=photoTune[face];
      vec4 f=photoFit[slot];
      vec2 fit=mix(f.xy,f.zw,rear);
      float u=.5+.5*mix(fabric.z,-fabric.z,rear);
      vec2 xy=(vec2(u-tune.x,fabric.w-fit.y)-.5)/max(.5,fit.x)+.5;
      float rightArm=step(0.,sleeve*(1.-2.*rear));
      vec4 ground=photoDye[face*3];
      vec4 cuff=photoDye[face*3+1+int(rightArm)];
      vec3 base=mix(albedo,ground.rgb*ground.rgb*panelLight,ground.a*tune.y);
      vec3 armBase=mix(base,cuff.rgb*cuff.rgb*panelLight,cuff.a*tune.z*tune.y);
      albedo=mix(base,armBase,shoulder);
      // A 512px tile contains a central 352px panel and two 80px strips.
      // Sleeves stay in place when the chest logo is moved.
      bool arm=shoulder>.5;
      float tx=arm?432.*rightArm+80.*clamp(sleeveUV.y,.014,.986):80.+352.*clamp(xy.x,.002,.998);
      float ty=clamp(arm?sleeveUV.z:xy.y,.002,.998);
      vec2 uv=vec2((tx+rear*512.)/1024.,(4.-float(panelId)+ty)*.25);
      vec4 panel=texture(artwork,uv);
      float blend=arm?smoothstep(.5,.8,shoulder)*tune.z:1.-smoothstep(.15,.5,shoulder);
      float sideFade=smoothstep(.04,arm?.81:3.3,abs(depth));
      if(abs(fabric.z)>2.5)blend=0.;
      albedo=mix(albedo,panel.rgb*panel.rgb*panelLight,panel.a*sideFade*blend*tune.y*.94);
    }
    albedo*=weaveLight;
    // A recessed hem with two rows of thread. Fade detail at distance to
    // avoid a flickering dotted edge on small displays.
    float hem=mix(fabric.w*56.,sleeveUV.z*27.,shoulder);
    float edge=abs(hem-1.42);
    float aa=max(.043,fwidth(hem));
    float seam=(1.-smoothstep(.17,.18+aa,edge))*smoothstep(.03,.38,hem);
    float stitch=1.-smoothstep(.036,.054+aa,abs(edge-.22));
    float thread=detail>1.?(.64+.36*sin(fabric.x*12.))*(1.-smoothstep(.17,.5,aa)):0.;
    albedo*=1.-.14*seam+.22*thread*stitch;
    albedo*=1.-.28*(1.-smoothstep(.0,.25,abs(shoulder-.5)));
  }
  if(kind==6){
    if(fabric.z>.5){
      vec2 lock=texture(groom,vec3(fabric.xy,fabric.z-1.)).rg;
      bool curls=fabric.z==3.;
      if(lock.g<(curls?.51:.38))discard;
      float fibre=clamp(lock.r*2.,.33,1.68);
      float fine=1.-smoothstep(.001,.013,fwidth(fabric.x));
      float strand=sin(741.*fabric.x+6.*sin(fabric.y*13.));
      albedo*=mix(1.,fibre,curls?.58:.93)*(.80+.20*lock.g);
      albedo*=1.+.082*fine*strand;
      if(curls)n=normalize(n+vec3(0.,.08,.22));
    }else{
      albedo*=1.+sin(fabric.x*456.+fabric.y*7.5)*.045;
    }
    rough=.67;
    spec=.27;
    sheen=.034;
  }
  bool day=lighting==1., evening=lighting==2.;
  vec3 left=normalize(day?vec3(.76,.49,.82):evening?vec3(-.92,.34,.61):vec3(-.69,.86,.63));
  vec3 right=normalize(vec3(day?-.81:.81,.25,.58));
  vec3 back=normalize(vec3(day?-.67:.67,.6,-.64));
  float wrap=skin?.27:.1;
  float key=clamp((dot(n,left)+wrap)/(1.+wrap),0.,1.);
  float fill=max(dot(n,right),0.);
  float rim=max(dot(n,back),0.);
  float grazing=pow(max(0.,1.-n.z),3.);
  vec3 light=mix(vec3(.155,.147,.165),vec3(.39,.414,.48),n.y*.5+.5);
  vec3 keyTint=day?vec3(.78,.89,1.):evening?vec3(1.11,.71,.43):vec3(.97,.919,.863);
  vec3 bounce=day?vec3(.36,.34,.3):evening?vec3(.16,.18,.31):vec3(.196,.221,.28);
  light*=day?vec3(1.01,1.07,1.13):evening?vec3(.72,.66,.69):vec3(1.);
  light+=keyTint*key+bounce*fill;
  light+=(evening?vec3(1.,.56,.29):vec3(.86,.86,.88))*rim;
  vec3 lit=albedo*light;
  lit+=spec*(keyTint*gloss(n,left,rough)+vec3(.43,.48,.59)*gloss(n,right,rough));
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
