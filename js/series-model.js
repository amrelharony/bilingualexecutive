// Working models. Small 3D scenes built from simple parts while the page runs, so a
// tool can rebuild its model from what the reader types. They are printed in the same
// ink as the series artwork (js/series-art.js): engraved left of the seam, data right of it.
//
//   const model = stage(host, {label:'…'});  model.show({parts, labels})
//
// A part is {key, kind, at:[x,y,z], size:[w,h,d], turn, tilt, lean, gold, mark}. `at` is the
// middle of its foot. Parts keep their key between calls and travel to their new place.
// A label with `press` is a button. `focus` brings the camera in on part of the floor.

const solid = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 uv;
layout(location=3) in vec3 at; layout(location=4) in vec3 size; layout(location=5) in vec4 spin; layout(location=6) in vec4 look;
uniform mat4 cam; uniform float flip; out vec3 wp,wn,fuv,sz; out vec4 mat; flat out float side;
vec3 turn(vec3 v){return v+2.*cross(spin.xyz,cross(spin.xyz,v)+spin.w*v);}
void main(){ vec3 q=turn(p*size)+at; wn=turn(n/max(size,vec3(1e-4))); if(flip>0.){ q.y=-q.y; wn.y=-wn.y; } wp=q; fuv=uv; sz=size; mat=look; side=uv.z; gl_Position=cam*vec4(q,1); }`;
const paint = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 wp,wn,fuv,sz; in vec4 mat; flat in float side; uniform vec3 eye,lamp; uniform mat4 sun; uniform vec2 span; uniform float flip,ground,reach; uniform sampler2DShadow shade; out vec4 o;
float hash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*61.7);}
float rule(float v,float w){float f=abs(fract(v)-.5)*2.,a=max(fwidth(v)*2.,1e-4);return smoothstep(1.-w-a,1.-w+a*.2,f)*smoothstep(1.2,.35,a);}
void main(){
  if(flip>0.&&wp.y>0.) discard;
  vec3 n=normalize(wn),v=normalize(eye-wp),l=normalize(lamp); if(dot(n,v)<0.) n=-n;
  // Each face knows its own size, so edges, courses and ridges keep their scale on any part.
  vec2 face=side<.5?vec2(sz.x,sz.y):side<1.5?vec2(sz.z,sz.y):side<2.5?vec2(sz.x,sz.z):side<3.5?vec2(3.14159*sz.x,sz.y):vec2(sz.x);
  vec2 q=fuv.xy*face; float edge=0.,cut=0.,bump=0.; vec2 px=fwidth(q)+1e-5;
  if(side<2.5){ vec2 d=min(q,face-q); edge=max(smoothstep(px.x*1.9,px.x*.4,d.x),smoothstep(px.y*1.9,px.y*.4,d.y)); }
  else if(side<3.5){ float d=min(q.y,face.y-q.y); edge=smoothstep(px.y*1.9,px.y*.4,d); }
  else if(side<4.5){ float d=.5-length(fuv.xy-.5),a=fwidth(d)+1e-5; edge=max(smoothstep(a*2.,a*.4,d),.7*smoothstep(a*1.6,a*.3,abs(d-.07))); }
  float m=mat.y;
  if(m>.5&&m<1.5&&side<3.5&&side!=2.){ float row=q.y/.17; cut=max(rule(row,.09),rule(q.x/.36+floor(row+.5)*.5,.05)); bump=(hash(vec2(floor(q.x/.36+floor(row+.5)*.5+.5),floor(row+.5)))-.5)*.16; }
  else if(m>1.5&&m<2.5&&side>2.5&&side<3.5){ cut=rule(fuv.x*72.,.4)*.7; }
  else if(m>2.5&&m<3.5&&side<2.5){ cut=rule(q.y/.035,.25)*.55; }
  else if(m>3.5&&m<4.5&&side<2.5&&side!=2.){ vec2 w=q/vec2(.105,.13),c=floor(w),f=fract(w); float open=step(.2,f.x)*step(f.x,.8)*step(.22,f.y)*step(f.y,.8)*step(.12,q.y)*step(q.y,face.y-.05); bump=open*(hash(c+mat.w*31.)>.62?.55:-.3); cut=0.; }
  else if(m>4.5&&m<5.5){ vec2 w=(side==2.?q:q)/.14; cut=max(rule(w.x,.12),rule(w.y,.12))*.6; }
  else if(m>5.5&&side<3.5){ cut=rule(fuv.x*(side<2.5?floor(face.x/.06+.5):20.),.3)*.75; }
  vec4 s=sun*vec4(wp+n*.03*reach*.2,1); vec3 c=s.xyz*.5+.5; float sh=0.; float j=hash(gl_FragCoord.xy)*6.28;
  if(flip>0.) sh=1.; else { for(int i=0;i<6;i++){ float a=j+float(i)*2.4,r=sqrt(float(i)+.5)*.0014; sh+=texture(shade,vec3(c.xy+vec2(cos(a),sin(a))*r,c.z-.0012)); } sh/=6.; if(any(greaterThan(abs(s.xy),vec2(1)))) sh=1.; }
  float d=max(dot(n,l),0.); float L=.15+.1*n.y+.82*d*mix(.16,1.,sh)+.34*pow(max(dot(n,normalize(l+v)),0.),36.)*sh+.2*pow(1.-max(dot(n,v),0.),3.)+.16*max(dot(n,normalize(vec3(-l.x,.3,l.z))),0.);
  L*=mat.z*(1.+bump)*(1.-.34*cut);
  float z=clamp((span.y-length(eye-wp))/(span.y-span.x),0.,1.),gold=mat.x;
  if(ground>0.){ // Marble laid in rings around the model, fading into the dark of the hall.
    float r=length(wp.xz),t=atan(wp.z,wp.x); float ring=r/(reach*.24),n0=max(8.,floor(ring)*8.+8.); float tile=mod(floor(ring)+floor(t/6.28318*n0),2.);
    float w=max(rule(ring+.5,.035),rule(t/6.28318*n0+.5,.03*n0/8./max(ring,1.)*2.)); L=(.1+.13*tile+.36*max(l.y,0.)*mix(.05,1.,sh)); L*=1.-.4*w; edge=w*.3; L*=smoothstep(reach*4.6,reach*.7,r); gold=0.; edge*=smoothstep(reach*3.,reach*.8,r);
  }
  if(flip>0.){ float k=exp(wp.y*1.5/max(reach*.5,.4)); L*=k; gold*=k; edge*=k; }
  o=vec4(L,z,gold,edge*(.5+.5*mat.z));
}`;
// Lays in contact shadows, outlines and the glow of gold before the ink goes down.
const finish = `#version 300 es
precision highp float; uniform sampler2D geo; uniform vec2 view; uniform float clock,scale; out vec4 o;
float hash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*61.7);}
float soft(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
void main(){ vec2 u=gl_FragCoord.xy/view,e=1./view; vec4 s=texture(geo,u); float occ=0.,glow=0.,j=hash(gl_FragCoord.xy)*6.28;
  for(int i=0;i<12;i++){ float a=j+float(i)*2.39996,k=sqrt(float(i)+.6)/3.5; vec2 w=u+vec2(cos(a),sin(a))*k*e*view.y*.05; vec4 t=texture(geo,w); float d=t.g-s.g; occ+=smoothstep(.004,.03,d)*smoothstep(.22,.06,d); glow+=t.b*(1.1-k); }
  float zz=abs(texture(geo,u+vec2(e.x,0)*scale).g+texture(geo,u-vec2(e.x,0)*scale).g-2.*s.g)+abs(texture(geo,u+vec2(0,e.y)*scale).g+texture(geo,u-vec2(0,e.y)*scale).g-2.*s.g);
  float line=max(s.a,smoothstep(.012,.05,zz)); glow=min(1.,glow/4.5);
  vec2 v=vec2((u.x-.5)*view.x/view.y,u.y); vec2 w=v-vec2(-.8,1.25); float shaft=smoothstep(.45,.75,soft(vec2(atan(w.y,w.x)*12.,clock*.05+2.)))*smoothstep(1.9,.3,length(w));
  float lit=s.r*(1.-.055*occ)+glow*.3*smoothstep(0.,.05,s.g)+shaft*.14*smoothstep(.62,.2,s.g);
  o=vec4(lit,s.g,max(s.b,glow*.3),line); }`;
const cast = `#version 300 es
precision mediump float; void main(){}`;

const {cos, sin, PI, hypot, min, max, abs, round} = Math;

// The solids. Each vertex holds a position, a normal, its place on the face and which face it is.
function solids() {
  const out = {}, data = []; let count = 0;
  const add = (name, list) => { out[name] = {first:count, count:list.length}; count += list.length; for (const v of list) data.push(...v); };
  const quad = (a, b, c, d, n, side) => [[...a, ...n(a), 0, 0, side], [...b, ...n(b), 1, 0, side], [...c, ...n(c), 1, 1, side], [...a, ...n(a), 0, 0, side], [...c, ...n(c), 1, 1, side], [...d, ...n(d), 0, 1, side]];
  const flat = (...n) => () => n, box = [];
  for (const s of [-.5, .5]) {
    box.push(...quad([-.5, 0, s], [.5, 0, s], [.5, 1, s], [-.5, 1, s], flat(0, 0, s * 2), 0));
    box.push(...quad([s, 0, -.5], [s, 0, .5], [s, 1, .5], [s, 1, -.5], flat(s * 2, 0, 0), 1));
    box.push(...quad([-.5, s + .5, -.5], [.5, s + .5, -.5], [.5, s + .5, .5], [-.5, s + .5, .5], flat(0, s * 2, 0), 2));
  }
  add('box', box);
  // Turned parts: a profile of [radius, height] spun round.
  const spin = (profile, sides, caps) => {
    const list = [], at = (r, y, a) => [r * cos(a), y, r * sin(a)];
    for (let i = 0; i < sides; i++) {
      const a = i / sides * 2 * PI, b = (i + 1) / sides * 2 * PI;
      for (let k = 0; k + 1 < profile.length; k++) {
        const [r0, y0] = profile[k], [r1, y1] = profile[k + 1], slope = (r0 - r1) / (hypot(r0 - r1, y1 - y0) || 1), out = (y1 - y0) / (hypot(r0 - r1, y1 - y0) || 1);
        const n = t => [cos(t) * out, slope, sin(t) * out], v = (r, y, t, f) => [...at(r, y, t), ...n(t), t / 2 / PI, f, 3];
        list.push(v(r0, y0, a, y0), v(r0, y0, b, y0), v(r1, y1, b, y1), v(r0, y0, a, y0), v(r1, y1, b, y1), v(r1, y1, a, y1));
      }
      if (caps) for (const [r, y, up] of [[profile[0][0], profile[0][1], -1], [profile.at(-1)[0], profile.at(-1)[1], 1]]) if (r > .001) {
        const v = (x, z) => [x, y, z, 0, up, 0, x / r / 2 + .5, z / r / 2 + .5, 4];
        list.push(v(0, 0), v(r * cos(a), r * sin(a)), v(r * cos(b), r * sin(b)));
      }
    }
    return list;
  };
  const curve = (f, n) => Array.from({length:n + 1}, (_, i) => f(i / n));
  add('can', spin([[.5, 0], [.5, 1]], 32, true));
  add('cone', spin([[.5, 0], [0, 1]], 28, true));
  add('column', spin([[.5, 0], [.5, .05], [.42, .07], [.4, .1], [.35, .88], [.4, .91], [.5, .95], [.5, 1]], 20, true));
  add('person', spin([[.36, 0], [.5, .04], [.42, .3], [.34, .5], [.42, .62], [.36, .7], [.14, .74], [.13, .77], [.23, .82], [.27, .89], [.2, .97], [0, 1]], 14, true));
  const ball = curve(t => [.5 * sin(t * PI), .5 - .5 * cos(t * PI)], 14), smooth = spin(ball, 26).map(v => { const n = [v[0] * 2, v[1] * 2 - 1, v[2] * 2]; return [v[0], v[1], v[2], ...n, v[6], v[7], 5]; });
  add('ball', smooth);
  const ring = []; for (let i = 0; i < 40; i++) for (let k = 0; k < 10; k++) {
    const v = (i, k) => { const a = i / 40 * 2 * PI, b = k / 10 * 2 * PI, r = .43 + .07 * cos(b); return [r * cos(a), .5 + .5 * sin(b), r * sin(a), cos(a) * cos(b), sin(b) * .14, sin(a) * cos(b), i / 40, k / 10, 5]; };
    ring.push(v(i, k), v(i + 1, k), v(i + 1, k + 1), v(i, k), v(i + 1, k + 1), v(i, k + 1));
  }
  add('ring', ring);
  add('roof', [...quad([-.5, 0, .5], [.5, 0, .5], [.5, 1, 0], [-.5, 1, 0], flat(0, .5, 1), 0), ...quad([.5, 0, -.5], [-.5, 0, -.5], [-.5, 1, 0], [.5, 1, 0], flat(0, .5, -1), 0),
    ...[-.5, .5].flatMap(x => [[x, 0, -.5], [x, 0, .5], [x, 1, 0]].map(p => [...p, x * 2, 0, 0, p[2] + .5, p[1], 1]))]);
  return {out, data:new Float32Array(data)};
}

const times = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const norm = v => { const l = hypot(...v) || 1; return v.map(x => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function look(eye, to) { const z = norm(eye.map((v, i) => v - to[i])), x = norm(cross([0, 1, 0], z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]); }
const lens = (fov, k, n, f) => { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / k, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); };
const plan = (r, n, f) => new Float32Array([1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]);
// Turn about the upright, then tip forwards and sideways.
function pose(turn, tilt, lean) { const [a, b, c] = [turn / 2, tilt / 2, lean / 2], y = [0, sin(a), 0, cos(a)], x = [sin(b), 0, 0, cos(b)], z = [0, 0, sin(c), cos(c)];
  const by = (p, q) => [p[3] * q[0] + p[0] * q[3] + p[1] * q[2] - p[2] * q[1], p[3] * q[1] - p[0] * q[2] + p[1] * q[3] + p[2] * q[0], p[3] * q[2] + p[0] * q[1] - p[1] * q[0] + p[2] * q[3], p[3] * q[3] - p[0] * q[0] - p[1] * q[1] - p[2] * q[2]]; return by(by(y, x), z); }

function workshop(canvas) {
  const g = canvas.getContext('webgl2', {alpha:false, antialias:false, powerPreference:'low-power'}), art = window.SeriesArt;
  if (!g || !art?.ink) return null;
  const program = (v, f) => { const p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const h = g.createShader(t); g.shaderSource(h, s); g.compileShader(h); g.attachShader(p, h); } g.linkProgram(p); const at = {}; return {p, u:n => at[n] ??= g.getUniformLocation(p, n)}; };
  const all = [program(solid, paint), program(solid, cast), program(art.vertex, finish), program(art.vertex, art.ink)], [draw, shadow, tidy, ink] = all;
  const wait = g.getExtension('KHR_parallel_shader_compile'), float = !!g.getExtension('EXT_color_buffer_float'), format = float ? g.RGBA16F : g.RGBA8;
  const samples = min(4, max(0, ...(g.getInternalformatParameter(g.RENDERBUFFER, format, g.SAMPLES) || [])));
  const {out:shapes, data} = solids(), names = Object.keys(shapes);
  const mesh = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, mesh); g.bufferData(g.ARRAY_BUFFER, data, g.STATIC_DRAW);
  const many = g.createBuffer(), none = g.createVertexArray(), rows = {};
  const setup = first => { const vao = g.createVertexArray(); g.bindVertexArray(vao); g.bindBuffer(g.ARRAY_BUFFER, mesh);
    for (const [i, o] of [[0, 0], [1, 12], [2, 24]]) { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, 3, g.FLOAT, false, 36, o); }
    g.bindBuffer(g.ARRAY_BUFFER, many); for (const [i, n, o] of [[3, 3, 0], [4, 3, 12], [5, 4, 24], [6, 4, 40]]) { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, n, g.FLOAT, false, 56, first * 56 + o); g.vertexAttribDivisor(i, 1); } return vao; };
  const SH = 1024, dark = g.createTexture(), darkness = g.createFramebuffer(); g.bindTexture(g.TEXTURE_2D, dark); g.texStorage2D(g.TEXTURE_2D, 1, g.DEPTH_COMPONENT24, SH, SH);
  for (const [k, v] of [[g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE], [g.TEXTURE_COMPARE_FUNC, g.LEQUAL], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
  g.bindFramebuffer(g.FRAMEBUFFER, darkness); g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, dark, 0); g.drawBuffers([g.NONE]);
  let w = 0, h = 0, live, colour, depth, flat, geo, fin, lit;
  const page = () => { const t = g.createTexture(), f = g.createFramebuffer(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, format, w, h); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); return [t, f]; };
  function resize() {
    if (w === canvas.width && h === canvas.height) return; w = canvas.width; h = canvas.height;
    for (const t of [geo, lit]) g.deleteTexture(t || null); for (const f of [live, flat, fin]) g.deleteFramebuffer(f || null); for (const r of [colour, depth]) g.deleteRenderbuffer(r || null);
    live = g.createFramebuffer(); colour = g.createRenderbuffer(); depth = g.createRenderbuffer(); g.bindFramebuffer(g.FRAMEBUFFER, live);
    g.bindRenderbuffer(g.RENDERBUFFER, colour); g.renderbufferStorageMultisample(g.RENDERBUFFER, samples, format, w, h); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.RENDERBUFFER, colour);
    g.bindRenderbuffer(g.RENDERBUFFER, depth); g.renderbufferStorageMultisample(g.RENDERBUFFER, samples, g.DEPTH_COMPONENT24, w, h); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, depth);
    [geo, flat] = page(); [lit, fin] = page();
  }
  return {
    gl:g,
    async compiled() {
      while (wait && !g.isContextLost() && !all.every(({p}) => g.getProgramParameter(p, wait.COMPLETION_STATUS_KHR))) await new Promise(r => setTimeout(r, 25));
      for (const {p} of all) if (!g.getProgramParameter(p, g.LINK_STATUS) && !g.isContextLost()) throw Error(g.getAttachedShaders(p).map(s => g.getShaderInfoLog(s)).join(' ') || g.getProgramInfoLog(p));
    },
    render({items, camera, eye, centre, reach, lamp, span, seam, pitch, fold, clock, night, foil, flash}) {
      resize();
      const by = Object.fromEntries(names.map(n => [n, []])); for (const i of items) by[i.kind]?.push(i);
      const table = new Float32Array((items.length + 1) * 14), runs = []; let n = 0;
      for (const name of names) if (by[name].length) { runs.push([name, n, by[name].length]); for (const i of by[name]) table.set([...i.at, ...i.size, ...pose(i.turn, i.tilt, i.lean), i.gold, i.mark, i.tone, i.seed], n++ * 14); }
      // The floor is one more part, drawn on its own.
      table.set([0, -.002, 0, reach * 11, .001, reach * 11, 0, 0, 0, 1, 0, 0, 1, 0], n * 14);
      g.bindBuffer(g.ARRAY_BUFFER, many); g.bufferData(g.ARRAY_BUFFER, table, g.DYNAMIC_DRAW);
      const put = (first, name, count) => { g.bindVertexArray(rows[first] ??= setup(first)); g.drawArraysInstanced(g.TRIANGLES, shapes[name].first, shapes[name].count, count); }, parts = () => { for (const [name, first, count] of runs) put(first, name, count); };
      const light = norm(lamp), from = centre.map((v, i) => v + light[i] * reach * 4), sun = times(plan(reach * 1.75, reach * .5, reach * 8), look(from, centre));
      g.disable(g.BLEND); g.enable(g.DEPTH_TEST); g.depthMask(true);
      g.bindFramebuffer(g.FRAMEBUFFER, darkness); g.viewport(0, 0, SH, SH); g.clear(g.DEPTH_BUFFER_BIT); g.useProgram(shadow.p); g.uniformMatrix4fv(shadow.u('cam'), false, sun); g.uniform1f(shadow.u('flip'), 0); g.enable(g.POLYGON_OFFSET_FILL); g.polygonOffset(1.4, 2); parts(); g.disable(g.POLYGON_OFFSET_FILL);
      g.bindFramebuffer(g.FRAMEBUFFER, live); g.viewport(0, 0, w, h); g.clearColor(.05, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); g.useProgram(draw.p); g.bindTexture(g.TEXTURE_2D, dark);
      g.uniformMatrix4fv(draw.u('cam'), false, camera); g.uniformMatrix4fv(draw.u('sun'), false, sun); g.uniform3f(draw.u('eye'), ...eye); g.uniform3f(draw.u('lamp'), ...light); g.uniform2f(draw.u('span'), ...span); g.uniform1f(draw.u('reach'), reach);
      // First the reflection in the polished floor, then the floor over it, then the model.
      g.uniform1f(draw.u('ground'), 0); g.uniform1f(draw.u('flip'), 1); parts(); g.clear(g.DEPTH_BUFFER_BIT);
      g.uniform1f(draw.u('flip'), 0); g.uniform1f(draw.u('ground'), 1); g.enable(g.BLEND); g.blendColor(.64, .9, .5, .7); g.blendFunc(g.CONSTANT_COLOR, g.ONE_MINUS_CONSTANT_COLOR); put(n, 'box', 1); g.disable(g.BLEND);
      g.uniform1f(draw.u('ground'), 0); parts();
      g.bindFramebuffer(g.READ_FRAMEBUFFER, live); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, flat); g.blitFramebuffer(0, 0, w, h, 0, 0, w, h, g.COLOR_BUFFER_BIT, g.NEAREST);
      g.disable(g.DEPTH_TEST); g.bindVertexArray(none);
      g.bindFramebuffer(g.FRAMEBUFFER, fin); g.useProgram(tidy.p); g.bindTexture(g.TEXTURE_2D, geo); g.uniform2f(tidy.u('view'), w, h); g.uniform1f(tidy.u('clock'), clock); g.uniform1f(tidy.u('scale'), max(1, pitch / 5)); g.drawArrays(g.TRIANGLES, 0, 3);
      g.bindFramebuffer(g.FRAMEBUFFER, null); g.useProgram(ink.p); g.bindTexture(g.TEXTURE_2D, lit); g.uniform2f(ink.u('view'), w, h);
      for (const [k, v] of Object.entries({seam, pitch, clock, night, fold, foil, flash})) g.uniform1f(ink.u(k), v);
      g.drawArrays(g.TRIANGLES, 0, 3);
    }
  };
}

const calm = matchMedia('(prefers-reduced-motion: reduce)'), mouse = matchMedia('(hover: hover) and (pointer: fine)');
const fields = ['at0', 'at1', 'at2', 'size0', 'size1', 'size2', 'turn', 'tilt', 'lean', 'gold', 'tone'];
const wear = part => ({at0:part.at[0], at1:part.at[1], at2:part.at[2], size0:part.size[0], size1:part.size[1], size2:part.size[2], turn:part.turn || 0, tilt:part.tilt || 0, lean:part.lean || 0, gold:part.gold ? (part.gold === true ? 1 : part.gold) : 0, tone:part.tone ?? 1});
export const chance = text => { let h = 2166136261; for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };

// A ring of columns around every model, with a lamp between each pair.
function hall(reach) {
  const list = [], n = 16, r = reach * 2.35, high = reach * 1.5;
  for (let i = 0; i < n; i++) {
    const a = (i + .5) / n * 2 * PI, x = r * cos(a), z = r * sin(a);
    list.push({kind:'box', at:[x, 0, z], size:[reach * .3, reach * .07, reach * .3], turn:-a, tone:.62}, {kind:'column', at:[x, reach * .07, z], size:[reach * .24, high, reach * .24], tone:.62, mark:6});
    const b = i / n * 2 * PI; list.push({kind:'box', at:[r * cos(b), high + reach * .07, r * sin(b)], size:[reach * .2, reach * .16, r * 2 * Math.tan(PI / n) * 1.12], turn:-b, tone:.56, mark:5});
    if (i % 2) list.push({kind:'ball', at:[r * .93 * cos(b), high * .72, r * .93 * sin(b)], size:[reach * .09, reach * .09, reach * .09], gold:.9}, {kind:'can', at:[r * .93 * cos(b), high * .8, r * .93 * sin(b)], size:[reach * .012, high * .28, reach * .012], tone:.6});
  }
  return list.map(p => ({turn:0, tilt:0, lean:0, gold:0, mark:0, tone:1, seed:0, ...p}));
}

// Rows of dim buildings on every side, for models that stand outdoors.
export function town(reach) {
  const list = [];
  for (let row = 0; row < 3; row++) { const r = reach * (1.45 + row * .3), n = 46 + row * 12; for (let i = 0; i < n; i++) { const c = chance(row + ':' + i), a = (i + c * .5) / n * 2 * PI, wide = r * 2 * PI / n * (.62 + c * .3); list.push({kind:'box', at:[r * cos(a), 0, r * sin(a)], size:[reach * .1, reach * (.035 + c * .09 + row * .035), wide], turn:-a, tone:.4 - row * .06, mark:4, seed:c}); if (i % 3 === 0) list.push({kind:'roof', at:[r * cos(a), reach * (.035 + c * .09 + row * .035), r * sin(a)], size:[wide, reach * .035, reach * .1], turn:-a + PI / 2, tone:.4 - row * .06}); } }
  return list.map(p => ({turn:0, tilt:0, lean:0, gold:0, mark:0, tone:1, seed:0, ...p}));
}

// js/series-art.js holds the ink and loads by itself, so a page can ask for a model before it is there.
export async function pressReady() {
  if (!window.SeriesArt && document.readyState !== 'complete') await new Promise(done => { for (const type of ['series:ready', 'load']) addEventListener(type, done, {once:true}); });
  return !!window.SeriesArt?.ink;
}

// A browser keeps about sixteen drawing contexts and drops the oldest without asking. Here only
// the last few models hold one. The rest let go and take it up again when they are next in view.
const holding = [], limit = 5;
function hold(model) {
  const at = holding.indexOf(model); if (at >= 0) holding.splice(at, 1); holding.push(model);
  for (const other of [...holding]) if (!other.host.isConnected) { holding.splice(holding.indexOf(other), 1); other.drop(); }
  for (const other of [...holding]) if (holding.length > limit && !other.busy()) { holding.splice(holding.indexOf(other), 1); other.rest(); }
}

export function stage(host, {label = '', yaw = -.42, pitch = .36, pick, near = 1, around = hall, room = [.44, .93, .16]} = {}) {
  host.classList.add('model'); host.setAttribute('role', pick ? 'group' : 'img'); if (label) host.setAttribute('aria-label', label);
  const canvas = document.createElement('canvas'), notes = document.createElement('div'); canvas.setAttribute('aria-hidden', 'true'); notes.className = 'model-notes'; if (!pick) notes.setAttribute('aria-hidden', 'true'); host.append(canvas, notes);
  const parts = new Map(); let machine, ready = false, seen = false, frame = 0, last = 0, clock = 1.2, w = 0, h = 0, ratio = 1, wake = 0, columns = [], built = 0, gone = false, slow = 0, still = false;
  const view = {yaw, pitch, reach:2, high:.7, far:7, cx:0, cz:0}, aim = {...view}; let x = 0, tx = 0, leanX = 0, leanY = 0, spin = 0, drag = null, labels = [], next = null, hot = null;
  const aimed = (v, turn, far) => {
    const p = v.pitch, to = [v.cx, v.high * .8, v.cz], eye = [to[0] + far * sin(turn) * cos(p), to[1] + far * sin(p), to[2] + far * cos(turn) * cos(p)];
    return {eye, to, far, m:times(lens(.56, w / h, far * .12, far + v.reach * 9), look(eye, to))};
  };
  const camera = () => {
    return aimed({...view, pitch:view.pitch + leanY * .13}, view.yaw + x * .34 - leanX * .3, view.far / near);
  };
  // How far back the camera stands so that every part, and the label over it, is in the picture.
  function fit(list) {
    let near = .5, far = 60; const corners = list.flatMap(p => [-.5, .5].flatMap(i => [0, 1].flatMap(j => [-.5, .5].map(k => [p.at[0] + i * p.size[0], p.at[1] + j * p.size[1], p.at[2] + k * p.size[2]]))));
    for (let n = 0; n < 18; n++) { const mid = (near + far) / 2, {m} = aimed(aim, yaw, mid), out = corners.some(p => { const [x, y, d] = project(m, p); return d < .1 || abs(x / w - .5) > room[0] || y > h * room[1] || y < h * room[2]; }); if (out) near = mid; else far = mid; }
    return far;
  }
  const project = (m, p) => { const c = [0, 1, 3].map(r => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]); return [(c[0] / c[2] * .5 + .5) * w, (.5 - c[1] / c[2] * .5) * h, c[2]]; };
  function layout() { const r = host.getBoundingClientRect(); if (!r.width || !r.height) return false; w = r.width; h = r.height; ratio = min(devicePixelRatio || 1, 2, Math.sqrt(2.2e6 / (w * h))); const cw = round(w * ratio), ch = round(h * ratio); if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; } return true; }
  function draw() {
    if (!ready || machine.gl.isContextLost()) return;
    const {eye, to, far, m} = camera(), side = norm([eye[0] - to[0], 0, eye[2] - to[2]]);
    // Leave out the columns that stand between the reader and the model.
    const items = columns.filter(c => dot(c.at, side) < -.25 * view.reach), near = key => hot !== null && (key === hot || key.startsWith(hot + '~'));
    for (const p of parts.values()) if (max(p.now.size0, p.now.size1, p.now.size2) > .004) items.push({kind:p.kind, at:[p.now.at0, p.now.at1, p.now.at2], size:[p.now.size0, p.now.size1, p.now.size2].map(v => max(v, .001)), turn:p.now.turn, tilt:p.now.tilt, lean:p.now.lean, gold:min(1, p.now.gold + (near(p.key) ? 1 : 0)), mark:p.mark || 0, tone:p.now.tone * (near(p.key) ? 1.3 : 1), seed:chance(p.key)});
    const angle = view.yaw + x * .34 - .75 + x * 1.1 - leanX * 1.1;
    machine.render({items, camera:m, eye, centre:[0, to[1], 0], reach:view.reach, lamp:[sin(angle), .95, cos(angle)], span:[far - view.reach * 1.2, far + view.reach * 3.2], seam:(w * .5 + (x * .3 - leanX * .13) * w) * ratio, pitch:(ratio > 1.4 ? 2.45 : 2.9) * ratio, fold:h / 11, clock, night:document.documentElement.dataset.theme === 'dark' ? 1 : 0, foil:3 + x * 1.5 + leanX * .8 + leanY * .4 + view.yaw, flash:min(1, abs(x) * 3 + (abs(leanX) + abs(leanY)) * 1.6 + abs(view.yaw - aim.yaw) * 6)});
    place(m, to); host.classList.add('is-drawn');
  }
  // Labels are ordinary text laid over the picture. Ones that would touch move apart.
  function place(m) {
    const set = []; for (const l of labels) {
      const p = l.on && parts.get(l.on), at = p ? [p.now.at0 + (l.at?.[0] || 0), p.now.at1 + p.now.size1 * (l.foot ? 0 : 1) + (l.at?.[1] || 0), p.now.at2 + (l.at?.[2] || 0)] : l.at, [px, py, d] = project(m, at);
      // When the camera is close, a label whose place is out of the picture waits.
      const away = px < -8 || px > w + 8 || py < -8 || py > h + 30; l.node.style.visibility = away ? 'hidden' : ''; if (away) continue;
      const lw = l.wide ||= l.node.offsetWidth, lh = l.high ||= l.node.offsetHeight; set.push({l, x:min(w - lw / 2 - 6, max(lw / 2 + 6, px)), y:l.foot ? py + 5 : py - lh - 7, w:lw, h:lh, px, py, d});
    }
    set.sort((a, b) => a.l.foot ? 1 : b.l.foot ? -1 : b.y - a.y);
    // A label that would cover another moves to the nearest free place, above it or beside it.
    for (let i = 0; i < set.length; i++) {
      const a = set[i], placed = set.slice(0, i), clear = (x, y) => !placed.some(b => abs(x - b.x) < (a.w + b.w) / 2 + 3.5 && y < b.y + b.h + 3 && b.y < y + a.h + 3); a.y = min(h - a.h - 6, max(6, a.y));
      if (!clear(a.x, a.y)) {
        const ys = [a.y, ...placed.flatMap(b => [b.y - a.h - 3.5, b.y + b.h + 3.5])].filter(y => y >= 6 && y <= h - a.h - 6), xs = [a.x, ...placed.flatMap(b => [b.x - (a.w + b.w) / 2 - 4, b.x + (a.w + b.w) / 2 + 4])].filter(x => x >= a.w / 2 + 3 && x <= w - a.w / 2 - 3);
        let best = 1e9, to = null; for (const y of ys) for (const x of xs) { const cost = abs(x - a.x) * 1.5 + abs(y - a.y) * ((y > a.y) === !a.l.foot ? 1.8 : 1); if (cost < best && clear(x, y)) { best = cost; to = {x, y}; } }
        if (to) Object.assign(a, to);
      }
      a.l.node.style.transform = `translate(${(a.x - a.w / 2).toFixed(1)}px,${a.y.toFixed(1)}px)`; a.l.node.style.setProperty('--stem', a.l.foot ? '0px' : max(0, a.py - a.y - a.h).toFixed(1) + 'px'); a.l.node.style.setProperty('--stem-x', (a.px - a.x + a.w / 2).toFixed(1) + 'px'); }
  }
  function step(dt) {
    let far = 0;
    for (const [key, p] of parts) {
      if (p.wait > 0) { p.wait -= dt; far = 1; continue; }
      for (const f of fields) {
        for (let left = dt; left > 0; left -= .016) { const t = min(.016, left); p.pace[f] += ((p.want[f] - p.now[f]) * 120 - p.pace[f] * 17) * t; p.now[f] += p.pace[f] * t; }
        far += min(1, abs(p.want[f] - p.now[f]) + abs(p.pace[f]) * .1);
      }
      if (p.leaving && max(p.now.size0, p.now.size2) < .01) parts.delete(key);
    }
    for (const k of ['reach', 'high', 'pitch', 'far', 'cx', 'cz']) { view[k] += (aim[k] - view[k]) * min(1, dt * 5); far += abs(aim[k] - view[k]); }
    if (!drag) { aim.yaw += spin * dt; spin *= Math.exp(-dt * 3.2); }
    view.yaw += (aim.yaw - view.yaw) * min(1, dt * 12); x += (tx - x) * min(1, dt * 5);
    return far + abs(aim.yaw - view.yaw) + abs(tx - x) + abs(spin) * .2 > .004;
  }
  function settle() { for (const [key, p] of parts) { if (p.leaving) parts.delete(key); else { p.now = {...p.want}; p.wait = 0; for (const f of fields) p.pace[f] = 0; } } Object.assign(view, aim); x = tx; }
  function tick(now) {
    frame = 0; if (!seen || document.hidden || gone) return;
    const gap = now - last, dt = min(.09, max(.004, gap / 1000)); let more = true;
    if (gap >= 20) { last = now; clock += dt; more = step(dt); draw(); slow = gap > 150 ? slow + 1 : 0; if (slow > 5) { still = true; settle(); draw(); return; } }
    if (more || now < wake || drag) frame = requestAnimationFrame(tick);
  }
  function go(ms = 0) { if (!ready || !seen) return; if (calm.matches || still) { settle(); if (layout()) draw(); return; } wake = max(wake, performance.now() + ms); if (!frame) { last = performance.now() - 20; frame = requestAnimationFrame(tick); } }
  function build() {
    if (!next) return; const {parts:list, labels:words = [], tone = '', caption = '', tip = pitch, focus = null} = next, keep = new Set(), first = !built++; next = null;
    // The camera steps back far enough for whatever is on the floor.
    let wide = 1, high = .3; for (const p of list) { wide = max(wide, hypot(abs(p.at[0]) + p.size[0] / 2, (abs(p.at[2]) + p.size[2] / 2) * .8)); high = max(high, p.at[1] + p.size[1]); }
    const reach = max(wide, high * 1.02); aim.reach = reach; aim.high = high * .5; aim.pitch = tip; const seen = focus ? list.filter(p => abs(p.at[0] - focus.x) <= focus.size && abs(p.at[2] - focus.z) <= focus.size) : list;
    aim.cx = focus?.x || 0; aim.cz = focus?.z || 0; aim.far = fit(seen); if (first) Object.assign(view, aim, {far:aim.far * 1.1}); columns = around(reach);
    list.forEach((part, i) => {
      const key = part.key ?? part.kind + i, want = wear(part), old = parts.get(key); keep.add(key);
      if (old && !old.leaving && old.kind === part.kind) { old.want = want; old.mark = part.mark; return; }
      const now = {...want, size1:0, at1:want.at1 + (part.drop ?? (first ? .25 : .5)) * reach * .3, size0:want.size0 * .7, size2:want.size2 * .7};
      parts.set(key, {key, kind:part.kind, mark:part.mark, want, now, pace:Object.fromEntries(fields.map(f => [f, 0])), wait:(first ? .1 : 0) + min(.7, i * (list.length > 60 ? .006 : .02))});
    });
    for (const [key, p] of parts) if (!keep.has(key)) { p.leaving = true; p.want = {...p.want, size0:0, size1:0, size2:0}; }
    const held = notes.contains(document.activeElement) && document.activeElement;
    notes.replaceChildren(...words.map(l => { const old = labels.find(o => o.press && l.press && o.text === l.text && o.value === l.value && !o.used); if (old) old.used = true;
      const n = old?.node || document.createElement(l.press ? 'button' : 'span'); if (l.press) { n.type = 'button'; n.onclick = l.press; n.setAttribute('aria-pressed', !!l.pressed); if (l.title) n.title = l.title; n.textContent = ''; } n.className = 'model-note' + (l.gold ? ' is-gold' : '') + (l.foot ? ' is-foot' : ''); if (l.value) { const b = document.createElement('b'); b.textContent = l.value; n.append(b); } n.append(l.text || ''); l.node = n; l.wide = l.high = 0; return n; })); labels = words; if (held?.isConnected) held.focus({preventScroll:true});
    host.dataset.tone = tone; if (caption) host.setAttribute('aria-label', caption);
  }
  async function start() {
    if (machine !== undefined) return; try { machine = workshop(canvas); if (!machine) throw Error('WebGL2 is not available'); await machine.compiled(); } catch (error) { machine = null; console.warn('Series model:', error.message); host.classList.add('is-missing'); host.dispatchEvent(new CustomEvent('model-missing')); return; }
    if (gone || !layout()) return; ready = true; build(); if (calm.matches) settle(); go(); host.dispatchEvent(new CustomEvent('model-ready'));
  }
  // A tilted phone looks round the model. Readings arrive smoothed from js/series-tilt.js.
  let unlean = () => {}; const lean = (left, down) => { if (abs(left - leanX) + abs(down - leanY) < .004) return; if (still || calm.matches) return; leanX = left; leanY = down; go(60); };
  const carry = () => { if (!gone && !mouse.matches) unlean = window.SeriesTilt.watch(lean); }; if (window.SeriesTilt) carry(); else addEventListener('series:tilt', carry, {once:true});
  // The drawing context rests while other models are in use.
  let resting = null; const drop = () => { gone = true; unlean(); cancelAnimationFrame(frame); watch.disconnect(); sizes.disconnect(); removeEventListener('series:color', colour); machine?.gl.getExtension('WEBGL_lose_context')?.loseContext(); };
  const model = {host, drop, busy:() => seen, rest() { const pause = machine?.gl.getExtension('WEBGL_lose_context'); if (pause) { resting = pause; pause.loseContext(); } }};
  const watch = new IntersectionObserver(e => { seen = e.at(-1).isIntersecting; if (seen) { hold(model); if (resting) { const pause = resting; resting = null; pause.restoreContext(); return; } start(); if (ready && layout()) { draw(); go(); } } }, {rootMargin:'80px'}); watch.observe(host);
  const sizes = new ResizeObserver(() => { if (ready && layout()) { for (const l of labels) l.wide = l.high = 0; draw(); } }); sizes.observe(host);
  const colour = () => { if (ready && seen) draw(); }; addEventListener('series:color', colour); document.fonts?.ready.then(() => { for (const l of labels) l.wide = l.high = 0; colour(); });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; host.classList.remove('is-drawn'); }); canvas.addEventListener('webglcontextrestored', () => { machine = undefined; const list = [...parts.values()].filter(p => !p.leaving); start().then(() => { for (const p of list) parts.set(p.key, p); go(); }); });
  // Which part is under the pointer. Used by the tool city.
  function under(event) {
    const r = host.getBoundingClientRect(), sx = event.clientX - r.left, sy = event.clientY - r.top, {m} = camera(); let best = null, score = Infinity;
    for (const p of parts.values()) if (!p.leaving && pick(p.key)) {
      const c = p.now, box = []; for (const i of [-.5, .5]) for (const j of [0, 1]) for (const k of [-.5, .5]) box.push(project(m, [c.at0 + i * c.size0, c.at1 + j * c.size1, c.at2 + k * c.size2]));
      const xs = box.map(b => b[0]), ys = box.map(b => b[1]), pad = event.pointerType === 'touch' ? 7 : 0; if (sx < min(...xs) - pad || sx > max(...xs) + pad || sy < min(...ys) - pad || sy > max(...ys) + pad) continue;
      const cx = (min(...xs) + max(...xs)) / 2, d = min(...box.map(b => b[2])) + abs(sx - cx) / w * view.reach; if (d < score) { score = d; best = p.key; }
    }
    return best;
  }
  host.addEventListener('pointerdown', e => { if (e.button || e.target.closest('a,button')) return; drag = {x:e.clientX, y:e.clientY, yaw:aim.yaw, at:performance.now(), far:0, last:e.clientX}; spin = 0; try { host.setPointerCapture(e.pointerId); } catch {} });
  host.addEventListener('pointermove', e => {
    if (drag) { const dx = e.clientX - drag.x; drag.far = max(drag.far, abs(dx)); aim.yaw = drag.yaw - dx / w * 3.4; const t = performance.now(); spin = -(e.clientX - drag.last) / w * 3.4 / max(.008, (t - drag.at) / 1000) * .6; drag.last = e.clientX; drag.at = t; if (drag.far > 4) host.classList.add('is-turning'); go(200); return; }
    if (e.pointerType !== 'mouse') return; const r = host.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width - .5;
    if (pick) { const found = under(e); if (found !== hot) { hot = found; pick(found, 'over'); host.style.cursor = found ? 'pointer' : ''; } } go(120);
  });
  const letGo = e => { if (!drag) return; const tap = drag.far < 6; drag = null; host.classList.remove('is-turning'); spin = max(-4, min(4, spin)); if (tap && e.type === 'pointerup') { spin = 0; if (pick) { const found = under(e); hot = found; pick(found, e.pointerType === 'mouse' ? 'open' : 'tap'); } } go(200); };
  host.addEventListener('pointerup', letGo); host.addEventListener('pointercancel', letGo);
  host.addEventListener('pointerleave', () => { tx = 0; if (pick && hot && mouse.matches) { hot = null; pick(null, 'over'); } go(); });
  return {
    show(model) { next = model; if (ready) { build(); go(); } },
    light(key) { hot = key; go(60); },
    turn(to) { aim.yaw = to; go(60); },
    destroy() { const at = holding.indexOf(model); if (at >= 0) holding.splice(at, 1); drop(); }
  };
}
