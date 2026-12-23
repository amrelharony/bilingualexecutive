/* Run with node scripts/check-amr-quality.cjs. CI uses only Node built-ins.
   Add --pixels with sharp available for a source alpha and grip inspection. */
'use strict';
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {createHash}=require('node:crypto');
const {runInNewContext}=require('node:vm');
const root=join(__dirname,'..');
const spec=require('./amr-head-registration.json');
const hashes=require('./amr-figure-hashes.json');
const extras={
    'amr-repairs':'418078e04a0b7748640d91b22ed3ae260c41700ca508cbf2389f9924e4ce1a08',
    'amr-repairs-b':'8c9e8e4f2c59ee40f105f8616c30a5ca829d6ee385645be39f2503a5dcf57cc4',
    'amr-run':'afc355ab3bad5431d6df9d37b9e8c6cdc54e856df014967ffc7d10eb8369e688',
    // Pages opened before the standing figure arrived still ask for this one.
    rig10:'d797bc243975ba42560b37c270b8c170cd5b857207f0310bc96ad66751d806c5'
};
const read=name=>readFileSync(join(root,'js/mascot/amr-'+name+'.js'),'utf8');
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const sha=b=>createHash('sha256').update(b).digest('hex');
function library(){
    const window={navigator:{connection:{}},AmrLife:{mode:'balanced'}};
    const document={baseURI:'https://example.test/',addEventListener(){}};
    const env={window,document,navigator:window.navigator,URL,atob,Math,
        matchMedia:()=>({matches:false,addEventListener(){}}),IntersectionObserver:class{}};
    for(const name of ['scenes','actions','character','tool-choreography','props','proportions','studio',
            'moments','context','stories','packs']) runInNewContext(read(name),env,{filename:name});
    // Use actual installation hooks, including late registrations, without
    // exposing a scene registry or diagnostic flags to production visitors.
    runInNewContext(read('skeleton').replace('window.AmrSkeleton=',
        'window.physics={mesh,deform,transition,settle,followProp,render,fineMotion};window.AmrSkeleton='),env);
    runInNewContext(read('art').replace('window.AmrArt = {',
        'window.art={frames,clips,propTrack,demonstration};window.AmrArt = {'),env);
    const {art,AmrToolChoreography:director,AmrSkeleton:skeleton}=window;
    for (const tool of director.tools) art.demonstration(tool);
    const all=new Set(art.frames.values());
    for(const clip of art.clips.values()) for (const cell of clip.cells) all.add(cell);
    const cells=[...all].filter(c=>c.file);
    return {window,art,director,skeleton,cells,physics:window.physics};
}
function crop(cell,width,height) {
    const [x,y]=cell.position.split(' ').map(parseFloat);
    const w=width/cell.cols,h=w*4/3;
    return {left:Math.round((width-w)*x/100),top:Math.round((height-h)*y/100),w,h};
}
// The canvas registration map runs in both directions. Test the area that
// reaches the screen, including fine adjustments to atlas gutters.
function inverse(axis,value){
    if(!axis) return value;
    if(value<=axis[0][1])return axis[0][0];
    for(let n=1;n<axis.length;n++){
        const [x0,y0]=axis[n-1],[x1,y1]=axis[n];
        if(value<=y1) return x0+(x1-x0)*(value-y0)/(y1-y0);
    }
    return axis.at(-1)[0];
}
function inspectPixels({data,info},cell,rig,plan) {
    const {left,top,w,h}=crop(cell,info.width,info.height),k=w/192;
    const alpha=(x,y)=>data[((top+y)*info.width+left+x)*4+3];
    function visible([x,y],radius){
        const cx=Math.round(k*inverse(plan?.x,x)),cy=Math.round(k*inverse(plan?.y,y));
        for(let y=Math.max(0,cy-radius*k);y<=Math.min(h-1,cy+radius*k);y++){
            for(let x=Math.max(0,cx-radius*k);x<=Math.min(w-1,cx+radius*k);x++){
                if(alpha(x,y)>=128)return true;
            }
        }
        return false;
    }
    let area=0,topEdge=0,bottomEdge=0,leftEdge=0,rightEdge=0;
    const y0=Math.max(0,Math.round(k*inverse(plan?.y,0)));
    const y1=Math.min(h-1,Math.round(k*inverse(plan?.y,256))-1);
    const x0=Math.round(k*inverse(plan?.x,0)),x1=Math.round(k*inverse(plan?.x,192))-1;
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        if(alpha(x,y)<128)continue;
        area++;
        if(y===y0)topEdge++;
        if(y===y1)bottomEdge++;
        if(x===x0)leftEdge++;
        if(x===x1)rightEdge++;
    }
    const coverage=area/(w*h);
    const edges=[topEdge,bottomEdge,leftEdge,rightEdge].map(n=>n/k);
    const uncovered=[0,5,6,11,12].filter(i=>!visible(rig.p[i],i===0?5:8));
    return {coverage,edges,uncovered};
}
async function pixelSurvey(lib,sharp=require('sharp')){
    const sources=new Map(),results=[];
    for(const cell of lib.cells){
        const path=new URL(cell.url).pathname.slice(1);
        if(!sources.has(path))sources.set(path,new Map());
        sources.get(path).set(cell.frame,cell);
    }
    for(const [path,cells] of sources){
        const raw=await sharp(join(root,path)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
        for(const cell of cells.values()){
            if(film(cell)||living(cell))continue;
            const rig=lib.skeleton.bind(cell),plan=lib.window.AmrProportions.layout(cell.file,cell.index);
            results.push({frame:cell.frame,...inspectPixels(raw,cell,rig,plan)});
        }
    }
    return results;
}
// Signed area of both triangles at each 8px lattice cell. A negative or
// zero value would fold a hand, shoe or facial feature over its neighbour.
function inspectMesh(uv) {
    let min=Infinity,boundary=0,offset=0;
    for(let y=0;y<33;y++)for(let x=0;x<25;x++){
        const i=2*(y*25+x),abs=Math.max(Math.abs(uv[i]),Math.abs(uv[i+1]));
        if(!x||!y||x===24||y===32)boundary=Math.max(boundary,abs);
        offset=Math.max(offset,abs);
        if(x===24||y===32)continue;
        const u=8+uv[i+2]-uv[i],v=uv[i+3]-uv[i+1],w=uv[i+50]-uv[i],h=8+uv[i+51]-uv[i+1];
        const a=8+uv[i+52]-uv[i+50],b=uv[i+53]-uv[i+51],c=uv[i+52]-uv[i+2],d=8+uv[i+53]-uv[i+3];
        min=Math.min(min,u*h-v*w,a*d-b*c,u*d-v*c,a*h-b*w);
    }
    return {min,boundary,offset};
}
function dimensions(bytes){
    if(bytes.toString('ascii',0,4)!=='RIFF'||bytes.readUInt32LE(4)+8!==bytes.length ||
        bytes.toString('ascii',8,12)!=='WEBP') throw Error('Incomplete WebP');
    switch(bytes.toString('ascii',12,16)){
        case 'VP8X': return [bytes.readUIntLE(24,3)+1,bytes.readUIntLE(27,3)+1];
        case 'VP8 ': return [bytes.readUInt16LE(26)&16383,bytes.readUInt16LE(28)&16383];
        case 'VP8L': {
            const n=bytes.readUInt32LE(21);
            return [(n&16383)+1,((n>>>14)&16383)+1];
        }
        default: throw Error('Unknown WebP encoding');
    }
}
function atlasSizes(check){
    // An exact artwork baseline catches unreviewed replacements, including
    // changes to facial features. This cannot decide likeness in new art.
    const sizes=new Map();
    for(const [folder,map] of [['assets/companion/',hashes],['assets/',extras]]){
        for(const [name,digest] of Object.entries(map)){
            const path=folder+name+'.webp',bytes=readFileSync(join(root,path));
            check(sha(bytes)===digest,path,'Unreviewed artwork, compare face and costume with the portrait');
            sizes.set('/'+path,dimensions(bytes));
        }
    }
    return sizes;
}
// Films and the drawings of each tool are complete movements. They are shown
// as drawn, without a joint map. The living figure has parts of its own.
const film=cell=>/^(motion|tools)\//.test(cell?.file);
const living=cell=>cell?.atlas==='studio-rig';
function registration(lib,cell,sizes,check) {
    const id=cell.frame,rig=lib.skeleton.bind(cell);
    const size=sizes.get(new URL(cell.url).pathname);
    if(film(cell)){
        check(size?.[0]===1536&&size[1]===1024&&!rig,id,'A film needs eight 384 by 512 cells and no joints');
        return;
    }
    check(size && rig,id,'No matching atlas or skeleton');
    if(!size || !rig)return;
    const [width,height]=size;
    const {left,top,w,h}=crop(cell,width,height);
    const plan=lib.window.AmrProportions.layout(cell.file,cell.index);
    check(w===192||w===384,id,'Unsupported resolution');
    for(const [origin,length,limit,axis] of [[left,w,width,plan?.x],[top,h,height,plan?.y]]){
        if(!axis)continue;
        for(let i=1;i<axis.length;i++){
            const [a,b]=axis[i-1],[c,d]=axis[i];
            check(c>a && Math.round(d)>Math.round(b),id,'Collapsed registration segment');
        }
        const k=w/192;
        check(origin+axis[0][0]*k>=0 && origin+axis.at(-1)[0]*k<=limit,id,'Registration reads outside atlas');
    }
    check(left>=0&&top>=0&&left+w<=width&&top+h<=height,id,'Invalid crop');
    const {p,detail}=rig;
    check(p.length===13&&p.every(([x,y])=>x>=0&&x<192&&y>=0&&y<256),id,'Joint outside frame');
    const span=distance(...detail.eyes.map(e=>e.iris));
    check(span>spec.templeWidth*.23&&span<spec.templeWidth*.44,id,'Review head scale or eye registration');
    check(detail.eyes.every(e=>distance(e.iris,p[0])<=spec.templeWidth/2),id,'Eye outside head radius');
    // Bent knees and perspective are intentional. Use joint path lengths,
    // rather than imposing a standing silhouette on the seated drawings.
    for(const k of [0,1]){
        const leg=distance(p[7+k],p[9+k])+distance(p[9+k],p[11+k]);
        check(leg>=32&&leg<=140,id,'Review leg geometry');
    }
    check(detail.digits.length===10&&detail.digits.every(d=>!d.confidence||
        distance(d.tip,p[5+d.k])<=56),id,'Finger detached from hand');
    return rig;
}
function checkMotion(lib,id,rig,check,stats){
    const {skeleton,physics}=lib;
    const mesh=physics.mesh(rig),uv=new Float32Array(25*33*2);
    for(const x of [-1,1]){
        const motion={move:'press',side:x<0?'left':'right',level:1};
        const parts=skeleton.sample(rig,.91,.38,x,x,motion,'work',.2,x,.2,{angle:x*.04,dip:.2});
        check(parts.every(([a,b,u,v])=>Math.abs(a*a+b*b-1)<1e-7&&Number.isFinite(u+v)),id,'Nonrigid joint');
        if(!rig.free)check(parts[4]===parts[8]&&parts[8]===parts[16],id,'Hand slips off the prop');
        if(!rig.gait&&!rig.air)check([11,19].every(i=>parts[i].every((n,j)=>n===(j?0:1))),id,'Sliding boot');
        physics.deform(mesh,parts,uv);
        const {min,offset,boundary}=inspectMesh(uv);
        check(min>0&&offset<=4.25&&boundary===0,id,'Skin fold or boundary drift');
        stats.minimumArea=Math.min(stats.minimumArea,min);
        stats.poses++;
    }
}
function checkClip(lib,id,clip,check,stats,tool){
    const {cells,timing,still,loop}=clip;
    check(cells[still]&&timing.length===cells.length&&Number.isInteger(loop)&&loop>=-1&&loop<cells.length,id,'Missing key or loop');
    const studio=living(cells[0]);
    check(timing.every(ms=>Number.isFinite(ms)&&ms>=(studio?1:40)),id,'Key shorter than display budget');
    // While something is being worked out he waits for as long as it takes.
    if(tool && loop!==-1){
        check(tool.phase==='calculating'&&cells.every(film),id,'Only waiting may repeat');
    } else if(tool){
        const total=timing.reduce((a,b)=>a+b,0);
        const budget=tool.input ? tool.mode==='playful'?1110:1000 : 3510;
        check(total<=budget,id,'Tool response overstays its display window');
        // One calm act is a hand that arrives, works and lets go again.
        check(tool.mode==='playful'||cells.length<=5,id,'Too many keys in calm mode');
    }
    if(studio){stats.studio++;return;}
    if(cells.every(cell=>film(cell)||living(cell)))return;
    let from=loop!==-1?lib.skeleton.bind(cells.at(-1)):null;
    for(let i=0;i<cells.length;i++){
        const to=lib.skeleton.bind(cells[i]);
        check(to,id,'Missing illustrated cell');
        if(i||from){
            stats.transitions++;
            const delta=lib.physics.transition(from,to);
            if(delta) {
                check(Math.hypot(delta.headX+delta.x,delta.headY+delta.y)<2.4 &&
                      Math.hypot(delta.gripX,delta.gripY)<2.2,id,'Transition overshoot');
                check(!lib.physics.settle(delta,timing[i],timing[i]),id,'Transition exceeds cell time');
            }
        }
        from=to;
    }
}
function audit(lib=library()){
    const issues=[],check=(pass,id,why)=>{if(!pass)issues.push(id+' — '+why);};
    const {window,cells,art,director}=lib;
    const sizes=atlasSizes(check),unique=new Map();
    const stats={sheets:sizes.size,entries:cells.length,bindings:0,poses:0,minimumArea:Infinity,
        clips:art.clips.size,studio:0,tools:director.tools.length,plans:0,transitions:0};
    check(window.AmrProportions.master.temple===spec.templeWidth,'master','Reference changed');
    for(const cell of cells){
        const rig=registration(lib,cell,sizes,check);
        if(rig)unique.set(rig.file+':'+rig.slot,rig);
    }
    stats.bindings=unique.size;
    for(const [id,rig] of unique) checkMotion(lib,id,rig,check,stats);
    for(const [id,clip] of art.clips) checkClip(lib,id,clip,check,stats);
    const phases=['start','work','edit','invalid','calculating','first','same','preview','worse','changed','improved'];
    for(const mode of ['balanced','playful','professional','quiet']){
        window.AmrLife.mode=mode;
        for(const tool of director.tools)for(const phase of phases){
            const input=['start','work','edit','invalid','calculating'].includes(phase);
            const tone=phase==='improved'?'positive':phase==='worse'?'caution':'neutral';
            const clip=art.propTrack(tool,input?'tool-input':'tool-result',tone,{tool,phase,tone});
            checkClip(lib,[tool,phase,mode].join('/'),clip,check,stats,{input,mode,phase});
            stats.plans++;
        }
    }
    stats.minimumArea=Number(stats.minimumArea.toFixed(3));
    return {stats,issues};
}
async function main(){
    const lib=library(),{stats,issues}=audit(lib);
    if(process.argv.includes('--pixels')){
        const survey=await pixelSurvey(lib);
        stats.alphaChecks=survey.length;
        for(const {frame,coverage,edges,uncovered} of survey){
            if(edges.some(Boolean))issues.push(frame+' — clipped edge (top, bottom, left, right) '+edges.join(','));
            if(uncovered.length)issues.push(frame+' — empty joint '+uncovered.join(','));
            if(coverage<.15||coverage>.75)issues.push(frame+' — unexpected silhouette coverage '+coverage);
        }
    }
    console.log(JSON.stringify({stats,issues},null,2));
    if(issues.length)process.exitCode=1;
}
module.exports={library,audit,pixelSurvey,inspectMesh,registration};
if(require.main===module) main().catch(error=>{console.error(error.message);process.exitCode=1;});
