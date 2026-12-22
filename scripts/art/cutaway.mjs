// Meridian Trust with its front wall taken away. Each floor is a part of Book 2
// and each room holds the subject of one chapter, borrowed from that chapter's own scene.
// Units: a storey is 4.35 high. x runs right, y up, z away; the wall is cut at z = -2.9.
const F = 4.35;
const camera = {y: 14.1, el: .16, dist: 74.6, fov: 24};
// chapter, room centre, storey, half width, scale, turn and tilt (null keeps the chapter's own view)
export const rooms = [
  [1, -8.9, 0, 4.25, 1.02], [2, 0, 0, 4.25, .9], [3, 8.9, 0, 4.25, 1.12],
  [4, -8.9, 1, 4.25, 1.12], [5, 0, 1, 4.25, 1.18], [6, 8.9, 1, 4.25, 1, 0, .55, 2.5],
  [7, -6.65, 2, 6.4, 1.22, .12], [8, 6.65, 2, 6.4, .88],
  [9, -8.9, 3, 4.25, 1.3, .3, .28, 2.1], [10, 0, 3, 4.25, .83], [11, 8.9, 3, 4.25, 1],
  [12, -4.45, 4, 4.25, 1.14], [13, 4.45, 4, 4.25, 1.02, .05, .55, 2.5],
];
export function cutaway(scenes) {
  const f = n => n.toFixed(4);
  const subjects = rooms.map(([n]) => `vec2 chapter${n}(vec3 p){${scenes['b2-' + String(n).padStart(2, '0')].map}}`).join('\n');
  const inside = rooms.map(([n, x, , , k, turn, tilt = 0, reach], i) => {
    const {az, target} = scenes['b2-' + String(n).padStart(2, '0')].cam, a = turn ?? az;
    // A flat subject lies on a raked stand, so that it can be read from the front.
    const rake = tilt ? `q.y-=${f(.12 + reach * Math.sin(tilt))}; q.yz*=rot(${f(tilt)}); float edge=max(max(abs(q.x)-${f(reach)},abs(q.z)-${f(reach)}),-q.y-3.);` : '';
    return `case ${i}: { ${rake} q/=${f(k)}; vec2 r=chapter${n}(vec3(${f(Math.cos(a))}*q.x+${f(Math.sin(a))}*q.z+${f(target[0])},q.y,${f(-Math.sin(a))}*q.x+${f(Math.cos(a))}*q.z)); r.x*=${f(k)}; ${tilt ? 'r.x=max(r.x,edge);' : ''} return r; }`;
  }).join('\n');
  const helpers = `
const float F=${f(F)};
${subjects}
vec2 chapter(int n,vec3 q){ switch(n){ ${inside} } return S(1e3); }
// Which room a point is in: its number, its centre and its half width.
vec3 roomAt(vec2 p){ float l=clamp(floor(p.y/F),0.,4.);
  if(l==2.){ float s=p.x<0.?-1.:1.; return vec3(s<0.?6.:7.,s*6.65,6.4); }
  if(l==4.){ float s=p.x<0.?-1.:1.; return vec3(s<0.?11.:12.,s*4.45,4.25); }
  float i=clamp(floor(p.x/8.9+.5),-1.,1.); return vec3((l==0.?0.:l==1.?3.:8.)+i+1.,i*8.9,4.25); }
float visitor(vec3 o,float turn,float who){ float b=length(o-vec3(0,.58,0))-.72; if(b<.25){ o.xz*=rot(turn); b=person(o/1.1,who)*.88; } return b; }
float visitors(vec3 q,float s,float w){ float d=1e3; for(int j=0;j<4;j++){ float t=float(j),a=hash(s*3.1+t*1.7),b=hash(s*5.3+t*2.9),back=mod(t,2.);
  d=min(d,visitor(q-vec3((j<2?-1.:1.)*(w-.7-1.*a-back*.5),0.,back<.5?-2.2+.6*b:1.1+.9*b),b*5.-2.5,fract(a*7.+t*.23))); } return d; }
// The back wall of each storey, stone rooms on the left and data rooms on the right. z=0 is its face.
float backWall(vec3 q,float l,float X){
  float d=-q.z;
  if(X<0.){
    if(l<.5){ float x=rep(q.x,2.1),a=archway(vec2(x,q.y),.66,2.05); d=max(d,-max(a,abs(q.z)-.3)); d=min(d,max(abs(a-.08)-.06,abs(q.z)-.1)); d=min(d,column(vec3(abs(x)-1.05,q.y,q.z+.06),3.05,.14)); d=min(d,max(min(abs(rep(x+.22,.44))-.02,abs(rep(q.y,.5))-.02),max(a,abs(q.z-.2)-.05))); d=min(d,box(vec3(0,q.y-3.25,q.z),vec3(20.,.09,.24))); d=min(d,box(vec3(rep(q.x,.26),q.y-3.42,q.z),vec3(.07,.07,.2))); }
    else if(l<1.5){ float y=rep(q.y-.42,.78),i=floor((q.y-.42)/.78+.5),x=rep(q.x,.13),k=floor(q.x/.13+.5),h=hash(k+i*17.); d=max(d,-box(vec3(rep(q.x,2.2),q.y-1.75,q.z),vec3(1.,1.68,.3))); d=min(d,box(vec3(0,y+.36,q.z),vec3(20.,.035,.1))); d=min(d,box(vec3(x,y+.36-.2-.12*h,q.z-.06),vec3(.05,.2+.12*h,.13+.05*fract(h*9.)))+step(.9,h)); d=min(d,rbox(vec3(rep(q.x-1.1,2.2),q.y-1.75,q.z),vec3(.1,1.75,.14),.02)); }
    else if(l<2.5){ float x=rep(q.x,3.2),a=archway(vec2(x-1.6*sign(x),q.y-1.),.55,1.6); d=max(d,-max(a,abs(q.z)-.3)); d=min(d,max(min(abs(rep(q.x,.24))-.015,abs(rep(q.y,.3))-.015),max(a,abs(q.z-.12)-.04))); vec3 g=vec3(x,q.y-2.15,q.z+.16); d=min(d,gear(g.xzy,.92,.09,32.,6.)); d=min(d,gear((g-vec3(.0,-1.32,.02)).xzy,.36,.08,14.,4.)); d=min(d,length(q.yz-vec2(3.3,-.2))-.1); d=min(d,max(length(q.yz-vec2(3.3,-.2))-.14,abs(rep(q.x,1.1))-.05)); }
    else if(l<3.5){ vec2 c=vec2(rep(q.x,.62),rep(q.y-.3,.46)); d=max(d,-(max(abs(abs(c.x)-.31)-.0,0.)*0.+box(vec3(c,q.z),vec3(.27,.19,.03)))); d=min(d,rbox(vec3(c,q.z),vec3(.225,.15,.05),.015)); d=min(d,length(vec3(c-vec2(.12,0),q.z+.07))-.035); d=min(d,rcyl(vec3(c-vec2(-.07,0),q.z+.05).xzy,.055,.03,.01)); }
    else { float x=rep(q.x,1.7),a=archway(vec2(x,q.y-.55),.6,1.8); d=max(d,-max(a,abs(q.z)-.4)); d=min(d,max(abs(a-.08)-.06,abs(q.z)-.12)); d=min(d,max(min(abs(rep(x,.4))-.025,abs(rep(q.y,.46))-.025),max(a,abs(q.z-.08)-.05))); d=min(d,box(vec3(x,q.y-.5,q.z),vec3(.74,.06,.18))); }
  } else {
    if(l<.5){ vec3 r=vec3(q.z+.42,q.y,rep(q.x,.92)); d=min(d,rack(vec3(q.z+.05,q.y,rep(q.x,.92)),3.)); d=min(d,length(q.yz-vec2(3.3,-.25))-.07); d=min(d,length(q.yz-vec2(3.5,-.2))-.05); }
    else if(l<1.5){ vec2 c=vec2(rep(q.x,1.42),rep(q.y-.75,1.08)); d=min(d,rbox(vec3(c,q.z),vec3(.65,.48,.1),.03)); d=max(d,-box(vec3(c,q.z+.12),vec3(.57,.4,.06))); float b=floor(c.x/.14+.5),h=hash(b+floor(q.x/1.42+.5)*7.+floor(q.y/1.08)*13.); d=min(d,box(vec3(rep(c.x,.14),c.y+.36-.3*h,q.z+.02),vec3(.045,.3*h+.02,.07))+step(.5,abs(c.x))); }
    else if(l<2.5){ for(int i=0;i<4;i++){ float t=float(i),r=.15-.025*t; float c=length(q.yz-vec2(1.+t*.62,-.18)); d=min(d,c-r); d=min(d,max(c-r-.045,abs(rep(q.x+t*.43,1.15))-.05)); } vec3 v=vec3(rep(q.x,2.6),q.y,q.z+.32); d=min(d,length(v.xz)-.12); d=min(d,tor((v-vec3(0,1.5,-.18)).xzy,.24,.03)); d=min(d,tube((vec3(rep(q.x-1.3,2.6),q.y-2.4,q.z+.35)).xzy,.3,.05,.07)); }
    else if(l<3.5){ vec2 c=vec2(rep(q.x,.5),rep(q.y-.22,.36)); vec2 i=floor(vec2(q.x/.5,(q.y-.22)/.36)+.5); float h=hash2(i); d=min(d,rbox(vec3(c,q.z+.02),vec3(.22,.145,.06+.12*step(.86,h)),.015)); d=min(d,box(vec3(c.x,c.y+.05,q.z+.1+.12*step(.86,h)),vec3(.1,.02,.03))); }
    else { float u=abs(rep(q.x+q.y*.7,1.3))-.045,v=abs(rep(q.x-q.y*.7,1.3))-.045; d=max(d,-box(vec3(0,q.y-1.9,q.z),vec3(20.,1.6,.35))); d=min(d,max(min(min(u,v)*.8,abs(rep(q.y-.3,1.066))-.03),abs(q.z)-.09)); }
  }
  return d*.8; }
float baluster(vec3 q,float w){ q.x=abs(q.x)<w?q.x:sign(q.x)*max(abs(q.x)-w,0.)+w*0.; vec3 b=vec3(rep(q.x,.24),q.y,q.z); float d=min(length(b.xz)-.035-.03*sin(b.y*7.),1e3); d=max(d,abs(q.y-.32)-.32); d=min(d,box(vec3(0,q.y-.68,q.z),vec3(9.,.05,.09))); return d; }
float tree(vec3 t,float s){ float d=cap(t,vec3(0),vec3(.04,1.5,0),.08); vec3 u=t-vec3(0,2.25,0); 
  if(s<0.) d=min(d,(length(u*vec3(1,.82,1))-.85+.1*sin(u.x*10.)*sin(u.y*9.)*sin(u.z*10.)+.045*sin(u.x*23.)*sin(u.y*25.))*.6);
  else { vec3 c=floor(u/.4+.5),v=u-c*.4; float on=step(length(c*vec3(1,.82,1)),2.3)*step(.3,hash2(c.xz+c.y*5.)); d=min(d,on>.5?rbox(v,vec3(.165),.02):.09); d=max(d,-1e3); }
  return min(d,tube(t-vec3(0,.05,0),.45,.05,.08)); }
vec2 street(vec3 p){
  float s=sign(p.x),x=abs(p.x); vec2 r=S(1e3); float d;
  // houses on one side, glass on the other
  if(s<0.){ float i=clamp(floor((x-18.6)/4.9),0.,3.); vec3 q=vec3(x-21.05-i*4.9,p.y,p.z-5.); float H=9.4+2.9*hash(i+2.); d=box(q-vec3(0,H*.5,0),vec3(2.4,H*.5,2.2)); vec2 c=vec2(repc(q.x,1.4,1.),q.y-1.9-clamp(floor((q.y-1.9)/2.05+.5),1.,floor((H-3.)/2.05))*2.05);
    d=max(d,-box(vec3(c,q.z+2.2),vec3(.38,.66,.16))); d=min(d,box(vec3(c,q.z+2.12),vec3(.02,.66,.03))); d=min(d,box(vec3(c,q.z+2.12),vec3(.38,.02,.03))); d=min(d,box(vec3(c.x,c.y+.72,q.z+2.24),vec3(.5,.05,.1))); d=min(d,box(vec3(c.x,c.y-.76,q.z+2.24),vec3(.48,.07,.09)));
    float a=archway(q.xy,.5,1.7); d=max(d,-max(a,abs(q.z+2.2)-.25)); d=min(d,max(abs(a-.07)-.06,abs(q.z+2.2)-.1)); d=min(d,box(q-vec3(0,2.75,-2.2),vec3(2.45,.09,.14))); d=min(d,box(q-vec3(0,H,0),vec3(2.55,.13,2.35))); 
    float g=max(dot(vec2(abs(q.x),q.y-H),normalize(vec2(.85,1.)))-1.62,max(H-q.y,abs(q.z)-2.2)); d=min(d,g); d=min(d,box(q-vec3(1.3,H+1.6,.4),vec3(.3,.9,.35))); d=min(d,tube((q-vec3(0,H+.8,-2.2)).xzy,.36,.06,.08)); r=S(d*.9); }
  else { float i=clamp(floor((x-18.8)/5.6),0.,2.); vec3 q=vec3(x-21.6-i*5.6,p.y,p.z-5.2); float H=i==0.?15.5:i==1.?20.5:12.; d=box(q-vec3(0,H*.5,0),vec3(2.5,H*.5,2.2)); float m=min(abs(rep(q.y,.95)),min(abs(rep(q.x,.72)),max(abs(rep(q.z,.72)),step(-2.1,-abs(q.z))*0.))); d+=.06*smoothstep(.05,.09,abs(rep(q.y,.95)))*smoothstep(.03,.07,abs(rep(q.x,.72))); d=min(d,box(q-vec3(.3,H+.4,0),vec3(1.4,.4,1.2))); d=min(d,cap(q,vec3(.8,H,0),vec3(.8,H+3.,0),.05)); d=min(d,cyl(q-vec3(-.8,H+1.,0),.4,.25)); r=S(d*.9); r=U(r,G(length(q-vec3(.8,H+3.1,0))-.14)); }
  // trees, lamps, people and a tram each
  vec3 t=vec3(x-19.-3.9*clamp(floor((x-19.)/3.9+.5),0.,2.),p.y,p.z-.3); if(t.y<4.) r=U(r,S(tree(t,s))); else r=U(r,S(t.y-3.6));
  vec3 l=vec3(x-17.3-3.9*clamp(floor((x-17.3)/3.9+.5),0.,3.),p.y,p.z+1.7); d=min(cyl(l-vec3(0,1.5,0),.05,1.5),rcyl(l-vec3(0,.15,0),.16,.16,.04)); d=min(d,tor(l-vec3(0,2.95,0),.16,.03)); r=U(r,S(d)); r=U(r,G(length(l-vec3(0,3.2,0))-.2));
  float n=clamp(floor((x-18.)/1.55+.5),0.,8.),h=hash(n*3.+s); r=U(r,S(visitor(vec3(x-18.-n*1.55,p.y,p.z+1.1-1.9*h),h*6.,fract(h*5.))));
  vec3 v=vec3(x-(s<0.?24.6:23.4),p.y-1.02,p.z+.2); if(s<0.) v.z+=0.; d=rbox(v,vec3(1.9,.82,.75),.16); d=max(d,-box(vec3(rep(v.x,.62),v.y-.2,v.z+.75),vec3(.24,.32,.12))); d=min(d,box(v-vec3(0,.9,0),vec3(1.6,.07,.55))); d=min(d,rcyl(vec3(abs(v.x)-1.15,v.y+.78,v.z+.5).xzy,.26,.12,.03)); if(s<0.) d=min(d,cap(v,vec3(0,.9,0),vec3(.7,1.9,0),.035)); r=U(r,S(d)); 
  if(s>0.) for(int i=0;i<4;i++){ float k=float(i); vec3 q=p-vec3(17.6+k*2.7,9.8+3.4*sin(k*2.3),-.8+k*.6); float b=length(q)-.9; if(b<.2){ q.xz*=rot(k); b=rbox(q,vec3(.3,.09,.2),.05); vec3 m=abs(q)-vec3(.42,0,.36); m.y=q.y-.08; b=min(b,cap(vec3(abs(q.x),q.y,abs(q.z)),vec3(0),vec3(.42,.06,.36),.025)); b=min(b,tor(m,.2,.02)); b=min(b,rbox(q-vec3(0,-.24,0),vec3(.15,.12,.13),.02)); r=U(r,G(length(q-vec3(0,-.24,-.16))-.06)); } r=U(r,S(b)); }
  return r; }
vec2 dome(vec3 e){ // above the fifth storey. The shell is cut just in front of its axis.
  float a=atan(e.z,e.x),l=length(e.xz); vec4 f=fan(e,20.); vec3 u=e-vec3(0,1.15,0); float R=length(u);
  float d=tube(e-vec3(0,.57,0),4.05,.17,.57); d=max(d,-max(archway(vec2(f.z,f.y-.2),.2,.5),abs(f.x-4.05)-.3)); d=min(d,column(f.xyz-vec3(4.4,0,0)*rotated(f),1.05,.1)); d=min(d,tube(e-vec3(0,1.15,0),4.15,.32,.09));
  float sh=abs(R-4.05)-.17; sh=max(sh,1.15-e.y); float rib=abs(sin(a*10.)); if(R>4.05) sh+=.05*rib; else { float el=asin(clamp(u.y/max(R,.01),0.,1.)); sh+=.11*smoothstep(.25,.4,abs(sin(a*10.)))*smoothstep(.25,.4,abs(sin(el*9.+.3)))*step(el,1.2); } d=min(d,sh*.75);
  d=max(d,-(e.z+.25)); d=max(d,-cyl(e-vec3(0,5.,0),.55,.8));
  vec3 t=e-vec3(0,5.15,0); f=fan(t,8.); d=min(d,tube(t,.62,.09,.09)); d=min(d,cyl(f.xyz-vec3(.6,.5,0),.055,.5)); d=min(d,rcyl(t-vec3(0,1.05,0),.76,.07,.03)); d=min(d,max(length(t-vec3(0,1.1,0))-.62,1.1-t.y)); d=min(d,cap(t,vec3(0,1.6,0),vec3(0,2.9,0),.035));
  vec2 r=S(d); r=U(r,G(length(t-vec3(0,2.05,0))-.17)); r=U(r,G(max(abs(t.z)-.02,box(t-vec3(.42,2.62,0),vec3(.4,.22,.03)))));
  // an armillary sphere, with its meridian in gold
  vec3 m=e-vec3(0,2.35,.4); d=cone(e-vec3(0,.25,.4),.95,.3,.25); d=min(d,cyl(e-vec3(0,.6,.4),.09,.5)); vec3 g=m; g.xy*=rot(.41); d=min(d,length(g)-.52+.02*sin(g.x*13.)*sin(g.y*15.)*sin(g.z*12.)); d=min(d,tor(g,1.38,.04)); d=min(d,tor(vec3(g.x,abs(g.y)-.62,g.z),1.2,.03)); d=min(d,cyl(g,.025,1.7)); vec3 h=g; h.yz*=rot(.41); d=min(d,tube(h,1.5,.02,.12)); h=g; h.xz*=rot(.9); d=min(d,tor(h.xzy,1.36,.03)); h=g; h.xz*=rot(-.9); d=min(d,tor(h.xzy,1.36,.03)); d=min(d,tor(m,1.72,.05)); for(int i=0;i<2;i++){ float k=i==0?-1.:1.; d=min(d,cap(m,vec3(k*1.72,0,0),vec3(k*.5,-2.1,0),.04)); }
  r=U(r,S(d)); r=U(r,G(tube(m.xzy,1.56,.055,.05)));
  for(int i=0;i<4;i++){ float k=float(i); r=U(r,S(visitor(e-vec3(-3.+k*1.9+(k>1.?.5:0.),0,.4+.8*hash(k)),k*2.,fract(k*.37+.1)))); }
  return r; }
`.replace('*rotated(f)', '');
  const map = `
    float X=p.x,x=abs(p.x); vec2 r=S(1e3); float d;
    // the ground, cut open too
    d=box(p-vec3(0,-3.,3.05),vec3(60.,3.,5.95)); if(p.y<.3&&p.z<-1.){ if(X<0.){ float b=rep(X,2.6),a=archway(vec2(b,p.y+2.6),.95,1.15); d=max(d,-max(max(a,x-13.4),abs(p.z+2.9)-.9)); d=min(d,max(max(abs(a-.12)-.09,x-13.4),abs(p.z+2.9)-.06)); } else { vec3 c=vec3(rep(X,.78),rep(p.y+.2,.62),p.z+2.9); d=max(d,-max(box(vec3(c.xy,c.z),vec3(.3,.22,.5)),x-13.4)); d=min(d,max(min(length(c.xy-vec2(.12,0))-.09,length(c.xy+vec2(.12,.03))-.075),max(max(x-13.4,p.y+.1),abs(p.z+2.)-.95))); } }
    if(x>16.5) return U(S(d),street(p)); r=S(d); r=U(r,S(x>14.?1e3:20.)); 
    // slabs, outer walls and partitions
    float l=clamp(floor(p.y/F),0.,4.),k=clamp(floor(p.y/F+.5),0.,5.),W=k>4.5?9.1:13.55; d=box(vec3(X,p.y-k*F+.15,p.z-.1),vec3(W,.15,3.));
    d=min(d,box(vec3(X,p.y-k*F+.42,p.z-.1),vec3(W,.05,0.02)+vec3(0,0,3.05))+step(k,.5));
    float w=box(p-vec3(0,F*2.,3.2),vec3(13.55,F*2.,.3)); w=min(w,box(p-vec3(0,F*4.5,3.2),vec3(9.1,F*.5,.3))); 
    float s=l==4.?8.9:l==2.?13.3:0.; float c=l==2.||l==4.?0.:4.45; float y=p.y-(l+.5)*F; float pt=box(vec3(x-c,y,p.z),vec3(.2,F*.5,3.)); pt=min(pt,box(vec3(x-(l==4.?8.9:13.35),y,p.z),vec3(.2,F*.5,3.))); float a=archway(vec2(p.z-.4,p.y-l*F),.62,1.75); if(x<13.) pt=max(pt,-max(a,-1.)); pt=min(pt,max(abs(a-.06)-.05,min(abs(x-c),abs(x-(l==4.?8.9:13.35)))-.26)); d=min(d,pt);
    r=U(r,S(d));
    // rooms
    vec3 room=roomAt(p.xy); vec3 q=vec3(X-room.y,p.y-l*F,p.z); bool in1=p.z>-2.95&&p.z<3.6&&p.y>0.&&p.y<F*5.&&abs(q.x)<room.z+.3; 
    if(in1){ d=max(backWall(vec3(q.x,q.y,p.z-2.9),l,X),-3.); d=min(d,visitors(q,room.x,room.z)); vec3 h=vec3(abs(q.x)-room.z*.62,q.y-F+.3,q.z+.4); d=min(d,cap(h,vec3(0),vec3(0,-.95,0),.018)); float sh=max(abs(cone(h+vec3(0,1.,0),.28,.06,.11))-.012,-(h.y+1.11)); d=min(d,sh*.8); r=U(r,S(d)); r=U(r,G(length(h+vec3(0,1.2,0))-.14));
      vec2 v=chapter(int(room.x),q); r=U(r,v); r.x=min(r.x,max(room.z+.35-abs(q.x),.06)); }
    else { d=box(p-vec3(0,F*2.,.3),vec3(13.4,F*2.,3.2)); d=min(d,box(p-vec3(0,F*4.5,.3),vec3(9.,F*.5,3.2))); w=min(w,max(d,0.)+.04); r=U(r,S(w)); }
    // the stair tower on the left, the lifts on the right
    vec3 t=vec3(x-14.95,p.y,p.z); float H=X<0.?F*4.:F*5.+.6; if(x>12.5){ d=box(t-vec3(1.45,H*.5,0),vec3(.12,H*.5,3.)); d=min(d,box(t-vec3(0,H*.5,3.1),vec3(1.5,H*.5,.2))); d=min(d,box(t-vec3(0,H+.12,.1),vec3(1.7,.13,3.1)));
      if(X<0.){ float i=clamp(floor(p.y/F),0.,3.); vec3 q=vec3(t.x,p.y-i*F,p.z); for(int j=0;j<2;j++){ vec3 u=vec3(j==0?q.x+1.:1.-q.x,q.y-float(j)*F*.5,q.z-(j==0?-1.5:.9)); float n=clamp(floor(u.x/.2+.5),0.,10.); vec3 st=u-vec3(n*.2,n*F*.05-.1,0); d=min(d,box(st,vec3(.11,.2,.85))); d=min(d,cap(u,vec3(0,.85,-.8),vec3(2.,F*.5+.85,-.8),.035)); d=min(d,max(length(vec2(st.x,u.z+.8))-.018,abs(st.y-.5)-.5)); } d=min(d,box(q-vec3(1.15,F*.5-.12,-.3),vec3(.32,.1,1.9))); d=min(d,box(q-vec3(-1.15,F-.12,-.3),vec3(.32,.1,1.9))); d=min(d,visitor(q-vec3(1.15,F*.5,-1.5),1.5,.45)); d=min(d,visitor(q-vec3(-.35,F*.16,-1.5),-1.4,hash(i+.3))); 
        vec3 c=p-vec3(-14.95,F*4.+.25,.1); d=min(d,cone(c-vec3(0,1.5,0),1.75,.04,1.5)+.03*sin(c.y*22.)); d=min(d,box(c-vec3(0,.05,0),vec3(1.8,.08,1.8))); r=U(r,S(d)); r=U(r,G(length(c-vec3(0,3.15,0))-.17)); }
      else { d=min(d,max(length(vec2(abs(t.x)-1.2,t.z+2.6))-.06,p.y-H)); vec2 g=vec2(t.x,rep(p.y,2.05)); d=min(d,max(max(min(abs(dot(g,normalize(vec2(1.02,1.2)))),abs(dot(g,normalize(vec2(1.02,-1.2)))))-.05,abs(p.z-2.7)-.05),max(p.y-H,abs(t.x)-1.4))); d=min(d,max(box(vec3(t.x,rep(p.y,2.05),p.z-2.6),vec3(1.4,.06,.06)),p.y-H)); float cw=max(length(vec2(abs(t.x)-.25,p.z+.5))-.025,p.y-H); d=min(d,cw); r=U(r,S(d)); float i=p.y<F*1.7?0.:1.; vec3 q=vec3(t.x,p.y-(i<.5?F+.0:F*3.42),p.z+.9); d=rbox(q-vec3(0,1.25,0),vec3(1.02,1.22,1.1),.08); d=max(d,-box(q-vec3(0,1.25,-1.),vec3(.88,1.02,1.9))); d=min(d,box(vec3(q.x,q.y-1.25,q.z+1.08),vec3(.025,1.05,.02))); d=min(d,visitor(q-vec3(-.4,.2,-.3),.5,.2)); d=min(d,visitor(q-vec3(.4,.2,-.1),-.7,.8)); r=U(r,S(d)); r=U(r,G(length(q-vec3(0,2.55,-.95))-.12)); vec3 c=p-vec3(14.95,H+.25,.1); d=cap(c,vec3(0),vec3(0,3.4,0),.045); d=min(d,min(cap(c,vec3(-.8,0,0),vec3(0,2.2,0),.025),cap(c,vec3(.8,0,0),vec3(0,2.2,0),.025))); r=U(r,S(d)); r=U(r,G(length(c-vec3(0,3.5,0))-.15)); } }
    // roof terraces and the dome
    if(p.y>F*3.7){ vec3 q=vec3(x-11.2,p.y-F*4.,p.z); d=max(baluster(q-vec3(0,0,-2.6),2.2),x-13.4); d=max(d,9.2-x); 
      if(X<0.){ d=min(d,min(tree((q-vec3(.9,.3,.3))/.8,-1.)*.8,tree((q-vec3(-.9,.3,.9))/.7,-1.)*.7)); d=min(d,min(rbox(q-vec3(.9,.2,.3),vec3(.42,.22,.42),.04),rbox(q-vec3(-.9,.2,.9),vec3(.42,.22,.42),.04))); d=min(d,visitor(q-vec3(.1,0,-1.4),.8,.5)); d=min(d,visitor(q-vec3(-1.,0,-1.2),-.9,.2)); }
      else { vec3 g=q-vec3(.5,1.35,.3); g.xy*=rot(-.6); g.yz*=rot(.5); float gl=length(g.xz); d=min(d,max((abs(g.y-.28*gl*gl)-.03)*.7,gl-1.05)); d=min(d,cap(g,vec3(0),vec3(0,.9,0),.03)); d=min(d,cap(q,vec3(.5,0,.3),vec3(.5,1.35,.3),.08)); for(int i=0;i<2;i++){ vec3 u=q-vec3(-1.3+float(i)*.0,.5,.4+float(i)*1.4); u.yz*=rot(.5); d=min(d,box(u,vec3(.6,.03,.55))+.015*step(.06,abs(rep(u.x,.3)))); } d=min(d,visitor(q-vec3(-.6,0,-1.5),.6,.8)); d=min(d,visitor(q-vec3(1.4,0,-1.4),-.5,.3)); }
      r=U(r,S(d)); vec3 e=p-vec3(0,F*5.,.3); d=max(baluster(vec3(x-7.1,e.y,e.z+2.9),1.6),x-8.95); d=max(d,5.-x); r=U(r,S(d)); if(e.y>-.6) r=U(r,dome(e)); else r=U(r,S(max(-e.y,.3))); }
    return r;`;
  // Cut faces stay bare like paper. Lit windows, brick and strata are drawn on the surface.
  const skin = `
    if(p.z<-2.8&&n.z<-.9){ if(p.y<-.02){ float s=sin(p.x*.5)*.12+sin(p.x*1.7+2.)*.04; float a=smoothstep(.02,.05,abs(rep(p.y+s,.52))); float stones=smoothstep(.24,.3,length(vec2(rep(p.x+floor(p.y/.6)*.7,1.3),rep(p.y,.6))*vec2(.6,1.))+.12*hash2(floor(vec2(p.x/1.3,p.y/.6)))); return abs(p.x)<13.4?1.:mix(.35,.8,a)*mix(.7,1.,stones); } return 1.7; }
    if(p.y>F*5.&&n.z<-.9&&abs(p.z-.05)<.06) return 1.7;
    if(p.x<-13.&&p.y>F*4.+.36) return .5+.3*step(.06,abs(rep(p.y,.34)));
    if(abs(p.x)>16.6){ if(p.z>2.) { if(p.x>0.&&n.z<-.5){ vec2 w=vec2((p.x-21.6)/.72,p.y/.95)+.5; float h=.6*hash2(floor(w*vec2(2.,1.)))+.4*hash2(floor(w)); return mix(.42,1.1,h*h)*(h>.74?1.3:1.); } vec2 u=abs(n.z)>.5?p.xy:p.zy; float row=floor(u.y/.3); return p.x<0.?.62*mix(.72,1.,min(line(rep(u.y,.3),.012),line(rep(u.x+mod(row,2.)*.3,.6),.012))):.55; } return 1.; }
    if(p.x>0.&&p.x<13.4&&p.y<F&&p.z>2.1) return .4;
    if(p.z>2.5&&p.z<3.6&&p.y<F*5.){ float l=floor(p.y/F); if(p.x<0.){ if(l==0.||l==2.){ float row=floor(p.y/.26); return .5*mix(.62,1.,min(line(rep(p.y,.26),.011),line(rep(p.x+mod(row,2.)*.27,.54),.011))); } return .56; } if(l==1.){ float h=hash2(floor(vec2(p.x/1.42,p.y/1.08))); return .3+.6*h*h; } return .44; }
    return 1.;`;
  return {cam: {target: [0, camera.y, 0], az: 0, el: camera.el, dist: camera.dist, fov: camera.fov, near: 69.5, far: 84, sun: [-.34, .42, .84]},
    hero: true, cut: true, size: [1920, 1200], print: {width: 1280, height: 800, zoom: 1, lines: 265}, helpers, map, skin};
}

// Where each room falls on the picture, measured in hundredths of its height from
// the middle of its top edge. index.html lays a link over every room with these.
//   node -e "import('./scripts/art/cutaway.mjs').then(m => console.log(m.places()))"
const project = (x, y, z = -2.9) => {
  const {el, dist, fov} = camera, c = Math.cos(el), s = Math.sin(el), up = y - camera.y;
  const depth = dist + z * c - up * s, k = 50 / Math.tan(fov * Math.PI / 360) / depth;
  return [x * k, 50 - (up * c + z * s) * k];
};
export const places = () => rooms.map(([chapter, x, storey, half]) => {
  const [left, top] = project(x - half, (storey + 1) * F - .3), [right, bottom] = project(x + half, storey * F);
  return {chapter, x: +left.toFixed(1), y: +top.toFixed(1), w: +(right - left).toFixed(1), h: +(bottom - top).toFixed(1)};
});
// One storey on its own, for the divider in front of each part of Book 2.
export const storey = (bank, n) => {
  const [left, top] = project(-13.6, n * F + .02), [right, bottom] = project(13.6, (n - 1) * F - .32);
  const width = 1800, height = Math.round(width * (bottom - top) / (right - left));
  return {...bank, size: [width, height], crop: [left, top, right, bottom], print: {width, height, zoom: 1, lines: Math.round(height / 4.6)}, still: true};
};
