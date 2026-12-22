// Series artwork. Each scene is a 3D relief (see scripts/art). This prints it live:
// engraved like a banknote left of the seam, sampled as data right of it.
// The pointer carries the light and the seam. The motion settles after a few
// seconds, and reduced motion gets a single still print.
(() => {
  const vertex = '#version 300 es\nvoid main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0,1);}';
  // Pass 1 lights the relief. Red: light, green: depth, blue: gold, alpha: outline.
  const lighting = `#version 300 es
precision highp float; uniform sampler2D relief; uniform vec2 view,cell; uniform vec4 frame; uniform vec3 lamp; uniform vec2 drift; uniform float fill; uniform vec4 quiet[8]; out vec4 o;
float P(float k,vec2 u){u=clamp(u,cell*1.5,1.-cell*1.5);return texture(relief,vec2((u.x+mod(k,2.))*.5,(u.y+floor(k*.5+.01))/3.)).r;}
float D(vec2 u){return P(2.,u)*P(5.,u);}
void main(){
  vec2 p=vec2(gl_FragCoord.x,view.y-gl_FragCoord.y); vec2 u=(p-frame.xy)/frame.zw+.5;
  u+=drift*(P(2.,u)-.45);
  vec2 off=abs(u-.5); float inside=smoothstep(.5,.44,off.x)*smoothstep(.505,.47,off.y);
  float cover=P(5.,u)*inside; vec3 n=vec3(P(0.,u),P(1.,u),0)*2.-1.; n.z=sqrt(max(.02,1.-dot(n.xy,n.xy)));
  float occ=P(3.,u); vec3 l=normalize(lamp);
  float lit=occ*(.16+.88*max(dot(n,l),0.))+.2*occ*pow(1.-n.z,2.5);
  lit+=.55*occ*pow(max(dot(n,normalize(l+vec3(0,0,1))),0.),28.);
  lit+=fill*occ*max(dot(n,normalize(vec3(-l.x*1.6,l.y,l.z*.5))),0.);
  vec2 e=cell*1.1; float z=D(u),zz=abs(D(u+vec2(e.x,0))+D(u-vec2(e.x,0))-2.*z)+abs(D(u+vec2(0,e.y))+D(u-vec2(0,e.y))-2.*z);
  float nn=abs(P(0.,u+vec2(e.x,0))-P(0.,u-vec2(e.x,0)))+abs(P(1.,u+vec2(0,e.y))-P(1.,u-vec2(0,e.y)));
  float line=clamp(smoothstep(.025,.09,zz)+.55*smoothstep(.2,.7,nn),0.,1.)*inside;
  float sky=.1+.1*smoothstep(.75,.0,length((p-frame.xy)/frame.zw));
  float calm=0.; for(int i=0;i<8;i++){ vec4 q=quiet[i]; if(q.z<=0.)continue; vec2 d=abs(p-q.xy)-q.zw; float g=length(max(d,0.))+min(max(d.x,d.y),0.); calm=max(calm,1.-smoothstep(.0,.15,g/view.y)); }
  o=vec4(mix(sky,lit,cover)*(1.-.91*calm),(z+D(u+e)+D(u-e))/3.*inside,P(4.,u)*cover*(1.-.7*calm),line*(1.-.92*calm));
}`;
  // Pass 2 lays down the ink.
  const inking = `#version 300 es
precision highp float; uniform sampler2D lit; uniform vec2 view; uniform float seam,pitch,clock,night,fold; out vec4 o;
float hash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*61.7);}
vec4 T(vec2 p){return texture(lit,vec2(p.x,view.y-p.y)/view);}
float ink(float ph,float duty){float f=abs(fract(ph)-.5)*2.,w=max(fwidth(ph),1e-4);w=min(w,1.);float c=smoothstep(1.-duty-w,1.-duty+w,f);return mix(c,duty,smoothstep(.4,.95,w));}
void main(){
  vec2 p=vec2(gl_FragCoord.x,view.y-gl_FragCoord.y); float edge=seam+(p.y-view.y*.5)*.09;
  vec4 s=T(p); float L=clamp(s.r,0.,1.2);
  vec3 bank=mix(vec3(.078,.141,.298),vec3(.062,.11,.23),night),data=mix(vec3(.031,.40,.385),vec3(.026,.31,.30),night);
  vec3 cream=vec3(.965,.925,.82),mint=vec3(.80,1.,.94),gold=vec3(1.,.775,.04);
  // Engraving: cuts follow tilted planes through the form, so they wrap around it.
  float bend=s.g*fold; vec2 q=p/pitch;
  float a=ink(q.y+q.x*.05+bend,clamp(pow(L,.85)*.86,.05,.93));
  a*=mix(smoothstep(.25,.45,abs(fract(q.x*.55+floor(q.y+q.x*.05+bend)*.37)-.5)*2.+L*3.),1.,step(.2,L));
  float b=ink(q.x*.72-q.y*.42-bend*.8,clamp((L-.5)*1.05,0.,.8))*step(.5,L);
  float c=ink(-q.x*.62-q.y*.62+bend*.35,clamp((L-.78)*1.3,0.,.7))*step(.78,L);
  float cut=max(a,max(b,c)); cut=max(cut,s.a*.95);
  vec3 left=mix(bank,gold*.34,smoothstep(.3,.7,s.b))*(.52+.85*L)+vec3(.02,.03,.07)*s.g; vec3 tint=mix(cream,gold,smoothstep(.35,.65,s.b)); left=mix(left,tint,cut*(.42+.62*min(L*1.25+s.a*.4,1.)));
  // Data: cells split again wherever the scene has more to say.
  float g=pitch*2.6; vec2 id,m; vec4 k; float level=0.;
  for(int i=0;i<3;i++){ id=floor(p/g); m=(id+.5)*g; k=T(m); if(i==2)break; vec2 h=vec2(g*.3,0);
    vec4 k1=T(m+h.xx),k2=T(m-h.xx),k3=T(m+vec2(h.x,-h.x)),k4=T(m-vec2(h.x,-h.x)); vec4 lo=min(min(k1,k2),min(k3,k4)),hi=max(max(k1,k2),max(k3,k4));
    if(hi.r-lo.r+(hi.g-lo.g)*2.2+(hi.a-lo.a)*.5+(hi.b-lo.b)<(i==0?.08:.15))break; g*=.5; level+=1.; }
  float v=clamp(k.r+k.a*.35,0.,1.2),r=hash(id+level*17.); 
  float sweep=smoothstep(.0,.12,fract(k.g*1.6-clock*.21))*smoothstep(.3,.12,fract(k.g*1.6-clock*.21)); v+=sweep*.22*step(.06,k.g)*smoothstep(.08,.35,k.r);
  vec2 f=(p-m)/g; float sz=.1+.36*sqrt(clamp(v,0.,1.)); float d=max(abs(f.x),abs(f.y))-sz,px=1./g; 
  float dot_=smoothstep(px*.6,-px*.6,d); if(r>.62&&v>.22&&v<.7&&g>pitch*1.2) dot_*=smoothstep(-px*.6,px*.6,max(abs(f.x),abs(f.y))-sz+.13); 
  if(r<.1&&v>.16&&level<1.) dot_=smoothstep(px*.6,-px*.6,min(max(abs(f.x)-.05,abs(f.y)-sz),max(abs(f.y)-.05,abs(f.x)-sz)));
  vec3 right=mix(data,gold*.42,smoothstep(.3,.7,s.b))*(.5+.8*min(s.r,1.))+vec3(.0,.035,.03)*s.g; vec3 tone=mix(mix(data*1.75,vec3(.36,.86,.77),smoothstep(.1,.55,v)),mint,smoothstep(.5,.95,v)); tone=mix(tone,gold,smoothstep(.4,.6,k.b)); right=mix(right,tone,dot_*(.35+.65*smoothstep(.02,.45,v)));
  // The seam sheds a few cells into the engraving.
  float gx=pitch*1.3; vec2 ci=floor(p/gx),cm=(ci+.5)*gx; float past=(seam+(cm.y-view.y*.5)*.09-cm.x)/pitch; float loose=step(0.,past)*step(hash(ci+3.),.55*exp(-past*.16)); vec2 cf=abs(p-cm)/gx; float lc=T(cm).r;
  vec3 col=p.x<edge?left:right; if(p.x<edge) col=mix(col,mix(data*1.4,mint,clamp(lc,0.,1.)),loose*step(max(cf.x,cf.y),.2+.24*lc)*.9);
  col=mix(col,vec3(1.,.86,.42),smoothstep(1.4,.2,abs(p.x-edge)/max(pitch*.2,1.))*.75);
  o=vec4(col,1);
}`;
  const here = document.currentScript?.src || '';
  const base = here ? new URL('../assets/plates/', here).href : '';
  const lightAt = x => [x, .62, .62];

  function press(canvas, keep) {
    const g = canvas.getContext('webgl2', {alpha:false, antialias:false, preserveDrawingBuffer:!!keep, powerPreference:'low-power'});
    if (!g) return null;
    const program = source => {
      const p = g.createProgram();
      for (const [type, text] of [[g.VERTEX_SHADER, vertex], [g.FRAGMENT_SHADER, source]]) {
        const s = g.createShader(type); g.shaderSource(s, text); g.compileShader(s);
        if (!g.getShaderParameter(s, g.COMPILE_STATUS) && !g.isContextLost()) throw Error(g.getShaderInfoLog(s));
        g.attachShader(p, s);
      }
      g.linkProgram(p);
      const at = {}; return {p, u:n => at[n] ??= g.getUniformLocation(p, n)};
    };
    const light = program(lighting), ink = program(inking), smooth = !!g.getExtension('EXT_color_buffer_float');
    const relief = g.createTexture(), lit = g.createTexture(), pass = g.createFramebuffer();
    let w = 0, h = 0, rw = 1, rh = 1;
    const filter = () => { for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); };
    return {
      gl: g,
      load(image) {
        rw = (image.naturalWidth || image.width) / 2; rh = (image.naturalHeight || image.height) / 3;
        g.bindTexture(g.TEXTURE_2D, relief); g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
        g.texImage2D(g.TEXTURE_2D, 0, g.R8, g.RED, g.UNSIGNED_BYTE, image); filter();
      },
      aspect: () => rw / rh,
      draw({frame, lamp, fill = 0, drift, quiet, seam, pitch, clock, night, fold}) {
        if (canvas.width !== w || canvas.height !== h) {
          w = canvas.width; h = canvas.height;
          g.bindTexture(g.TEXTURE_2D, lit);
          g.texImage2D(g.TEXTURE_2D, 0, smooth ? g.RGBA16F : g.RGBA8, w, h, 0, g.RGBA, smooth ? g.HALF_FLOAT : g.UNSIGNED_BYTE, null); filter();
          g.bindFramebuffer(g.FRAMEBUFFER, pass); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, lit, 0);
        }
        g.viewport(0, 0, w, h);
        g.bindFramebuffer(g.FRAMEBUFFER, pass); g.useProgram(light.p); g.bindTexture(g.TEXTURE_2D, relief);
        g.uniform2f(light.u('view'), w, h); g.uniform2f(light.u('cell'), 1 / rw, 1 / rh); g.uniform4f(light.u('frame'), ...frame);
        g.uniform3f(light.u('lamp'), ...lamp); g.uniform1f(light.u('fill'), fill); g.uniform2f(light.u('drift'), ...drift);
        const q = new Float32Array(32); quiet.slice(0, 8).forEach((r, i) => q.set(r, i * 4)); g.uniform4fv(light.u('quiet'), q);
        g.drawArrays(g.TRIANGLES, 0, 3);
        g.bindFramebuffer(g.FRAMEBUFFER, null); g.useProgram(ink.p); g.bindTexture(g.TEXTURE_2D, lit);
        g.uniform2f(ink.u('view'), w, h);
        for (const [n, v] of Object.entries({seam, pitch, clock, night, fold})) g.uniform1f(ink.u(n), v);
        g.drawArrays(g.TRIANGLES, 0, 3);
      }
    };
  }
  // A still print of a relief, used when the plates are made.
  function print(image, {width, height, fill = 0}) {
    const c = document.createElement('canvas'); c.width = width; c.height = height;
    const p = press(c, true); p.load(image);
    p.draw({frame:[width / 2, height / 2, height * p.aspect() * 1.09, height * 1.09], lamp:lightAt(-.62), fill, drift:[0, 0], quiet:[], seam:width / 2, pitch:height / 92, clock:1.2, night:0, fold:22});
    const url = c.toDataURL('image/webp', .74); p.gl.getExtension('WEBGL_lose_context')?.loseContext();
    return url;
  }

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  function mount(canvas) {
    const host = canvas.parentElement, mode = canvas.dataset.seriesArt;
    if (!host) return;
    let machine, w = 0, h = 0, ratio = 1, ready = false, seen = false, frame = 0, last = 0, wake = 0, slow = 0, count = 0, played = false;
    let intro = still.matches ? 1 : 0, x = 0, y = 0, tx = 0, ty = 0, clock = 1.2;

    function layout() {
      const box = host.getBoundingClientRect();
      if (!box.width || !box.height) return false;
      w = box.width; h = box.height; ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.4e6 / (w * h)));
      const cw = Math.round(w * ratio), ch = Math.round(h * ratio);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      return true;
    }
    function place() {
      const from = host.getBoundingClientRect(), at = n => { const r = n?.getBoundingClientRect(); return r?.width ? {x:r.left - from.left, y:r.top - from.top, w:r.width, h:r.height} : null; };
      const k = machine.aspect();
      if (mode === 'aside') {
        // Centre the machine on the cover or portrait, wherever the layout puts it.
        const a = at(host.querySelector('.jacket, .art, .book-3d, .relief-at')) || {x:w * .7, y:h * .3, w:w * .1, h:h * .4};
        const size = Math.max(a.h * 2.15, Math.min(h, host.querySelector('.relief-at') ? w * .72 : h) * 1.08), cx = a.x + a.w / 2;
        return {cx, cy:a.y + a.h / 2, fw:size * k, fh:size, seam:cx};
      }
      const fh = Math.max(h * (1.09), mode === 'plate' ? 0 : w / k);
      let seam = w / 2;
      if (mode === 'title') {
        // The seam falls between the two words of the title, as on the cover.
        const word = at(host.querySelector('h1 em')), all = at(host.querySelector('h1'));
        if (word && all && word.y - all.y < word.h * .5) seam = word.x - 9;
      }
      return {cx:w / 2, cy:h / 2, fw:fh * k, fh, seam};
    }
    function draw() {
      if (!ready || machine.gl.isContextLost()) return;
      const {cx, cy, fw, fh, seam} = place(), from = host.getBoundingClientRect();
      const quiet = [...host.querySelectorAll('.series-intro, [data-quiet]')].flatMap(n => {
        const r = n.getBoundingClientRect(); if (r.width || !n.offsetParent && getComputedStyle(n).display !== 'contents') return [r];
        // On phones the author pages dissolve this box, so measure its lines instead.
        return [...n.children].map(child => { const lines = document.createRange(); lines.selectNodeContents(child); return lines.getBoundingClientRect(); });
      }).filter(r => r.width)
        .map(r => [(r.left - from.left + r.width / 2) * ratio, (r.top - from.top + r.height / 2) * ratio, (r.width / 2 + 2) * ratio, (r.height / 2 + 2) * ratio]);
      const ease = 1 - Math.pow(1 - intro, 3);
      machine.draw({
        frame:[cx, cy, fw, fh].map(v => v * ratio), fill:mode === 'plate' ? 0 : .5, lamp:lightAt(-.62 + (1 - ease) * 1.5 + x * 1.35 + y * .2), drift:[x * .02 + (1 - ease) * .018, y * .012], quiet,
        seam:(seam + x * w * (mode === 'aside' ? .16 : .3) + (1 - ease) * w * .28) * ratio, pitch:(w < 600 ? 3.1 : 3.9) * ratio, clock,
        night:document.documentElement.dataset.theme === 'dark' ? 1 : 0, fold:fh / (w < 600 ? 15 : 18)
      });
      canvas.classList.add('is-drawn');
    }
    function tick(now) {
      frame = 0;
      if (!seen || document.hidden) return;
      const gap = now - last, step = Math.min(90, gap || 16) / 1000;
      if (now - last >= 24) {
        last = now;
        intro = Math.min(1, intro + step / 3.6);
        clock += step * Math.min(1, Math.max(0, wake - now) / 900);
        x += (tx - x) * Math.min(1, step * 4.5); y += (ty - y) * Math.min(1, step * 4.5);
        draw();
        // Without a capable GPU the frames crawl. Go straight to the finished print.
        if (++count > 4 && count < 15 && (slow += gap) / (count - 4) > 110 && count > 7) { fixed = true; intro = 1; x = y = tx = ty = wake = 0; draw(); return; }
      }
      if (now < wake || intro < 1 || Math.abs(tx - x) + Math.abs(ty - y) > .001) frame = requestAnimationFrame(tick);
    }
    let fixed = false, loaded = '';
    function play(ms) {
      if (still.matches || fixed) return;
      wake = Math.max(wake, performance.now() + ms);
      if (!frame && ready && seen) { last = performance.now(); frame = requestAnimationFrame(tick); }
    }
    const show = () => { if (!ready || !seen || !layout()) return; draw(); if (!played) { played = true; play(4600); } };
    function load() {
      const name = canvas.dataset.relief;
      if (!name || name === loaded || machine === null) return;
      loaded = name;
      const image = new Image();
      image.onload = () => {
        if (loaded !== name) return;
        try { machine ??= press(canvas); machine?.load(image); ready = !!machine; } catch (error) { console.warn('Series artwork:', error.message); }
        show();
      };
      image.src = base + name + '-relief.webp';
    }
    canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); ready = false; canvas.classList.remove('is-drawn'); });
    canvas.addEventListener('webglcontextrestored', () => { machine = undefined; loaded = ''; load(); });
    // The tool directories and chapters share one canvas and change its scene.
    new MutationObserver(() => { played = false; intro = still.matches || fixed ? 1 : 0; if (seen) load(); }).observe(canvas, {attributeFilter:['data-relief']});
    new IntersectionObserver(entries => { seen = entries.at(-1).isIntersecting; if (seen) { load(); show(); } }, {rootMargin:'120px'}).observe(host);
    const redraw = () => { if (!ready || !seen) return; if (!played) show(); else if (layout()) draw(); };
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
      // Without a pointer, scrolling carries the light.
      addEventListener('scroll', () => {
        if (!seen || !h) return;
        const top = host.getBoundingClientRect().top; tx = Math.max(-.3, Math.min(.3, -top / h * .5)); play(500);
      }, {passive:true, capture:true});
    }
  }
  window.SeriesArt = {print};
  const start = () => document.querySelectorAll('canvas[data-series-art]').forEach(mount);
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', start) : start();
})();
