/* Rebuild the shipped WebP cells from their authored Git sources. No image
 * transforms, pose detection, or extra assets are needed by the browser.
 * Usage: node scripts/register-amr-sprites.cjs [--check | --only=<atlas>]
 * Rebuilding uses sharp 0.35.5. The checksum check uses Node builtins alone.
 */
'use strict';
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const spec = require('./amr-head-registration.json');
const root = path.resolve(__dirname, '..');
const directory = 'assets/companion/';
const stamp = path.join(__dirname, 'amr-figure-hashes.json');
const [width, height] = spec.cell;
const stride = 7;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const dest = name => path.join(root, directory, name + '.webp');
// Native 384×512 artwork is shipped at its authored resolution. It has no
// historical 192×256 source to rebuild. Verify it with the same hash manifest.
const names = Object.keys(spec.atlases);
const checks = process.argv.includes('--check');
const only = process.argv.find(value => value.startsWith('--only='))?.slice(7);
const expected = fs.existsSync(stamp) ? JSON.parse(fs.readFileSync(stamp)) : {};
const registered = checks ? names.concat(Object.keys(expected).filter(key=>/^(life|executive|motion|tools)\//.test(key))) : names;
const sources = new Map();
const rest = new Map();
for (const [tool, [atlas, index]] of Object.entries(spec.restCells)) rest.set(atlas + '/' + index, 'tool-actions/' + tool);

function original(name) {
    if (!sources.has(name)) {
        const raw = execFileSync('git', ['show', spec.source + ':' + directory + name + '.webp'], { cwd:root, maxBuffer:8_000_000 });
        const sharp = require('sharp');
        sources.set(name, sharp(raw).ensureAlpha().raw().toBuffer({resolveWithObject:true}));
    }
    return sources.get(name);
}

function tileOf({data, info}, index) {
    const out = Buffer.alloc(width * height * 4);
    const left = (index % (info.width / width)) * width;
    const top = Math.floor(index / (info.width / width)) * height;
    for (let y = 0; y < height; y++) {
        const first = ((top + y) * info.width + left) * 4;
        data.copy(out, y*width*4, first, first + width*4);
    }
    return out;
}

function bounds(tile) {
    let l = width, r = 0, t = height, b = 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        if (tile[(y*width+x)*4+3] < 8) continue;
        l=Math.min(l,x); r=Math.max(r,x); t=Math.min(t,y); b=Math.max(b,y);
    }
    return [l-1,r+1,t-1,b+1];
}

// Interpolate on each axis separately. The center section is a similarity
// transform, including the entire head. Straight easels, rails and door edges
// remain straight. The shoulders and the prop under either hand share a map.
function inverse(length, source, result) {
    let seg = 0;
    const samples = new Float32Array(length);
    for (let x = 0; x < length; x++) {
        while (seg + 2 < result.length && x > result[seg+1]) seg++;
        const t = (x-result[seg]) / Math.max(.01,result[seg+1]-result[seg]);
        samples[x] = source[seg] + (source[seg+1]-source[seg])*t;
    }
    return samples;
}

function register(tile, atlas, index) {
    // Eye axis center, crown, jaw, temple width, sole, original and desired
    // crown-to-sole heights. Units refer to one 192×256 source cell.
    const row = Buffer.from(spec.atlases[atlas], 'base64').subarray(index*stride);
    const [cx, crown, jaw, temple, sole, originalHeight, bodyHeight] = row;
    const [leftEdge,rightEdge,topEdge,bottomEdge] = bounds(tile);
    if (atlas === 'amr-character' && index === 0) return tile;
    const k = spec.templeWidth / temple;
    const left = Math.min(leftEdge,cx-temple*.58-1);
    const right = Math.max(rightEdge,cx+temple*.58+1);
    const innerL = cx-temple*.58, innerR = cx+temple*.58;
    const available = width-8;
    const sideScale = Math.min(k,(available-(innerR-innerL)*k) / ((innerL-left)+(right-innerR)));
    const leftSpan = (innerL-left)*sideScale + (cx-innerL)*k;
    const rightSpan = (right-innerR)*sideScale + (innerR-cx)*k;
    const destX = clamp(cx,4+leftSpan,width-4-rightSpan);
    const xs = inverse(width, [left,innerL,innerR,right],
        [destX-leftSpan,destX+(innerL-cx)*k,destX+(innerR-cx)*k,destX+rightSpan]);

    const top = Math.min(topEdge,crown-1), foot = Math.max(sole,jaw+10);
    const bottom = Math.max(bottomEdge,foot+1);
    const headH = (jaw-crown)*k, over = crown-top, under = bottom-foot;
    const originalPoseHeight = Math.max(1,foot-crown);
    const target = Math.max(headH+10, Math.min(bodyHeight + (originalPoseHeight-originalHeight),height-8-(over+under)*.65));
    const destFoot = clamp(foot,4+target+over*.65,height-4-under*.65);
    const destCrown = destFoot-target;
    const ys = inverse(height, [top,crown,jaw,foot,bottom],
        [destCrown-Math.min(over*k,destCrown-3),destCrown,destCrown+headH,destFoot,destFoot+Math.min(under*k,height-3-destFoot)]);
    const out = Buffer.alloc(tile.length);
    for (let y = 1; y < height-1; y++) {
        const sy=ys[y], iy=Math.floor(sy), v=sy-iy;
        if (iy < 0 || iy+1 >= height) continue;
        for (let x = 1; x < width-1; x++) {
            const sx=xs[x], ix=Math.floor(sx), u=sx-ix;
            if (ix < 0 || ix+1 >= width) continue;
            const p=(iy*width+ix)*4, q=((y*width)+x)*4;
            const a00=tile[p+3]*(1-u)*(1-v), a10=tile[p+7]*u*(1-v);
            const a01=tile[p+4*width+3]*(1-u)*v, a11=tile[p+4*width+7]*u*v;
            const alpha = a00+a10+a01+a11;
            if (alpha<.5) continue;
            out[q+3] = Math.round(alpha);
            for (let c=0;c<3;c++) out[q+c]=Math.round(
                (tile[p+c]*a00 + tile[p+4+c]*a10 + tile[p+4*width+c]*a01 + tile[p+4*width+4+c]*a11) / alpha);
        }
    }
    return out;
}

async function compile(name) {
    const source = await original(name);
    const cols=source.info.width/width, rows=source.info.height/height;
    if (cols*rows*stride !== Buffer.from(spec.atlases[name],'base64').length) throw new Error('Frame count: '+name);
    const out = Buffer.alloc(source.data.length);
    for (let i=0;i<rows*cols;i++) {
        const swap = rest.get(name + '/' + i);
        const tile = swap ? tileOf(await original(swap),0) : tileOf(source,i);
        const pixels = register(tile,swap || name,swap ? 0 : i);
        const ox=(i%cols)*width, oy=Math.floor(i/cols)*height;
        for (let y=0;y<height;y++) pixels.copy(out,((oy+y)*source.info.width+ox)*4,y*width*4,(y+1)*width*4);
    }
    const image=await require('sharp')(out,{raw:{width:source.info.width,height:source.info.height,channels:4}})
        .webp({quality:88,alphaQuality:100,effort:4}).toBuffer();
    fs.writeFileSync(dest(name),image);
    expected[name]=sha(image);
    // Do not retain hundreds of uncompressed RGBA atlases while exporting.
    if (!Object.values(spec.restCells).some(([atlas])=>atlas===name)) sources.delete(name);
}

async function main() {
    if (only && !registered.includes(only)) throw new Error('Unknown atlas: '+only);
    const queue=registered.filter(n=>!only || n===only);
    if (checks) {
        const actual = fs.readdirSync(path.join(root,directory),{recursive:true}).filter(p=>p.endsWith('.webp')).map(p=>p.replaceAll('\\','/').slice(0,-5)).sort();
        if (JSON.stringify(actual)!==JSON.stringify([...registered].sort())) throw new Error('Unregistered or missing atlas');
        for (const n of queue) if (sha(fs.readFileSync(dest(n))) !== expected[n]) throw new Error('Unexpected atlas contents: '+n);
    } else {
        await Promise.all(Array.from({length:4},async()=>{
            for (;;) { const n=queue.shift(); if (!n) return; await compile(n); }
        }));
        fs.writeFileSync(stamp,JSON.stringify(Object.fromEntries(Object.entries(expected).sort()),null,2)+'\n');
    }
    console.log((checks?'Checked ':'Registered ')+(only || registered.length+' atlases')+
        (checks?' against the figure hash manifest.':' against source '+spec.source.slice(0,8)+'.'));
}
main().catch(err=>{ console.error(err.message); process.exitCode=1; });
