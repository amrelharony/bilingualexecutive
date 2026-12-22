// Series artwork. Each scene is a 3D relief (see scripts/art). This prints it live:
// engraved like a banknote left of the seam, sampled as data right of it.
// The pointer, the scroll or a tilted phone (series-tilt.js) carries the light, the seam
// and, through the depth of the relief, the reader's place in front of the scene. The
// motion settles after a few seconds, and reduced motion gets a single still print.
(() => {
  const vertex = '#version 300 es\nvoid main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0,1);}';
  // Pass 1 lights the relief. Red: light, green: depth, blue: gold, alpha: outline.
  const lighting = `#version 300 es
precision highp float; uniform sampler2D relief; uniform vec2 view,cell; uniform vec4 frame; uniform vec3 lamp; uniform vec2 drift; uniform float fill,clock,lamps,dolly,pool; uniform int layers; uniform vec4 quiet[8],room; out vec4 o;
// Past its left and right edges the scene carries on as its own reflection.
float P(float k,vec2 u){u.x=abs(mod(u.x+1.,2.)-1.);u=clamp(u,cell*1.5,1.-cell*1.5);return texture(relief,vec2((u.x+mod(k,2.))*.5,(u.y+floor(k*.5+.01))/3.)).r;}
float D(vec2 u){return P(2.,u)*P(5.,u);}
float hash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*61.7);}
float soft(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
void main(){
  vec2 p=vec2(gl_FragCoord.x,view.y-gl_FragCoord.y); vec2 at=(p-frame.xy)/frame.zw,u=at+.5;
  // Near things shift further and grow faster than far ones. The sight line is followed from the
  // front of the scene to the back, so that whatever stands in front really hides what is behind it.
  // The relief knows nothing of what an edge used to hide. That sliver becomes the side of the thing,
  // in its own shadow, or open sky if there was sky beside it.
  float hidden=0.,open=0.; if(abs(drift.x)+abs(drift.y)+dolly>.0004){
    float gap=1./float(layers),z=1.; int i=0;
    for(;i<layers;i++){ u=at/(1.+dolly*(.25+z))+.5+drift*(z-.55); if(D(u)>=z) break; z-=gap; }
    if(i>0) for(int k=0;k<4;k++){ gap*=.5; u=at/(1.+dolly*(.25+z))+.5+drift*(z-.55); z+=D(u)>=z?gap:-gap; }
    z=max(z,0.); u=at/(1.+dolly*(.25+z))+.5+drift*(z-.55);
    vec2 way=drift+at*dolly*.8,off=normalize(way+1e-6)*cell*2.; hidden=smoothstep(.9,2.4,abs(D(u+off)-D(u-off))*length(way/cell)/4.);
    open=hidden*(1.-smoothstep(.1,.5,min(P(5.,u+off),P(5.,u-off))));
  }
  // Below its front edge the scene stands in a shallow pool.
  float wet=pool*max(0.,u.y-.985); if(wet>0.){ u.y=.985-wet; u.x+=sin(wet*70.+u.x*9.-clock*1.6)*.0022*(1.+wet*14.); }
  vec2 off=abs(u-.5); float inside=wet>0.?1.:smoothstep(.505,.47,mix(off.y,.5-u.y,pool)),past=max(0.,off.x-.5);
  float cover=P(5.,u)*inside*(1.-open); vec3 n=vec3(P(0.,u),P(1.,u),0)*2.-1.; if(past>0.) n.x=-n.x; if(wet>0.) n.y=-n.y; n.z=sqrt(max(.02,1.-dot(n.xy,n.xy)));
  float occ=P(3.,u); vec3 l=normalize(lamp);
  float lit=occ*(.16+.88*max(dot(n,l),0.))+.2*occ*pow(1.-n.z,2.5);
  lit+=.55*occ*pow(max(dot(n,normalize(l+vec3(0,0,1))),0.),28.);
  // Walk from the surface towards the lamp. Anything nearer the reader on the way throws a shadow.
  float here=D(u),shade=0.; vec2 toward=vec2(l.x,-l.y)*vec2(frame.w/frame.z,1.)*.0085; float jig=hash(p)*.8+.3;
  if(cover>.5) for(int i=0;i<12;i++){ float k=float(i)+jig; float over=D(u+toward*k)-here-.006-.0045*k; shade=max(shade,smoothstep(0.,.022,over)*smoothstep(.34,.1,over)*(1.-k/14.)); }
  lit*=(1.-.5*shade)*mix(1.,.55,smoothstep(0.,.5,past))*(1.-.68*hidden);
  // Lamps and gold spill light on whatever is near them.
  float glow=0.; for(int i=0;i<14;i++){ float a=float(i)*2.39996,k=sqrt(float(i)+.6)/3.8; glow+=P(4.,u+vec2(cos(a),sin(a))*k*vec2(frame.w/frame.z,1.)*.075)*(1.1-k); } glow=min(1.,glow/5.); lit+=glow*.42*occ;
  lit+=fill*occ*max(dot(n,normalize(vec3(-l.x*1.6,l.y,l.z*.5))),0.);
  // The room being pointed at has its lamps up, and the rest of the building waits.
  vec2 rd=abs(p-room.xy)-room.zw; float within=lamps*(1.-smoothstep(-.004,.008,max(rd.x,rd.y)/frame.w)); lit=mix(lit*(1.-.42*lamps),lit*1.3+.12*occ,within);
  vec2 e=max(cell,.75/frame.zw)*1.05; float z=D(u),zz=abs(D(u+vec2(e.x,0))+D(u-vec2(e.x,0))-2.*z)+abs(D(u+vec2(0,e.y))+D(u-vec2(0,e.y))-2.*z);
  float nn=abs(P(0.,u+vec2(e.x,0))-P(0.,u-vec2(e.x,0)))+abs(P(1.,u+vec2(0,e.y))-P(1.,u-vec2(0,e.y)));
  float line=clamp(smoothstep(.014,.06,zz)+.55*smoothstep(.2,.7,nn),0.,1.)*inside*(1.-.8*hidden);
  // An engraved sky, drifting, for scenes that stand outdoors.
  vec2 v=(p-frame.xy)/frame.w; vec2 c=v*vec2(2.6,6.5)+vec2(clock*.03,0.); float cloud=soft(c)*.5+soft(c*2.1+7.)*.3+soft(c*4.3+3.)*.2; float sky=.07+.42*smoothstep(.46,.78,cloud)*smoothstep(.62,.1,abs(v.y+.18));
  // Shafts of light from the upper left, seen only in the distance.
  vec2 w=v-vec2(-.95+.25*(l.x+.62),-.85); float ang=atan(w.y,w.x); float shaft=smoothstep(.42,.72,soft(vec2(ang*11.,clock*.05+2.)))*smoothstep(1.9,.3,length(w)); lit+=shaft*.15*smoothstep(.5,.1,here)*cover; sky+=shaft*.12;
  lit*=1.-.3*pool*smoothstep(.7,.985,u.y); if(wet>0.){ float still=.95*exp(-wet*3.)*(.8+.2*sin(wet*70.+u.x*9.-clock*1.6)); lit*=still; line*=still; glow*=still; }
  float calm=0.; for(int i=0;i<8;i++){ vec4 q=quiet[i]; if(q.z<=0.)continue; vec2 d=abs(p-q.xy)-q.zw; float g=length(max(d,0.))+min(max(d.x,d.y),0.); calm=max(calm,1.-smoothstep(.0,.12,g/view.y)); } if(wet>0.) calm*=.72;
  o=vec4(mix(sky,lit,cover)*(1.-.845*calm),(z+D(u+e)+D(u-e))/3.*inside,max(P(4.,u)*cover*(1.-smoothstep(0.,.03,past)),max(glow*.34,within*.17))*(1.-.66*calm),line*(1.-.84*calm));
}`;
  // Pass 2 lays down the ink.
  const inking = `#version 300 es
precision highp float; uniform sampler2D lit; uniform vec2 view; uniform float seam,pitch,clock,night,fold,foil,flash; uniform vec4 quiet[8]; out vec4 o;
float hash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*61.7);}
vec4 T(vec2 p){return texture(lit,vec2(p.x,view.y-p.y)/view);}
float ink(float ph,float duty){float f=abs(fract(ph)-.5)*2.,w=max(fwidth(ph),1e-4);w=min(w,1.);float c=smoothstep(1.-duty-w,1.-duty+w,f);return mix(c,duty,smoothstep(.4,.95,w));}
void main(){
  vec2 p=vec2(gl_FragCoord.x,view.y-gl_FragCoord.y); float edge=seam+(p.y-view.y*.5)*.09;
  vec4 s=T(p); float L=clamp(s.r,0.,1.2);
  vec3 bank=mix(vec3(.078,.141,.298),vec3(.062,.11,.23),night),data=mix(vec3(.031,.40,.385),vec3(.026,.31,.30),night);
  vec3 cream=vec3(.965,.925,.82),mint=vec3(.80,1.,.94),gold=vec3(1.,.775,.04);
  // Gold is printed in ink that turns green and flashes while the light moves over it, as on a banknote.
  float turn=fract(s.g*1.3+(p.x*.5+p.y)/view.y*.8-foil),live=step(0.,foil);
  gold=mix(gold,vec3(.52,1.,.66),flash*.8*smoothstep(.34,.46,turn)*smoothstep(.74,.56,turn)); gold=mix(gold,vec3(1.,.96,.78),flash*.85*smoothstep(.02,.14,turn)*smoothstep(.32,.18,turn));
  // Engraving: cuts follow tilted planes through the form, so they wrap around it.
  float bend=s.g*fold; vec2 q=p/pitch;
  float a=ink(q.y+q.x*.05+bend,clamp(pow(L,.85)*.86,.05,.93));
  a*=mix(smoothstep(.25,.45,abs(fract(q.x*.55+floor(q.y+q.x*.05+bend)*.37)-.5)*2.+L*3.),1.,step(.2,L));
  // Hairlines run between the main cuts through the middle tones.
  float fine=ink(q.y+q.x*.05+bend+.5,clamp((L-.16)*.55,0.,.26))*step(.16,L)*(1.-smoothstep(.62,.8,L)); a=max(a,fine*.8);
  float b=ink(q.x*.72-q.y*.42-bend*.8,clamp((L-.5)*1.05,0.,.8))*step(.5,L);
  float c=ink(-q.x*.62-q.y*.62+bend*.35,clamp((L-.78)*1.3,0.,.7))*step(.78,L);
  float cut=max(a,max(b,c)); cut=max(cut,s.a*.8);
  float warm=smoothstep(.02,.34,s.b)*(1.-smoothstep(.36,.6,s.b)); vec3 left=mix(bank,gold*.34,smoothstep(.36,.7,s.b))*(.4+.5*L)+vec3(.02,.03,.07)*s.g+gold*.13*warm; left+=vec3(.36,.40,.49)*pow(clamp(L,0.,1.),1.35)*(1.-smoothstep(.36,.7,s.b)); vec3 tint=mix(cream,gold,smoothstep(.36,.65,s.b)); tint=mix(tint,vec3(1.,.86,.5),warm*.6); left=mix(left,tint,cut*(.34+.66*min(L*1.3+s.a*.35,1.)));
  // Data: cells split again wherever the scene has more to say.
  float g=pitch*2.6; vec2 id,m; vec4 k; float level=0.;
  for(int i=0;i<3;i++){ id=floor(p/g); m=(id+.5)*g; k=T(m); if(i==2)break; vec2 h=vec2(g*.3,0);
    vec4 k1=T(m+h.xx),k2=T(m-h.xx),k3=T(m+vec2(h.x,-h.x)),k4=T(m-vec2(h.x,-h.x)); vec4 lo=min(min(k1,k2),min(k3,k4)),hi=max(max(k1,k2),max(k3,k4));
    if(hi.r-lo.r+(hi.g-lo.g)*2.2+(hi.a-lo.a)*.5+(hi.b-lo.b)<(i==0?.08:.15))break; g*=.5; level+=1.; }
  float v=clamp(k.r+k.a*.35,0.,1.2),r=hash(id+level*17.); 
  float sweep=smoothstep(.0,.12,fract(k.g*1.6-clock*.21))*smoothstep(.3,.12,fract(k.g*1.6-clock*.21)); v+=sweep*.22*step(.06,k.g)*smoothstep(.08,.35,k.r);
  vec2 f=(p-m)/g; float sz=.1+.39*sqrt(clamp(v,0.,1.)); float d=max(abs(f.x),abs(f.y))-sz,px=1./g; 
  float dot_=smoothstep(px*.6,-px*.6,d); if(r>.62&&v>.22&&v<.7&&g>pitch*1.2) dot_*=smoothstep(-px*.6,px*.6,max(abs(f.x),abs(f.y))-sz+.13); 
  if(r<.1&&v>.16&&level<1.) dot_=smoothstep(px*.6,-px*.6,min(max(abs(f.x)-.05,abs(f.y)-sz),max(abs(f.y)-.05,abs(f.x)-sz)));
  float hot=smoothstep(.02,.34,k.b)*(1.-smoothstep(.36,.6,k.b)); vec3 right=mix(data,gold*.42,smoothstep(.36,.7,s.b))*(.3+.6*min(s.r,1.))+vec3(.0,.045,.04)*s.g+gold*.1*warm; right+=vec3(.16,.50,.45)*pow(min(s.r,1.),1.25)*(1.-smoothstep(.36,.7,s.b));
  // Contours of equal depth, as a survey would draw them.
  float ph=s.g*26.,iso=smoothstep(1.3,.4,abs(fract(ph)-.5)/max(fwidth(ph),1e-4))*step(.03,s.g)*(1.-smoothstep(.25,.6,fwidth(ph))); vec3 tone=mix(mix(data*1.75,vec3(.36,.86,.77),smoothstep(.08,.42,v)),mint,smoothstep(.38,.8,v)); tone=mix(tone,vec3(1.,.9,.55),hot*.5); tone=mix(tone,gold,smoothstep(.4,.6,k.b)); right=mix(right,tone,dot_*(.25+.75*smoothstep(.02,.5,v))); right=mix(right,vec3(.45,.95,.85),iso*(.1+.22*min(s.r,1.))); right=mix(right,mix(mint,gold,smoothstep(.4,.6,s.b)),s.a*.42*smoothstep(.05,.4,s.r+.1));
  // The seam sheds a few cells into the engraving.
  float gx=pitch*1.3; vec2 ci=floor(p/gx),cm=(ci+.5)*gx; float past=(seam+(cm.y-view.y*.5)*.09-cm.x)/pitch; float loose=step(0.,past)*step(hash(ci+3.),.55*exp(-past*.16)); vec2 cf=abs(p-cm)/gx; float lc=T(cm).r;
  vec3 col=p.x<edge?left:right; if(p.x<edge) col=mix(col,mix(data*1.4,mint,clamp(lc,0.,1.)),loose*step(max(cf.x,cf.y),.2+.24*lc)*.9);
  // A security thread runs down the seam and surfaces in dashes. It goes faint behind words.
  float dash=live*smoothstep(.27,.23,abs(fract(p.y/(pitch*11.)+foil*.7)-.5)),wide=max(pitch*mix(.2,.42,dash),1.),hush=0.;
  if(live>0.&&abs(p.x-edge)<wide*2.) for(int i=0;i<8;i++){ vec2 d=abs(p-quiet[i].xy)-quiet[i].zw; hush=max(hush,step(1.,quiet[i].z)*smoothstep(pitch*6.,0.,max(d.x,d.y))); }
  col=mix(col,mix(vec3(1.,.86,.42),gold,dash),smoothstep(1.4,.2,abs(p.x-edge)/wide)*mix(.75,.95,dash)*(1.-.84*hush));
  o=vec4(col,1);
}`;
  const here = document.currentScript?.src || '';
  const base = here ? new URL('../assets/plates/', here).href : '';
  const edition = 4;
  // Scenes that a page makes for itself, by name. Each one returns its relief.
  const made = window.seriesScenes ??= new Map();
  const hero = /^(city|machine|vault|hall)$/;
  const lightAt = x => [x, .62, .62];
  const pause = ms => new Promise(done => setTimeout(done, ms));

  function press(canvas, keep) {
    const g = canvas.getContext('webgl2', {alpha:false, antialias:false, preserveDrawingBuffer:!!keep, powerPreference:'low-power'});
    if (!g) return null;
    const program = source => {
      const p = g.createProgram();
      for (const [type, text] of [[g.VERTEX_SHADER, vertex], [g.FRAGMENT_SHADER, source]]) {
        const s = g.createShader(type); g.shaderSource(s, text); g.compileShader(s); g.attachShader(p, s);
      }
      g.linkProgram(p);
      const at = {}; return {p, u:n => at[n] ??= g.getUniformLocation(p, n)};
    };
    const background = g.getExtension('KHR_parallel_shader_compile');
    const light = program(lighting), ink = program(inking), smooth = !!g.getExtension('EXT_color_buffer_float');
    const relief = g.createTexture(), lit = g.createTexture(), pass = g.createFramebuffer();
    let w = 0, h = 0, lw = 0, lh = 0, rw = 1, rh = 1;
    const filter = () => { for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); };
    return {
      gl: g,
      // Asking for the result too early would hold up the page while the shaders compile.
      async compiled() {
        while (background && !g.isContextLost() && ![light, ink].every(({p}) => g.getProgramParameter(p, background.COMPLETION_STATUS_KHR))) await pause(25);
        this.check();
      },
      check() {
        for (const {p} of [light, ink]) if (!g.getProgramParameter(p, g.LINK_STATUS) && !g.isContextLost())
          throw Error(g.getAttachedShaders(p).map(s => g.getShaderInfoLog(s)).join(' ') || g.getProgramInfoLog(p));
      },
      // How long the graphics card takes to finish what it has been given.
      async settle() {
        const mark = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0), from = performance.now(); g.flush();
        while (mark && !g.isContextLost() && g.getSyncParameter(mark, g.SYNC_STATUS) !== g.SIGNALED) await pause(12);
        g.deleteSync(mark); return performance.now() - from;
      },
      load(image) {
        rw = (image.naturalWidth || image.width) / 2; rh = (image.naturalHeight || image.height) / 3; this.at = image.at ?? .5;
        g.bindTexture(g.TEXTURE_2D, relief); g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
        g.texImage2D(g.TEXTURE_2D, 0, g.R8, g.RED, g.UNSIGNED_BYTE, image); filter();
      },
      aspect: () => rw / rh,
      draw({frame, lamp, fill = 0, drift, quiet, seam, pitch, clock, night, fold, room = [0, 0, 0, 0], lamps = 0, dolly = 0, pool = 0, foil = -1, flash = 0, detail = 1, layers = 20}) {
        // A phone that struggles lights the scene at a lower resolution while it moves. The ink stays sharp.
        const scaled = list => list.map(v => v * detail);
        w = canvas.width; h = canvas.height;
        if (lw !== Math.round(w * detail) || lh !== Math.round(h * detail)) {
          lw = Math.round(w * detail); lh = Math.round(h * detail);
          g.bindTexture(g.TEXTURE_2D, lit);
          g.texImage2D(g.TEXTURE_2D, 0, smooth ? g.RGBA16F : g.RGBA8, lw, lh, 0, g.RGBA, smooth ? g.HALF_FLOAT : g.UNSIGNED_BYTE, null); filter();
          g.bindFramebuffer(g.FRAMEBUFFER, pass); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, lit, 0);
        }
        g.viewport(0, 0, lw, lh);
        g.bindFramebuffer(g.FRAMEBUFFER, pass); g.useProgram(light.p); g.bindTexture(g.TEXTURE_2D, relief);
        g.uniform2f(light.u('view'), lw, lh); g.uniform2f(light.u('cell'), 1 / rw, 1 / rh); g.uniform4f(light.u('frame'), ...scaled(frame));
        g.uniform3f(light.u('lamp'), ...lamp); g.uniform1f(light.u('fill'), fill); g.uniform1f(light.u('clock'), clock); g.uniform2f(light.u('drift'), ...drift); g.uniform4f(light.u('room'), ...scaled(room)); g.uniform1f(light.u('dolly'), dolly); g.uniform1f(light.u('pool'), pool); g.uniform1f(light.u('lamps'), lamps); g.uniform1i(light.u('layers'), layers);
        const boxes = by => { const q = new Float32Array(32); quiet.slice(0, 8).forEach((r, i) => q.set(r.map(v => v * by), i * 4)); return q; };
        g.uniform4fv(light.u('quiet'), boxes(detail));
        g.drawArrays(g.TRIANGLES, 0, 3);
        g.viewport(0, 0, w, h); g.bindFramebuffer(g.FRAMEBUFFER, null); g.useProgram(ink.p); g.bindTexture(g.TEXTURE_2D, lit);
        g.uniform2f(ink.u('view'), w, h);
        g.uniform4fv(ink.u('quiet'), boxes(1));
        for (const [n, v] of Object.entries({seam, pitch, clock, night, fold, foil, flash})) g.uniform1f(ink.u(n), v);
        g.drawArrays(g.TRIANGLES, 0, 3);
      }
    };
  }
  // A still print of a relief, used when the plates are made.
  function print(image, {width, height, fill = .32, zoom = 1.09, lines = 118}) {
    const c = document.createElement('canvas'); c.width = width; c.height = height;
    const p = press(c, true); p.check(); p.load(image);
    p.draw({frame:[width / 2, height / 2, height * p.aspect() * zoom, height * zoom], lamp:lightAt(-.62), fill, drift:[0, 0], quiet:[], seam:width / 2, pitch:height / lines, clock:1.2, night:0, fold:30});
    const url = c.toDataURL('image/webp', .74); p.gl.getExtension('WEBGL_lose_context')?.loseContext();
    return url;
  }

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  // Phones get each scene at three fifths of its size, which their screens cannot tell apart.
  const small = matchMedia('(max-width: 600px)');
  function mount(canvas) {
    const host = canvas.parentElement, mode = canvas.dataset.seriesArt;
    if (!host) return;
    let machine, w = 0, h = 0, ratio = 1, ready = false, seen = false, frame = 0, last = 0, wake = 0, slow = 0, count = 0, measured = false;
    let x = 0, y = 0, tx = 0, ty = 0, clock = 1.2, room = null, lamps = 0, dolly = 0, detail = 1, visiting = false;
    // How far the phone leans, from -.5 to .5. The picture is a window: its distance goes one way and its foreground the other.
    let leanX = 0, leanY = 0, sharp = 2, layers = 20, touched = false;
    // Where the bank's camera is, in hundredths of the picture's height, and how far it has come in.
    const eye = {x:0, y:50, z:1}, pace = {x:0, y:0, z:0};

    function layout() {
      const box = host.getBoundingClientRect();
      if (!box.width || !box.height) return false;
      w = box.width; h = box.height; ratio = Math.min(devicePixelRatio || 1, sharp, Math.sqrt(3.4e6 / (w * h)));
      const cw = Math.round(w * ratio), ch = Math.round(h * ratio);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      return true;
    }
    function place() {
      const from = host.getBoundingClientRect(), at = n => { const r = n?.getBoundingClientRect(); return r?.width ? {x:r.left - from.left, y:r.top - from.top, w:r.width, h:r.height} : null; };
      const k = machine.aspect();
      if (mode === 'aside') {
        // Centre the machine on the cover or portrait, wherever the layout puts it.
        const mark = at(host.querySelector('.relief-at')), a = mark || at(host.querySelector('.jacket, .art, .book-3d')) || {x:w * .7, y:h * .3, w:w * .1, h:h * .4};
        const size = Math.max(a.h * 2.15, Math.min(h, mark ? w * .72 : h) * 1.08), cx = a.x + a.w / 2;
        const cy = a.y + a.h / 2;
        return {cx:cx - (machine.at - .5) * size * k, cy, fw:size * k, fh:size, seam:cx, pool:cy + size / 2 < h - 4 ? 1 : 0};
      }
      // The links over the rooms are placed by the same measure, so nothing here may be cropped.
      if (mode === 'cutaway') {
        const unit = h * eye.z / 100, cx = w / 2 - eye.x * unit;
        return {cx, cy:h / 2 - (eye.y - 50) * unit, fw:h * k * eye.z, fh:h * eye.z, seam:cx};
      }
      const fh = Math.max(h * 1.09, mode === 'plate' ? 0 : w / k);
      let seam = w / 2;
      if (mode === 'title') {
        // The seam falls between the two words of the title, as on the cover.
        const word = at(host.querySelector('h1 em')), all = at(host.querySelector('h1'));
        if (word && all && word.y - all.y < word.h * .5) seam = word.x - 9;
      }
      // The street matters more than the sky, so a wide header trims the top first.
      return {cx:w / 2, cy:h / 2 - (mode === 'title' ? Math.max(0, fh / 1.09 - h) * .4 : 0), fw:fh * k, fh, seam};
    }
    // The bank as a whole, a little closer while it is still coming up the page, or one room of it.
    function goal() {
      const n = name => parseFloat(room.style.getPropertyValue(name));
      if (visiting && room) {
        const wide = n('--w'), high = n('--h'), z = Math.min(4, Math.max(1.5, Math.min(w * .84 / (wide * h / 100), 58 / high))), half = 50 / z;
        const to = {x:n('--x') + wide / 2, y:Math.min(100 - half, Math.max(half, n('--y') + high / 2)), z};
        // Pull back a little on the way from one room to the next.
        to.z *= 1 - .34 * Math.min(1, Math.hypot(to.x - eye.x, to.y - eye.y) / 34);
        return to;
      }
      const below = still.matches || fixed ? 0 : host.getBoundingClientRect().top / innerHeight;
      return {x:0, y:50 + 4 * Math.max(0, Math.min(1, below - .1)), z:1 + .34 * Math.max(0, Math.min(1, below - .1))};
    }
    function travel(seconds) {
      const to = goal(); let far = 0;
      if (!seconds) { eye.x = to.x; eye.y = to.y; eye.z = goal().z; pace.x = pace.y = pace.z = 0; }
      else for (const [k, size] of [['x', 30], ['y', 30], ['z', 1]]) {
        for (let left = seconds; left > 0; left -= .016) { const t = Math.min(.016, left); pace[k] += ((to[k] - eye[k]) * 46 - pace[k] * 13.2) * t; eye[k] += pace[k] * t; }
        far += Math.abs(to[k] - eye[k]) / size + Math.abs(pace[k]) / size / 6;
      }
      // The links over the rooms travel with the picture.
      for (const [k, v] of [['--cx', eye.x], ['--cy', eye.y], ['--z', eye.z]]) host.style.setProperty(k, v.toFixed(3));
      return far;
    }
    // Scrolling away from a scene moves the reader into it.
    const enter = () => still.matches || fixed || mode === 'cutaway' ? 0 : Math.max(0, Math.min(1, -host.getBoundingClientRect().top / h)) * .34;
    function draw() {
      if (!ready || machine.gl.isContextLost()) return;
      const {cx, cy, fw, fh, seam, pool} = place(), from = host.getBoundingClientRect();
      const spot = room?.getBoundingClientRect(), fineness = mode === 'cutaway' ? .82 : 1;
      const quiet = [...(host.matches('.tool-face-scene') ? host.parentElement : host).querySelectorAll('.series-intro, [data-quiet]')].flatMap(n => {
        const r = n.getBoundingClientRect(); if (r.width || !n.offsetParent && getComputedStyle(n).display !== 'contents') return [r];
        // On phones the author pages dissolve this box, so measure its lines instead.
        return [...n.children].map(child => { const lines = document.createRange(); lines.selectNodeContents(child); return lines.getBoundingClientRect(); });
      }).filter(r => r.width)
        .map(r => [(r.left - from.left + r.width / 2) * ratio, (r.top - from.top + r.height / 2) * ratio, (r.width / 2 + 2) * ratio, (r.height / 2 + 2) * ratio]);
      machine.draw({
        frame:[cx, cy, fw, fh].map(v => v * ratio), fill:hero.test(loaded) ? .5 : .32, lamp:[-.62 + x * 1.35 + y * .2 - leanX, .62 + leanY * .5, .62], drift:[(x * .062 - leanX * .13) / eye.z, (y * .04 - leanY * .08) / eye.z], quiet, layers,
        seam:(seam + (x - leanX * .9) * w * (mode === 'aside' ? .16 : .3)) * ratio, pitch:(ratio > 1.4 ? (w < 600 ? 2.5 : 2.9) : 3.4) * ratio * fineness, clock, lamps, dolly, pool, detail, foil:3 + (x + leanX) * 1.5 + (y + leanY) * .8 + dolly, flash:Math.min(1, (Math.abs(x) + Math.abs(y) + Math.abs(leanX) + Math.abs(leanY)) * 4 + dolly * 3),
        room:spot ? [spot.left - from.left + spot.width / 2, spot.top - from.top + spot.height / 2, spot.width / 2, spot.height / 2].map(v => v * ratio) : undefined,
        night:document.documentElement.dataset.theme === 'dark' ? 1 : 0, fold:fh / (w < 600 ? 12 : 14)
      });
      canvas.classList.add('is-drawn');
    }
    function tick(now) {
      frame = 0;
      if (!seen || document.hidden) return;
      const gap = now - last, step = Math.min(90, gap || 16) / 1000;
      if (now - last >= every) {
        last = now;
        clock += step * Math.min(1, Math.max(0, wake - now) / 900);
        x += (tx - x) * Math.min(1, step * 4.5); y += (ty - y) * Math.min(1, step * 4.5);
        lamps += (lit - lamps) * Math.min(1, step * 7);
        const near = enter(); dolly += (near - dolly) * Math.min(1, step * 9);
        going = Math.abs(near - dolly) * 4 + (mode === 'cutaway' ? travel(step) : 0);
        const moving = now < wake || adrift(); detail = moving ? eased : 1;
        draw();
        // Without a capable GPU the frames crawl. Go straight to the finished print.
        if (++count > 4 && count < 15 && (slow += gap) / (count - 4) > 110 && count > 7) { if (fine.matches || !spare()) return rest(); count = slow = 0; }
      }
      if (now < wake || adrift() || detail < 1) frame = requestAnimationFrame(tick);
    }
    let fixed = false, loaded = '', lit = 0, going = 0, eased = 1, every = 24;
    const adrift = () => Math.abs(tx - x) + Math.abs(ty - y) + Math.abs(lit - lamps) + going > .004;
    // A finished picture that no longer moves, for graphics cards that cannot keep up.
    function rest() { fixed = true; x = y = tx = ty = leanX = leanY = wake = dolly = going = 0; detail = 1; if (mode === 'cutaway') travel(); draw(); canvas.classList.add('is-resting'); }
    // An older phone gets a coarser picture before it gets a still one.
    function spare() { if (sharp < 2) return false; sharp = 1.5; eased = .5; layers = 9; return layout(); }
    function play(ms) {
      if (still.matches || fixed) return;
      wake = Math.max(wake, performance.now() + ms);
      if (!frame && ready && seen) { last = performance.now(); frame = requestAnimationFrame(tick); }
    }
    // The finished engraving fades in over its soft proof and stays still until the reader moves.
    async function show() {
      if (!ready || !seen || !layout()) return;
      if (!measured) { dolly = enter(); if (mode === 'cutaway') travel(); }
      draw();
      if (measured || still.matches) return;
      measured = true;
      // Time a second, identical frame. Without a capable graphics card the picture stays as it is.
      await machine.settle(); draw();
      const took = await machine.settle();
      if (took < 20) { sharp = 3; every = 15; if (layout()) draw(); }
      else if (took > 150) { if (fine.matches || !spare()) return rest(); draw(); await machine.settle(); draw(); if (await machine.settle() > 110) rest(); }
      else if (took > 34) { eased = .6; layers = 14; }
    }
    // Without WebGL the finished print stands in for the live scene. A tool's coin needs
    // WebGL, so its page shows the print of the chapter behind it.
    function printed(name) {
      const flat = /^(plate|cutaway)$/.test(mode), plate = new Image(), url = base + (made.has(name) ? canvas.dataset.ground : name) + '.webp'; loaded = name;
      // Where words lie across the whole picture, the soft proof stays so that they can be read.
      if (!flat && !host.querySelector('.relief-at')?.getClientRects().length || flat && host.querySelector('img')) return;
      plate.alt = ''; plate.src = url; if (flat) return host.prepend(plate);
      plate.decode().then(() => { if (loaded === name) { host.style.setProperty('--proof', `url(${url})`); host.classList.add('is-printed'); } }, () => {});
    }
    async function load() {
      const name = canvas.dataset.relief;
      if (!name || name === loaded) return;
      if (machine === null) return printed(name);
      const changed = loaded && canvas.classList.contains('is-drawn');
      loaded = name; ready = false; canvas.classList.remove('is-drawn');
      try {
        machine ??= press(canvas);
        if (!machine) throw Error('WebGL2 is not available');
        // Decoding a scene takes about a tenth of a second, so it happens off the page's own thread.
        // Pages ask for their first scene in the head, before this script arrives.
        const early = window.seriesScene?.name === name && window.seriesScene.file; delete window.seriesScene;
        const file = base + name + '-relief' + (small.matches && mode !== 'cutaway' ? '-small' : '') + '.webp?v=' + edition;
        // Phones lose the network for a moment now and then.
        const again = left => pause(1500).then(() => fetch(file)).catch(error => { if (left) return again(left - 1); throw error; });
        const scene = made.get(name)?.() ?? (early || fetch(file)).catch(() => again(2)).then(r => { if (!r.ok) throw Error(name + ' did not load'); return r.blob(); })
          .then(file => createImageBitmap(file, {colorSpaceConversion:'none', premultiplyAlpha:'none'}));
        const [image] = await Promise.all([scene, machine.compiled().catch(error => { machine = null; throw error; }), changed && pause(450)]);
        if (loaded !== name) return image.close?.();
        machine.load(image); image.close?.(); ready = true;
      } catch (error) {
        if (loaded !== name) return;
        console.warn('Series artwork:', error.message); machine ??= null; if (machine) loaded = '';
        return printed(name);
      }
      show();
    }
    canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); ready = false; canvas.classList.remove('is-drawn'); });
    canvas.addEventListener('webglcontextrestored', () => { machine = undefined; loaded = ''; load(); });
    // The tool directories and chapters share one canvas and change its scene.
    new MutationObserver(() => { if (seen) load(); }).observe(canvas, {attributeFilter:['data-relief']});
    // The tilt button sits on a picture that is on the screen.
    const offer = () => window.SeriesTilt?.place(host, seen && !host.matches('.chapter-closer') && host.clientHeight > 180);
    addEventListener('series:tilt', offer, {once:true});
    new IntersectionObserver(entries => { seen = entries.at(-1).isIntersecting; offer(); if (seen) { load(); show(); } }, {rootMargin:'120px'}).observe(host);
    if (mode === 'cutaway') {
      const tour = host.closest('section') || host, rooms = [...host.querySelectorAll('.bank-rooms a')], list = tour.querySelector('ol'), cards = list ? [...list.querySelectorAll('a')] : [];
      const update = ms => { if (still.matches || fixed) { lamps = lit; if (mode === 'cutaway') travel(); redraw(); } else play(ms); };
      // Any link to a chapter lights that chapter's room, here or in the list below.
      const light = event => {
        if (visiting) return;
        const link = event.target.closest?.('a[href]'), next = link && rooms.find(a => a.href === link.href);
        lit = next ? 1 : 0; if (next) room = next; update(600);
      };
      const dim = () => { if (!visiting) { lit = 0; update(600); } };
      for (const kind of ['pointerover', 'focusin']) tour.addEventListener(kind, event => { if (event.pointerType !== 'touch') light(event); });
      for (const kind of ['pointerleave', 'focusout']) tour.addEventListener(kind, dim);
      // On a touch screen the reader walks through the bank: a tap or a swipe goes to a room, and a second tap opens its chapter.
      let ours = 0;
      function visit(next, scroll = true) {
        visiting = !!next; lit = next ? 1 : 0; if (next) room = next;
        for (const a of rooms) a.classList.toggle('is-here', a === next);
        for (const card of cards) card.classList.toggle('is-here', card.href === next?.href);
        host.classList.toggle('is-inside', visiting);
        if (next && scroll && list) { const card = cards.find(c => c.href === next.href)?.parentElement; ours = performance.now() + 900; if (card) list.scrollTo({left:card.offsetLeft - list.offsetLeft, behavior:still.matches ? 'auto' : 'smooth'}); }
        update(900);
      }
      const out = document.createElement('button'); out.type = 'button'; out.className = 'bank-out'; out.tabIndex = -1; out.textContent = 'Whole building';
      out.addEventListener('click', () => visit(null)); rooms[0]?.parentElement.append(out);
      let from = null, swiped = 0;
      host.addEventListener('touchstart', e => { from = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, {passive:true});
      host.addEventListener('touchend', e => {
        if (!from) return;
        const dx = e.changedTouches[0].clientX - from[0], dy = e.changedTouches[0].clientY - from[1]; from = null;
        if (Math.abs(dx) < 36 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
        swiped = performance.now();
        const step = dx < 0 ? 1 : -1, i = visiting ? rooms.indexOf(room) + step : step > 0 ? 0 : rooms.length - 1;
        if (rooms[i]) visit(rooms[i]);
      }, {passive:true});
      host.addEventListener('click', event => {
        const link = event.target.closest('.bank-rooms a'); if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const touch = event.pointerType ? event.pointerType !== 'mouse' : !fine.matches;
        if (performance.now() - swiped < 500) return event.preventDefault();
        if (touch) { if (!visiting || room !== link) { event.preventDefault(); visit(link); } return; }
        if (still.matches || fixed || !ready) return;
        // With a mouse, one click walks in and opens the chapter.
        event.preventDefault(); visit(link, false); setTimeout(() => location.assign(link.href), 430);
      });
      addEventListener('pageshow', event => { if (event.persisted) { visit(null); eye.z = 1; } });
      list?.addEventListener('scroll', () => {
        if (fine.matches || performance.now() < ours) return;
        // The reading point crosses the screen with the scroll, so that the last chapters get their turn too.
        const along = list.scrollLeft / Math.max(1, list.scrollWidth - list.clientWidth), point = list.getBoundingClientRect().left + list.clientWidth * Math.min(1, Math.max(0, along));
        const card = cards.find(c => c.getBoundingClientRect().right >= point) || cards.at(-1), next = rooms.find(a => a.href === card?.href);
        if (next && (!visiting || next !== room)) visit(next, false);
      }, {passive:true});
    }
    const redraw = () => { if (ready && seen && layout()) draw(); };
    const sizes = new ResizeObserver(redraw);
    for (const node of [host, ...host.querySelectorAll('.series-intro, [data-quiet], .book-3d, .relief-at')]) sizes.observe(node);
    document.fonts?.ready.then(redraw);
    for (const kind of ['series:color', 'load']) addEventListener(kind, redraw);
    if (fine.matches) {
      host.addEventListener('pointermove', event => {
        const r = host.getBoundingClientRect(); tx = (event.clientX - r.left) / r.width - .5; ty = (event.clientY - r.top) / r.height - .5; play(900);
      }, {passive:true});
      host.addEventListener('pointerleave', () => { tx = ty = 0; play(900); });
    } else {
      const lean = (left, down) => {
        if (Math.abs(left / 2 - leanX) + Math.abs(down / 2 - leanY) < .002) return;
        leanX = left / 2; leanY = down / 2; if (!seen) return;
        // A picture that no longer moves by itself still slides behind its frame.
        if (fixed || machine === null) { canvas.style.setProperty('--lean-x', left.toFixed(3)); canvas.style.setProperty('--lean-y', down.toFixed(3)); } else play(400);
      };
      const carry = () => window.SeriesTilt.watch(lean); if (window.SeriesTilt) carry(); else addEventListener('series:tilt', carry, {once:true});
      // A finger drawn across the picture turns it too. Up and down still scrolls the page.
      if (mode !== 'cutaway') {
        let from = 0; const drop = () => { if (touched) { touched = false; tx = 0; play(900); } };
        host.style.touchAction = 'pan-y pinch-zoom';
        host.addEventListener('pointerdown', event => { if (event.pointerType === 'touch' && event.isPrimary) { touched = true; from = event.clientX; } }, {passive:true});
        host.addEventListener('pointermove', event => { if (touched && event.isPrimary) { tx = Math.max(-.5, Math.min(.5, (from - event.clientX) / w * 1.2)); play(500); } }, {passive:true});
        for (const kind of ['pointerup', 'pointercancel', 'pointerleave']) host.addEventListener(kind, drop, {passive:true});
      }
    }
    addEventListener('scroll', event => {
      if (!seen || !h || !event.target.contains?.(host)) return;
      // Without a pointer or a tilt, scrolling carries the light.
      if (!fine.matches && !touched && !window.SeriesTilt?.on) tx = Math.max(-.3, Math.min(.3, -host.getBoundingClientRect().top / h * .5));
      play(fine.matches ? 120 : 500);
    }, {passive:true, capture:true});
  }
  const mounted = new WeakSet();
  const add = canvas => { if (!mounted.has(canvas)) { mounted.add(canvas); mount(canvas); } };
  // Pages that build their header later hand its canvas to mount().
  window.SeriesArt = {print, mount:add, ink:inking, vertex, edition};
  dispatchEvent(new Event('series:ready'));
  // Start on each scene as soon as its part of the page is there, ahead of the other scripts.
  function start() {
    const parsing = document.readyState === 'loading';
    for (const canvas of document.querySelectorAll('canvas[data-series-art]')) if (!parsing || canvas.parentElement.nextSibling) add(canvas);
    if (parsing) setTimeout(start, 30);
  }
  start();
})();
