// The surroundings each subject stands in, the people around it and the marks
// on every surface. A world is written in view space: x runs right, y up and
// z away from the reader, with the subject at the origin. Left of the seam it
// is built in stone, right of it in data. Each returns (distance, gold).
export const worlds = `
float person(vec3 p,float s){ // one unit tall, facing the reader
  float st=.055*sin(s*9.),d; vec3 m=vec3(abs(p.x),p.yz);
  d=cap(p,vec3(-.055,.03,st),vec3(-.045,.47,0),.04); d=min(d,cap(p,vec3(.055,.03,-st),vec3(.045,.47,0),.04));
  d=min(d,min(ell(p-vec3(-.055,.02,st-.03),vec3(.035,.025,.07)),ell(p-vec3(.055,.02,-st-.03),vec3(.035,.025,.07))));
  float c=ell(p-vec3(0,.64,0),vec3(.125,.2,.08)); if(s>.55) c=smin(c,cone(p-vec3(0,.42,0),.13,.09,.16),.05); d=smin(d,c,.03);
  d=smin(d,cap(m,vec3(.115,.76,0),vec3(.155,.6,.01),.03),.03); 
  if(s>.3&&s<.6) d=min(d,min(cap(p,vec3(.155,.6,.01),vec3(.24,.78,-.1),.025),cap(p,vec3(-.155,.6,.01),vec3(-.15,.45,-.04),.025)));
  else d=min(d,cap(m,vec3(.155,.6,.01),vec3(.15,.44,-.04),.025));
  d=smin(d,cap(p,vec3(0,.8,0),vec3(0,.87,0),.03),.02); d=min(d,ell(p-vec3(0,.925,0),vec3(.052,.07,.06)));
  if(s>.75) d=min(d,ell(p-vec3(0,.93,.018),vec3(.066,.082,.066))); 
  if(s<.35) d=min(d,rbox(p-vec3(.17,.35,-.03),vec3(.025,.06,.09),.01));
  return d;}
float archway(vec2 p,float w,float h){p.x=abs(p.x);return p.y>h?length(p-vec2(0,h))-w:max(p.x-w,-p.y);}
float rack(vec3 p,float h){ // one cabinet of servers, front towards -x
  float b=rbox(p-vec3(0,h*.5,0),vec3(.42,h*.5,.44),.02); float u=rep(p.y-.08,.17);
  b=max(b,-box(vec3(p.x+.42,u,p.z),vec3(.05,.062,.36))+step(h-.12,p.y)); float n=floor((p.y-.08)/.17+.5);
  b=min(b,box(vec3(p.x+.4,u,p.z-.08),vec3(.03,.04,.24))+step(h-.14,p.y)); b=min(b,box(vec3(p.x+.43,u,abs(p.z)-.33),vec3(.03,.045,.012))+step(h-.14,p.y));
  return b*.8;}
// A banking hall: an arcade on one side, cabinets of servers on the other.
vec2 hallWorld(vec3 e,float s){
  float ax=abs(e.x),d; float bay=2.7; float g=1e3;
  if(e.x<0.){
    vec3 c=vec3(ax-4.7,e.y,repc(e.z-7.2,bay,2.)); d=column(c,3.4,.3); d=min(d,rbox(c-vec3(0,.12,0),vec3(.5,.16,.5),.03));
    vec3 w=vec3(ax-4.7,e.y-3.4,rep(e.z-7.2-bay*.5,bay)); float b=box(vec3(ax-4.7,e.y-4.9,e.z-7.2),vec3(.32,1.4,6.8)); b=max(b,-(length(w.yz)-.98)); 
    b=min(b,max(abs(length(w.yz)-1.04)-.07,max(-w.y,abs(ax-4.7)-.4))); b=min(b,max(length(vec2(w.x+.36,length(w.yz)-1.22))-.03,-w.y)); b=min(b,rbox(vec3(ax-4.34,e.y-4.62,w.z),vec3(.1,.2,.1),.02));
    b=min(b,box(vec3(ax-4.7,e.y-5.1,e.z-7.2),vec3(.42,.06,6.9))); b=min(b,box(vec3(ax-4.7,e.y-6.3,e.z-7.2),vec3(.5,.1,7.))); b=min(b,box(vec3(ax-4.26,e.y-6.12,rep(e.z,.24)),vec3(.07,.07,.06))); d=min(d,b);
    vec3 o=vec3(ax-7.8,e.y,w.z); float wl=box(vec3(o.x,e.y-3.5,e.z-7.),vec3(.25,3.5,9.)); float ar=archway(vec2(o.z,e.y-1.1),.62,1.9); wl=max(wl,-max(ar,abs(o.x+.2)-.3)); wl=min(wl,max(abs(ar)-.05,abs(o.x+.25)-.08)); wl=min(wl,max(min(abs(rep(o.z,.4))-.02,abs(rep(e.y,.5))-.02),max(ar,abs(o.x+.05)-.04))); d=min(d,wl);
    vec3 h=vec3(ax-4.7,e.y,w.z); g=length(h-vec3(0,3.25,0))-.17; d=min(d,cap(h,vec3(0,3.4,0),vec3(0,4.4,0),.015)); d=min(d,tor(h-vec3(0,3.25,0),.24,.018));
  } else {
    float z=repc(e.z-7.2,.98,6.); d=rack(vec3(ax-5.0,e.y-.06,z),2.7); d=min(d,rack(vec3(ax-5.0,e.y-3.15,z),2.1)); 
    d=min(d,box(vec3(ax-4.7,e.y-2.95,e.z-7.2),vec3(.75,.07,6.7))); d=min(d,length(vec2(ax-4.0,e.y-3.6))-.028); d=min(d,length(vec2(ax-4.0,e.y-3.35))-.018); d=min(d,cyl(vec3(ax-4.0,e.y-3.3,rep(e.z,.49)),.02,.3));
    d=min(d,box(vec3(ax-4.06,e.y-1.5,rep(e.z-7.2-.49,2.94)),vec3(.05,1.5,.05))); 
    d=min(d,length(vec2(abs(ax-4.9)-.18,e.y-5.55))-.09); d=min(d,length(vec2(ax-4.9,e.y-5.75))-.07); d=min(d,box(vec3(ax-4.9,e.y-5.42,rep(e.z,.8)),vec3(.36,.025,.03)));
    d=min(d,box(vec3(ax-7.8,e.y-3.5,e.z-7.),vec3(.2,3.5,9.))+.05*smoothstep(.05,.08,min(abs(rep(e.y,.7)),abs(rep(e.z,.7)))));
    vec3 h=vec3(ax-4.0,e.y-2.72,rep(e.z-7.2,2.94)); g=length(h)-.09; d=min(d,max(e.z-14.,-99.)+99.);
  }
  // the far end: a door under a clock, and a wall of screens
  vec3 f=vec3(e.x,e.y,e.z-14.6); float k=box(f-vec3(0,4.,.3),vec3(9.,4.,.3));
  if(e.x<0.){ float a=archway(f.xy+vec2(2.2,0),.95,2.); k=max(k,-max(a,abs(f.z)-.35)); k=min(k,max(abs(a-.08)-.09,abs(f.z)-.15)); k=min(k,column(vec3(abs(f.x+2.2)-1.35,f.y,f.z+.25),3.2,.17)); k=min(k,box(f-vec3(-2.2,3.35,-.2),vec3(1.75,.12,.3))); k=min(k,max(dot(vec2(abs(f.x+2.2),f.y-3.45),normalize(vec2(.45,1.)))-.68,max(3.45-f.y,abs(f.z+.15)-.25))); k=min(k,tube((f-vec3(-2.2,5.,-.05)).xzy,.62,.07,.1)); k=min(k,cap(f,vec3(-2.2,5.,-.08),vec3(-2.2,5.42,-.08),.03)); k=min(k,cap(f,vec3(-2.2,5.,-.08),vec3(-1.95,4.85,-.08),.035)); }
  else { vec2 t=vec2(rep(f.x-.6,1.2),rep(f.y-.5,.86)); k=min(k,rbox(vec3(t,f.z+.06),vec3(.54,.37,.08),.03)); k=max(k,-box(vec3(t,f.z+.16),vec3(.48,.31,.05))); }
  d=min(d,k); return U(S(d),G(g));}
// A works: brick, trusses and flywheels, then pipes, panels and arms.
vec2 worksWorld(vec3 e,float s){
  float ax=abs(e.x),d,g=1e3; vec3 w=vec3(e.x,e.y,e.z-6.8);
  d=box(w-vec3(0,4.5,.4),vec3(14.,4.5,.4)); 
  if(e.x<0.){
    float bx=rep(e.x+1.55,3.1); float a=archway(vec2(bx,e.y-1.3),.95,2.2); d=max(d,-max(a,abs(w.z)-.3)); d=min(d,max(abs(a-.07)-.08,abs(w.z)-.08)); d=min(d,max(min(abs(rep(bx,.38))-.02,abs(rep(e.y,.42))-.02),max(a,abs(w.z-.15)-.04)));
    d=min(d,box(vec3(bx,e.y-1.22,w.z),vec3(1.1,.07,.16))); d=min(d,box(vec3(abs(bx)-1.55,e.y-3.5,w.z),vec3(.16,3.5,.16))); 
    vec3 k=vec3(e.x+4.15,e.y-1.7,e.z-5.3); float fw=gear(k.xzy,1.5,.13,44.,6.); fw=min(fw,cyl(k.xzy,.1,1.)); fw=min(fw,box(k-vec3(0,-.95,.45),vec3(.22,.85,.14))); d=min(d,fw); k=vec3(e.x+6.1,e.y-2.6,e.z-5.5); d=min(d,gear(k.xzy,.95,.11,28.,5.)); d=min(d,length(vec2(abs(length(k.xy)-.0)-9.,k.z)));
    vec3 c=e-vec3(-3.1,.0,3.3); d=min(d,rbox(c-vec3(0,.32,0),vec3(.36,.32,.36),.03)); d=min(d,rbox(c-vec3(-.75,.26,.2),vec3(.27,.26,.27),.03)); d=min(d,rcyl(c-vec3(.0,.84,0),.24,.2,.04)); d=min(d,tube(c-vec3(0,.84,0),.245,.015,.03));
  } else {
    d+=.05*smoothstep(.03,.05,min(abs(rep(e.x,1.2)),abs(rep(e.y,.9)))); 
    for(int i=0;i<4;i++){ float t=float(i); vec2 c=vec2(e.y-(2.7+t*.42),e.z-6.45); float pp=length(c)-(.15-.02*t); pp=min(pp,max(length(c)-(.2-.02*t),abs(rep(e.x+t*.4,1.3))-.06)); d=min(d,pp); }
    vec3 v=vec3(rep(e.x-1.4,2.6),e.y,e.z-6.3); d=min(d,length(v.xz)-.16); d=min(d,max(length(v.xz)-.22,abs(rep(e.y,1.3))-.07)); vec3 t=vec3(v.x,e.y-1.6,e.z-6.05); d=min(d,tor(t.xzy,.26,.035)); d=min(d,tube(vec3(rep(e.x-.1,2.6),e.y-1.9,e.z-6.4).xzy,.33,.05,.08));
    // a pair of robot arms
    for(int i=0;i<2;i++){ vec3 a=e-vec3(3.9+float(i)*2.3,0,3.4+float(i)*.9); a.x*=i==0?1.:-1.; float r=rcyl(a-vec3(0,.16,0),.42,.16,.04); r=min(r,rcyl(a-vec3(0,.5,0),.26,.24,.04)); r=min(r,cap(a,vec3(0,.8,0),vec3(.35,1.95,0),.13)); r=min(r,rcyl((a-vec3(0,.85,0)).xzy,.24,.2,.04)); r=min(r,rcyl((a-vec3(.35,1.95,0)).xzy,.2,.18,.04)); r=min(r,cap(a,vec3(.35,1.95,0),vec3(-.65,2.35,-.1),.09)); r=min(r,length(a-vec3(-.65,2.35,-.1))-.14); r=min(r,cap(a,vec3(-.65,2.35,-.1),vec3(-.85,1.95,-.15),.05)); r=min(r,cap(vec3(a.x,a.y,abs(a.z+.15)),vec3(-.85,1.95,.09),vec3(-.88,1.7,.05),.03)); d=min(d,r); }
  }
  // roof trusses and lamps
  float tz=rep(e.z-1.6,2.4); if(e.z<0.||e.z>7.)tz=9.; vec2 tr=vec2(e.x,e.y-5.6); float tb=min(max(abs(tr.y)-.07,abs(tz)-.09),max(abs(tr.y-.95)-.07,abs(tz)-.09)); float zz=abs(rep(e.x,1.9))*1.-(e.y-5.6); tb=min(tb,max(max(abs(zz)*.7-.05,abs(tz)-.05),abs(tr.y-.47)-.47)); d=min(d,tb);
  vec3 l=vec3(rep(e.x-1.6,3.2),e.y-4.35,tz); g=length(l-vec3(0,-.08,0))-.13; d=min(d,min(cap(l,vec3(0,.1,0),vec3(0,1.2,0),.015),max(abs(cone(l,.36,.08,.13))-.012,-l.y-.12)));
  return U(S(d*.9),G(g));}
// A capital: domes and cornices, then towers. Trees and lamps line the square.
vec2 cityWorld(vec3 e,float s){
  float g=1e3,d=1e3; vec2 P=vec2(3.3,3.6); vec2 o=e.xz-vec2(1.65,1.0); vec2 id=floor(o/P+.5); vec2 c=o-id*P; float free=step(1.5,id.y)+step(1.5,abs(id.x+.5))*step(.5,id.y);
  float edge=min(P.x*.5-abs(c.x),P.y*.5-abs(c.y)); 
  if(free>.5){ float h1=hash2(id+s),h2=hash2(id*1.7+s+4.); vec3 q=vec3(c.x,e.y,c.y); float b;
    if(e.x<0.){ float H=2.1+1.8*h1+id.y*.42; b=box(q-vec3(0,H*.5,0),vec3(1.22,H*.5,1.22)); float fl=rep(q.y-.75,.72); vec2 wn=vec2(repc(q.x,.52,1.),repc(q.z,.52,1.)); if(q.y<H-.45&&q.y>.35){ b=max(b,-box(vec3(wn.x,fl,abs(q.z)-1.22),vec3(.12,.22,.09))); b=max(b,-box(vec3(abs(q.x)-1.22,fl,wn.y),vec3(.09,.22,.12))); }
      b=min(b,box(q-vec3(0,H,0),vec3(1.36,.08,1.36))); b=min(b,box(q-vec3(0,.42,0),vec3(1.27,.05,1.27))); b=min(b,box(q-vec3(0,H-.35,0),vec3(1.27,.03,1.27)));
      if(h2>.55){ vec3 m=q-vec3(0,H,0); b=min(b,cyl(m-vec3(0,.3,0),.78,.3)); b=min(b,max(length(m-vec3(0,.6,0))-.74+.02*abs(sin(atan(m.z,m.x)*8.)),.55-m.y)); b=min(b,cap(m,vec3(0,1.3,0),vec3(0,1.85,0),.03)); g=length(m-vec3(0,1.9,0))-.07; }
      else if(h2>.28){ vec3 m=q-vec3(.5,H,-.4); b=min(b,cyl(m-vec3(0,.9,0),.2,.9)); b=min(b,rcyl(m-vec3(0,1.3,0),.32,.06,.02)); b=min(b,cone(m-vec3(0,2.1,0),.2,.01,.35)); }
      else { b=min(b,max(dot(vec2(abs(q.x),q.y-H),normalize(vec2(.5,1.)))-.55,max(H-q.y,abs(q.z)-1.3))); }
    } else { float H=3.2+4.*h1+id.y*.75; b=box(q-vec3(0,H*.5,0),vec3(1.1,H*.5,1.1)); float m=min(abs(rep(q.y,.36)),max(min(abs(rep(q.x,.31)),1.),0.)); b+=.05*smoothstep(.03,.05,abs(rep(q.y,.36)))*smoothstep(.02,.04,min(abs(rep(q.x,.314))+step(1.02,abs(q.x)),9.)+step(1.02,abs(q.x))*0.); b=min(b,box(q-vec3(0,H*.62,0),vec3(1.16,.05,1.16)));
      b=min(b,box(q-vec3(0,H+.25,0),vec3(.65-.2*h2,.3,.65))); b=min(b,cap(q,vec3(.2,H,.1),vec3(.2,H+1.3+h2,.1),.03)); }
    d=min(b*.8,max(edge,.12)); } else d=max(edge,.12);
  // the square
  float z=e.z; vec3 t=vec3(abs(e.x)-3.9,e.y,repc(z-3.4,1.7,1.)); float hh=hash(floor((z-3.4)/1.7+.5)+s); float tr=cyl(t-vec3(0,.35,0),.045,.35); vec3 u=t-vec3(0,1.02,0); if(e.x<0.) tr=min(tr,length(u*vec3(1,.9,1))-.4+.06*sin(u.x*17.)*sin(u.y*15.)*sin(u.z*16.)); else tr=min(tr,min(rbox(u,vec3(.3),.03),min(rbox(u-vec3(.2,.32,.1),vec3(.15),.02),rbox(u-vec3(-.25,.22,-.2),vec3(.13),.02)))); tr=min(tr,rcyl(t-vec3(0,.04,0),.26,.05,.02)); d=min(d,tr*.8);
  vec3 l=vec3(abs(e.x)-3.1,e.y,repc(z-2.6,2.6,1.)); d=min(d,min(cyl(l-vec3(0,.75,0),.03,.75),rcyl(l-vec3(0,.08,0),.1,.09,.03))); d=min(d,tor(l-vec3(0,1.5,0),.09,.02)); g=min(g,length(l-vec3(0,1.62,0))-.11);
  return U(S(d),G(g));}
// A study: books to the ceiling, then drives to the ceiling.
vec2 studyWorld(vec3 e,float s){
  float ax=abs(e.x),d,g=1e3; vec3 w=vec3(e.x,e.y,e.z-4.7); d=box(w-vec3(0,4.5,.6),vec3(14.,4.5,.35)); 
  float bx=rep(e.x+1.3,2.6),bi=floor((e.x+1.3)/2.6+.5);
  if(e.x<0.){
    float sh=clamp(floor((e.y-.55)/.62),0.,9.); vec3 q=vec3(bx,e.y-.55-sh*.62,w.z); d=min(d,box(vec3(bx,q.y,w.z-.1),vec3(1.2,.035,.36))); d=min(d,rbox(vec3(bx,e.y-.27,w.z-.1),vec3(1.2,.27,.42),.02)); d=min(d,rbox(vec3(abs(bx)-.58,e.y-.27,w.z+.33),vec3(.46,.17,.03),.02));
    float k=clamp(floor(bx/.105+.5),-10.,10.),h=hash(k*3.+sh*17.+bi*41.+s); vec3 v=vec3(bx-k*.105,q.y-.21-.05*h,w.z+.02+.08*h); v.xy*=rot((h-.5)*.16); float bk=rbox(v,vec3(.044,.175+.05*h,.22),.014); bk+=.006*step(.5,fract(v.y*11.+h)); if(h>.07) d=min(d,bk);
    d=min(d,column(vec3(abs(bx)-1.3,e.y-.55,w.z+.28),6.,.13)); d=min(d,rbox(vec3(abs(bx)-1.3,e.y-.27,w.z+.25),vec3(.2,.28,.2),.02));
    vec3 l=vec3(e.x+3.4,e.y-1.9,w.z+.75); l.yz*=rot(-.16); d=min(d,max(length(vec2(abs(l.x)-.24,l.z))-.035,abs(l.y)-1.95)); d=min(d,max(length(vec2(rep(l.y,.3),l.z))-.025,max(abs(l.x)-.24,abs(l.y)-1.9)));
    vec3 o=e-vec3(-5.6,0,2.9); d=min(d,length(o-vec3(0,1.15,0))-.52); vec3 r=o-vec3(0,1.15,0); r.xy*=rot(.4); d=min(d,tor(r,.62,.03)); d=min(d,tor(r.xzy,.6,.02)); d=min(d,cone(o-vec3(0,.3,0),.3,.07,.3)); d=min(d,rcyl(o-vec3(0,.05,0),.4,.05,.02));
  } else {
    float ux=rep(e.x-.65,1.3); vec3 q=vec3(w.z,e.y-.12,ux); d=min(d,rbox(vec3(ux,e.y-3.,w.z-.1),vec3(.58,3.,.4),.03)); float u=rep(e.y-.3,.22); d=max(d,-box(vec3(ux,u,w.z+.32),vec3(.5,.085,.06))); float k=rep(ux,.2); if(abs(ux)<.5) d=min(d,rbox(vec3(k,u,w.z+.27),vec3(.085,.07,.05),.012)); d=min(d,rbox(vec3(k,u,w.z+.33),vec3(.05,.012,.02),.005)+step(.5,abs(ux)));
    d=min(d,length(vec2(e.y-6.2,w.z+.35))-.12); d=min(d,max(length(vec2(abs(ux)-.6,w.z+.32))-.045,e.y-6.1)); 
  }
  vec3 l=vec3(rep(e.x-1.7,3.4),e.y-4.25,e.z-2.9); g=length(l)-.2; d=min(d,min(tor(l,.3,.022),cap(l,vec3(0,.2,0),vec3(0,6.,0),.015)));
  return U(S(d*.9),G(g));}
// A strongroom: brass deposit boxes, then encrypted cells.
vec2 strongWorld(vec3 e,float s){
  float d,g=1e3; vec3 w=vec3(e.x,e.y,e.z-4.7); d=box(w-vec3(0,4.5,.6),vec3(14.,4.5,.6)); float px=rep(e.x+1.5,3.); 
  if(e.x<0.){ vec2 c=vec2(rep(e.x,.62),rep(e.y-.3,.46)); vec2 id=floor(vec2(e.x/.62+.5,(e.y-.3)/.46+.5)); float h=hash2(id+s); float b=rbox(vec3(c,w.z+.02+.05*step(.9,h)),vec3(.28,.2,.07),.02); b=max(b,-box(vec3(c,w.z+.09),vec3(.23,.15,.02))); b=min(b,cyl(vec3(c.x-.12,c.y,w.z+.1).xzy,.045,.04)); b=min(b,tor(vec3(c.x+.1,c.y-.02,w.z+.11).xzy,.05,.012)); if(abs(px)<1.2) d=min(d,b);
    d=min(d,column(vec3(abs(px)-1.5,e.y,w.z+.2),6.4,.19));
    vec3 q=e-vec3(-3.7,0,3.); float n=clamp(floor(q.y/.3),0.,2.); vec3 k=vec3(repc(q.x+mod(n,2.)*.35,.7,1.),q.y-n*.3-.15,q.z); float bg=ell(k,vec3(.36,.17,.3)); bg=min(bg,rbox(k-vec3(0,.02,0),vec3(.3,.13,.24),.08)); d=min(d,bg); 
    for(int i=0;i<3;i++){ vec3 o=e-vec3(-5.4-.7*float(i),0,2.6+.5*float(i)); float hh=.45+.3*float(i); float co=cyl(o-vec3(0,hh*.5,0),.26,hh*.5)+.015*step(.5,fract(o.y*14.)); d=min(d,co); }
  } else { vec2 c=vec2(rep(e.x,.5),rep(e.y-.25,.5)); vec2 id=floor(vec2(e.x/.5+.5,(e.y-.25)/.5+.5)); float h=hash2(id+s); float b=rbox(vec3(c,w.z+.02+.16*h),vec3(.21,.21,.08),.02); b=max(b,-box(vec3(c,w.z+.1+.16*h),vec3(.13,.13,.03))); if(h>.6) b=min(b,rbox(vec3(c,w.z+.12+.16*h),vec3(.06),.01)); d=min(d,b); d=min(d,box(vec3(abs(px)-1.5,e.y-4.,w.z+.2),vec3(.07,4.,.2))); 
    vec3 q=e-vec3(4.2,0,3.); d=min(d,rack(vec3(q.x,q.y,repc(q.z,.95,0.)).zyx*vec3(1,1,1),1.7)); d=min(d,rack(vec3(q.x-1.1,q.y,q.z).zyx,2.1)); }
  d=min(d,box(w-vec3(0,6.5,-.1),vec3(14.,.12,.5))); d=min(d,box(vec3(rep(e.x,.3),e.y-6.3,w.z+.4),vec3(.08,.08,.1)));
  vec3 l=vec3(abs(px)-1.5,e.y-3.2,w.z+.75); g=length(l)-.15; d=min(d,min(cap(l,vec3(0,-.12,.1),vec3(0,-.4,.5),.03),tor(l-vec3(0,-.13,0),.12,.025)));
  return U(S(d*.85),G(g));}
// Open water, with the city on the horizon.
vec2 seaWorld(vec3 e,float s){
  float g=1e3,d; float y=e.y-s; float sw=.1*sin(e.x*1.3+e.z*.6)+.05*sin(e.x*3.1-e.z*1.7)+.03*sin(e.z*4.+e.x*2.); 
  d=e.z>3.4?(abs(y-sw)-.05)*.7:max(abs(y-sw)-.05,3.4-e.z)*.7; 
  if(e.z>5.){ float P=1.5; float i=floor(e.x/P+.5); vec3 q=vec3(e.x-i*P,y,e.z-15.); float h=hash(i*3.+s); float b; if(e.x<0.){ float H=.9+1.3*h; b=box(q-vec3(0,H*.5,0),vec3(.6,H*.5,.6)); b=max(b,-box(vec3(repc(q.x,.3,1.),rep(q.y,.42),q.z+.6),vec3(.07,.13,.06))); b=min(b,box(q-vec3(0,H,0),vec3(.68,.06,.68))); if(h>.5) b=min(b,max(length(q-vec3(0,H,0))-.45,H-q.y)); else b=min(b,cone(q-vec3(0,H+.6,0),.2,.01,.6)); } else { float H=1.6+3.4*h; b=box(q-vec3(0,H*.5,0),vec3(.5,H*.5,.5))+.04*smoothstep(.04,.06,abs(rep(q.y,.3))); b=min(b,cap(q,vec3(0,H,0),vec3(0,H+.9,0),.03)); } d=min(d,min(b*.8,99.)); }
  // ships
  vec3 b=e-vec3(-5.2,s+.12,6.); b.xy*=rot(.05); float hl=max(ell(b-vec3(0,.25,0),vec3(1.3,.5,.34)),b.y-.25); hl=min(hl,cap(b,vec3(-.35,.2,0),vec3(-.35,2.2,0),.03)); hl=min(hl,cap(b,vec3(.4,.2,0),vec3(.4,1.9,0),.03)); vec3 v=vec3(b.x+.35,b.y-1.35,b.z+.12+.15*cos((b.y-1.35)*2.)); hl=min(hl,box(v,vec3(.42,.6,.015))*.8); v=vec3(b.x-.4,b.y-1.2,b.z+.12+.15*cos((b.y-1.2)*2.2)); hl=min(hl,box(v,vec3(.34,.5,.015))*.8); hl=min(hl,cap(b,vec3(1.1,.35,0),vec3(1.8,.75,0),.025)); d=min(d,hl);
  b=e-vec3(5.4,s+.1,6.6); hl=max(rbox(b-vec3(0,.2,0),vec3(1.7,.3,.4),.06),dot(b.xy-vec2(-1.7,.0),normalize(vec2(-1.,-.6)))); vec3 bi=floor(vec3(b.x/.42,(b.y-.62)/.24,0.)+.5); if(abs(b.x)<1.6) hl=min(hl,rbox(vec3(rep(b.x,.42),rep(b.y-.62,.24),b.z),vec3(.19,.1,.3),.01)+step(.62+.24*(.5+floor(3.*hash(bi.x+7.))),b.y)*.3); hl=min(hl,rbox(b-vec3(1.4,.85,0),vec3(.16,.45,.3),.02)); d=min(d,hl);
  return U(S(d),G(g));}
// The sea bed and what stands on it, under the waterline.
vec2 deepWorld(vec3 e,float s){
  vec2 r=seaWorld(e,.95); float n=.35*sin(e.x*.7+1.)*sin(e.z*.5)+.12*sin(e.x*2.1+e.z)+.05*sin(e.x*5.-e.z*3.); float d=(e.y+3.1-n)*.7; 
  vec3 c=vec3(rep(e.x-1.4,2.8),e.y+3.2,e.z-5.5); float i=floor((e.x-1.4)/2.8+.5); float h=1.2+1.9*hash(i+3.); if(e.x<0.){ c.xy*=rot((hash(i)-.5)*.3); d=min(d,max(column(c,3.4,.3),c.y-h+.12*sin(c.x*14.+c.z*9.))); } else { d=min(d,rack(c.zyx*vec3(1,1,1),h)); d=min(d,length(vec2(c.y-.35-.12*sin(e.x*2.),e.z-4.9))-.05); }
  for(int k=0;k<9;k++){ float t=float(k); vec3 f=e-vec3(-5.+t*1.25+.5*hash(t),-.7-1.6*hash(t+2.),1.8+2.2*hash(t+5.)); float fi; if(f.x+e.x*0.<99.&&e.x<0.) fi=min(ell(f,vec3(.2,.085,.05)),max(abs(f.z)-.012,max(abs(f.y)-.09*clamp((f.x-.14)*8.,0.,1.),abs(f.x-.24)-.07))); else fi=min(rbox(f,vec3(.09,.05,.05),.01),rbox(f-vec3(.17,.03,0),vec3(.045),.01)); d=min(d,fi*.8); }
  return U(r,S(d));}

// Marks on the surface: chisel, inlay and guilloche left of the seam, circuits right of it.
float line(float x,float w){return smoothstep(w,w*2.2,abs(x));}
float circuit(vec2 p){ float m=1.; for(int k=0;k<2;k++){ float g=k==0?.42:.21; vec2 id=floor(p/g),f=fract(p/g)-.5; float h=hash2(id+float(k)*31.); float w=k==0?.055:.07; 
    if(h<.3) m=min(m,line(f.y,w)); else if(h<.55) m=min(m,line(f.x,w)); else if(h<.68) m=min(m,line((f.x+f.y)*.707,w)); else if(h<.8) m=min(m,line((f.x-f.y)*.707,w)); 
    if(h>.72||fract(h*7.)<.22){ float r=length(f); m=min(m,line(r-.2,w)); } } return m; }
float rosette(vec2 p){ float r=length(p),a=atan(p.y,p.x); float m=1.; for(int k=0;k<3;k++){ float t=float(k); m=min(m,line(sin(r*(5.2+t*.9)+(.55+.2*t)*sin(a*(14.+t*4.)+t*1.6+r*.7)),.13)); } m=mix(1.,m,.75); m=min(m,line(rep(r,1.45),.03)); return m; }
float grain(vec3 p){ return .5+.25*sin(p.x*31.+sin(p.y*23.)*1.7+sin(p.z*19.))+.25*sin(p.y*47.+sin(p.x*29.)*1.3+p.z*37.); }
float marks(vec3 e,vec3 n,bool ground,bool world){
  vec3 a=abs(n); vec2 u=a.y>max(a.x,a.z)?e.xz:a.x>a.z?e.zy:e.xy; float m;
  if(ground){ if(e.x<0.){ vec2 t=vec2(rep(e.x,1.1),rep(e.z,1.1)); vec2 id=floor(e.xz/1.1+.5); m=length(e.xz)<7.2?rosette(e.xz):1.; m*=mix(.78,1.,mod(id.x+id.y,2.)); m=min(m,line(min(abs(t.x),abs(t.y))-.0,.0)+.0); m=min(m,line(min(.55-abs(t.x),.55-abs(t.y)),.013)); } else m=mix(.32,1.,circuit(e.xz)); return mix(.42,1.,m); }
  if(e.x<0.){ if(world){ float row=floor(u.y/.3); m=min(line(rep(u.y,.3)-.0,.009),line(rep(u.x+mod(row,2.)*.32,.64),.009)); if(a.y>.8) m=1.; return mix(.55,1.,m)*(.86+.2*grain(e*.7)); } return .84+.22*grain(e*1.6); }
  return mix(world?.62:.72,1.,circuit(u*(world?1.:1.6)));}
`;

// Where each scene stands, and who is in it: x, z, turn, height, character.
const people = (...list) => list;
export const settings = {
  'b1-01': {world: 'seaWorld(e,.22)', people: []},
  'b1-02': {world: 'worksWorld(e,2.)', people: people([-3.2, -.6, -1, .75, .2], [-.1, -1.5, .4, .72, .45], [3.1, .6, 1, .75, .8])},
  'b1-03': {world: 'deepWorld(e,3.)', people: []},
  'b1-04': {world: 'cityWorld(e,4.)', people: people([-2.7, -.9, -.8, .6, .4], [-3.1, -.6, .9, .58, .8], [2.7, -.2, .6, .6, .1])},
  'b1-05': {world: 'strongWorld(e,5.)', people: people([-3.2, .2, -1.2, .95, .5], [-.3, -1.5, .3, .95, .2], [3.9, 1.2, 1, .95, .8])},
  'b1-06': {world: 'cityWorld(e,6.)', people: people([-1.9, -.4, -.4, .42, .2], [-2.4, -.2, .6, .4, .5], [2.1, 1.7, 1.2, .42, .8], [.2, -1.9, .4, .42, .4])},
  'b1-07': {world: 'studyWorld(e,7.)', people: people([-3., -.6, -1.1, .85, .5], [3.1, .4, 1.1, .85, .1])},
  'b1-08': {world: 'strongWorld(e,8.)', people: people([-2.9, -.2, -.9, .8, .2], [2.9, -.1, .9, .8, .8], [.1, -1.3, 2.9, .78, .4])},
  'b1-09': {world: 'cityWorld(e,9.)', people: people([-1.2, -2.6, .5, .5, .2], [-.8, -2.7, -.7, .48, .8], [1.4, -2.7, .4, .5, .45], [3.4, -1.1, 1, .5, .1], [-3.8, -.4, -.8, .5, .6])},
  'b1-10': {world: 'hallWorld(e,10.)', people: people([-1.9, -.6, -.8, .62, .4], [1.9, -.3, .9, .62, .8], [2.5, .5, .4, .6, .2])},
  'b2-01': {world: 'worksWorld(e,11.)', people: people([-2.1, -1.4, -.2, .72, .45], [.7, -1.6, .7, .7, .8], [3.4, .3, 1, .72, .1])},
  'b2-02': {world: 'hallWorld(e,12.)', people: people([-2.1, -.5, -.8, .72, .2], [2.0, -.6, .8, .7, .8], [2.6, .6, .2, .72, .45])},
  'b2-03': {world: 'hallWorld(e,13.)', people: people([-.95, -1.6, .2, .82, .5], [-2.9, .5, -.7, .8, .8], [3.2, -.4, 1.1, .82, .1])},
  'b2-04': {world: 'hallWorld(e,14.)', people: people([-3.6, 1., -.6, 1.6, .2], [3.7, 1.4, .8, 1.6, .8])},
  'b2-05': {world: 'worksWorld(e,15.)', people: people([-3.4, -.4, -.8, .8, .5], [.1, -1.1, -.6, .78, .8], [3.5, .1, 1, .8, .2])},
  'b2-06': {world: 'cityWorld(e,16.)', people: people([-3.4, .2, -.6, .45, .2], [.4, -3.3, .2, .45, .8], [3.6, .7, .8, .45, .45])},
  'b2-07': {world: 'worksWorld(e,17.)', people: people([-1.2, -1.7, -.3, .75, .5], [1.6, -1.2, .6, .75, .2], [2.4, .9, 1, .75, .8])},
  'b2-08': {world: 'worksWorld(e,18.)', people: people([-2.4, -1.1, -.7, .8, .5], [1.5, -1.5, .5, .78, .8], [2.2, -1.2, -.6, .8, .2])},
  'b2-09': {world: 'studyWorld(e,19.)', people: people([-2.5, -.7, -.6, .62, .4], [2.6, .9, .8, .6, .8])},
  'b2-10': {world: 'cityWorld(e,20.)', people: people([-2.7, -.6, -.6, .62, .5], [-3.1, -.3, .8, .6, .8], [2.6, -.5, .7, .62, .2])},
  'b2-11': {world: 'strongWorld(e,21.)', people: people([-2.3, -.7, -.8, .72, .4], [2.2, -.7, .7, .7, .8], [2.9, .4, .3, .72, .1])},
  'b2-12': {world: 'strongWorld(e,22.)', people: people([-2.8, .5, -.8, .7, .2], [.35, -1.2, .4, .68, .8])},
  'b2-13': {world: 'studyWorld(e,23.)', people: people([-2.9, -.2, -.8, .6, .5], [2.9, .4, .9, .58, .8], [1.2, 1.9, 2.4, .56, .2])},
  'b2-radar': {world: 'seaWorld(e,.2)', people: people([-.95, -1.05, -.6, .42, .45, .9], [.55, -.95, .7, .42, .2, .92], [-.3, -.62, .3, .36, .8, 3.5])},
  'b2-forge': {world: 'worksWorld(e,28.)', people: people([-1.55, -1.0, -1.2, 1.35, .5], [3.5, -.1, .9, 1.3, .2], [.15, .9, .8, 1.32, .8])},
  'b2-tools': {world: 'studyWorld(e,29.)', people: people([-3.55, -.6, -1, .85, .5], [3.6, -.3, 1, .85, .8], [.35, -.75, -.4, .55, .2, .44])},
  'b2-academy': {world: 'studyWorld(e,30.)', people: people([-.42, -.95, 2.6, .78, .5, .1])},
  academy: {world: 'studyWorld(e,24.)', people: people([-2.4, -.5, -.7, .62, .5], [2.5, -.4, .9, .6, .8])},
  radar: {world: 'cityWorld(e,25.)', people: people([-1.7, -1.2, -.4, .55, .45], [1.6, -1., .8, .55, .2], [2.1, -.8, -.7, .53, .8])},
  forge: {world: 'worksWorld(e,26.)', people: people([-2.2, -.4, -1, .85, .5], [3.3, .4, 1, .85, .2])},
  // The headers are worlds already, so they only gain people and surface marks.
  city: {marks: 'stone', people: people([-5.2, -11.6, -.5, 1.15, .45], [-5.7, -9.2, .8, 1.12, .8], [-5.1, -6.4, 2.8, 1.15, .2], [-5.9, -3., .4, 1.1, .6], [5.1, -11.2, .5, 1.15, .1], [5.8, -8.4, -.7, 1.12, .8], [5.2, -5.2, 2.6, 1.15, .4], [5.7, -2., -.4, 1.1, .2], [-2.6, -6.6, 1.4, 1.14, .15], [-1.9, -6.3, -1.3, 1.1, .85], [-.7, -1.2, .4, 1.1, .4], [2.9, -5.6, .7, 1.12, .5], [-3.4, -2.2, .7, 1.12, .8])},
  machine: {marks: 'metal'},
  vault: {marks: 'metal'},
  hall: {marks: true, people: people([-1.9, 2.4, -.6, 1.2, .5], [-3.1, 4.9, .7, 1.15, .8], [2.2, 3.1, .7, 1.2, .2], [3., 5., -.4, 1.15, .45], [-1.2, .2, -.9, 1.2, .15], [-3.7, 4.95, .4, 1.1, .4, 2.8], [2.5, 5.65, -.4, 1.1, .8, 2.8], [-5.4, 3., .8, 1.1, .2, 2.8], [5.6, 2.6, -.8, 1.1, .5, 2.8], [1.2, 6.1, .1, 1.1, .2, 5.55], [-1.7, 5.95, .2, 1.1, .8, 5.55])},
  sims: {world: 'hallWorld(e,27.)', people: people([-3., .7, -.9, 1.05, .2], [-.9, -2.2, 2.9, 1.05, .8], [3.2, .8, .9, 1.05, .45])},
};
