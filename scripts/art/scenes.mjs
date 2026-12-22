// Every engraving is a small 3D scene written as a signed distance field.
// map() returns (distance, gold). Units are arbitrary: a subject is about 3 across.
// cam: target, azimuth, elevation, distance, field of view, and the depth range to record.
export const library = `
const float PI=3.14159265, TAU=6.2831853;
float hash(float n){return fract(sin(n*127.1)*43758.5453);}
float hash2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float box(vec3 p,vec3 b){vec3 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.);}
float rbox(vec3 p,vec3 b,float r){return box(p,b-r)-r;}
float cyl(vec3 p,float r,float h){vec2 d=abs(vec2(length(p.xz),p.y))-vec2(r,h);return min(max(d.x,d.y),0.)+length(max(d,0.));}
float rcyl(vec3 p,float r,float h,float e){return cyl(p,r-e,h-e)-e;}
float tube(vec3 p,float r,float w,float h){vec2 d=abs(vec2(length(p.xz)-r,p.y))-vec2(w,h);return min(max(d.x,d.y),0.)+length(max(d,0.));}
float tor(vec3 p,float R,float r){return length(vec2(length(p.xz)-R,p.y))-r;}
float cap(vec3 p,vec3 a,vec3 b,float r){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h)-r;}
float cone(vec3 p,float a,float b,float h){float t=clamp(p.y/h*.5+.5,0.,1.);return max((length(p.xz)-mix(a,b,t))*h*2./sqrt(h*h*4.+(a-b)*(a-b)),abs(p.y)-h);}
float ell(vec3 p,vec3 r){float k=length(p/r),m=length(p/(r*r));return k*(k-1.)/m;}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
vec2 U(vec2 a,vec2 b){return a.x<b.x?a:b;}
vec2 S(float d){return vec2(d,0.);}
vec2 G(float d){return vec2(d,1.);}
// fold space into n wedges around y. .w carries the wedge number
vec4 fan(vec3 p,float n){float a=atan(p.z,p.x),w=TAU/n,i=floor(a/w+.5);a-=i*w;float r=length(p.xz);return vec4(r*cos(a),p.y,r*sin(a),i);}
float rep(float x,float s){return x-s*floor(x/s+.5);}
float repc(float x,float s,float n){return x-s*clamp(floor(x/s+.5),-n,n);}
float column(vec3 p,float h,float r){ // stands on y=0
  float a=atan(p.z,p.x),l=length(p.xz),t=clamp(p.y/h,0.,1.);
  float s=max(l-r*(1.-.16*t)+.09*r*abs(cos(a*9.)),abs(p.y-h*.5)-h*.5);
  s=min(s,tor(p-vec3(0,r*.35,0),r*1.05,r*.22));
  s=min(s,box(p-vec3(0,r*.08,0),vec3(r*1.45,r*.16,r*1.45)));
  s=min(s,cone(p-vec3(0,h-r*.32,0),r*.85,r*1.3,r*.26));
  s=min(s,box(p-vec3(0,h,0),vec3(r*1.45,r*.16,r*1.45)));
  return s*.85;}
float gear(vec3 p,float R,float h,float n,float spokes){ // lies flat
  float a=atan(p.z,p.x),l=length(p.xz);
  float t=R+R*.055*clamp(cos(a*n)*3.,-1.,1.);
  float d=max(l-t,abs(p.y)-h);
  d=max(d,-(tube(p,R*.56,R*.22,h*2.)));
  d=min(d,tube(p,R*.86,R*.03,h*1.35)); d=min(d,tube(p,R*.3,R*.04,h*1.5));
  vec4 f=fan(p,spokes); d=min(d,box(f.xyz-vec3(R*.55,0,0),vec3(R*.3,h*.7,R*.055)));
  d=min(d,rcyl(p,R*.13,h*2.,R*.02)); d=max(d,-cyl(p,R*.05,h*4.));
  vec4 g=fan(p,spokes*3.); d=max(d,-cyl(g.xyz-vec3(R*.88,0,0),R*.022,h*4.));
  return d*.75;}
float bolt(vec3 p,float r){vec4 f=fan(p,6.);return max(f.x-r,abs(p.y)-r*.6);}
float book(vec3 p,vec3 b){ // spine on -x
  float c=box(p,b); c=max(c,-box(p-vec3(b.x*.12,0,0),vec3(b.x,b.y*.8,b.z*1.2)));
  float pg=box(p-vec3(b.x*-.02,0,0),vec3(b.x*.94,b.y*.82,b.z*.94))+.004*sin(p.y*150.);
  float sp=max(length((p.xy+vec2(b.x*.96,0))*vec2(1.,1.))-b.y,abs(p.z)-b.z);
  return min(min(c,pg),max(sp,p.x+b.x*.9));}
float floorY(vec3 p){return p.y;}
`;

const S = (cam, map) => ({cam, map});
const cam = (target, az, el, dist, fov, near, far) => ({target, az, el, dist, fov, near, far});

import {worlds, settings} from './worlds.mjs';
import {cutaway, storey} from './cutaway.mjs';
export {worlds, settings};

export const scenes = {
  // ---------- page headers ----------
  city: {hero: true, ...S({...cam([0, 5.3, 14], 0, -.05, 17, 66, 3, 62), sun: [.14, .6, 1]}, `
    // An avenue. Stone on the left, glass on the right, Meridian Trust at the far end.
    float d=p.y; vec2 r;
    float side=sign(p.x), ax=abs(p.x);
    // pavement, kerb and paving joints
    d=min(d,box(vec3(ax-6.4,p.y-.09,0.),vec3(2.6,.09,200.)));
    d+=.012*smoothstep(.06,.0,abs(rep(p.z,1.4)))*step(3.8,ax);
    d+=.015*smoothstep(.08,.0,abs(rep(p.x,.7)))*step(ax,3.);
    // near row
    float P=7.2; float id=floor(p.z/P+.5); vec3 q=vec3(ax-11.,p.y,p.z-id*P);
    float h1=hash(id*3.+side*7.),h2=hash(id*5.+side*11.+2.);
    if(side<0.){
      float H=7.6+4.4*h1; float W=3.3;
      float b=box(q-vec3(0,H*.5,0),vec3(3.6,H*.5,W));
      // arcade
      vec3 a=vec3(q.x+3.6,q.y-1.5,repc(q.z,2.1,1.));
      float arch=min(length(a.yz)-.72,box(a+vec3(0,1.,0),vec3(1.,1.,.72)));
      b=max(b,-max(arch,abs(a.x)-.8));
      // storeys of windows with hoods and sills
      float fl=clamp(floor((q.y-3.5)/1.75+.5),0.,floor((H-4.4)/1.75));
      vec3 w=vec3(q.x+3.6,q.y-3.6-fl*1.75,repc(q.z,1.32,2.));
      b=max(b,-box(w,vec3(.22,.56,.32)));
      b=min(b,box(w-vec3(-.02,.68,0),vec3(.16,.06,.46))); b=min(b,box(w-vec3(-.02,-.62,0),vec3(.14,.05,.42)));
      b=min(b,box(w,vec3(.05,.56,.025))); b=min(b,box(w,vec3(.05,.025,.32)));
      // engaged columns, string course, cornice with dentils
      vec3 c=vec3(q.x+3.72,q.y-2.75,repc(q.z-.66,1.32,2.));
      b=min(b,max(length(c.xz)-.13+.012*cos(atan(c.z,c.x)*10.),abs(c.y-(H-2.75)*.5+.3)-(H-2.75)*.5+.35));
      b=min(b,box(q-vec3(-.12,2.62,0),vec3(3.75,.13,W+.08)));
      b=min(b,box(q-vec3(-.1,H-.45,0),vec3(3.8,.1,W+.1)));
      b=min(b,box(q-vec3(-.3,H,0),vec3(4.,.16,W+.2)));
      b=min(b,box(vec3(q.x+3.95,q.y-H+.25,rep(q.z,.34)),vec3(.18,.1,.09)));
      // domes and a minaret among the roofs
      if(h2>.42){ vec3 e=q-vec3(-1.3,H+.2,0); float dm=rcyl(e-vec3(0,.4,0),1.75,.45,.06);
        vec4 f=fan(e,14.); dm=min(dm,column(f.xyz-vec3(1.6,0,0),.95,.1));
        dm=min(dm,max(length(e-vec3(0,1.,0))-1.62+.03*abs(sin(atan(e.z,e.x)*9.)),-(e.y-.9)));
        dm=min(dm,cap(e,vec3(0,2.5,0),vec3(0,3.5,0),.06)); b=min(b,dm); }
      else { vec3 e=q-vec3(-2.4,H,1.6); float m=cyl(e-vec3(0,1.6,0),.42,1.7); m=min(m,rcyl(e-vec3(0,2.5,0),.68,.12,.04));
        m=min(m,cyl(e-vec3(0,3.7,0),.29,1.3)); m=min(m,rcyl(e-vec3(0,4.3,0),.5,.09,.03)); m=min(m,cone(e-vec3(0,5.6,0),.34,.02,.75)); 
        m+=.02*abs(sin(atan(e.z,e.x)*6.)); b=min(b,m); }
      d=min(d,b);
    } else {
      float H=10.+9.*h1; vec2 hw=vec2(3.4,2.9);
      float tier=step(H*.62,q.y); vec3 t=q; 
      float b=box(q-vec3(0,H*.31,0),vec3(hw.x,H*.31,hw.y));
      b=min(b,box(q-vec3(.35,H*.5,0),vec3(hw.x-.55,H*.5,hw.y-.45)));
      // curtain wall
      float gy=abs(rep(q.y,.62)),gz=abs(rep(q.z,.58)),gx=abs(rep(q.x,.58));
      float mull=min(gy,max(min(gz,gx),0.)); 
      b+=.07*smoothstep(.05,.09,gy)*smoothstep(.04,.075,gz)*step(.8,q.y);
      b=min(b,box(q-vec3(-.1,.75,0),vec3(3.6,.1,3.)));
      vec3 e=q-vec3(.4,H,0); b=min(b,box(e-vec3(0,.3,0),vec3(1.6,.3,1.3))); b=min(b,cap(e,vec3(.3,0,.4),vec3(.3,2.4+2.*h2,.4),.05));
      b=min(b,cyl(vec3(rep(e.x,.8),e.y-.75,rep(e.z,.8)),.24,.2)+step(1.4,max(abs(e.x),abs(e.z)))*2.);
      d=min(d,b);
    }
    // a taller row behind
    float P2=9.; float i2=floor(p.z/P2+.5); vec3 s=vec3(ax-21.,p.y,p.z-i2*P2); float hh=hash(i2*9.+side*3.);
    float H2=(side<0.?12.:19.)+9.*hh; float bb=box(s-vec3(0,H2*.5,0),vec3(3.6,H2*.5,3.));
    bb+=.09*smoothstep(.1,.16,abs(rep(s.y,1.)))*smoothstep(.08,.14,abs(rep(s.z,.9)));
    bb=min(bb,box(s-vec3(0,H2+.7,0),vec3(1.9,.8,1.6)));
    d=min(d,bb);
    // street lamps and trees
    vec3 l=vec3(ax-4.1,p.y,rep(p.z-2.,5.)); float lm=cyl(l-vec3(0,1.5,0),.055,1.5); lm=min(lm,rcyl(l-vec3(0,.16,0),.16,.18,.04));
    lm=min(lm,cap(l,vec3(0,2.9,0),vec3(-.5,3.1,0),.04)); r=U(vec2(d,0),vec2(lm,0));
    r=U(r,G(length(l-vec3(-.55,2.95,0))-.16));
    // awnings, banners and trees on the stone side, drones and screens on the other
    if(side<0.){ vec3 w=vec3(p.x+7.05,p.y-2.35,rep(p.z-3.6,2.1)); float aw=max(abs(dot(w.xy,normalize(vec2(-.5,1.)))+.0)-.03,max(abs(w.x)-.42,abs(w.z)-.8)); aw=min(aw,max(abs(w.x-.42)-.02,max(abs(w.y+.0-.21+.12)-.12-.03*cos(w.z*24.),abs(w.z)-.8))); r=U(r,S(aw*.8));
      vec3 b=vec3(p.x+6.85,p.y-5.6,rep(p.z-1.,7.2)); float bn=rbox(b,vec3(.38,1.05,.02),.01); bn=max(bn,-(length(b.xy-vec2(0,-1.2))-.32)); bn=min(bn,cap(b,vec3(-.6,1.1,0),vec3(.5,1.1,0),.03)); r=U(r,S(bn*.8)); r=U(r,G(max(length(b.xy-vec2(0,.35))-.2,abs(b.z)-.05)));
      vec3 t=vec3(p.x+4.75,p.y,rep(p.z-4.5,5.)); float tr=cap(t,vec3(0),vec3(.05,1.6,0),.07); vec3 u=t-vec3(0,2.3,0); tr=min(tr,(length(u*vec3(1,.85,1))-.72+.09*sin(u.x*11.)*sin(u.y*10.)*sin(u.z*11.)+.04*sin(u.x*25.)*sin(u.y*27.))*.6); tr=min(tr,tube(t-vec3(0,.05,0),.4,.05,.07)); r=U(r,S(tr)); }
    else { vec3 b=vec3(p.x-7.35,p.y-3.7,rep(p.z-1.,7.2)); float sc=rbox(b,vec3(.07,1.5,1.),.03); sc=max(sc,-box(b+vec3(.08,0,0),vec3(.03,1.4,.9))); sc=min(sc,box(vec3(b.x+.05,rep(b.y,.3),b.z+.3*sin(floor(b.y/.3+.5)*2.)),vec3(.03,.07,.45))+step(1.3,abs(b.y))); r=U(r,S(sc*.8));
      float i=floor(p.z/6.5+.5); vec3 q=p-vec3(3.6+1.4*sin(i*2.3),6.4+1.5*cos(i*1.7),i*6.5); q.xz*=rot(i); float dr=rbox(q,vec3(.3,.09,.2),.05); vec3 k=vec3(abs(q.x)-.42,q.y-.08,abs(q.z)-.36); dr=min(dr,cap(vec3(abs(q.x),q.y,abs(q.z)),vec3(0),vec3(.42,.06,.36),.025)); dr=min(dr,tor(k,.2,.018)); dr=min(dr,rbox(q-vec3(0,-.24,0),vec3(.15,.12,.13),.02)); r=U(r,S(dr)); r=U(r,G(length(q-vec3(0,-.02,-.24))-.055)); 
      vec3 t=vec3(p.x-4.75,p.y,rep(p.z-4.5,5.)); float tr=cyl(t-vec3(0,.7,0),.05,.7); vec3 u=t-vec3(0,1.95,0); vec3 c=floor(u/.36+.5),v=u-c*.36; float on=step(length(c*vec3(1,.85,1)),2.1)*step(.35,hash2(c.xz+c.y*5.)); tr=min(tr,on>.5?rbox(v,vec3(.15),.02):max(.14-min(min(abs(v.x),abs(v.y)),abs(v.z))*0.,box(u,vec3(.9))+.05)); r=U(r,S(tr*.8)); }
    // wires and bunting over the street
    vec3 wr=vec3(p.x,p.y-7.4+.016*(49.-p.x*p.x),p.z-repc(p.z-19.,9.,1.)*0.-19.-9.*clamp(floor((p.z-19.)/9.+.5),0.,2.)); if(ax<7.){ r=U(r,S(length(wr.yz)-.02)); vec3 fl=vec3(rep(p.x,.6),wr.y+.2,wr.z); r=U(r,S(max(abs(fl.z)-.012,max(abs(fl.x)*1.6+(-fl.y)*.8-.12,abs(fl.y)-.15))*.7)); }
    r=U(r,S(max(length(vec2(ax-1.45,p.y-5.1))-.016,11.-p.z)));
    // a clock tower breaks the stone roofline
    vec3 ct=p-vec3(-9.6,0,24.); if(ct.z>-4.&&ct.z<4.){ float c=box(ct-vec3(0,8.,0),vec3(1.5,8.,1.5)); c=min(c,box(ct-vec3(0,12.4,0),vec3(1.75,.16,1.75))); c=min(c,box(ct-vec3(0,16.,0),vec3(1.8,.2,1.8))); c=min(c,cone(ct-vec3(0,18.4,0),1.6,.05,2.3)); c=max(c,-box(vec3(abs(ct.x)-.6,ct.y-10.5,ct.z),vec3(.25,1.,2.))); vec3 k=vec3(ct.x,ct.y-14.2,ct.z+1.5); c=min(c,tube(k.xzy,1.15,.1,.12)); r=U(r,S(c)); vec4 f=fan(k.xzy,12.); r=U(r,G(min(box(f.xyz-vec3(.88,0,0),vec3(.1,.08,.035)),min(cap(k,vec3(0,0,-.08),vec3(0,.72,-.08),.045),cap(k,vec3(0,0,-.08),vec3(.5,.2,-.08),.055))))); }
    // two trams
    vec3 v=p-vec3(1.45,.95,13.); v.z=repc(v.z,2.9,1.); float tr=rbox(v,vec3(.75,.72,1.36),.16);
    tr=max(tr,-box(vec3(abs(v.x)-.75,v.y-.18,rep(v.z,.62)),vec3(.06,.28,.24))); tr=min(tr,box(v-vec3(0,.78,0),vec3(.4,.08,.9)));
    r=U(r,S(tr)); r=U(r,S(min(length(vec2(abs(p.x-1.45)-.5,p.y-.02))-.035,length(vec2(abs(p.x+1.45)-.5,p.y-.02))-.035)));
    // Meridian Trust closes the view
    vec3 m=p-vec3(0,0,46.); if(m.z>-9.){ m.xyz/=1.15; float k=box(m-vec3(0,2.6,2.),vec3(4.4,2.,2.4));
      k=min(k,box(m-vec3(0,.3,-.4+.3),vec3(5.,.3,2.9))); k=min(k,column(vec3(repc(m.x,1.45,3.),m.y-.6,m.z+1.4),3.6,.3));
      k=min(k,box(m-vec3(0,4.5,-.2),vec3(5.,.3,1.8))); float pd=max(dot(vec2(abs(m.x),m.y-4.8),normalize(vec2(.42,1.)))-1.72,max(4.8-m.y,abs(m.z+.2)-1.8)); k=min(k,pd);
      vec3 e=m-vec3(0,6.,3.); k=min(k,cyl(e,2.3,1.)); vec4 f=fan(e,16.); k=min(k,column(f.xyz-vec3(2.2,.3,0),1.5,.15));
      k=min(k,rcyl(e-vec3(0,1.9,0),2.5,.14,.04)); k=min(k,max(length(e-vec3(0,1.9,0))-2.25+.03*abs(sin(atan(e.z,e.x)*10.)),1.9-e.y)); 
      r=U(r,S(k*1.1)); r=U(r,G(cap(e,vec3(0,4.1,0),vec3(0,5.6,0),.16)*1.1)); }
    return r;`), skin: `if(p.x<4.||abs(n.x)+abs(n.z)<.8||p.y<1.) return 1.; vec2 w=vec2(abs(n.x)>.6?p.z/.58:p.x/.58,p.y/.62); float h=hash2(floor(w+.5)); return mix(.5,1.25,h*h)*(h>.86?1.25:1.);`},

  machine: {hero: true, ...S(cam([0, 0, 0], .16, .1, 9.4, 52, 5, 15.5), `
    // Clockwork seen face on, turning around whatever stands in the middle.
    vec3 q=p.xzy; q.y=-q.y; vec2 r=S(1e3); float d=1e3;
    float wall=box(q-vec3(0,-2.1,0),vec3(20.,.2,20.)); vec2 pw=vec2(rep(q.x,1.5),rep(q.z,1.5));
    wall=min(wall,box(vec3(pw.x,q.y+1.9,pw.y),vec3(.7,.06,.7))-.02); wall=min(wall,bolt(vec3(abs(pw.x)-.58,q.y+1.82,abs(pw.y)-.58),.06));
    d=wall;
    d=min(d,gear(q-vec3(0,-1.05,0),2.75,.17,56.,8.));
    vec3 a=q-vec3(3.95,-1.05,1.55); a.xz*=rot(.07); d=min(d,gear(a,1.32,.17,27.,6.));
    a=q-vec3(-3.55,-1.05,2.5); a.xz*=rot(.05); d=min(d,gear(a,1.42,.17,29.,6.));
    a=q-vec3(3.2,-1.35,-3.1); a.xz*=rot(.05); d=min(d,gear(a,1.55,.14,32.,7.));
    a=q-vec3(-3.4,-1.35,-2.5); d=min(d,gear(a,1.3,.14,26.,5.));
    a=q-vec3(5.6,-1.45,-.9); d=min(d,gear(a,1.25,.12,26.,6.)); a=q-vec3(-5.9,-1.5,.2); d=min(d,gear(a,1.9,.12,38.,8.));
    a=q-vec3(5.9,-1.5,3.7); d=min(d,gear(a,1.5,.12,30.,6.)); a=q-vec3(0.,-1.6,4.7); d=min(d,gear(a,1.6,.1,32.,7.)); a=q-vec3(.3,-1.6,-4.8); d=min(d,gear(a,1.7,.1,34.,7.));
    // bridges with jewelled bearings, a hairspring and polished screws
    vec4 bd[4]; bd[0]=vec4(3.95,1.55,5.7,3.1); bd[1]=vec4(-3.55,2.5,-5.4,3.7); bd[2]=vec4(3.2,-3.1,5.3,-4.); bd[3]=vec4(-3.4,-2.5,-5.6,-3.7); float jw=1e3;
    for(int i=0;i<4;i++){ vec2 A0=bd[i].xy,B0=bd[i].zw,pa=q.xz-A0,ba=B0-A0; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); float w=length(pa-ba*h)-mix(.3,.52,h); float br=max(w,abs(q.y+.62)-.06); br=smax(br,-(w+.09)-.0+9.*step(.0,-abs(q.y+.56)+.0),.01); d=min(d,rbox(vec3(w+.02,q.y+.62,0.),vec3(.04,.075,1.),.02)+step(.06,w)*.0); d=min(d,max(w+.02,abs(q.y+.64)-.05));
      vec3 sc=q-vec3(B0.x,-.53,B0.y); float hd=rcyl(sc,.17,.07,.02); hd=max(hd,-box(sc-vec3(0,.07,0),vec3(.2,.035,.022))); d=min(d,hd); sc=q-vec3(mix(A0,B0,.62).x,-.53,mix(A0,B0,.62).y); hd=rcyl(sc,.11,.06,.02); hd=max(hd,-box((sc-vec3(0,.06,0)).zyx,vec3(.2,.03,.016))); d=min(d,hd); sc=q-vec3(A0.x,-.52,A0.y); d=min(d,tube(sc,.17,.035,.04)); jw=min(jw,ell(sc,vec3(.11,.07,.11))); }
    vec3 hs=q-vec3(-3.55,-.82,2.5); float ha=atan(hs.z,hs.x),hl=length(hs.xz); d=min(d,max(abs(rep(hl-ha/TAU*.13,.13))-.016,max(abs(hs.y)-.05,max(hl-1.02,.2-hl))));
    for(int i=0;i<6;i++){ float t=float(i); vec3 sc=q-vec3(7.4*sin(t*2.1+.4),-1.72,4.4*cos(t*1.7)); float hd=rcyl(sc,.2,.1,.03); hd=max(hd,-box(sc-vec3(0,.1,0),vec3(.25,.04,.026))); d=min(d,hd); }
    a=q-vec3(-7.2,-1.35,3.6); d=min(d,gear(a,1.2,.12,24.,5.)); a=q-vec3(-7.4,-1.35,-3.3); d=min(d,gear(a,1.5,.12,30.,6.)); a=q-vec3(7.9,-1.4,1.); d=min(d,gear(a,1.3,.12,26.,7.)); a=q-vec3(7.3,-1.4,-3.6); d=min(d,gear(a,1.4,.12,28.,5.));
    a=q-vec3(1.9,-.95,2.75); d=min(d,gear(a,.5,.12,14.,3.)); a=q-vec3(-2.05,-.95,-2.6); d=min(d,gear(a,.46,.12,13.,3.)); a=q-vec3(-2.75,-.95,.7); d=min(d,gear(a,.42,.1,12.,3.));
    // graduated ring
    float ring=tube(q-vec3(0,-.45,0),2.3,.17,.09); vec4 f=fan(q,120.); ring=max(ring,-box(f.xyz-vec3(2.36,-.36,0),vec3(.08,.03,.018)));
    f=fan(q,12.); ring=max(ring,-box(f.xyz-vec3(2.3,-.36,0),vec3(.15,.04,.035))); d=min(d,ring);
    f=fan(q,8.); d=min(d,cyl(f.xyz-vec3(2.3,-.75,0),.07,.35));
    // tilted orbits
    vec3 o=q; o.yz*=rot(.5); o.xy*=rot(.2); float orb=tube(o,2.95,.045,.11); f=fan(o,72.); orb=max(orb,-cyl(f.xyz-vec3(2.99,0,0),.03,.05)); d=min(d,orb);
    r=U(S(d),G(jw)); r=U(r,G(length(o-vec3(2.95*cos(.55),0,2.95*sin(.55)))-.27)); r=U(r,S(length(o-vec3(2.95*cos(3.7),0,2.95*sin(3.7)))-.2));
    vec3 u=q; u.yz*=rot(-.62); u.xy*=rot(-.25); d=tube(u,3.55,.04,.09); f=fan(u,24.); d=min(d,length(f.xyz-vec3(3.55,0,0))-.075);
    r=U(r,S(d)); r=U(r,S(length(u-vec3(3.55*cos(2.4),0,3.55*sin(2.4)))-.3)); r=U(r,G(length(u-vec3(3.55*cos(5.3),0,3.55*sin(5.3)))-.17));
    return r;`), skin: `if(p.z>1.7) return mix(.5,1.,rosette(p.xy*.8)); return mix(.72,1.,line(sin(length(p.xy)*34.),.2));`},

  vault: {hero: true, ...S(cam([0, 0, 0], -.12, .06, 9.2, 52, 5.5, 16), `
    vec3 q=p.xzy; q.y=-q.y; float l=length(q.xz); float d; vec2 r;
    // riveted wall of deposit boxes
    vec2 c=vec2(rep(q.x,1.18),rep(q.z,.62)); d=box(q-vec3(0,-1.7,0),vec3(20.,.2,20.));
    float bx=rbox(vec3(c.x,q.y+1.45,c.y),vec3(.55,.1,.27),.03); bx=min(bx,cyl(vec3(c.x-.32,q.y+1.33,c.y),.07,.04)); bx=min(bx,box(vec3(c.x+.2,q.y+1.34,c.y),vec3(.2,.02,.1)));
    bx=max(bx,3.55-l); d=min(d,bx);
    // frame
    d=min(d,tube(q-vec3(0,-1.3,0),3.4,.32,.4)); d=min(d,tor(q-vec3(0,-.9,0),3.4,.13)); vec4 f=fan(q,36.); d=min(d,bolt(f.xyz-vec3(3.58,-.87,0),.075)); d=min(d,bolt(f.xyz-vec3(3.22,-.87,0),.05));
    // door
    d=min(d,rcyl(q-vec3(0,-1.1,0),2.95,.45,.08)); d=min(d,tube(q-vec3(0,-.6,0),2.6,.22,.12)); d=min(d,tor(q-vec3(0,-.55,0),2.25,.07));
    f=fan(q,16.); d=min(d,rcyl(f.xyz-vec3(2.6,-.45,0),.15,.13,.03)); d=min(d,tor(f.xyz-vec3(2.6,-.33,0),.15,.03));
    // locking bars
    d=min(d,rbox(f.xyz-vec3(1.95,-.52,0),vec3(.42,.1,.09),.04)); 
    f=fan(q,8.); d=min(d,cap(f.xyz,vec3(.7,-.35,0),vec3(1.85,-.35,0),.075)); d=min(d,box(f.xyz-vec3(1.62,-.42,0),vec3(.09,.14,.2)));
    d=min(d,gear(q-vec3(0,-.42,0),1.55,.08,60.,8.)); r=S(d);
    f=fan(q,5.); d=tor(q-vec3(0,.35,0),1.02,.085); d=min(d,cap(f.xyz,vec3(0,.35,0),vec3(1.32,.35,0),.06)); d=min(d,length(f.xyz-vec3(1.36,.35,0))-.12); d=min(d,cyl(q-vec3(0,0,0),.17,.4)); r=U(r,S(d));
    r=U(r,G(rcyl(q-vec3(0,.42,0),.3,.12,.05)));
    // a combination dial, dovetails and the maker's plate
    f=fan(q,60.); d=box(f.xyz-vec3(2.82,-.44,0),vec3(.05,.03,.012)); f=fan(q,120.); d=min(d,tor(q-vec3(0,-.62,0),2.92,.045)); f=fan(q,24.); d=min(d,length(f.xyz-vec3(2.34,-.5,0))-.045); d=min(d,tube(q-vec3(0,-.5,0),1.72,.03,.05));
    f=fan(vec3(q.x*cos(.3927)-q.z*sin(.3927),q.y,q.x*sin(.3927)+q.z*cos(.3927)),8.); d=min(d,rcyl(f.xyz-vec3(1.25,-.3,0),.16,.05,.015)); d=min(d,gear(f.xyz-vec3(1.25,-.24,0),.22,.03,14.,3.));
    vec3 mk=q-vec3(4.72,-1.25,2.48); d=min(d,rbox(mk,vec3(.5,.04,.2),.02)); r=U(r,S(d));
    // hinge
    vec3 h=q-vec3(-3.45,-.75,0); h.z=abs(h.z)-1.; r=U(r,S(min(rbox(h,vec3(.5,.24,.3),.06),max(length(h.xy-vec2(-.35,.12))-.24,abs(h.z)-.42))));
    return r;`), skin: `float l=length(p.xy),a=atan(p.y,p.x); if(l<2.45) return mix(.55,1.,line(sin(l*19.+1.1*sin(a*20.))*sin(l*19.-1.1*sin(a*20.)),.1)); if(l<3.7) return mix(.7,1.,line(sin(a*180.),.25)); return l<4.1?1.:mix(.78,.6,smoothstep(0.,4.,p.x));`},

  hall: {hero: true, ...S({...cam([0, 3.5, 0], 0, .02, 5.6, 80, 1.2, 14), sun: [-.2, .7, .8]}, `
    // A round library, three galleries high
    float l=length(p.xz); float R=7.; float d=p.y; d+=.015*smoothstep(.05,0.,abs(rep(l,.8))); vec4 f=fan(p,40.); 
    d=min(d,R+.9-l);
    float lv=clamp(floor(p.y/2.75),0.,3.); vec3 q=vec3(0,p.y-lv*2.75,0); 
    // bays of shelves
    f=fan(p,30.); vec3 b=vec3(f.x-R,q.y,f.z); 
    float ca=box(b-vec3(.35,1.3,0),vec3(.5,1.2,.66)); float sh=clamp(floor(b.y/.45),0.,4.); 
    ca=max(ca,-box(b-vec3(-.1,.25+sh*.45,0),vec3(.42,.19,.58)));
    float k=clamp(floor(b.z/.083+.5),-6.,6.); float hs=hash(k+f.w*17.+sh*5.+lv*31.); vec3 v=b-vec3(.05+.06*hs,.07+sh*.45+.13+.03*hs,k*.083);
    v.yz*=rot((hs-.5)*.12); float bk=rbox(v,vec3(.22,.13+.035*hs,.036),.012); bk+=.004*step(.5,fract(v.y*16.)); ca=min(ca,bk); 
    d=min(d,ca*.8);
    // pilasters and gallery rails
    vec4 g=fan(vec3(p.x*cos(PI/30.)-p.z*sin(PI/30.),p.y,p.x*sin(PI/30.)+p.z*cos(PI/30.)),30.); d=min(d,column(vec3(g.x-R+.28,q.y,g.z),2.55,.085));
    d=min(d,tube(p-vec3(0,lv*2.75+2.66,0),R-.1,.55,.09)); d=min(d,tube(p-vec3(0,lv*2.75+2.66-2.75,0),R-.1,.55,.09)+step(lv,.5)*9.);
    if(p.y>2.7){ d=min(d,tor(p-vec3(0,lv*2.75+.62,0),R-.62,.035)); vec4 h=fan(p,180.); d=min(d,cyl(h.xyz-vec3(R-.62,lv*2.75+.3,0),.018,.32)); }
    // ladders
    vec4 t=fan(p,5.); vec3 w=t.xyz-vec3(R-.75,1.25,0.); w.xy*=rot(-.16); float ld=max(length(vec2(w.x,abs(w.z)-.22))-.03,abs(w.y)-1.35); ld=min(ld,max(length(vec2(w.x,rep(w.y,.24)))-.02,max(abs(w.z)-.22,abs(w.y)-1.3))); d=min(d,ld);
    vec2 r=S(d);
    // hanging globes
    t=fan(p,6.); vec3 u=t.xyz-vec3(4.1,5.2,0); r=U(r,G(length(u)-.2)); r=U(r,S(min(tor(u,.3,.02),cap(u,vec3(0,.2,0),vec3(0,6.,0),.014))));
    // busts between the bays, standards from the rail, and a great armillary overhead
    t=fan(vec3(p.x*cos(.105)-p.z*sin(.105),p.y,p.x*sin(.105)+p.z*cos(.105)),15.); if(p.y>2.7){ u=t.xyz-vec3(R-.62,lv*2.75+.62,0); r=U(r,S(min(rcyl(u,.1,.05,.02),min(ell(u-vec3(0,.16,0),vec3(.09,.09,.12)),ell(u-vec3(0,.34,0),vec3(.065,.085,.07)))))); }
    t=fan(vec3(p.x*cos(.2)-p.z*sin(.2),p.y,p.x*sin(.2)+p.z*cos(.2)),10.); u=t.xyz-vec3(R-.75,4.55,0); float sd=rbox(u,vec3(.015,.75,.3),.01); sd=max(sd,-(length(u.yz-vec2(-.85,0))-.24)); r=U(r,S(sd*.8)); r=U(r,G(max(length(u.yz-vec2(.25,0))-.13,abs(u.x)-.04)));
    u=p-vec3(0,7.6,1.5); float am=tor(u,1.7,.05); vec3 uu=u; uu.xy*=rot(.7); am=min(am,tor(uu,1.55,.045)); uu.yz*=rot(1.2); am=min(am,tor(uu,1.4,.04)); uu.xy*=rot(1.1); am=min(am,tor(uu,1.25,.035)); am=min(am,cap(u,vec3(0,1.7,0),vec3(0,9.,0),.03)); r=U(r,S(am)); r=U(r,G(length(u)-.42));
    // desks
    t=fan(p,10.); u=t.xyz-vec3(4.2,0,0); r=U(r,S(min(rbox(u-vec3(0,.78,0),vec3(.42,.045,.8),.02),box(vec3(abs(u.x)-.33,u.y-.38,abs(u.z)-.68),vec3(.04,.38,.04)))));
    r=U(r,S(book(u-vec3(0,.86,.25),vec3(.17,.035,.12)))); r=U(r,S(min(cyl(u-vec3(.1,1.,-.4),.015,.2),cone(u-vec3(.1,1.22,-.4),.13,.06,.06))));
    return r;`)},

  // ---------- Book 1 ----------
  'b1-01': S(cam([-.1, 1.45, 0], .12, .2, 9.6, 34, 5.5, 12), `
    // A wave stands over a small bank
    float sea=.16*sin(p.x*2.1+p.z*.7)+.07*sin(p.x*4.7-p.z*2.3)+.05*sin(p.z*5.+p.x)+.02*sin(p.x*15.+p.z*6.); float d=(p.y-.22-sea)*.7;
    vec3 q=p-vec3(1.25,0,0); q.x+=.25*sin(p.z*.8)+.18*p.z*p.z*.06; float z=p.z;
    float body=ell(q-vec3(.55,.5,0),vec3(1.95,2.45,20.)); body=min(body,ell(q-vec3(-.15,2.05,0),vec3(1.35,.95,20.)));
    float bar=length((q.xy-vec2(-.98,1.42))*vec2(1.,1.08))-1.08; body=smax(body,-bar,.16);
    body=max(body,-(q.y)); float a=atan(q.y-1.4,q.x+.9); body+=.035*sin(a*34.+z*2.)+.02*sin(a*71.-z*3.);
    d=smin(d,body*.62,.3);
    // foam breaking from the lip
    for(int i=0;i<26;i++){float t=float(i),h=hash(t+3.),k=hash(t*1.7); vec3 c=vec3(-1.25-.42*h,1.55+.62*k-.3*h,(t-12.5)*.21+.12*h); c.x-=.25*sin(c.z*.8)+.18*c.z*c.z*.06; d=smin(d,length(p-c-vec3(1.25,0,0))-.06-.09*k,.14);
      vec3 e=c+vec3(-.42-.5*k,.25*h-.28,.1); d=min(d,length(p-e-vec3(1.25,0,0))-.035-.04*h);}
    vec3 b=p-vec3(-1.95,.42,.35); b.xz*=rot(.35); b.xy*=rot(.06); float k=box(b,vec3(.42,.09,.34)); k=min(k,box(b-vec3(0,.3,.05),vec3(.32,.24,.2))); k=min(k,cyl(vec3(repc(b.x,.17,2.),b.y-.3,b.z+.26),.035,.24));
    k=min(k,max(dot(vec2(abs(b.x),b.y-.54),normalize(vec2(.45,1.)))-.17,max(.54-b.y,abs(b.z)-.32)));
    return U(S(d),G(k));`),

  'b1-02': S(cam([0, 1.2, 0], .55, .38, 8, 33, 5, 11.5), `
    // A millstone and an engine gear share a shaft
    float d=p.y; vec3 q=p-vec3(-1.35,1.45,0); vec3 m=q.yxz; float l=length(m.xz); 
    float st=rcyl(m,1.4,.3,.06); vec4 f=fan(m,10.); float gr=0.; for(int i=0;i<4;i++){ vec3 g=f.xyz; g.xz*=rot(.35); gr=max(gr,smoothstep(.05,.02,abs(g.z-.12+float(i)*.11))*step(.35,l)*step(l,1.32)); }
    st+=.05*gr*step(.2,abs(m.y)); st+=.012*sin(m.x*23.)*sin(m.z*19.); st=max(st,-cyl(m,.2,2.)); d=min(d,st);
    d=min(d,tube(m,1.42,.035,.1));
    vec3 g=(p-vec3(1.35,1.45,0)).yxz; g.xz*=rot(.1); d=min(d,gear(g,1.35,.2,26.,6.));
    vec3 g2=(p-vec3(1.35,.62,1.62)).yxz; g2.xz*=rot(.23); d=min(d,gear(g2,.52,.2,10.,4.));
    float sh=cyl(q.yxz-vec3(0,1.35,0),.15,2.3); 
    d=min(d,box(vec3(abs(p.x)-2.35,p.y-.7,p.z),vec3(.14,.72,.3))); d=min(d,box(vec3(abs(p.x)-2.35,p.y-.08,p.z),vec3(.24,.08,.55)));
    d=min(d,rcyl(vec3(p.y-1.45,abs(p.x)-2.35,p.z),.32,.18,.03)); d=min(d,bolt(vec3(p.y-1.45,abs(p.x)-2.58,p.z),.14));
    return U(S(d),G(min(sh,tube(q.yxz-vec3(0,1.35,0),.22,.08,.16))));`),

  'b1-03': S(cam([0, .1, 0], .5, .14, 11.2, 35, 7.2, 15), `
    // The part above the waterline is the small part. The rest is stacked binders.
    float ang=atan(p.z,p.x),l=length(p.xz); 
    float w=abs(p.y-.95-.035*sin(l*7.))-.03; w=max(w,l-3.1); 
    float y=p.y; float k=clamp(floor((y+2.6)/.3),0.,15.); float t=(k+.5)/16.; float R=1.75*sin(pow(t,.75)*2.95+.18)+.1; vec3 q=vec3(p.x,p.y+2.6-(k+.5)*.3,p.z); q.xz*=rot(hash(k)*1.6); q.x-=.12*(hash(k+9.)-.5); 
    float b=rbox(q,vec3(R,.135,R*.72),.03); b=max(b,-box(vec3(q.x,q.y,abs(q.z)-R*.74),vec3(R*.96,.09,.06))); b=min(b,box(q,vec3(R*.955,.1,R*.68))+.006*sin(q.y*140.));
    b=max(b,-cyl(vec3(rep(q.x,.55),q.z-R*.7,q.y).xyz,.045,.09)); 
    float d=min(w,b*.8); vec3 h=p-vec3(.0,2.27,0); h.xz*=rot(.5); float bk=box(h,vec3(.44,.06,.36)); bk=min(bk,box(h-vec3(0,.3,.05),vec3(.33,.24,.22))); bk=min(bk,cyl(vec3(repc(h.x,.17,2.),h.y-.3,h.z+.28),.035,.24)); bk=min(bk,max(dot(vec2(abs(h.x),h.y-.54),normalize(vec2(.45,1.)))-.17,max(.54-h.y,abs(h.z)-.34)));
    return U(S(d),G(bk));`),

  'b1-04': S(cam([0, 2.1, 0], .4, .3, 10.4, 34, 7.2, 15), `
    // Each turn of the stair ends higher than the last
    float d=p.y; float l=length(p.xz),a=atan(p.z,p.x); float n=20.,w=TAU/n; 
    for(int i=0;i<3;i++){ float s=floor(a/w+.5); float h=(s/n+float(i)+.5)*1.12; if(h<3.3&&h>.05){ float da=(a-s*w)*l; vec3 q=vec3(l-1.12,p.y-h,da); d=min(d,rbox(q,vec3(.68,.045,.19),.015)); d=min(d,box(q-vec3(0,-.045,-.02),vec3(.6,.03,.14)));
        d=min(d,cyl(vec3(l-1.72,p.y-h-.33,da),.018,.32)); }
      float hh=(a/TAU+float(i)+.5)*1.12; if(hh<3.35){ d=min(d,length(vec2(l-1.72,(p.y-hh-.68)*.95))-.045); d=min(d,length(vec2(l-1.79,(p.y-hh+.09)*.95))-.05);} }
    d=min(d,column(p,3.6,.3)); d=min(d,rcyl(p-vec3(0,.06,0),2.15,.07,.03)); d=min(d,tor(p-vec3(0,.13,0),2.05,.04));
    d=min(d,rcyl(p-vec3(0,3.72,0),.5,.07,.03));
    vec3 q=p-vec3(0,3.78,0); float f=cyl(q-vec3(0,.55,0),.03,.55); f=min(f,box(q-vec3(.36,.88+.05*sin(q.x*9.),.05*sin(q.x*7.)),vec3(.35,.2,.015))*.8);
    return U(S(d*.82),G(f));`),

  'b1-05': S(cam([.1, 1.7, 0], .62, .16, 9.2, 35, 5.2, 12.5), `
    // The vault stands open. The goldmine inside is ordered and labelled.
    float d=p.y; vec3 q=p-vec3(-.5,1.75,0); float l=length(q.xy); 
    float w=box(q-vec3(0,.05,.4),vec3(2.35,2.0,.35)); w=max(w,-(l-1.42)); d=min(d,w); d=min(d,max(abs(l-1.55)-.13,abs(q.z+.05)-.14));
    vec4 f=fan(q.xzy,24.); d=min(d,bolt(f.xyz-vec3(1.55,-.2,0),.06)); vec3 rv=vec3(abs(q.x)-2.2,q.z-.02,rep(q.y,.36)); d=min(d,max(length(rv)-.05,abs(q.y)-1.95)); 
    // inside
    d=min(d,box(q-vec3(.5,0,2.3),vec3(1.5,1.7,.08))); 
    // door swung out
    vec3 o=p-vec3(1.12,1.75,-.2); vec2 dr2=normalize(vec2(.62,-1.)); o=vec3(dot(o.xz,dr2)-1.42,o.y,dot(o.xz,vec2(-dr2.y,dr2.x))); vec3 m=o.xzy; float dr=rcyl(m,1.38,.17,.04); dr=min(dr,rcyl(m-vec3(0,-.2,0),1.18,.08,.03)); dr=min(dr,tor(m-vec3(0,-.27,0),1.02,.04));
    f=fan(m,12.); dr=min(dr,cap(f.xyz,vec3(.5,-.32,0),vec3(1.5,-.0,0)*vec3(.9,1,1)+vec3(0,-.3,0),.055)); dr=min(dr,cyl((f.xyz-vec3(1.36,0,0)).yxz,.075,.16));
    f=fan(m,5.); dr=min(dr,tor(m-vec3(0,-.55,0),.42,.045)); dr=min(dr,cap(f.xyz,vec3(0,-.55,0),vec3(.58,-.55,0),.035)); dr=min(dr,cyl(m-vec3(0,-.4,0),.09,.2)); dr=min(dr,gear(m-vec3(0,-.32,0),.66,.04,36.,6.));
    d=min(d,dr);
    vec3 h=vec3(p.x-1.2,abs(p.y-1.75)-.7,p.z+.1); d=min(d,rcyl(h,.14,.24,.03));
    // bars of gold
    vec3 g=p-vec3(-.5,0,1.3); float gy=clamp(floor((g.y-.45)/.19),0.,6.); float cnt=5.-ceil(gy*.65); vec3 c=vec3(repc(g.x+mod(gy,2.)*.18,.36,floor(cnt*.5)),g.y-.55-gy*.19,g.z); c.x*=1.+.25*(c.y); 
    float bar=rbox(c,vec3(.165,.085,.42),.02); d=min(d,box(g-vec3(0,.33,0),vec3(1.2,.05,.6)));
    return U(S(d*.85),G(bar*.8));`),

  'b1-06': S(cam([-.3, .5, 0], .35, .55, 7.9, 34, 6, 11.5), `
    // One track ends at a buffer. The other keeps going round.
    float d=p.y; vec2 r; 
    #define SL(q) min(box(vec3(rep(q.x,.24),q.y-.04,q.z),vec3(.065,.045,.36)),0.+min(box(vec3(0,q.y-.13,abs(q.z)-.21),vec3(9.,.05,.025)),box(vec3(0,q.y-.19,abs(q.z)-.21),vec3(9.,.022,.045))))
    vec3 a=p-vec3(-3.2,0,1.05); d=min(d,max(SL(a),abs(p.x+2.3)-1.75)); d=min(d,max(p.y-.035-.01*sin(p.x*31.)*sin(p.z*37.),max(abs(p.z-1.05)-.5,p.x+.5)));
    vec3 b=p-vec3(-.62,.42,1.05); d=min(d,rbox(b,vec3(.08,.12,.4),.02)); d=min(d,cap(vec3(b.xy,abs(b.z)-.24),vec3(0,-.4,0),vec3(0,.1,0),.05)); d=min(d,cap(vec3(b.xy,abs(b.z)-.24),vec3(.45,-.4,0),vec3(0,.05,0),.045)); d=min(d,cyl(vec3(b.y,b.x+.12,abs(b.z)-.22),.085,.05));
    vec3 c=p-vec3(1.15,0,-.25); float l=length(c.xz); vec4 f=fan(c,40.); float t=box(f.xyz-vec3(1.55,.04,0),vec3(.36,.045,.065)); t=min(t,box(vec3(abs(l-1.55)-.21,c.y-.13,0),vec3(.025,.05,1.))); t=min(t,box(vec3(abs(l-1.55)-.21,c.y-.19,0),vec3(.045,.022,1.))); t=min(t,max(c.y-.035-.01*sin(p.x*31.)*sin(p.z*37.),abs(l-1.55)-.5)); d=min(d,t);
    // depot in the loop
    vec3 e=c; float hs=box(e-vec3(0,.4,0),vec3(.55,.4,.4)); hs=min(hs,max(dot(vec2(abs(e.z),e.y-.8),normalize(vec2(.7,1.)))-.27,max(.78-e.y,abs(e.x)-.62))); hs=max(hs,-box(vec3(rep(e.x,.28),e.y-.42,abs(e.z)-.4),vec3(.08,.16,.05))); hs=min(hs,cyl(e-vec3(.3,1.1,0),.07,.3)); d=min(d,hs);
    r=S(d);
    // engine and wagons
    for(int i=0;i<4;i++){ float an=.5+float(i)*.5; vec3 q=c-vec3(1.55*cos(an),.24,1.55*sin(an)); q.xz*=rot(an+PI*.5); float v; if(i==0){ v=max(length(q.yz-vec2(.24,0))-.19,abs(q.x+.02)-.34); v=min(v,rbox(q-vec3(.2,.32,0),vec3(.14,.28,.2),.02)); v=min(v,cyl(q-vec3(-.22,.5,0),.055,.13)); v=min(v,box(q-vec3(0,.04,0),vec3(.4,.04,.2))); v=min(v,cyl(vec3(rep(q.x,.2),abs(q.z)-.2,q.y-.03).xyz*vec3(1),.085,.02)+step(.36,abs(q.x))); r=U(r,G(v)); }
      else { v=rbox(q-vec3(0,.24,0),vec3(.31,.17,.2),.02); v=max(v,-box(q-vec3(0,.38,0),vec3(.27,.14,.16))); v=min(v,cyl(vec3(abs(q.x)-.18,abs(q.z)-.2,q.y-.03),.08,.02)); v=min(v,length(vec3(rep(q.x,.15),q.y-.32,rep(q.z,.14)))-.09+step(.24,abs(q.x))+step(.14,abs(q.z))); r=U(r,S(v)); } }
    return vec2(r.x*.8,r.y);`),

  'b1-07': {...S(cam([0, .7, 0], .62, .42, 9, 34, 5.5, 11.5), `
    // A board partway through a game
    float d=p.y; vec3 b=p; d=min(d,rbox(b-vec3(0,.14,0),vec3(2.35,.14,2.35),.04)); vec2 c=floor(p.xz/.53); float ck=mod(c.x+c.y,2.); float in1=step(max(abs(p.x),abs(p.z)),2.12);
    d=min(d,box(b-vec3(0,.28,0),vec3(2.12,.02,2.12))-.012*ck*in1); d+=.01*step(.5,fract((p.x+p.z)*9.))*(1.-ck)*in1*step(.25,p.y)*step(p.y,.31);
    vec2 r=S(d); 
    for(int i=0;i<11;i++){ float t=float(i); vec2 s; float ty=0.; 
      if(i==0){s=vec2(-1,-1);ty=2.;} else if(i==1){s=vec2(1,1);ty=2.;} else if(i==2){s=vec2(-3,0);ty=1.;} else if(i==3){s=vec2(2,-2);ty=1.;} else if(i==4){s=vec2(0,-3);} else if(i==5){s=vec2(-2,-3);} else if(i==6){s=vec2(1,-1);} else if(i==7){s=vec2(-2,2);} else if(i==8){s=vec2(0,2);} else if(i==9){s=vec2(3,1);ty=1.;} else {s=vec2(2,3);}
      vec3 q=p-vec3((s.x+.5)*.53,.31,(s.y+.5)*.53); float k=rcyl(q-vec3(0,.05,0),.2,.05,.02); k=min(k,tor(q-vec3(0,.12,0),.15,.03)); float H=ty==0.?.42:ty==1.?.62:.95; 
      k=min(k,cone(q-vec3(0,H*.5,0),.14,.075,H*.42)); k=min(k,tor(q-vec3(0,H*.86,0),.085,.03)); 
      if(ty==0.) k=min(k,length(q-vec3(0,H+.06,0))-.125); else if(ty==1.){ k=min(k,cyl(q-vec3(0,H+.06,0),.16,.12)); vec4 f=fan(q,6.); k=max(k,-box(f.xyz-vec3(.15,H+.2,0),vec3(.08,.08,.035))); k=max(k,-cyl(q-vec3(0,H+.2,0),.1,.1)); }
      else { k=min(k,cone(q-vec3(0,H+.07,0),.08,.16,.13)); k=min(k,length((q-vec3(0,H+.2,0))*vec3(1,1.6,1))-.13); k=min(k,box(q-vec3(0,H+.4,0),vec3(.03,.12,.03))); k=min(k,box(q-vec3(0,H+.42,0),vec3(.085,.028,.03))); }
      r=U(r,vec2(k*.85,i==0?1.:0.)); }
    return r;`), skin: `if(n.y>.9&&p.y>.27&&p.y<.33&&max(abs(p.x),abs(p.z))<2.12){ vec2 c=floor(p.xz/.53); return mod(c.x+c.y,2.)>.5?1.:.34; } return 1.;`},

  'b1-08': S(cam([0, 1.55, 0], .2, .12, 8, 34, 6, 11), `
    // Two rings, one struck like a coin, one built from blocks, and what they share
    float d=p.y; vec3 a=p-vec3(-.95,1.7,0); a.xz*=rot(.5); vec3 q=a.xzy; float l=length(q.xz),an=atan(q.z,q.x); 
    float t=tube(q,1.35,.2,.16)-.02; t+=.03*cos(an*90.)*step(1.5,l); t=min(t,tor(vec3(q.x,abs(q.y)-.17,q.z),1.5,.035)); t=min(t,tor(vec3(q.x,abs(q.y)-.17,q.z),1.2,.03)); vec4 f=fan(q,40.); t=min(t,length(vec3(f.x-1.35,abs(q.y)-.18,f.z))-.045); d=min(d,t*.85);
    vec3 b=p-vec3(.95,1.7,0); b.xz*=rot(-.5); q=b.xzy; f=fan(q,26.); float hs=hash(f.w+40.); t=box(f.xyz-vec3(1.35,0,0),vec3(.19+.07*hs,.17+.09*hash(f.w+3.),.125)); t=max(t,-box(vec3(f.x-1.35,abs(f.y)-.24,f.z),vec3(.09,.09,.05))); t=min(t,tor(q,1.35,.12)); d=min(d,t*.85);
    vec3 s=p-vec3(-.95,.16,0); d=min(d,rbox(vec3(abs(p.x)-.95,p.y-.12,p.z),vec3(.62,.12,.42),.03)); d=min(d,rbox(vec3(abs(p.x)-.95,p.y-.27,p.z),vec3(.4,.06,.3),.02));
    vec3 o=p-vec3(0,1.7,0); float g=length(o)-.36; g+=.012*step(.5,fract(o.y*13.)); 
    return U(S(d),G(min(g,tor(o,.46,.025))));`),

  'b1-09': S(cam([0, 2.05, 0], .48, .2, 11.6, 34, 7.2, 15), `
    float d=p.y; d+=.012*smoothstep(.05,0.,abs(rep(p.x,.8)))+.012*smoothstep(.05,0.,abs(rep(p.z,.8))); 
    for(int i=0;i<5;i++) d=min(d,box(p-vec3(0,.05+float(i)*.1,0),vec3(2.75-float(i)*.13,.05,1.75-float(i)*.13)));
    vec3 q=p-vec3(0,.5,0); float w=box(q-vec3(0,.85,.25),vec3(1.85,.85,.95)); w=max(w,-box(vec3(repc(q.x,.75,2.),q.y-.85,q.z+.7),vec3(.17,.42,.1))); w=max(w,-box(q-vec3(0,.6,-.7),vec3(.27,.62,.15))); w+=.008*smoothstep(.03,0.,abs(rep(q.y,.2))); d=min(d,w);
    d=min(d,column(vec3(repc(q.x,.75,2.5+.5)-0.,q.y,q.z+1.05),1.7,.135)+step(2.1,abs(q.x))); vec3 sd=vec3(abs(q.x)-2.,q.y,repc(q.z,.68,1.)); d=min(d,column(sd,1.7,.12));
    d=min(d,box(q-vec3(0,1.8,-.03),vec3(2.25,.1,1.28))); d=min(d,box(q-vec3(0,2.,-.03),vec3(2.2,.1,1.24))); d=min(d,box(vec3(rep(q.x,.16),q.y-2.06,q.z+1.28),vec3(.045,.04,.05))+step(2.2,abs(q.x))); d=min(d,box(q-vec3(0,2.13,-.03),vec3(2.36,.045,1.38)));
    float pd=max(dot(vec2(abs(q.x),q.y-2.15),normalize(vec2(.36,1.)))-.77,max(2.15-q.y,abs(q.z+.1)-1.3)); float pi=max(dot(vec2(abs(q.x),q.y-2.24),normalize(vec2(.36,1.)))-.52,max(2.24-q.y,abs(q.z+1.4)-.12)); d=min(d,max(pd,-pi)); d=min(d,length((q-vec3(0,2.48,-1.25))*vec3(1,1,1.5))-.17);
    vec3 e=q-vec3(0,2.55,.25); d=min(d,cyl(e,.86,.35)); vec4 f=fan(e,16.); d=min(d,column(f.xyz-vec3(.8,.1,0),.62,.055)); d=min(d,rcyl(e-vec3(0,.76,0),.95,.05,.02)); d=min(d,max(length((e-vec3(0,.76,0))*vec3(1.,.92,1.))-.87+.022*abs(sin(atan(e.z,e.x)*10.)),.76-e.y));
    vec3 g=e-vec3(0,1.7,0); d=min(d,cyl(g,.2,.14)); f=fan(g,8.); d=min(d,cyl(f.xyz-vec3(.17,.12,0),.022,.14));
    vec3 lm=vec3(abs(p.x)-3.1,p.y,p.z+1.5); d=min(d,min(cyl(lm-vec3(0,.6,0),.035,.6),rcyl(lm-vec3(0,.1,0),.13,.1,.03)));
    vec2 r=S(d*.88); r=U(r,G(min(cone(g-vec3(0,.45,0),.2,.02,.2),cyl(g-vec3(0,.7,0),.015,.25)))); r=U(r,G(length(lm-vec3(0,1.28,0))-.12)); return r;`),

  'b1-10': S(cam([0, 1.75, 0], .5, .22, 7.7, 34, 5.5, 11.5), `
    // A gyroscope that corrects itself
    float d=p.y; vec3 q=p-vec3(0,1.95,0); d=min(d,rcyl(p-vec3(0,.08,0),1.,.08,.03)); d=min(d,rcyl(p-vec3(0,.2,0),.7,.06,.02)); d=min(d,tor(p-vec3(0,.17,0),.86,.035));
    vec4 f=fan(p,20.); d=min(d,length(f.xyz-vec3(.93,.17,0))-.03);
    vec3 y=q.xzy; y=vec3(q.x,q.z,q.y); float yo=max(tube(y,1.72,.05,.1),q.y+.1); d=min(d,yo); d=min(d,cyl(p-vec3(0,.3,0),.12,.12)); d=min(d,rcyl(vec3(q.y,abs(q.x)-1.72,q.z),.13,.1,.02));
    vec3 a=q; a.yz*=rot(.55); f=fan(a,90.); float t=tube(a,1.5,.045,.13); t=max(t,-box(f.xyz-vec3(1.55,.07,0),vec3(.03,.05,.012))); d=min(d,t); d=min(d,rcyl(vec3(a.x,abs(a.z)-1.44,a.y),.1,.1,.02));
    vec3 b=a; b.xy*=rot(.7); d=min(d,tube(b,1.22,.045,.12)); f=fan(b,30.); d=min(d,length(vec3(f.x-1.27,f.y,f.z))-.04); d=min(d,rcyl(vec3(b.y,abs(b.x)-1.18,b.z),.09,.09,.02));
    vec3 c=b; c.yz*=rot(-.9); d=min(d,tube(c,.96,.04,.1)); 
    vec3 e=c; e.xy*=rot(.4); float w=gear(e,.76,.09,44.,6.); d=min(d,w); d=min(d,cyl(e,.05,.93)); 
    return U(S(d*.9),G(min(length(e)-.24,length(vec3(e.x,abs(e.y)-.92,e.z))-.08)));`),

  // ---------- Book 2 ----------
  'b2-01': S(cam([0, 1.55, 0], .35, .26, 8.8, 34, 5.8, 12), `
    // One track feeds a switching hub. From there the agent has choices.
    float d=p.y; vec3 h=p-vec3(-.5,1.25,0); float hub=length(h)-.52; vec4 f=fan(h,12.); hub=max(hub,-(tube(h,.53,.03,.03))); hub=min(hub,length(f.xyz-vec3(.52,.13,0))-.035); hub=min(hub,tor(h,.6,.04)); d=min(d,hub); d=min(d,cone(p-vec3(-.5,.4,0),.42,.2,.4)); d=min(d,rcyl(p-vec3(-.5,.07,0),.62,.07,.02));
    vec3 a=p-vec3(-2.2,1.25,0); float rl=max(length(a.yz)-.16,abs(a.x)-1.3); rl=min(rl,max(max(length(a.yz)-.22,abs(rep(a.x,.3))-.05),abs(a.x)-1.3)); d=min(d,rl); vec3 st=vec3(repc(p.x+2.4,1.,1.),p.y,p.z); d=min(d,cyl(st-vec3(0,.55,0),.05,.55)); d=min(d,rcyl(st-vec3(0,.05,0),.2,.05,.02));
    vec2 r=S(d); 
    for(int i=0;i<5;i++){ float t=float(i); vec3 e=vec3(1.75+.25*sin(t*2.),.75+t*.55,(i==0||i==3)?-1.1:(i==2)?.25:(i==1?1.15:.95)); if(i==4) e=vec3(1.3,3.05,-.35);
      vec3 m1=vec3(.45,1.25+(e.y-1.25)*.25,e.z*.3), m2=vec3(1.05,e.y,e.z*.85); 
      // a sagging pipe in three limbs, with collars
      float pp=smin(cap(p,vec3(-.2,1.25,0),m1,.09),smin(cap(p,m1,m2,.09),cap(p,m2,e,.09),.12),.12); d=pp; vec3 q=p-e; vec3 qq=q; qq.xz*=rot(t); 
      float pod=length(q)-.3; pod=max(pod,-(abs(q.y)-.02)); pod=min(pod,length(q)-.27); pod=min(pod,tor(q,.36,.03)); f=fan(q,8.); pod=min(pod,length(f.xyz-vec3(.36,0,0))-.05); pod=min(pod,cyl(q,.04,.42)); 
      r=U(r,S(d)); r=U(r,vec2(pod,i==2?1.:0.)); d=min(length(p-m1)-.13,length(p-m2)-.13); r=U(r,S(d)); }
    return r;`),

  'b2-02': S(cam([0, 1.8, 0], .4, .16, 8.2, 34, 6, 11.2), `
    // Fast work, narrow neck
    float d=p.y; float l=length(p.xz); vec3 q=p-vec3(0,1.8,0); float y=abs(q.y); 
    d=min(d,rcyl(vec3(q.x,y-1.62,q.z),1.25,.09,.03)); d=min(d,rcyl(vec3(q.x,y-1.48,q.z),1.08,.06,.02)); d=min(d,tor(vec3(q.x,y-1.72,q.z),1.12,.04)); 
    vec4 f=fan(q,4.); vec3 c=f.xyz-vec3(1.05,0,0); float an=atan(c.z,c.x); float co=max(length(c.xz)-.085+.02*sin(an*2.+c.y*11.),y-1.48); co=min(co,length(vec3(c.x,rep(c.y,.74),c.z))-.13+step(1.2,y)); d=min(d,co*.8);
    // the glass, cut away toward the reader
    float R=.09+.8*pow(smoothstep(0.,1.05,y),.75)*(1.-.22*smoothstep(1.05,1.46,y)); float g=abs(l-R)-.022; g=max(g,y-1.46); g=max(g,dot(p.xz,vec2(-.39,-.92))-.06); d=min(d,g*.55);
    vec2 r=S(d);
    // parcels of work waiting above
    float s=.17; vec3 k=vec3(q.x,q.y,q.z)/s; k.xz*=rot(.4); vec3 id=floor(k+.5); vec3 v=(k-id)*s; float hh=hash2(id.xz+id.y*7.); v.xz*=rot(hh*3.); float in1=max(length(id.xz*s)-(R-.1),max(.1-id.y*s,id.y*s-1.02-.12*hh)); float bx=rbox(v,vec3(.062),.012); bx=max(bx,-box(v-vec3(0,.06,0),vec3(.07,.012,.01))); r=U(r,S(max(bx,in1-.05)*.6));
    // and the few that got through
    r=U(r,G(min(length(vec3(q.x,rep(q.y,.16),q.z))-.045+step(.08,q.y)+step(q.y,-1.05),max(ell(q-vec3(0,-1.48,0),vec3(.6,.34,.6))+.02*sin(q.x*40.)*sin(q.z*40.),-1.45-q.y))));
    return r;`),

  'b2-03': S(cam([0, 1.2, 0], .1, .2, 8.2, 34, 6.5, 11.5), `
    // A rule, an agent, a person. Which one gets the work?
    float d=p.y; float i=clamp(floor(p.x/1.75+.5),-1.,1.); vec3 q=vec3(p.x-i*1.75,p.y,p.z); float H=.75+.22*(i+1.)*.5; 
    float pl=rbox(q-vec3(0,.08,0),vec3(.68,.08,.68),.02); pl=min(pl,rbox(q-vec3(0,H*.5+.1,0),vec3(.52,H*.5-.05,.52),.02)); pl=max(pl,-box(vec3(q.x,q.y-H*.5-.1,abs(q.z)-.53),vec3(.38,H*.5-.2,.03))); pl=max(pl,-box(vec3(abs(q.x)-.53,q.y-H*.5-.1,q.z),vec3(.03,H*.5-.2,.38))); pl=min(pl,box(vec3(rep(q.x,.12),q.y-H*.5-.1,abs(q.z)-.51),vec3(.025,H*.5-.22,.02))+step(.36,abs(q.x))); pl=min(pl,rbox(q-vec3(0,H+.1,0),vec3(.64,.07,.64),.02)); d=min(d,pl);
    vec3 o=q-vec3(0,H+.17,0); vec2 r=S(d);
    if(i<-.5){ vec3 c=o-vec3(0,.55,0); c.xz*=rot(.55); float b=rbox(c,vec3(.42),.03); vec3 a=abs(c); b=max(b,-min(box(vec3(rep(c.x,.2),rep(c.y,.2),a.z-.42),vec3(.075,.075,.05)),min(box(vec3(a.x-.42,rep(c.y,.2),rep(c.z,.2)),vec3(.05,.075,.075)),box(vec3(rep(c.x,.2),a.y-.42,rep(c.z,.2)),vec3(.075,.05,.075))))); r=U(r,S(b)); }
    else if(i<.5){ vec3 c=o-vec3(0,.62,0); c.xy*=rot(.35); c.yz*=rot(.4); float g=1.618; vec3 a=abs(c); float ic=max(dot(a,normalize(vec3(1))),max(dot(a,normalize(vec3(0,g,1./g+0.))),max(dot(a,normalize(vec3(1./g,0,g))),dot(a,normalize(vec3(g,1./g,0)))))); float b=abs(ic-.46)-.03; 
      float e=1e3; vec3 n; n=normalize(vec3(1)); float m1=dot(a,n); float m2=dot(a,normalize(vec3(0,g,1./g))),m3=dot(a,normalize(vec3(1./g,0,g))),m4=dot(a,normalize(vec3(g,1./g,0))); float hi=max(max(m1,m2),max(m3,m4)); float se=max(min(max(m1,m2),max(m3,m4)),max(min(m1,m2),min(m3,m4))); b=max(b,(hi-se)-.055); b=min(b,length(c)-.23); b=min(b,tor(c,.3,.02)); b=min(b,tor(c.yxz,.3,.02)); r=U(r,S(b*.7)); r=U(r,S(cyl(o-vec3(0,.05,0),.2,.07))); }
    else { float b=ell(o-vec3(0,1.0,-.02),vec3(.165,.215,.19)); b=smin(b,cap(o,vec3(0,.62,.02),vec3(0,.86,.0),.085),.07); b=smin(b,cap(vec3(abs(o.x),o.yz),vec3(.0,.56,.02),vec3(.27,.5,.02),.12),.1); b=smin(b,ell(o-vec3(0,.36,.0),vec3(.31,.3,.19)),.1); b=max(b,.13-o.y); b=min(b,cone(o-vec3(0,.12,0),.13,.17,.08)); b=min(b,rcyl(o-vec3(0,.04,0),.22,.05,.02)); b=smin(b,ell(o-vec3(0,.98,-.21),vec3(.025,.055,.045)),.05); b=min(b,max(ell(o-vec3(0,1.05,.02),vec3(.18,.2,.2)),1.05-o.y-.35*(o.z+.05))); 
      b=min(b,max(abs(dot(vec2(abs(o.x),o.y-.33),normalize(vec2(1.,-.62)))-.0)-.022,max(abs(o.z+.19)-.03,abs(o.y-.47)-.15))); 
      r=U(r,G(b*.8)); }
    return r;`),

  'b2-04': S(cam([0, .85, 0], .3, .5, 9.2, 34, 6.2, 12), `
    // Every seat has a decision attached. One of them is empty.
    float d=p.y; float l=length(p.xz); d+=.01*smoothstep(.04,0.,abs(rep(l,.6))); 
    d=min(d,rcyl(p-vec3(0,.98,0),1.42,.06,.03)); d=min(d,tor(p-vec3(0,.98,0),1.42,.055)); d=min(d,cone(p-vec3(0,.5,0),.62,.25,.45)); d=min(d,rcyl(p-vec3(0,.06,0),.8,.06,.02)); d=max(d,-tube(p-vec3(0,1.05,0),1.05,.015,.02)); 
    vec4 f=fan(p,8.); vec3 q=f.xyz; 
    // papers, lamps
    vec3 pa=q-vec3(1.12,1.05,0); d=min(d,box(pa,vec3(.17,.012,.13))); d=min(d,box(pa-vec3(-.02,.02,.02),vec3(.15,.01,.11))); d=min(d,cap(pa,vec3(.1,.04,.18),vec3(-.12,.04,.2),.014));
    d=min(d,rcyl(p-vec3(0,1.08,0),.3,.05,.02)); d=min(d,tor(p-vec3(0,1.15,0),.24,.03)); d=min(d,length(p-vec3(0,1.2,0))-.17);
    // chairs
    vec3 c=q-vec3(2.12,0,0); float ch=rbox(c-vec3(0,.62,0),vec3(.32,.06,.32),.04); ch=min(ch,rbox(c-vec3(0,.54,0),vec3(.33,.035,.33),.01)); vec3 lg=vec3(abs(c.x)-.27,c.y-.27,abs(c.z)-.27); ch=min(ch,cyl(lg,.035,.27)); 
    vec3 bk=c-vec3(.33,1.12,0); bk.xy*=rot(.1); float b=rbox(bk,vec3(.045,.44,.31),.03); b=max(b,-box(bk,vec3(.1,.3,.21))); b=min(b,cyl(vec3(bk.x,bk.y,repc(bk.z,.1,2.)),.022,.36)); b=min(b,length(vec3(bk.x,bk.y-.5,abs(bk.z)-.27))-.05); ch=min(ch,b); vec3 ar=vec3(c.x,c.y-.88,abs(c.z)-.32); ch=min(ch,rbox(ar,vec3(.26,.03,.035),.015)); ch=min(ch,cyl(ar-vec3(-.22,-.14,0),.025,.14)); 
    // seven people, one gap
    vec2 r=S(d); bool gap=abs(f.w-3.)<.1||abs(f.w+5.)<.1; r=U(r,vec2(ch,gap?1.:0.));
    if(!gap){ vec3 o=c-vec3(.08,.68,0); float b2=ell(o-vec3(0,.32,0),vec3(.17,.4,.26)); b2=smin(b2,cap(o,vec3(-.02,.62,0),vec3(-.02,.78,0),.06),.06); b2=min(b2,ell(o-vec3(-.03,.9,0),vec3(.13,.16,.125))); vec3 am=vec3(o.x,o.y,abs(o.z)); b2=smin(b2,cap(am,vec3(0,.5,.24),vec3(-.2,.3,.32),.065),.05); b2=smin(b2,cap(am,vec3(-.2,.3,.32),vec3(-.6,.42,.14),.05),.05); r=U(r,S(b2)); }
    return r;`),

  'b2-05': S(cam([-.1, 1.25, 0], .22, .24, 8.8, 34, 6, 11.5), `
    // A tangle of intent, drawn out into even lines
    float d=p.y; vec3 q=p-vec3(-1.75,1.1,0); float l=length(q); float b=1e3; 
    for(int i=0;i<7;i++){ float t=float(i); vec3 a=q; a.xy*=rot(t*.9+.3); a.yz*=rot(t*1.3); float n=atan(a.z,a.x); float R=1.02-.025*t; float off=clamp(floor(a.y/.085+.5),-3.,3.); b=min(b,length(vec2(length(a.xz)-sqrt(max(R*R-off*off*.0072,.01)),a.y-off*.085))-.046+.006*sin(n*60.+a.y*40.)); } b=min(b,l-.9); d=min(d,b*.8);
    // the loom
    vec3 m=p-vec3(1.55,1.35,0); float fr=rbox(vec3(m.x,abs(m.y)-1.12,m.z),vec3(1.32,.09,.12),.03); fr=min(fr,rbox(vec3(abs(m.x)-1.22,m.y,m.z),vec3(.08,1.3,.1),.03)); fr=min(fr,length(vec3(abs(m.x)-1.22,m.y-1.36,m.z))-.11); fr=min(fr,rbox(vec3(abs(m.x)-1.22,m.y+1.27,m.z),vec3(.14,.07,.5),.02)); d=min(d,fr); 
    vec3 w=m; float wx=repc(w.x,.115,9.); d=min(d,max(length(vec2(wx,w.z))-.02,abs(w.y)-1.1)); 
    float wv=box(m-vec3(0,-.5,0),vec3(1.1,.56,.035)); float ix=floor(m.x/.115+.5),iy=floor(m.y/.07+.5); wv+=-.022*cos((m.y/.07)*TAU)*.5-.018*cos(PI*(ix+iy))*cos((m.x/.115)*TAU); d=min(d,wv*.6); 
    // thread from tangle to shuttle
    d=min(d,cap(p,vec3(-1.05,1.75,-.3),vec3(.75,1.62,-.12),.028)); 
    vec3 s=m-vec3(-.35,.22,-.1); float sh=ell(s,vec3(.42,.1,.1)); sh=max(sh,-box(s-vec3(0,.05,-.05),vec3(.2,.06,.06))); sh=min(sh,cyl(s.yxz,.035,.2)); 
    return U(S(d),G(sh*.7));`),

  'b2-06': S(cam([0, .25, 0], .55, .72, 8.8, 34, 6.2, 11), `
    // Walls it can see, one gate, and the agent inside
    float d=p.y; float bd=max(abs(p.x),abs(p.z)); d=min(d,rbox(p-vec3(0,.05,0),vec3(2.5,.06,2.5),.02)); vec2 t=vec2(rep(p.x,.25),rep(p.z,.25)); d+=.01*smoothstep(.015,0.,min(abs(t.x),abs(t.y)))*step(bd,2.5);
    float H=.5; float w=1e3; for(int i=0;i<4;i++){ float R=2.25-float(i)*.52; float k=max(abs(bd-R)-.07,abs(p.y-.1-H*.5)-H*.5); float s=mod(float(i),4.); vec3 g; if(i==0) g=vec3(p.x+.9,p.y,p.z+R); else if(i==1) g=vec3(p.z-.7,p.y,p.x-R); else if(i==2) g=vec3(p.x-.5,p.y,p.z-R); else g=vec3(p.z+.1,p.y,p.x+R); k=max(k,-box(g-vec3(0,.6,0),vec3(.21,.7,.2))); w=min(w,k);
      float cp=max(abs(bd-R)-.1,abs(p.y-.1-H)-.03); cp=max(cp,-box(g-vec3(0,.6,0),vec3(.21,.7,.25))); w=min(w,cp); vec3 gp=vec3(abs(g.x)-.25,g.y-.42,g.z); w=min(w,rbox(gp,vec3(.06,.38,.12),.015)); w=min(w,length(gp-vec3(0,.44,0))-.075); }
    float br=floor(p.y/.1); float al=abs(p.x)>abs(p.z)?p.z:p.x; w+=.007*smoothstep(.02,0.,abs(rep(p.y,.1)))+.007*smoothstep(.02,0.,abs(rep(al+mod(br,2.)*.11,.22))); d=min(d,w); 
    vec3 c=vec3(abs(p.x)-2.25,p.y,abs(p.z)-2.25); d=min(d,rbox(c-vec3(0,.45,0),vec3(.17,.42,.17),.02)); d=min(d,cone(c-vec3(0,1.,0),.24,.01,.15)); 
    d=min(d,box(vec3(p.x+1.35,p.y-.42,p.z-.0),vec3(.05,.3,.2))+9.);
    vec3 a=p-vec3(.05,.36,.0); float g=length(a)-.24; g=max(g,-tor(a,.245,.02)); g=min(g,length(a)-.225); g=min(g,tor(a-vec3(0,-.17,0),.2,.03)); 
    // its trail so far
    float tr=1e3; for(int i=0;i<9;i++){ float k=float(i); vec3 s; s=k<4.?vec3(-.25-k*.13,.13,.05):vec3(-.93+.0*k,.13,.05+(k-4.)*.0-(k-4.)*.16); tr=min(tr,length(p-s)-.035);} 
    return U(S(d*.85),G(min(g,tr)));`),

  'b2-07': S(cam([0, 1.45, 0], .3, .22, 8.6, 34, 5.5, 11.8), `
    // A chain is only its joins
    float d=p.y; vec2 r; vec3 q=p-vec3(0,1.5,0); q.xy*=rot(-.16); q.y+=.1*q.x*q.x*.35-.12; float s=1.12; float i=clamp(floor(q.x/s+.5),-4.,4.); r=S(d);
    for(int j=-1;j<=1;j++){ float k=i+float(j); vec3 c=q-vec3(k*s,0,0); c.yz*=rot(mod(k,2.)*PI*.5+.35); vec3 e=vec3(max(abs(c.x)-.42,0.)*sign(c.x),c.y,c.z); float l=length(vec2(length(e.xy)-.4,e.z)); float an=atan(e.z,length(e.xy)-.4); float ln=l-.165+.012*sin(an*3.+c.x*28.*sign(c.y)); 
      ln=min(ln,max(l-.2,abs(c.x)-.06)); r=U(r,vec2(ln*.8,k==0.?1.:0.)); }
    // a pier at each end
    vec3 b=vec3(abs(p.x)-3.35,p.y,p.z); r=U(r,S(min(rbox(b-vec3(0,.1,0),vec3(.62,.1,.62),.03),rbox(b-vec3(0,.7,0),vec3(.42,.6,.42),.04)))); 
    // links are proved on the bench
    vec3 g=p-vec3(0,0,1.3); r=U(r,S(min(rbox(p-vec3(0,.07,0),vec3(2.2,.07,.75),.02),box(vec3(rep(p.x,.2),p.y-.145,p.z+.68),vec3(.012,.012,.05))+step(2.15,abs(p.x))))); return r;`),

  'b2-08': S(cam([0, 1.65, 0], .32, .12, 8.4, 34, 5.8, 10.8), `
    // Capacity has a red line, and the needle is near it
    float d=p.y; vec3 q=(p-vec3(0,1.85,0)).xzy; q.y=-q.y; float l=length(q.xz); d=min(d,rcyl(q,1.55,.3,.06)); d=max(d,-cyl(q-vec3(0,.3,0),1.36,.14)); d=min(d,tor(q-vec3(0,.3,0),1.45,.09)); vec4 f=fan(q,12.); d=min(d,bolt(f.xyz-vec3(1.62,.12,0),.09)); d=min(d,tube(q,1.62,.1,.09));
    float a=atan(q.z,q.x); // ticks over the upper sweep
    vec3 t=q; f=fan(q,72.); float on=step(-.75,q.z/max(l,.01)); d=min(d,box(f.xyz-vec3(1.18,.18,0),vec3(.07,.025,.013))+(1.-on)*3.); f=fan(q,12.); d=min(d,box(f.xyz-vec3(1.12,.19,0),vec3(.14,.035,.026))+(1.-on)*3.); d=min(d,tube(q-vec3(0,.17,0),.93,.018,.02)); d=min(d,tube(q-vec3(0,.17,0),1.29,.012,.02)); d=min(d,rcyl(q-vec3(0,.2,0),.2,.12,.03));
    // sub dial
    vec3 s=q-vec3(0,.17,-.58); d=min(d,tube(s,.25,.02,.03)); f=fan(s,16.); d=min(d,box(f.xyz-vec3(.2,0,0),vec3(.03,.02,.008))); d=min(d,cap(s,vec3(0,.02,0),vec3(.1,.02,.13),.014));
    // pipework
    d=min(d,cyl(p-vec3(0,.25,.05),.17,.3)); d=min(d,rcyl(p-vec3(0,.42,.05),.27,.05,.02)); float pp=max(length(p.yz-vec2(.24,.05))-.17,abs(p.x)-3.6); d=min(d,pp); vec3 c=vec3(abs(p.x)-1.15,p.y-.24,p.z-.05); d=min(d,rcyl(c.yxz,.29,.05,.015)); d=min(d,rcyl(c.yxz-vec3(0,.13,0),.29,.05,.015)); f=fan(c.yxz-vec3(0,.2,0),8.); d=min(d,bolt(f.xyz-vec3(.23,0,0),.035)); 
    vec3 v=vec3(abs(p.x)-2.3,p.y-.55,p.z-.05); d=min(d,cyl(v,.05,.3)); d=min(d,tor(v-vec3(0,.3,0),.3,.04)); f=fan(v,5.); d=min(d,cap(f.xyz,vec3(0,.3,0),vec3(.3,.3,0),.022));
    vec3 n=q-vec3(0,.27,0); n.xz*=rot(.62); float nd=max(abs(n.z)-.055*(1.-(n.x+.35)/1.5),max(abs(n.y)-.02,abs(n.x-.4)-.72)); nd=min(nd,rcyl(n,.1,.08,.02)); nd=min(nd,tube(n+vec3(.36,0,0),.09,.025,.02)); f=fan(q,72.); float hot=step(.25,a)*step(a,.95); nd=min(nd,box(f.xyz-vec3(1.18,.2,0),vec3(.075,.03,.03))+(1.-hot)*3.); 
    return U(S(d*.9),G(nd*.85));`),

  'b2-09': S(cam([.2, .55, .1], .5, .52, 7.4, 34, 5.5, 10.8), `
    // The evidence, bound and sealed
    float d=p.y; vec2 r; float k=clamp(floor(p.y/.2),0.,4.); vec3 q=vec3(p.x+.45,p.y-(k+.5)*.2,p.z); q.xz*=rot((hash(k+2.)-.5)*.5); q.x-=(hash(k+7.)-.5)*.18; float s=rbox(q,vec3(1.35,.088,.98),.012); s+=.007*sin(q.y*170.); s=min(s,rbox(vec3(q.x,abs(q.y)-.085,q.z),vec3(1.4,.014,1.02),.008)); d=min(d,s*.8);
    vec3 t=p-vec3(-.45,1.01,0); t.xz*=rot((hash(6.)-.5)*.5-.05); // the top sheet with typed lines and a ribbon
    float sh=box(t,vec3(1.22,.012,.86)); float ln=floor((t.z+.1)/.115+.5); float len=.95-.5*hash(ln+4.); sh=min(sh,box(vec3(t.x+.95-len,t.y-.016,rep(t.z+.1,.115)),vec3(len,.007,.02))+step(.72,abs(t.z))+step(.35,t.x)*step(.0,t.z)); sh=min(sh,box(vec3(t.x,t.y-.016,t.z+.72),vec3(.5,.01,.04))); d=min(d,sh);
    d=min(d,max(abs(t.x-.72)-.1,max(abs(t.y+.5)-.53,abs(t.z)-1.06))); 
    vec3 w=t-vec3(.72,.07,.3); float an=atan(w.z,w.x),l=length(w.xz); float sl=rcyl(w,.33+.02*sin(an*7.)+.012*sin(an*13.),.06,.03); sl=max(sl,-tube(w-vec3(0,.07,0),.24,.012,.025)); vec4 f=fan(w,5.); sl=min(sl,max(dot(f.xz,vec2(.6,.8))-.12,max(dot(f.xz,vec2(.6,-.8))-.12,abs(w.y-.06)-.03))); r=G(sl);
    // the stamp that made it
    vec3 st=p-vec3(1.75,0,-.55); float b=rcyl(st-vec3(0,.16,0),.36,.16,.03); b=min(b,tor(st-vec3(0,.33,0),.3,.04)); b=min(b,cone(st-vec3(0,.5,0),.2,.09,.2)); b=min(b,ell(st-vec3(0,.98,0),vec3(.2,.34,.2))); b=min(b,tor(st-vec3(0,.7,0),.12,.04)); d=min(d,b);
    // a loupe
    vec3 g=p-vec3(1.55,.12,.95); d=min(d,tube(g,.42,.045,.07)); d=min(d,ell(g,vec3(.4,.05,.4))); vec3 h=g; h.xz*=rot(-.7); d=min(d,cap(h,vec3(.46,0,0),vec3(1.25,-.02,0),.075)); d=min(d,rcyl(h.yxz-vec3(0,.52,0),.1,.05,.015)); 
    return U(S(d*.9),r);`),

  'b2-10': S(cam([0, 1.75, 0], .3, .26, 9.4, 34, 6, 11.5), `
    // Five columns. Take one away and the roof is unsafe.
    float d=p.y; for(int i=0;i<4;i++) d=min(d,cyl(p-vec3(0,.06+float(i)*.12,0),2.1-float(i)*.15,.06)); vec3 q=p-vec3(0,.48,0); vec4 f=fan(vec3(q.x*cos(.94)-q.z*sin(.94),q.y,q.x*sin(.94)+q.z*cos(.94)),5.); d=min(d,column(f.xyz-vec3(1.28,0,0),1.75,.19));
    vec3 e=q-vec3(0,1.85,0); d=min(d,tube(e,1.28,.23,.1)); d=min(d,tube(e-vec3(0,.2,0),1.28,.2,.1)); f=fan(e,60.); d=min(d,box(f.xyz-vec3(1.5,.24,0),vec3(.04,.045,.04))); d=min(d,tube(e-vec3(0,.33,0),1.28,.32,.04)); f=fan(e,20.); d=min(d,length(vec3(f.x-1.5,f.y-.12,f.z))-.045);
    float dm=max(abs(length((e-vec3(0,.25,0))*vec3(1,1.15,1))-1.32)-.04,.36-e.y); dm+=.018*abs(sin(atan(e.z,e.x)*15.)); dm=max(dm,-cyl(e-vec3(0,1.4,0),.3,.4)); d=min(d,dm*.85); d=min(d,tor(e-vec3(0,1.36,0),.33,.05));
    // the flame they protect
    vec3 b=q; float bw=cone(b-vec3(0,.33,0),.16,.12,.33); bw=min(bw,rcyl(b-vec3(0,.06,0),.32,.06,.02)); bw=min(bw,max(ell(b-vec3(0,.86,0),vec3(.42,.24,.42)),b.y-.86)); bw=min(bw,tor(b-vec3(0,.86,0),.41,.03)); d=min(d,bw);
    float t=clamp((b.y-.86)/.62,0.,1.); vec2 c=b.xz+.07*sin(b.y*9.)*vec2(1,.4); float fl=max(length(c)-.24*sin(sqrt(t)*2.9+.18)-.01,abs(b.y-1.17)-.32); fl+=.02*sin(atan(b.z,b.x)*5.+b.y*9.); 
    return U(S(d*.9),G(fl*.55));`),

  'b2-11': S(cam([0, 1.65, 0], .35, .2, 8, 34, 5.8, 11), `
    // It broke. The cage held.
    float d=p.y; vec3 q=p-vec3(0,1.75,0); vec2 r; float sh=1e3; 
    for(int i=0;i<8;i++){ float t=float(i); vec3 s=vec3(mod(t,2.)*2.-1.,mod(floor(t*.5),2.)*2.-1.,floor(t*.25)*2.-1.); float ex=.24+.2*hash(t+1.); vec3 c=q-normalize(s)*ex; c.xy*=rot((hash(t)-.5)*.22); c.yz*=rot((hash(t+5.)-.5)*.22); vec3 w=c*s; float jag=.05*sin(c.y*9.+c.z*5.+t)+.03*sin(c.x*17.-c.z*11.); float o=max(abs(length(c)-.86)-.12,-(min(w.x,min(w.y,w.z))-jag)); o+=.012*step(.5,fract(length(c.xz)*9.))*step(.97,length(c)/.98); sh=min(sh,o*.7);} 
    d=min(d,sh); for(int i=0;i<10;i++){ float t=float(i); float a=t*2.4; vec3 c=p-vec3(cos(a)*(1.35+hash(t)*.4),.09,sin(a)*(1.2+.4*hash(t+3.))); c.xz*=rot(t); c.xy*=rot(.5); d=min(d,box(c,vec3(.12,.05,.08)*(0.6+hash(t+8.)))); }
    // cage
    float cg=tor(q,1.55,.05); cg=min(cg,tor(vec3(q.x,abs(q.y)-.8,q.z),1.32,.045)); for(int i=0;i<4;i++){ vec3 m=q; m.xz*=rot(float(i)*PI/4.+.2); cg=min(cg,tor(m.xzy,1.55,.04)); } vec4 f=fan(vec3(q.x*cos(.2)-q.z*sin(.2),q.y,q.x*sin(.2)+q.z*cos(.2)),8.); cg=min(cg,rcyl((f.xyz-vec3(1.55,0,0)).yxz,.1,.06,.015)); cg=min(cg,rcyl(vec3(q.x,abs(q.y)-1.55,q.z),.22,.07,.02)); d=min(d,cg); d=min(d,cone(p-vec3(0,.1,0),.85,.3,.1)); d=min(d,rcyl(p-vec3(0,.05,0),1.1,.05,.02)); 
    float co=length(q)-.42+.05*sin(q.x*13.)*sin(q.y*12.)*sin(q.z*14.); r=U(S(d),G(co*.8)); return r;`),

  'b2-12': S(cam([0, 1.05, 0], .35, .3, 8.6, 34, 5.8, 11.5), `
    // Value stacks up. Speed only spins.
    float d=p.y; vec2 r=S(d); float i=clamp(floor((p.x+.1)/.98+.5),-2.,2.); 
    for(int j=-1;j<=1;j++){ float k=clamp(i+float(j),-2.,2.); float n=3.+(k+2.)*3.+step(1.5,k)*2.; vec3 q=p-vec3(k*.98-.1,0,.12*sin(k*2.)); float c=clamp(floor(q.y/.155),0.,n-1.); vec3 e=q-vec3((hash(c+k*7.)-.5)*.07,(c+.5)*.155,(hash(c+k*3.)-.5)*.07); float an=atan(e.z,e.x); 
      float co=rcyl(e,.43,.072,.018); co+=.012*step(.0,sin(an*60.))*step(.41,length(e.xz)); co=max(co,-tube(vec3(e.x,abs(e.y)-.08,e.z),.33,.012,.02)); float top=step(n-1.5,c); if(top>.5){ vec4 f=fan(e,5.); co=min(co,max(dot(f.xz,vec2(.6,.8))-.13,max(dot(f.xz,vec2(.6,-.8))-.13,abs(e.y-.07)-.03))); f=fan(e,24.); co=min(co,length(f.xyz-vec3(.37,.072,0))-.018);} r=U(r,vec2(co*.85,(k>1.5&&top>.5)?1.:0.)); }
    // loose change
    for(int j=0;j<5;j++){ float t=float(j); vec3 e=p-vec3(-1.9+t*.85,.075+(j==2?.28:0.),-1.15-.25*sin(t*3.)); if(j==2){ e.xy*=rot(.5); e.yz*=rot(-.9);} float co=rcyl(e,.4,.07,.018)+.012*step(.0,sin(atan(e.z,e.x)*56.))*step(.38,length(e.xz)); co=max(co,-tube(e-vec3(0,.08,0),.31,.012,.02)); vec4 f=fan(e,5.); co=min(co,max(dot(f.xz,vec2(.6,.8))-.12,max(dot(f.xz,vec2(.6,-.8))-.12,abs(e.y-.065)-.03))); r=U(r,S(co*.85)); }
    // ledger under it all
    r=U(r,S(rbox(p-vec3(0,-.02,0),vec3(3.1,.05,1.9),.02))); return r;`),

  'b2-13': S(cam([0, .55, 0], .1, .62, 8.6, 34, 6, 10.6), `
    // Ninety days on a dial, in three raised parts
    float d=p.y; float l=length(p.xz),a=atan(-p.z,p.x); d=min(d,rcyl(p-vec3(0,.08,.0),2.45,.08,.03)); d=min(d,tor(p-vec3(0,.16,0),2.38,.045)); 
    float u=clamp(a,0.,PI-.0001); float st=floor(u/PI*3.); float on=step(0.,a); float h=.12+.13*(2.-st); float sec=max(abs(l-1.45)-.62,abs(p.y-.16-h*.5)-h*.5); sec=max(sec,.03-abs(rep(u-0.,PI/3.))*l*1.); sec=max(sec,(on>.5?-.0:1.)*1.-.0+(on>.5?-1.:0.)); 
    vec3 q=vec3(p.x,p.y,-p.z); vec4 f=fan(vec3(q.x*cos(PI/180.)+q.z*sin(PI/180.),q.y,-q.x*sin(PI/180.)+q.z*cos(PI/180.)),180.); sec=max(sec,-(box(f.xyz-vec3(1.88,.16+h,0),vec3(.13,.03,.009)))); sec=max(sec,-tube(p-vec3(0,.16+h,0),1.7,.01,.02)); d=min(d,sec*.8);
    f=fan(p,24.); d=min(d,min(length(f.xyz-vec3(2.22,.17,0))-.035,box(f.xyz-vec3(2.22,.16,0),vec3(.09,.015,.01)))); 
    // lower half: compass rose
    vec3 w=p-vec3(0,.17,.0); f=fan(w,8.); float rs=max(max(dot(f.xz,normalize(vec2(.25,1.)))-.2,dot(f.xz,normalize(vec2(.25,-1.)))-.2),abs(w.y)-.035+.03*abs(f.z)*4.); rs=max(rs,-w.z+.03); d=min(d,rs*.8); f=fan(w,60.); d=min(d,box(f.xyz-vec3(1.62,0,0),vec3(.12,.02,.012))+step(p.z,.05)); d=min(d,tube(w,1.8,.015,.02)); d=min(d,tube(w,1.44,.012,.02));
    d=min(d,rcyl(p-vec3(0,.3,0),.42,.16,.03)); d=min(d,tor(p-vec3(0,.46,0),.36,.035)); 
    // gnomon
    vec3 g=p-vec3(0,.46,0); g.xz*=rot(.72); float gn=max(max(dot(g.xy-vec2(1.12,0),normalize(vec2(.95,1.05))),-g.x-.12),max(abs(g.z)-.035,-g.y)); gn=max(gn,-(length(g.xy-vec2(.28,.36))-.2)); gn=min(gn,length(g-vec3(-.1,1.3,0))-.09); 
    return U(S(d*.85),G(gn*.85));`),

  // ---------- Book 2's own rooms ----------
  'b2-radar': S(cam([0, 2.25, 0], .3, .13, 10.6, 34, 6.4, 13.8), `
    // Seen early, far out: a lighthouse on its rock
    float sea=.12*sin(p.x*2.3+p.z*.8)+.06*sin(p.x*5.1-p.z*2.6)+.03*sin(p.z*7.+p.x*3.); float d=(p.y-.2-sea)*.7; float l=length(p.xz),a=atan(p.z,p.x);
    float rk=ell(p-vec3(0,-.1,0),vec3(2.35,1.05,1.7))+.13*sin(p.x*5.+p.y*3.)*sin(p.z*6.+1.)+.07*sin(p.x*13.+p.z*4.)*sin(p.y*12.)+.03*sin(p.x*29.)*sin(p.z*31.+p.y*20.); rk=min(rk,ell(p-vec3(-2.7,.05,.6),vec3(.7,.42,.5))+.08*sin(p.x*11.)*sin(p.z*9.)); rk=min(rk,ell(p-vec3(2.6,.0,-.5),vec3(.6,.36,.45))+.07*sin(p.x*12.)*sin(p.z*10.)); d=min(d,rk*.55);
    // foam where the sea meets the rock
    d=min(d,(length(vec2(l*(1.+.16*sin(a*3.))-2.3,p.y-.26))-.07+.05*sin(a*31.+p.y*9.))*.5);
    vec3 q=p-vec3(0,.82,0); float y=clamp(q.y/2.6,0.,1.); float R=.72-.3*y+.09*(1.-y)*(1.-y); float t=max(l-R,abs(q.y-1.3)-1.3); 
    t+=.012*smoothstep(.02,0.,abs(rep(q.y,.17))); float w=floor((q.y-.35)/.75+.5); vec2 wp=vec2(a+1.35+w*.5,q.y-.35-w*.75); t=max(t,-max(archway(vec2(wp.x*R,wp.y+.12),.075,.16),R-.12-l)); 
    d=min(d,t*.85); d=min(d,rcyl(q-vec3(0,.03,0),.95,.08,.03)); d=min(d,tube(q-vec3(0,.9,0),.6,.05,.04)); d=min(d,tube(q-vec3(0,1.75,0),.51,.045,.035));
    // gallery, lamp room and dome
    vec3 g=q-vec3(0,2.62,0); d=min(d,cone(g-vec3(0,-.07,0),.44,.66,.09)); d=min(d,rcyl(g-vec3(0,.05,0),.7,.04,.015)); vec4 f=fan(g,24.); d=min(d,cyl(f.xyz-vec3(.65,.22,0),.013,.17)); d=min(d,tor(g-vec3(0,.38,0),.65,.02)); d=min(d,tor(g-vec3(0,.24,0),.65,.011)); 
    f=fan(g,10.); d=min(d,box(f.xyz-vec3(.41,.42,0),vec3(.018,.36,.018))); d=min(d,tube(g-vec3(0,.12,0),.41,.03,.05)); d=min(d,tube(g-vec3(0,.78,0),.42,.045,.035)); vec3 h=g-vec3(0,.8,0); float dm=max(length(h*vec3(1,1.15,1))-.47,-h.y); dm+=.012*abs(sin(a*8.)); d=min(d,dm); d=min(d,length(h-vec3(0,.46,0))-.075); d=min(d,cap(h,vec3(0,.45,0),vec3(0,.95,0),.016)); d=min(d,cap(h,vec3(-.16,.74,0),vec3(.2,.74,0),.014));
    vec2 r=S(d); vec3 o=g-vec3(0,.43,0); float lamp=length(o)-.2; r=U(r,G(min(lamp,tube(vec3(o.x,abs(o.y)-.1,o.z),.24,.02,.015)))); 
    // two bundles of rays, turning
    vec3 b=o; b.xz*=rot(-.5); b.xy*=rot(-.05); float sg=sign(b.x); b.x=abs(b.x); float an=atan(length(b.yz),b.x); float ph=atan(b.z,b.y); vec3 c=vec3(b.x,b.yz); float cone1=length(b.yz)/max(b.x,.01); 
    float ry=1e3; for(int i=0;i<9;i++){ float k=float(i); vec3 e=normalize(vec3(1.,.021*(k-4.)*1.5,.16*sin(k*2.1)*.5)); ry=min(ry,cap(b,e*.62,e*(3.1+1.4*hash(k+3.*sg)),.006+.006*min(length(b),4.)*.6)); } r=U(r,G(ry));
    // the keeper's house and steps
    vec3 k=p-vec3(-1.12,.78,-.35); k.xz*=rot(.25); float hs=box(k-vec3(0,.25,0),vec3(.42,.3,.3)); hs=max(hs,-box(vec3(abs(k.x)-.2,k.y-.3,k.z+.3),vec3(.07,.09,.04))); hs=min(hs,max(dot(vec2(abs(k.z),k.y-.55),normalize(vec2(.75,1.)))-.27,max(.5-k.y,abs(k.x)-.48))); hs=min(hs,box(k-vec3(.25,.82,.05),vec3(.07,.18,.07))); r=U(r,S(hs));
    for(int i=0;i<7;i++){ float n=float(i); r=U(r,S(box(p-vec3(.55+n*.17,.8-n*.09,-1.1-n*.06),vec3(.12,.05,.2)))); }
    // a buoy, and a boat coming in
    vec3 u=p-vec3(1.75,.28,-2.2); u.xy*=rot(.16); float by=cone(u-vec3(0,.02,0),.26,.3,.1); by=min(by,cone(u-vec3(0,.38,0),.2,.05,.27)); by=min(by,tor(u-vec3(0,.12,0),.29,.04)); r=U(r,S(by)); r=U(r,G(length(u-vec3(0,.74,0))-.075));
    u=p-vec3(-2.45,.27,-1.5); u.xz*=rot(.35); u.xy*=rot(-.08); float bt=max(ell(u-vec3(0,.12,0),vec3(.75,.32,.26)),u.y-.12-.12*u.x*u.x); bt=max(bt,-ell(u-vec3(0,.2,0),vec3(.62,.24,.19))); bt=min(bt,cap(u,vec3(.05,0,0),vec3(.05,1.35,0),.022)); vec3 sl=vec3(u.x-.05,u.y-.75,u.z+.1*cos(u.y*2.)); bt=min(bt,max(max(sl.x-.52*(1.-(u.y-.3)/1.05),-sl.x+.03),max(abs(sl.z)-.014,abs(sl.y)-.5))); bt=min(bt,max(max(-sl.x-.38*(1.-(u.y-.3)/.85),sl.x+.03),max(abs(sl.z)-.014,abs(sl.y+.05)-.4))); r=U(r,S(bt*.8)); return r;`),

  'b2-forge': {...S(cam([0, 1.6, -.55], .72, .25, 9.4, 34, 5.8, 12.6), `
    // A hand press: type in the bed, paper on the line
    float d=p.y; vec3 x=vec3(abs(p.x),p.yz); d=min(d,rbox(p-vec3(0,.12,0),vec3(1.25,.12,.85),.04)); 
    // two carved cheeks, a head and a winter
    vec3 c=x-vec3(.92,1.75,0); float ck=rbox(c,vec3(.15,1.6,.24),.03); ck=min(ck,rbox(c-vec3(0,-1.42,0),vec3(.2,.2,.34),.03)); ck=max(ck,-box(vec3(c.x-.15,rep(c.y,.8),c.z),vec3(.03,.32,.13))); ck=min(ck,rbox(c-vec3(0,1.5,0),vec3(.21,.12,.3),.03)); ck=min(ck,length(c-vec3(0,1.75,0))-.15); d=min(d,ck);
    d=min(d,rbox(p-vec3(0,3.05,0),vec3(1.05,.22,.27),.05)); float cr=max(length(p.xy-vec2(0,3.0))-.75,max(3.2-p.y,abs(p.z)-.12)); cr=max(cr,-(length(p.xy-vec2(0,3.42))-.17)); d=min(d,cr); d=min(d,rbox(p-vec3(0,.98,0),vec3(.95,.12,.24),.03)); d=min(d,rbox(p-vec3(0,2.42,0),vec3(.9,.09,.2),.03));
    // screw, bar and platen
    vec3 s=p-vec3(0,2.35,0); float an=atan(s.z,s.x); float sc=max(length(s.xz)-.13-.022*sin(an*2.+s.y*46.),abs(s.y)-.62); d=min(d,sc*.7); d=min(d,rcyl(p-vec3(0,2.05,0),.2,.09,.02)); vec3 b=p-vec3(0,2.05,0); b.xz*=rot(.75); d=min(d,cap(b,vec3(0,0,0),vec3(-1.6,.03,0),.045)); d=min(d,cap(b,vec3(-1.35,.03,0),vec3(-1.75,.03,0),.075)); d=min(d,length(b-vec3(-1.78,.03,0))-.09);
    d=min(d,rbox(p-vec3(0,1.68,0),vec3(.5,.1,.42),.03)); for(int i=0;i<2;i++) d=min(d,cyl(vec3(x.x-.36,p.y-1.95,p.z),.03,.28));
    // rails run out to the reader, carrying the bed
    d=min(d,box(vec3(x.x-.42,p.y-1.2,p.z+.55),vec3(.05,.06,2.0))); vec3 lg=vec3(x.x-.42,p.y-.6,p.z+2.3); d=min(d,rbox(lg,vec3(.07,.6,.09),.02)); d=min(d,box(lg+vec3(.42,.35,0),vec3(.42,.04,.05))); vec3 h=(p-vec3(.62,1.12,-1.15)); d=min(d,cyl(h.yxz,.045,.2)); vec4 f=fan(h.yxz-vec3(0,.2,0),4.); d=min(d,cap(f.xyz,vec3(0),vec3(.36,0,0),.026)); d=min(d,length(f.xyz-vec3(.36,.06,0))-.05); d=min(d,tor(h.yxz-vec3(0,.2,0),.2,.025));
    vec3 q=p-vec3(0,1.33,-1.35); float bd=rbox(q,vec3(.56,.07,.72),.02); bd=max(bd,-box(q-vec3(0,.06,0),vec3(.49,.05,.65))); d=min(d,bd); vec2 r=S(d);
    float ln=rep(q.z,.115),li=floor(q.z/.115+.5),wd=rep(q.x+hash(li)*.05,.062+.03*hash(li+3.)); float ty=box(vec3(wd,q.y-.05,ln),vec3(.022,.045,.036)); ty=max(ty,max(abs(q.x)-.45+.3*step(.72,hash(li+9.))*step(0.,q.x),abs(q.z)-.6)); r=U(r,G(ty*.7));
    // the tympan stands open with a sheet pinned to it
    vec3 t=p-vec3(0,1.42,-2.06); t.yz*=rot(.62); float ty2=rbox(t-vec3(0,.66,0),vec3(.54,.66,.03),.015); ty2=max(ty2,-box(t-vec3(0,.66,-.03),vec3(.46,.58,.02))); r=U(r,S(ty2)); 
    // printed sheets drying overhead
    vec3 w=p-vec3(0,3.0,.95); float cat=3.02-.05*(1.-p.x*p.x*.05); r=U(r,S(max(length(vec2(p.y-3.02,w.z))-.014,abs(p.x)-3.4))); float n=clamp(floor(p.x/.86+.5),-4.,4.); vec3 e=vec3(p.x-n*.86,p.y-2.55,w.z+.05*sin(p.y*4.+n*2.)); if(abs(n)>1.5){ float sh=box(e,vec3(.33,.46,.012)); float l2=rep(e.y,.09); sh+=.006*step(abs(l2),.022)*step(abs(e.x),.25)*step(e.y,.3); r=U(r,S(sh*.8)); r=U(r,S(rbox(e-vec3(0,.46,0),vec3(.03,.07,.03),.01))); }
    // cases of type and a pile of paper
    vec3 k=p-vec3(2.0,0,-1.9); k.xz*=rot(.5); float cs=rbox(k-vec3(0,.55,0),vec3(.62,.55,.42),.02); vec3 dr=vec3(k.x,rep(k.y-.1,.17),k.z+.42); cs=min(cs,rbox(dr,vec3(.55,.065,.03),.01)+step(1.02,k.y)); cs=min(cs,length(vec3(abs(k.x)-.25,dr.y,dr.z+.04))-.026+step(1.02,k.y)); vec3 to=k-vec3(0,1.28,.05); to.yz*=rot(-.45); float tr=rbox(to,vec3(.66,.05,.46),.01); tr=max(tr,-box(vec3(rep(to.x,.147),to.y-.05,rep(to.z,.15)),vec3(.062,.035,.063))); cs=min(cs,tr); r=U(r,S(cs));
    vec3 m=p-vec3(-2.1,0,.55); m.xz*=rot(.9); float pl=rbox(m-vec3(0,.12,0),vec3(.62,.12,.48),.02); float pk=clamp(floor((m.y-.24)/.028),0.,26.); pl=min(pl,box(m-vec3(.03*(hash(pk)-.5),.24+(pk+.5)*.028,.03*(hash(pk+5.)-.5)),vec3(.5,.0115,.37))); r=U(r,S(pl*.8));
    // two ink balls on the stack
    vec3 i1=m-vec3(-.12,1.13,0.); i1.xz*=rot(.4); float ib=length(i1*vec3(1,1.3,1))-.17; ib=min(ib,cap(i1,vec3(0,.1,0),vec3(0,.38,0),.035)); ib=min(ib,length(i1-vec3(0,.42,0))-.055); r=U(r,S(ib*.8)); return r;`), skin: `return abs(p.z-.95)<.14&&p.y>2.02&&p.y<3.&&abs(n.z)>.8?2.1:1.;`},

  'b2-tools': S(cam([0, 1.55, 0], .35, .24, 9.2, 34, 5.8, 12.2), `
    // Instruments for thirteen decisions, laid out on one bench
    float d=p.y; float bt=rbox(p-vec3(0,.36,0),vec3(3.1,.07,1.55),.02); bt+=.008*smoothstep(.02,0.,abs(rep(p.z,.42))); vec3 lg=vec3(abs(p.x)-2.75,p.y-.16,abs(p.z)-1.25); bt=min(bt,rbox(lg,vec3(.12,.17,.12),.02)); d=min(d,bt); vec3 q=p-vec3(0,.43,0); 
    // a sheet, with the circle being drawn
    d=min(d,box(q-vec3(-.2,.008,-.1),vec3(1.75,.008,1.25))); float l=length(q.xz-vec2(-.55,-.1)); d=min(d,max(abs(l-.95)-.014,abs(q.y-.02)-.012)); d=min(d,max(abs(l-.62)-.007,abs(q.y-.02)-.008)); d=min(d,max(min(abs(q.z+.1),abs(q.x+.55))-.006,max(l-1.12,abs(q.y-.02)-.008)));
    // the compass, standing open
    vec3 c=q-vec3(-.55,0,-.1); vec3 tp=vec3(.42,2.75,.12); vec3 a=vec3(0,0,0),b=vec3(.95,0,.0); float cp=cap(c,vec3(.0,.02,0),vec3(.02,.35,.01),.018); vec3 am=mix(a,tp,.12),bm=mix(b,tp,.12); cp=min(cp,cap(c,am,tp,.075-.02*clamp(1.-c.y/2.7,0.,1.))); cp=min(cp,cap(c,mix(b,tp,.02),bm,.025)); cp=min(cp,cap(c,bm,tp,.075-.02*clamp(1.-c.y/2.7,0.,1.))); cp=min(cp,length(c-am)-.09); cp=min(cp,length(c-mix(a,tp,.5))-.1); cp=min(cp,length(c-mix(b,tp,.5))-.1); cp=min(cp,length(c-bm)-.09); d=min(d,cp); vec3 ar=c-vec3(.52,0,0); vec2 wh=vec2(length(vec2(c.x-.33,c.y-.2))-1.0,c.z-.05); d=min(d,max(length(wh)-.026,max(.75-c.y,abs(c.x-.47)-.5))); 
    vec2 r=S(d); vec3 hd=c-tp; r=U(r,G(min(rcyl(hd.xzy,.17,.1,.02),min(tor(hd.xzy,.17,.035),rcyl(hd-vec3(0,.33,0),.065,.18,.02))))); 
    // a caliper holding a gear
    vec3 k=q-vec3(1.55,.0,.35); vec3 g=k-vec3(0,.62,0); g.xz*=rot(-.25); d=gear(g.xzy,.5,.11,22.,5.); vec3 v=k-vec3(0,.62,0); v.xz*=rot(-.25); float bm2=rbox(v-vec3(.35,.72,0),vec3(1.15,.085,.045),.01); vec3 tk=vec3(rep(v.x,.07),v.y-.76,v.z+.045); bm2=min(bm2,box(tk,vec3(.008,.04,.012))+step(1.05,abs(v.x-.35))); bm2=min(bm2,rbox(v-vec3(-.63,.22,0),vec3(.09,.62,.045),.01)); bm2=min(bm2,rbox(v-vec3(.63,.22,0),vec3(.09,.62,.045),.01)); bm2=min(bm2,rbox(v-vec3(.78,.72,0),vec3(.28,.14,.075),.02)); bm2=min(bm2,rcyl((v-vec3(.88,.92,0)),.07,.09,.02)); d=min(d,bm2); d=min(d,rbox(k-vec3(0,.05,0),vec3(.42,.05,.2),.02)); r=U(r,S(d));
    // set square leaning on a rack, level, plumb line, pencils
    vec3 t=q-vec3(-2.05,.0,.55); t.xz*=rot(.45); t.yz*=rot(-.16); float ts=max(max(-t.x-.62,-t.y),max(dot(t.xy-vec2(.62,0),normalize(vec2(1.85,1.24))),abs(t.z)-.035)); ts=max(ts,-max(max(-t.x-.4,.22-t.y),dot(t.xy-vec2(.22,.22),normalize(vec2(1.85,1.24))))); r=U(r,S(ts));
    vec3 e=q-vec3(-1.5,.09,-1.12); e.xz*=rot(.1); float lv=rbox(e,vec3(.72,.09,.08),.02); lv=max(lv,-box(e-vec3(0,.09,0),vec3(.17,.04,.05))); vec3 vi=(e-vec3(0,.075,0)).yxz; lv=min(lv,rcyl(vi,.035,.15,.02)); r=U(r,S(lv)); r=U(r,G(ell(e-vec3(.02,.1,0),vec3(.045,.025,.03))));
    e=q-vec3(.75,.05,-1.15); e.xz*=rot(-.22); for(int i=0;i<3;i++){ vec3 u=e-vec3(0,0,float(i)*.13); u.xz*=rot(.05*float(i)); vec4 f=fan(u.yxz,6.); float pn=max(f.x-.042,abs(u.x)-.55); vec3 ti=vec3(u.x-.64,u.y,u.z); pn=min(pn,cone(ti.yxz,.042,.004,.09)); pn=min(pn,rcyl(vec3(u.y,u.x+.6,u.z),.046,.06,.01)); r=U(r,S(pn)); }
    // the plumb line on its stand
    vec3 s=q-vec3(2.6,0,-.45); float st=rcyl(s-vec3(0,.05,0),.32,.05,.02); st=min(st,cyl(s-vec3(.18,1.1,0),.035,1.1)); st=min(st,cap(s,vec3(.18,2.2,0),vec3(-.35,2.2,0),.03)); st=min(st,cap(s,vec3(.18,1.9,0),vec3(-.08,2.2,0),.02)); st=min(st,cap(s,vec3(-.35,2.2,0),vec3(-.35,.95,0),.009)); r=U(r,S(st)); vec3 o=s-vec3(-.35,.72,0); float pb=min(cone(o,.012,.13,.16),max(length(o-vec3(0,.16,0))-.13,.16-o.y)); pb=min(pb,rcyl(o-vec3(0,.3,0),.04,.05,.01)); r=U(r,G(pb));
    // screws and a spanner near the edge
    for(int i=0;i<5;i++){ float n=float(i); vec3 u=q-vec3(2.0+.23*n,.05,-1.05+.12*sin(n*2.)); u.xz*=rot(n*1.3); float an=atan(u.z,u.y); float sw=max(length(u.yz)-.036-.008*sin(an+u.x*90.),abs(u.x)-.13); sw=min(sw,rcyl(vec3(u.y,u.x+.15,u.z),.07,.025,.01)); r=U(r,S(sw*.7)); }
    return r;`),

  'b2-academy': S(cam([0, 1.05, -.1], .16, .4, 9.6, 34, 6., 13), `
    // A lecture theatre: rising benches around one open book
    float d=p.y; vec3 q=p-vec3(0,0,-.75); float l=length(q.xz),a=atan(q.z,q.x); float back=step(-.12,q.z);
    // tiers climb away from the reader
    float n=clamp(floor((l-1.15)/.46),0.,4.); float th=(n+1.)*.27; float ti=max(max(1.15-l,l-3.45),p.y-th); for(int i=0;i<2;i++){ } ti=max(ti,-(q.z+.12)); float ai=abs(rep(a-PI*.5,PI/3.))*l; float aisle=.17; 
    float nx=clamp(n+1.,0.,4.); float ti2=max(max(1.15+nx*.46-l,l-3.45),p.y-(nx+1.)*.27); ti=min(ti,max(ti2,-(q.z+.12))); d=min(d,ti*.8);
    // steps in the aisles
    float sp=max(ai-aisle,max(max(1.02-l,l-3.4),max(p.y-(floor((l-1.02)/.23)+1.)*.135,-(q.z+.12)))); d=min(d,sp*.7);
    // desks, with someone behind most of them
    vec2 r; float R=1.15+n*.46; float cnt=floor(R*5.2); vec4 f=fan(q,cnt*2.); vec3 u=f.xyz-vec3(R+.1,th,0); float on=step(aisle+.16,ai)*step(.15,q.z); 
    float ds=max(max(abs(l-R-.07)-.025,abs(p.y-th-.13)-.13),max(-(q.z+.02),aisle+.04-ai)); ds=min(ds,max(max(abs(l-R-.1)-.085,abs(p.y-th-.27)-.014),max(-(q.z+.02),aisle+.04-ai))); d=min(d,ds*.8);
    float who=hash(f.w*1.7+n*7.3); if(on>.5&&who>.16){ vec3 o=u-vec3(.23,.0,0); float b=ell(o-vec3(0,.3,0),vec3(.075,.16,.105)); b=smin(b,cap(o,vec3(0,.42,0),vec3(0,.5,0),.025),.03); b=min(b,ell(o-vec3(-.01,.565,0),vec3(.052,.066,.05))); vec3 m=vec3(o.x,o.y,abs(o.z)); b=min(b,cap(m,vec3(0,.38,.1),vec3(-.1,.3,.07),.026)); if(who>.7) b=min(b,box(o-vec3(-.13,.31,0),vec3(.05,.012,.055))); if(who<.32) b=min(b,cap(o,vec3(0,.4,.1),vec3(-.02,.7,.13),.022)); d=min(d,max(b,-(1e-3))*.8); }
    // the back wall of the theatre, with a colonnade
    f=fan(q,28.); float cw=max(tube(q-vec3(0,.0,0),3.62,.1,1.62),-(q.z-.0)); d=min(d,cw); if(q.z>.1){ vec3 c=f.xyz-vec3(3.5,1.35,0); d=min(d,column(c,1.15,.075)); d=min(d,max(tube(q-vec3(0,2.58,0),3.52,.17,.07),-(q.z))); d=min(d,length(f.xyz-vec3(3.52,2.72,0))-.06); }
    // the floor, a demonstration bench and the speaker
    d=min(d,rcyl(q-vec3(0,.05,-.15),.98,.05,.015)); vec3 b=q-vec3(0,.1,-.2); d=min(d,rcyl(b-vec3(0,.05,0),.34,.05,.02)); d=min(d,cone(b-vec3(0,.36,0),.17,.09,.28)); d=min(d,rcyl(b-vec3(0,.65,0),.15,.03,.01)); r=S(d);
    vec3 e=b-vec3(0,.72,0); e.yz*=rot(.42); float x1=abs(e.x); float pg=max(max(abs(e.y-.05-.075*sin(min(x1*4.6,PI)))-.028,x1-.52),abs(e.z)-.36); pg+=.004*sin(e.y*200.); r=U(r,G(pg*.6)); r=U(r,S(rbox(e-vec3(0,-.0,0),vec3(.56,.022,.4),.01)));
    // a globe and a skeleton clock beside the bench
    vec3 g=q-vec3(-.72,.1,-.62); float gl=length(g-vec3(0,.42,0))-.2+.01*sin(g.x*31.)*sin(g.y*27.)*sin(g.z*29.); gl=min(gl,tor((g-vec3(0,.42,0)).xzy,.25,.018)); gl=min(gl,cone(g-vec3(0,.09,0),.17,.04,.09)); r=U(r,S(gl)); g=q-vec3(.75,.1,-.6); gl=box(g-vec3(0,.05,0),vec3(.22,.05,.12)); gl=min(gl,box(vec3(g.x,g.y-.33,g.z),vec3(.02,.28,.02))); gl=min(gl,gear((g-vec3(0,.5,-.03)).xzy,.2,.025,18.,4.)); gl=min(gl,gear((g-vec3(.18,.3,-.03)).xzy,.12,.025,12.,4.)); r=U(r,S(gl)); return r;`),

  // ---------- Sections ----------
  academy: S(cam([0, 1.15, 0], .3, .38, 8.4, 34, 5.5, 11.5), `
    // An open book on a stack, with a reading lamp
    float d=p.y; float k=clamp(floor(p.y/.26),0.,2.); vec3 q=vec3(p.x,p.y-(k+.5)*.26,p.z); q.xz*=rot((hash(k+21.)-.5)*.6); d=min(d,book(q,vec3(1.75-.1*k,.125,1.2-.05*k))*.8); q.x+=1.3; d=min(d,max(max(length(q.xy+vec2(.4,0))-.145,abs(rep(q.z,.5))-.03),abs(q.z)-1.)+step(-.35,q.x));
    vec3 b=p-vec3(0,.86,0); b.xz*=rot(-.08); float x=abs(b.x); float y=.36*sin(min(x/1.6,1.)*2.6)*exp(-x*.45)+.02; float pg=max(abs(b.y-y*.5)-y*.5,max(x-1.62,abs(b.z)-1.06)); pg+=.006*sin(b.y*150.)*step(1.02,max(abs(b.z),x/1.55)); d=min(d,pg*.55); 
    float ln=box(vec3(0,b.y-y,rep(b.z,.125)),vec3(9,.012,.02)); ln=max(ln,max(abs(x-.86)-.56,abs(b.z)-.8)); d=min(d,ln*.55); d=min(d,rbox(b+vec3(0,.03,0),vec3(1.72,.03,1.14),.015)); 
    float an=.0; vec3 lp=p-vec3(1.55,0,1.15); d=min(d,rcyl(lp-vec3(0,.06,0),.36,.06,.03)); d=min(d,cyl(lp-vec3(0,1.2,0),.035,1.15)); d=min(d,length(lp-vec3(0,2.35,0))-.07); d=min(d,cap(lp,vec3(0,2.35,0),vec3(-.75,2.75,-.5),.03)); vec3 s=lp-vec3(-.85,2.62,-.57); float c=abs(cone(s,.42,.13,.18))-.015; c=max(c,-(s.y+.17)); d=min(d,c*.8); d=min(d,rcyl(s-vec3(0,.22,0),.1,.07,.02));
    float rb=box(b-vec3(.12,y+.012,.35),vec3(.09,.012,.75)); rb=min(rb,box(b-vec3(.12,-.18,1.13),vec3(.09,.32,.012))); 
    return U(S(d),G(min(rb*.6,length(s-vec3(0,-.02,0))-.14)));`),

  radar: S(cam([0, 1.75, 0], .55, .14, 9, 34, 6, 12), `
    // A listening dish
    float d=p.y; d=min(d,rcyl(p-vec3(0,.1,0),1.15,.1,.03)); d=min(d,cone(p-vec3(0,.75,0),.62,.3,.6)); vec4 f=fan(p,12.); d=min(d,box(f.xyz-vec3(.52-.18*(p.y-.6),.75,0),vec3(.05,.55,.02))*.8); d=min(d,bolt(f.xyz-vec3(.98,.22,0),.05)); d=min(d,rcyl(p-vec3(0,1.4,0),.4,.1,.03));
    vec3 y=vec3(p.x,p.y-1.75,abs(p.z)-.42); d=min(d,rbox(y,vec3(.17,.42,.06),.03)); d=min(d,rcyl(vec3(y.x,y.z,y.y-.22),.16,.12,.02)); vec3 g=(p-vec3(0,1.97,0)).xzy; d=min(d,gear(g-vec3(0,.6,0),.42,.05,24.,5.)); 
    vec3 q=p-vec3(0,1.97,0); q.xy*=rot(.72); q.x+=.35; q=q.yxz; q.y=-q.y; float l=length(q.xz); float c=.27*l*l; float di=abs(q.y-c+.1)-.03; di=max(di*.62,l-1.72); d=min(d,di); 
    f=fan(q,24.); d=min(d,max(max(abs(f.z)-.018,abs(q.y-c+.18)-.075),l-1.7)*.7); d=min(d,max(max(abs(rep(l,.42))-.016,abs(q.y-c+.18)-.07),l-1.72)*.7); d=min(d,length(vec2(l-1.72,q.y-.7))-.05); f=fan(q,16.); d=min(d,max(max(abs(f.z)-.008,abs(q.y-c+.065)-.012),l-1.7)*.7); 
    f=fan(q,3.); d=min(d,cap(f.xyz,vec3(1.35,.42,0),vec3(.1,1.5,0),.032)); d=min(d,box(q+vec3(0,.3,0),vec3(.28,.22,.28))); 
    vec2 r=S(d); r=U(r,G(min(length(q-vec3(0,1.52,0))-.15,cone(q-vec3(0,1.38,0),.2,.1,.08)))); 
    // small masts
    vec3 m=vec3(abs(p.x)-2.6,p.y,p.z-.9); float ms=1e3; for(int i=0;i<3;i++){ float a=float(i)*TAU/3.; ms=min(ms,cap(m,vec3(.32*cos(a),0,.32*sin(a)),vec3(.05*cos(a),2.3,.05*sin(a)),.022)); } ms=min(ms,tor(vec3(m.x,rep(m.y,.42),m.z),.3-.11*m.y,.016)+step(2.2,m.y)); r=U(r,S(min(ms,cyl(m-vec3(0,2.5,0),.015,.35)))); return r;`),

  forge: S(cam([.2, 1.3, 0], .5, .24, 8.8, 34, 5.4, 11), `
    // Anvil, hammer and the work between them
    float d=p.y; vec3 q=p; float st=rcyl(q-vec3(0,.36,0),.95,.36,.05); float an=atan(q.z,q.x); st+=.025*sin(an*22.+sin(q.y*4.))+.012*sin(an*51.); d=min(d,st*.8); d=min(d,tube(q-vec3(0,.55,0),.96,.03,.06)); d=min(d,tube(q-vec3(0,.2,0),.96,.03,.06));
    vec3 a=q-vec3(0,.72,0); float w=.52+.42*pow(abs(a.y-.42)/.42,2.); float bd=max(max(abs(a.x)-w,abs(a.z)-.3-.14*pow(abs(a.y-.42)/.42,2.)),abs(a.y-.42)-.42); float an1=rbox(a-vec3(.1,1.,0),vec3(1.05,.2,.4),.03); vec3 h=a-vec3(-.95,1.02,0); float t=clamp(-h.x/1.15,0.,1.); float hn=length(vec2(h.y-.05*t+.0,h.z)*vec2(1.+t*.4,1.))-.34*sqrt(1.-t*.97); hn=max(hn,max(h.x,-h.x-1.13)); an1=min(an1,hn*.7); an1=max(an1,-box(a-vec3(.92,1.2,.12),vec3(.07,.15,.07))); an1=max(an1,-cyl(a-vec3(.72,1.2,-.18),.045,.15)); d=min(d,min(smin(bd*.7,an1,.08),rbox(a-vec3(0,.05,0),vec3(.98,.08,.46),.02)));
    vec2 r=S(d); 
    vec3 g=a-vec3(-.05,1.24,0); g.xz*=rot(.3); r=U(r,G(rbox(g-vec3(0,.02,-.1),vec3(.085,.05,.85),.02))); 
    vec3 m=a-vec3(.0,1.98,.05); m.xy*=rot(.38); float hm=rbox(m,vec3(.24,.42,.24),.05); hm=min(hm,rbox(vec3(m.x,abs(m.y)-.36,m.z),vec3(.28,.09,.28),.05)); hm=min(hm,cap(m,vec3(0,.05,0),vec3(2.1,.15,.0),.075+.02*sin(m.x*3.))); hm=min(hm,rbox(m-vec3(-.27,.05,0),vec3(.05,.1,.06),.02)); r=U(r,S(hm*.9)); 
    // sparks
    for(int i=0;i<14;i++){ float t=float(i),b=t*.45+.2,u=.55+.75*hash(t); vec3 s=vec3(cos(b)*u,.05+.6*hash(t+4.)*u,sin(b)*u*.8-.35); vec3 v=normalize(s); r=U(r,G(cap(g-vec3(0,.1,0),s,s+v*(.05+.12*hash(t+2.)),.018))); }
    // tongs, tub
    vec3 b=p-vec3(1.95,0,.75); float tb=abs(rcyl(b-vec3(0,.4,0),.5,.42,.03))-.03; tb=max(tb,b.y-.78); tb+=.01*abs(sin(atan(b.z,b.x)*9.)); r=U(r,S(min(tb*.8,min(tube(b-vec3(0,.62,0),.52,.02,.05),tube(b-vec3(0,.2,0),.52,.02,.05))))); r=U(r,S(min(cap(b,vec3(.1,.3,0),vec3(-.25,1.5,.1),.03),cap(b,vec3(-.1,.3,0),vec3(.2,1.5,-.05),.03)))); return r;`),

  sims: S(cam([0, .55, 0], .42, .5, 8.4, 34, 5.8, 11.5), `
    // A control desk over a model city
    float d=p.y; d=min(d,rbox(p-vec3(0,.12,0),vec3(2.6,.12,1.95),.04)); vec2 r; vec3 q=p-vec3(0,.24,0); 
    // the city
    vec2 g=vec2(q.x,q.z-.45)/.44; vec2 id=floor(g+.5); vec2 lim=step(vec2(5.,2.),abs(id)-.5); vec2 c=(g-id)*.44; float h=.1+.75*pow(hash2(id+3.),1.6)*(1.-.08*abs(id.x)); float out1=max(lim.x,lim.y); vec3 b=vec3(c.x,q.y-h*.5,c.y); float bl=box(b,vec3(.155,h*.5,.155)); bl+=.012*step(.035,abs(rep(q.y,.09)))*step(.02,abs(rep(c.x,.075)))*step(.02,abs(rep(c.y,.075))); bl=min(bl,box(b-vec3(0,h*.5,0),vec3(.08,.05,.08))); bool gold=abs(id.x-1.)<.1&&abs(id.y)<.1; float hh=.95; if(gold){ bl=column(vec3(c.x,q.y,c.y),.85,.09); bl=min(bl,length(vec3(c.x,q.y-.97,c.y))-.13);} 
    r=U(S(d),vec2(bl*.7+out1*.3,gold?1.:0.)); 
    // glass-dome rails
    r=U(r,S(max(abs(box(vec3(q.x,0.,q.z-.45),vec3(2.42,1.,1.12)))-.025,abs(q.y-.05)-.06)));
    // the desk
    vec3 k=p-vec3(0,.42,-1.35); k.yz*=rot(-.5); float ds=rbox(k,vec3(2.3,.1,.5),.04); vec3 ks=vec3(repc(k.x+.95,.32,3.),k.y-.1,k.z); ds=max(ds,-box(ks,vec3(.02,.05,.34))); ds=min(ds,rbox(vec3(ks.x,ks.y-.07,ks.z-.24*sin(floor((k.x+.95)/.32+.5)*2.1)),vec3(.075,.06,.05),.02)+step(1.2,abs(k.x+.95))); 
    vec3 dl=vec3(repc(k.x-1.2,.62,1.),k.y-.13,k.z+.12); ds=min(ds,rcyl(dl,.23,.05,.02)); vec4 f=fan(dl,24.); ds=min(ds,box(f.xyz-vec3(.27,-.02,0),vec3(.025,.02,.008))); ds=min(ds,box(dl-vec3(0,.06,.1),vec3(.012,.02,.1))); ds=min(ds,cyl(vec3(rep(k.x-1.2,.155),k.y-.12,k.z-.33),.045,.05)+step(.85,abs(k.x-1.2))); r=U(r,S(ds)); r=U(r,S(rbox(p-vec3(0,.2,-1.4),vec3(2.35,.2,.42),.03))); return r;`),

  // ---------- The author's other work, printed only ----------
  'author-comics': {still: true, ...S(cam([0, .98, -.2], .26, .4, 7.5, 34, 5, 10.4), `
    // A comic that opens into the team's morning standup
    vec3 q=p-vec3(0,.1,-.1); float x1=abs(q.x),top=.13+.13*sin(min(x1*1.5,2.9)); float d=p.y; 
    float pg=max(max(abs(q.y-top*.5)-top*.5,x1-2.05),abs(q.z)-1.45); pg+=.005*sin(q.y*150.)*step(q.y,top-.03); d=min(d,pg*.7); d=min(d,rbox(q-vec3(0,-.03,0),vec3(2.16,.035,1.55),.02)); d=max(d,-(length(vec2(q.x,q.y-top-.02))-.035));
    // panels printed on the front half: a frame, a face and a speech balloon in each
    vec3 u=vec3(rep(x1-.08,.94)-.0,q.y-top,q.z+.88); u.x=x1-.55-.94*clamp(floor((x1-.08)/.94),0.,1.); float in_=max(abs(u.x)-.4,abs(u.z)-.42); d=min(d,max(abs(in_)-.024,abs(u.y)-.05)); 
    float cell=floor((x1-.08)/.94)+2.*step(0.,q.x); vec2 f2=u.xz-vec2(-.13,.1); float face=max(length(f2)-.13,abs(u.y)-.065); face=min(face,max(max(length((f2+vec2(0,.3))*vec2(1.,.8))-.2,-(in_+.4)),max(abs(u.y)-.05,in_))); face=min(face,max(length((u.xz-vec2(.17,.24))*vec2(.8,1.25))-.12,abs(u.y)-.07)); d=min(d,face*.8);
    // the board stands up from the page, with its paper stays
    vec3 b=q-vec3(0,1.32,.62); b.yz*=rot(-.06); d=min(d,rbox(b,vec3(1.42,.74,.035),.015)); d=min(d,max(max(abs(b.x)-1.46,abs(b.y)-.78),abs(b.z-.01)-.02)); d=min(d,box(vec3(abs(b.x)-.47,b.y+.03,b.z+.05),vec3(.012,.7,.016))); d=min(d,box(b-vec3(0,.5,-.05),vec3(1.38,.012,.016))); 
    vec3 st=vec3(abs(q.x)-1.2,q.y-.45,q.z-.95); st.yz*=rot(.75); d=min(d,box(st,vec3(.09,.62,.015))); 
    vec2 r=S(d); float col=clamp(floor(b.x/.94+.5),-1.,1.); vec3 n=vec3(b.x-col*.94,b.y-.24,b.z+.055); float row=clamp(floor(-n.y/.27+.5),0.,2.); n.y+=row*.27; n.x+=.17*(mod(row+col,2.)-.5)*2.; float has=step(row,2.-abs(col)*.5-step(.5,col)*.0); n.xy*=rot(.09*sin(row*5.+col*3.)); float note=box(n,vec3(.13,.1,.012))+(1.-has)*2.; r=U(r,vec2(note*.8,step(.5,col)));
    r=U(r,S(max(abs(b.x-.94*col)-.2,max(abs(b.y-.61)-.035,abs(b.z+.05)-.012))));
    // five people, and what two of them say
    for(int i=0;i<5;i++){ float k=float(i)-2.; vec3 o=q-vec3(k*.58,.17,.12-.13*k*k*.5+.3*step(abs(k),.5)*0.); o.xz*=rot(-k*.32+3.14159*step(.5,mod(float(i),2.))*.0); float H=.98+.05*sin(k*4.); r=U(r,S(person(o/H,.12+.21*float(i))*H*.9)); }
    for(int i=0;i<2;i++){ float k=float(i)*2.-1.; vec3 o=q-vec3(k*1.5,2.02+.18*k,.05); float w=ell(o,vec3(.52,.3,.07)); w=smin(w,cap(o,vec3(-k*.2,-.2,0),vec3(-k*.36,-.56,0),.035),.08); r=U(r,vec2(w*.8,float(i))); vec3 t=vec3(repc(o.x,.2,1.),o.y,o.z+.07); r=U(r,S(length(t)-.05)); } return r;`)},

  'author-podcast': {still: true, ...S(cam([.1, 1.55, 0], .38, .16, 8, 34, 5.4, 10.8), `
    // A microphone with a voice in it
    float d=p.y; vec3 m=p-vec3(-.1,2.25,0); m.yz*=rot(.1); float body=rbox(m,vec3(.66,.98,.46),.44); float slot=max(abs(rep(m.x,.165))-.045,abs(abs(m.y)-.5)-.33); float b=max(body,-max(slot,-(body+.1))); b=max(b,-(abs(body+.02)-.004)*0.-10.); 
    b=min(b,max(body-.03,abs(m.x)-.075)); b=min(b,max(body-.045,abs(abs(m.y)-.92)-.045)); d=min(d,b*.8); 
    // yoke, swivel, stem and base
    vec3 y=m-vec3(0,-1.12,0); d=min(d,rcyl(y,.2,.16,.03)); d=min(d,rcyl(y.yxz-vec3(-.14,0,0),.13,.3,.03)); vec4 f=fan((y-vec3(0,-.14,0)).yxz,8.); d=min(d,rcyl(vec3(p.x+.1,p.y-.75,p.z),.075,.42,.02)); d=min(d,rcyl(p-vec3(-.1,1.02,0),.12,.07,.02)); d=min(d,rcyl(p-vec3(-.1,.62,0),.11,.05,.02)); d=min(d,cone(p-vec3(-.1,.28,0),.5,.09,.12)); d=min(d,rcyl(p-vec3(-.1,.11,0),.86,.09,.04)); d=min(d,tor(p-vec3(-.1,.2,0),.72,.028)); f=fan(p-vec3(-.1,.2,0),6.); d=min(d,bolt(f.xyz-vec3(.6,0,0),.05));
    // the cable
    for(int i=0;i<9;i++){ float a=float(i)*.24,c=a+.24; d=min(d,cap(p,vec3(-.9-a*.95,.05,.32*sin(a*2.6)-.15),vec3(-.9-c*.95,.05,.32*sin(c*2.6)-.15),.045)); }
    // headphones, resting
    vec3 h=p-vec3(1.72,.52,-.55); h.xz*=rot(-.55); vec3 e=vec3(abs(h.x)-.52,h.y,h.z); d=min(d,rcyl(e.yxz,.42,.1,.05)); d=min(d,tor((e+vec3(.12,0,0)).yxz,.3,.11)); d=min(d,rcyl((e-vec3(.1,0,0)).yxz,.24,.05,.02)); d=min(d,cap(e,vec3(.1,.1,0),vec3(.12,.62,0),.035)); vec3 g=h-vec3(0,.62,0); float arc=max(abs(length(g.xy)-.62)-.03,abs(g.z)-.085); arc=max(arc,-g.y); d=min(d,rbox(vec3(length(g.xy)-.62,max(-g.y,0.),g.z),vec3(.035,.01,.1),.02));
    // notes under a cup
    vec3 n=p-vec3(-1.75,.04,-.95); n.xz*=rot(.3); d=min(d,rbox(n,vec3(.52,.04,.68),.01)); d=min(d,rbox(n-vec3(.03,.07,.02),vec3(.5,.03,.66),.01)); vec3 l=vec3(n.x,n.y-.105,rep(n.z,.13)); d=min(d,max(box(l,vec3(.38,.007,.018)),abs(n.z)-.52)); 
    vec2 r=S(d); r=U(r,G(min(max(body-.06,abs(m.y)-.075),rcyl((m-vec3(0,0,-.5)).xzy,.12,.05,.02))*.85));
    // the voice leaves on both sides
    for(int i=0;i<3;i++){ float R=1.15+.34*float(i),A=.62-.05*float(i); vec2 v=vec2(abs(m.x),m.y); float a=clamp(atan(v.y,v.x),-A,A); r=U(r,G(length(vec3(v-R*vec2(cos(a),sin(a)),m.z))-.04)); } return r;`)},

  'author-speaking': {still: true, ...S(cam([0, 1.5, .4], .2, .2, 9.4, 34, 6.2, 12.8), `
    // A talk, seen from the third row
    float d=p.y; d=min(d,rcyl(p-vec3(0,.16,1.5),2.9,.16,.04)); d=min(d,rcyl(p-vec3(0,.07,1.5),3.15,.07,.03)); 
    // the screen
    vec3 s=p-vec3(.15,2.55,2.6); d=min(d,max(rbox(s,vec3(2.25,1.22,.08),.03),-box(s+vec3(0,0,.1),vec3(2.1,1.07,.07)))); d=min(d,cyl(vec3(abs(s.x)-1.8,s.y+1.7,s.z),.05,.6)); d=min(d,box(vec3(s.x,rep(s.y,.42),s.z+.03),vec3(1.95,.008,.014))+step(1.,abs(s.y))*.5); d=min(d,box(s-vec3(0,-.86,-.06),vec3(1.95,.018,.03)));
    vec2 r=S(d); float k=clamp(floor((s.x-.0)/.56+.5),-3.,3.); float H=.16+.036*(k+3.)*(k+3.)+.05*sin(k*3.+3.); H=min(H,.82); r=U(r,vec2(rbox(s-vec3(k*.56,-.84+H,-.08),vec3(.17,H,.07),.015),step(2.5,k)));
    // the lectern and the speaker
    vec3 l=p-vec3(-.75,.32,.95); float lc=max(max(abs(l.x)-.36-.08*l.y,abs(l.z)-.24-.08*l.y),max(-l.y,l.y-1.02-.32*l.z)); d=lc*.85; d=max(d,-box(l-vec3(0,.52,-.36),vec3(.26,.34,.05))); vec3 t=l-vec3(0,1.05,0); t.yz*=rot(-.3); d=min(d,rbox(t,vec3(.5,.035,.37),.015)); d=min(d,rbox(l-vec3(0,.04,0),vec3(.5,.05,.38),.02)); d=min(d,cap(l,vec3(.2,1.12,.05),vec3(.16,1.42,.12),.014)); d=min(d,ell(l-vec3(.16,1.46,.13),vec3(.04,.06,.04))); r=U(r,S(d)); r=U(r,G(rbox(l-vec3(0,.56,-.31),vec3(.15,.15,.03),.02)));
    vec3 o=l-vec3(.02,0,.62); r=U(r,S(person(o/1.72,.45)*1.72*.9));
    // the audience
    for(int j=0;j<3;j++){ float z=-1.15-.95*float(j),off=.36*mod(float(j),2.); vec3 a=p-vec3(off,0,z); float w=clamp(floor(a.x/.72+.5),-4.,4.); a.x-=w*.72; float seed=hash(w+float(j)*9.);
      vec3 bk=a-vec3(0,.58,-.16); float c=max(rbox(bk,vec3(.25,.26,.03),.03),-box(bk,vec3(.17,.1,.1))*1.-.0); c=min(c,rbox(a-vec3(0,.4,.05),vec3(.25,.03,.22),.02)); c=min(c,cyl(vec3(abs(a.x)-.2,a.y-.2,abs(a.z-.03)-.17),.018,.2)); r=U(r,S(c));
      if(seed>.16){ float b=ell(a-vec3(0,.72,.02),vec3(.18,.32,.13)); b=smin(b,cap(a,vec3(0,.98,.02),vec3(0,1.1,.02),.05),.05); b=min(b,ell(a-vec3(.03*sin(seed*40.),1.22,.03),vec3(.1,.135,.115))); if(seed>.86) b=min(b,cap(a,vec3(.17,.9,.02),vec3(.24,1.42,.06),.04)); r=U(r,S(b)); } } return r;`)},

  'author-mentoring': {still: true, ...S(cam([0, 1.1, 0], .5, .26, 7.8, 34, 5.2, 10.4), `
    // Two chairs, one lamp and an open notebook
    float l=length(p.xz),d=p.y; d=min(d,rcyl(p-vec3(0,.015,0),2.55,.02,.01)+.006*step(.5,fract(l*3.))); 
    d=min(d,rcyl(p-vec3(0,.8,0),.62,.045,.02)); d=min(d,tor(p-vec3(0,.8,0),.62,.035)); d=min(d,cone(p-vec3(0,.42,0),.2,.09,.36)); vec4 f=fan(p,3.); d=min(d,cap(f.xyz,vec3(.05,.16,0),vec3(.46,.05,0),.045)); 
    f=fan(p,2.); vec3 q=f.xyz; d=min(d,max(rcyl(q-vec3(.38,.9,.26),.075,.06,.01),-cyl(q-vec3(.38,.95,.26),.055,.06))); d=min(d,rcyl(q-vec3(.38,.853,.26),.12,.01,.005));
    // armchairs
    vec3 c=q-vec3(1.5,0,0); float ch=rbox(c-vec3(0,.42,0),vec3(.46,.13,.46),.07); ch=min(ch,rbox(c-vec3(-.02,.58,0),vec3(.42,.09,.36),.07)); vec3 bk=c-vec3(.44,.98,0); bk.xy*=rot(.14); float b=rbox(bk,vec3(.11,.56,.46),.1); vec3 bt=vec3(bk.x+.11,rep(bk.y-.05,.26),rep(bk.z,.26)); b=max(b,-(length(bt)-.03)); ch=min(ch,b); ch=min(ch,rbox(vec3(c.x-.02,c.y-.72,abs(c.z)-.46),vec3(.44,.13,.1),.09)); ch=min(ch,cyl(vec3(abs(c.x)-.36,c.y-.14,abs(c.z)-.36),.04,.15)); d=min(d,ch);
    // the two of them. One leans in.
    vec3 o=c-vec3(.1,.66,0); float lean=f.w==0.?.0:.16; o.xy*=rot(-lean); float m=ell(o-vec3(0,.34,0),vec3(.19,.42,.27)); m=smin(m,cap(o,vec3(-.02,.64,0),vec3(-.02,.82,0),.065),.06); m=min(m,ell(o-vec3(-.04,.96,0),vec3(.14,.175,.135))); vec3 a=vec3(o.x,o.y,abs(o.z)); m=smin(m,cap(a,vec3(0,.54,.25),vec3(-.24,.28,.31),.07),.05); m=smin(m,cap(a,vec3(-.24,.28,.31),vec3(-.58,.3,.13),.055),.05); vec3 g=vec3(c.x,c.y,abs(c.z)-.16); m=smin(m,cap(g,vec3(.05,.72,0),vec3(-.5,.72,0),.095),.06); m=smin(m,cap(g,vec3(-.5,.72,0),vec3(-.56,.12,0),.07),.05); m=min(m,ell(g-vec3(-.64,.06,0),vec3(.15,.06,.07))); d=min(d,m*.9);
    // the lamp
    vec3 u=p-vec3(-.25,0,1.75); d=min(d,rcyl(u-vec3(0,.05,0),.34,.05,.02)); d=min(d,cyl(u-vec3(0,1.35,0),.028,1.3)); float sh=cone(u-vec3(0,2.62,0),.5,.27,.28); sh=max(sh,-cone(u-vec3(0,2.58,0),.47,.24,.3)); d=min(d,sh); vec2 r=S(d); r=U(r,G(length(u-vec3(0,2.5,0))-.17));
    // the notebook
    vec3 n=p-vec3(0,.88,-.05); n.xz*=rot(.25); float x1=abs(n.x); r=U(r,G(max(max(abs(n.y-.02-.05*sin(min(x1*7.,3.)))-.018,x1-.36),abs(n.z)-.25)*.6)); return r;`)},
};

// ---------- A second look ----------
// Halfway through a Book 2 chapter the reader meets its scene again, from close by.
// Right, up and towards the back of what to look at, then how far to walk round, how high to stand and how near.
const closer = {
  '01': [1.3, 2.5, 0, -.35, .1, 4.6], '02': [0, .9, 0, .4, .3, 4.2], '03': [1.75, 2.2, 0, -.4, .12, 3.8], '04': [0, 1.1, 0, .9, .22, 5], '05': [1.5, 1.5, 0, -.5, .15, 4.4],
  '06': [0, .4, 0, .5, .5, 4.2], '07': [0, 1.7, 0, -.4, .1, 4.2], '08': [.3, 1.9, 0, -.5, .1, 4.2], '09': [0, 1, 0, .6, .5, 3.8], '10': [0, 1.5, 0, -.14, .08, 4.6],
  '11': [0, 1.7, 0, .45, .2, 4.4], '12': [1.3, 1.9, 0, -.5, .35, 4.6], '13': [0, .9, 0, .8, .25, 4.2]
};
for (const [n, [right, up, back, round, el, dist]] of Object.entries(closer)) {
  const first = scenes['b2-' + n], {target: [x, , z], az, fov} = first.cam, c = Math.cos(az), s = Math.sin(az);
  // The room stays where the first view put it, and only the camera moves.
  scenes[`b2-${n}-close`] = {...first, front: first.cam, cam: cam([x + c * right + s * back, up, z - s * right + c * back], az + round, el, dist, fov, dist - 2.4, dist + 2.6)};
  settings[`b2-${n}-close`] = settings['b2-' + n];
}
for (const [name, setting] of Object.entries({
  comics: {world: 'studyWorld(e,31.)', people: []}, podcast: {world: 'studyWorld(e,32.)', people: []},
  speaking: {world: 'hallWorld(e,33.)', people: []}, mentoring: {world: 'studyWorld(e,34.)', people: []}
})) settings['author-' + name] = setting;

// ---------- The bank itself ----------
scenes.bank = cutaway(scenes);
for (let n = 1; n < 6; n++) scenes['storey-' + n] = storey(scenes.bank, n);
