// Ray-march the scenes in scenes.mjs into relief maps, then print the plates.
//   node scripts/art/bake.mjs [name ...] [--quick] [--prints] [--out=dir]
// --prints keeps the reliefs and only prints the plates and proofs again, after a change to the ink.
// Scenes marked still, such as the storeys of the bank, are only printed.
// A proof is the scene at 56 pixels wide, kept inside series-art.css so that it shows from the first paint.
// Needs Playwright with Chromium. It is not a dependency of the site or its build.
// A relief is six grey panels in one image: normal x, normal y, depth, light
// that reaches the surface, gold, and coverage. js/series-art.js inks it live.
import {createRequire} from 'node:module';
import {mkdirSync, writeFileSync, readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {scenes, library, worlds, settings} from './scenes.mjs';
const require = createRequire(import.meta.url);
const {chromium} = require('playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const args = process.argv.slice(2), quick = args.includes('--quick'), prints = args.includes('--prints');
const out = args.find(a => a.startsWith('--out='))?.slice(6) || root + 'assets/plates';
const names = args.filter(a => !a.startsWith('--'));
const list = names.length ? names : Object.keys(scenes);
mkdirSync(out, {recursive: true});

const near3 = v => v.map(n => n.toFixed(3));
const figures = list => list.map(([x, z, turn, tall, who, y = 0]) => `{vec3 o=e-vec3(${near3([x, y, z])}); const float H=${tall.toFixed(3)}; float b=length(o-vec3(0,H*.5,0))-H*.68; if(b<.25){o.xz*=rot(${turn.toFixed(3)}); b=person(o/H,${who.toFixed(3)})*H*.8;} d=min(d,b);}`).join('\n  ');
const shader = (s, set = {}) => `#version 300 es
precision highp float; precision highp int; uniform vec2 size,origin; uniform vec3 eye,target; uniform float fov,near,far; layout(location=0) out vec4 A; layout(location=1) out vec4 B;
const vec3 SUN=vec3(${near3(s.cam.sun || [-.62, .72, .5])}); const bool HERO=${!!s.hero}, WORLD=${!!set.world}, MARKS=${!!(set.world || set.marks)}; const float EDGE=${set.world ? '44.' : '0.'};
${library}
${worlds}
// Turn a point to face the reader, with the subject at the origin.
vec3 view(vec3 p){const float c=${Math.cos((s.front || s.cam).az).toFixed(5)},s=${Math.sin((s.front || s.cam).az).toFixed(5)}; p.xz-=vec2(${near3([(s.front || s.cam).target[0], (s.front || s.cam).target[2]])}); return vec3(c*p.x-s*p.z,p.y,s*p.x+c*p.z);}
${s.helpers || ''}
vec2 subject(vec3 p){${s.map}}
float crowd(vec3 e){float d=1e3; ${figures(set.people || [])} return d;}
vec2 place(vec3 e){${set.world ? 'return ' + set.world + ';' : 'return vec2(1e3,0);'}}
float skin(vec3 p,vec3 e,vec3 n){${s.skin || 'return 1.;'}}
vec2 map(vec3 p){vec3 e=view(p); vec2 r=subject(p); r=U(r,S(crowd(e))); ${set.world ? 'r=U(r,place(e));' : ''} return r;}
float M(vec3 p){return map(p).x;}
vec3 nrm(vec3 p,float e){vec2 k=vec2(1,-1);return normalize(k.xyy*M(p+k.xyy*e)+k.yyx*M(p+k.yyx*e)+k.yxy*M(p+k.yxy*e)+k.xxx*M(p+k.xxx*e));}
void main(){
  vec2 uv=(gl_FragCoord.xy+origin-size*.5)/size.y; vec3 f=normalize(target-eye),r=normalize(cross(vec3(0,1,0),f)),u=cross(f,r);
  vec3 rd=normalize(f+(uv.x*r+uv.y*u)*2.*tan(fov*.5)); float t=near*.6; vec2 h; float px=2.*tan(fov*.5)/size.y; bool hit=false; float limit=max(far*1.25,EDGE);
  for(int i=0;i<300;i++){h=map(eye+rd*t); if(h.x<px*t*.6){hit=true;break;} t+=h.x*.8; if(t>limit)break;}
  if(!hit&&h.x<px*t*3.)hit=true;
  if(!hit||t>limit){A=vec4(0,0,0,1);B=vec4(0);return;}
  vec3 p=eye+rd*t,n=nrm(p,max(px*t*.8,.0012)); vec3 l=normalize(r*SUN.x+u*SUN.y-f*SUN.z); vec3 e=view(p);
  float ao=0.,w=1.; for(int i=1;i<6;i++){float d=.035*float(i*i); ao+=w*(d-M(p+n*d)); w*=.62;} ao=clamp(1.-1.5*ao,0.,1.);
  float sh=1.,s=.03; for(int i=0;i<44;i++){float d=M(p+n*.012+l*s); sh=min(sh,.5+.5*d/(.05*s)); if(sh<0.)break; s+=clamp(d,.015,.35); if(s>(HERO?3.:9.))break;} sh=max(sh,0.); sh=sh*sh*(3.-2.*sh);
  bool ground=p.y<.03&&n.y>.9; bool around=WORLD&&place(e).x<min(subject(p).x,crowd(e))+.002; float seen=1.,dim=1.; float q=length(e.xz);
  // The subject stands in a pool of light. Everything behind it falls back into the air.
  float air=WORLD?smoothstep(far*.8,34.,t):0.;
  if(WORLD){ if(around) dim=mix(.74,.34,sqrt(air))*(e.x>0.?.7:1.); else if(ground) dim=.8*mix(1.,.42,smoothstep(1.8,6.5,q)); }
  else if(!HERO&&ground){ seen=1.-smoothstep(2.3,4.9,q); dim=.62; }
  if(HERO&&n.y>.93) dim=.5;
  if(h.y<.5) dim*=MARKS&&(e.x<0.||p.y<.2||${set.marks !== 'stone'})?marks(e,n,HERO?p.y<.2&&n.y>.9:ground,around||(HERO&&${set.marks !== 'metal'})):1.; dim*=skin(p,e,n);
  // Near things keep most of the depth range, so their outlines stay crisp.
  float deep=WORLD?(t<far?mix(1.,.34,clamp((t-near)/(far-near),0.,1.)):.34*exp(-(t-far)/11.)):clamp((far-t)/(far-near),0.,1.);
  A=vec4(dot(n,r),dot(n,u),deep,ao*(.46+.54*sh)*dim); B=vec4(h.y,seen*(WORLD||${!!s.cut}?1.:1.-smoothstep(far*.85,far*1.15,t)),0,1);
}`;

// Keep only the picture itself. The colour profile around it is larger than the proof.
function bare(url) {
  const file = Buffer.from(url.split(',')[1], 'base64'), at = file.indexOf('VP8 ', 12), size = file.readUInt32LE(at + 4), picture = file.subarray(at, at + 8 + size + size % 2);
  const head = Buffer.from('RIFF0000WEBP'); head.writeUInt32LE(picture.length + 4, 4);
  return 'data:image/webp;base64,' + Buffer.concat([head, picture]).toString('base64');
}
const jobs = [...list], proofs = {}; let failed = 0;
// One browser each: a browser draws everything on a single thread, so sharing one gains nothing.
async function worker() {
  const browser = await chromium.launch(), page = await browser.newPage();
  page.on('pageerror', e => console.error(e.message));
  await page.setContent('<canvas></canvas>');
  await page.addScriptTag({content: readFileSync(root + 'js/series-art.js', 'utf8')});
  while (jobs.length) {
    const name = jobs.shift(), scene = scenes[name], started = Date.now();
    const [w, h] = scene.size || (scene.hero ? [1920, 1050] : [1760, 800]);
    const scale = quick ? .4 : 1;
    try {
      const made = await page.evaluate(async ({src, cam, w, h, ss, hero, crop, still, print, relief: old}) => {
        const size = print || (hero ? {fill: .5, width: 1080, height: 590} : {width: 840, height: 560});
        // Lists show the plates at about a hundred pixels on a phone, so those get a print of their own with coarser lines.
        const small = image => crop ? SeriesArt.print(image, {...print, width: Math.round(print.width * .6), height: Math.round(print.height * .6), lines: Math.round(print.lines * .7)}) : print || hero ? '' : SeriesArt.print(image, {width: 360, height: 240, fill: .42, lines: 62});
        const phone = image => {
          if (crop || print) return '';
          const W = (image.naturalWidth || image.width) / 2, H = (image.naturalHeight || image.height) / 3, a = Math.round(W * .6), b = Math.round(H * .6), c = document.createElement('canvas'), p = c.getContext('2d');
          c.width = a * 2; c.height = b * 3; p.imageSmoothingQuality = 'high';
          for (let i = 0; i < 6; i++) p.drawImage(image, i % 2 * W, (i >> 1) * H, W, H, i % 2 * a, (i >> 1) * b, a, b);
          return c.toDataURL('image/webp', .68);
        };
        const load = async src => { const image = new Image(); image.src = src; await image.decode(); return image; };
        const proofOf = async image => {
          const full = await load(SeriesArt.print(image, {fill: size.fill, width: Math.round(560 * w / h), height: 560, zoom: 1}));
          const c = document.createElement('canvas'), p = c.getContext('2d'); c.width = 56; c.height = Math.round(56 * h / w);
          p.imageSmoothingQuality = 'high'; p.drawImage(full, 0, 0, c.width, c.height); return c.toDataURL('image/webp', .6);
        };
        if (old) { const image = await load(old); return {plate: SeriesArt.print(image, size), small: small(image), phone: phone(image), proof: await proofOf(image)}; }
        const c = document.createElement('canvas'), g = c.getContext('webgl2'); if (!g.getExtension('EXT_color_buffer_float')) throw Error('no float targets');
        const W = w * ss, H = h * ss, prog = g.createProgram();
        for (const [type, text] of [[g.VERTEX_SHADER, '#version 300 es\nvoid main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0,1);}'], [g.FRAGMENT_SHADER, src]]) {
          const s = g.createShader(type); g.shaderSource(s, text); g.compileShader(s);
          if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(s)); g.attachShader(prog, s);
        }
        g.linkProgram(prog); if (!g.getProgramParameter(prog, g.LINK_STATUS)) throw Error(g.getProgramInfoLog(prog)); g.useProgram(prog);
        const T = 180, fb = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, fb);
        for (let i = 0; i < 2; i++) { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA32F, T, T); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0 + i, g.TEXTURE_2D, t, 0); }
        g.drawBuffers([g.COLOR_ATTACHMENT0, g.COLOR_ATTACHMENT1]); g.viewport(0, 0, T, T);
        const u = (n, ...v) => g['uniform' + v.length + 'f'](g.getUniformLocation(prog, n), ...v);
        const [x, y, z] = cam.target, ce = Math.cos(cam.el);
        // A crop is measured in hundredths of the full picture's height, from the middle of its top edge.
        const tall = crop ? H * 100 / (crop[3] - crop[1]) : H, wide = crop ? 0 : W, left = crop ? crop[0] / 100 * tall : 0, below = crop ? tall - crop[3] / 100 * tall : 0;
        u('size', wide, tall); u('target', x, y, z); u('eye', x + cam.dist * Math.sin(cam.az) * -ce, y + cam.dist * Math.sin(cam.el), z - cam.dist * Math.cos(cam.az) * ce);
        u('fov', cam.fov * Math.PI / 180); u('near', cam.near); u('far', cam.far);
        const sum = new Float32Array(w * h * 6), a = new Float32Array(T * T * 4), b = new Float32Array(T * T * 4);
        for (let oy = 0; oy < H; oy += T) for (let ox = 0; ox < W; ox += T) {
          u('origin', ox + left, oy + below); g.drawArrays(g.TRIANGLES, 0, 3);
          g.readBuffer(g.COLOR_ATTACHMENT0); g.readPixels(0, 0, T, T, g.RGBA, g.FLOAT, a); g.readBuffer(g.COLOR_ATTACHMENT1); g.readPixels(0, 0, T, T, g.RGBA, g.FLOAT, b);
          for (let j = 0; j < T && oy + j < H; j++) for (let i = 0; i < T && ox + i < W; i++) {
            const k = (j * T + i) * 4, d = ((h - 1 - Math.floor((oy + j) / ss)) * w + Math.floor((ox + i) / ss)) * 6;
            sum[d] += a[k]; sum[d + 1] += a[k + 1]; sum[d + 2] += a[k + 2]; sum[d + 3] += a[k + 3]; sum[d + 4] += b[k]; sum[d + 5] += b[k + 1];
          }
        }
        const atlas = document.createElement('canvas'); atlas.width = w * 2; atlas.height = h * 3; const q = atlas.getContext('2d'), im = q.createImageData(w * 2, h * 3);
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let k = 0; k < 6; k++) {
          let v = sum[(j * w + i) * 6 + k] / (ss * ss); if (k < 2) v = v * .5 + .5;
          const o = ((Math.floor(k / 2) * h + j) * w * 2 + (k % 2) * w + i) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = Math.round(Math.min(1, Math.max(0, v)) * 255); im.data[o + 3] = 255;
        }
        q.putImageData(im, 0, 0); g.getExtension('WEBGL_lose_context').loseContext();
        // The busiest scenes give up a little quality to stay near half a megabyte.
        let quality = hero ? .6 : .68, relief; do { relief = atlas.toDataURL('image/webp', quality); quality -= .05; } while (relief.length * .75 > 540e3 && quality > .3);
        const plate = SeriesArt.print(atlas, size);
        return {relief: crop || still ? '' : relief, plate, small: small(atlas), phone: still ? '' : phone(atlas), proof: crop || still ? '' : await proofOf(atlas)};
      }, {src: shader(scene, settings[name]), cam: scene.cam, w: Math.round(w * scale), h: Math.round(h * scale), ss: quick ? 1 : 2, hero: !!scene.hero, crop: scene.crop, still: !!scene.still, print: scene.print,
        relief: prints && !scene.still ? 'data:image/webp;base64,' + readFileSync(out + '/' + name + '-relief.webp', 'base64') : ''});
      const save = (file, url) => { const data = Buffer.from(url.split(',')[1], 'base64'); writeFileSync(out + '/' + file, data); return Math.round(data.length / 1024) + ' KB'; };
      if (made.proof) proofs[name] = bare(made.proof);
      console.log(name, 'relief', made.relief ? save(name + '-relief.webp', made.relief) : scene.still ? 'not needed' : 'kept', 'print', scene.hero && !scene.print && (!quick || prints) ? 'not needed' : save(name + '.webp', made.plate), made.small ? 'small ' + save(name + '-small.webp', made.small) : '', made.phone ? 'phone ' + save(name + '-relief-small.webp', made.phone) : '', Math.round((Date.now() - started) / 1000) + 's');
    } catch (e) { failed++; console.error(name, e.message.slice(0, 700)); }
  }
  await browser.close();
}
await Promise.all(Array.from({length: 3}, worker));
if (!quick && out === root + 'assets/plates') {
  const file = root + 'assets/series-art.css', css = readFileSync(file, 'utf8'), rule = /^\.art-field:has\(\[data-relief="([\w-]+)"\]\) \{ --proof:url\((.*)\); \}\n/gm;
  for (const [, name, url] of css.matchAll(rule)) proofs[name] ??= url;
  const rules = Object.keys(scenes).filter(name => proofs[name]).map(name => `.art-field:has([data-relief="${name}"]) { --proof:url(${proofs[name]}); }\n`).join('');
  writeFileSync(file, css.replace(rule, '').replace('/* Proofs, written by scripts/art/bake.mjs */\n', head => head + rules));
}
process.exitCode = failed ? 1 : 0;
