/* Entirely on-device, one invocation per reader. The caller terminates the
   worker after use. No image, extracted text or telemetry goes over the wire. */
'use strict';
function lineBands(pixels,w,h) {
    // Subtract a local paper estimate, so a shadow across a phone photo
    // doesn't become a single huge block. Ignore long notebook rules.
    const gray=new Uint8Array(w*h),stride=w+1;
    const sums=new Uint32Array(stride*(h+1));
    for(let y=0;y<h;y++){
        let total=0;
        for(let x=0;x<w;x++){
            const i=y*w+x,k=i*4;
            const ink=gray[i]=(pixels[k]*3+pixels[k+1]*6+pixels[k+2])/10;
            total+=ink;
            sums[(y+1)*stride+x+1]=total+sums[y*stride+x+1];
        }
    }
    const rows=[],radius=Math.max(9,Math.round(w/45)),threshold=Math.max(2,w*.002);
    for(let y=0;y<h;y++){
        const top=Math.max(0,y-radius),bottom=Math.min(h,y+radius+1);
        let count=0,left=w,right=0;
        for(let x=0;x<w;x++){
            const lo=Math.max(0,x-radius),hi=Math.min(w,x+radius+1);
            const mean=(sums[bottom*stride+hi]-sums[top*stride+hi]-sums[bottom*stride+lo]+sums[top*stride+lo])/((bottom-top)*(hi-lo));
            if(gray[y*w+x]<mean-30){
                left=Math.min(left,x);right=x;count++;
            }
        }
        if(count>=threshold&&count<w*.78)rows.push({left,right,y});
    }
    const bands=[];
    for(const p of rows){
        const last=bands.at(-1);
        if(!last||p.y-last.bottom>Math.max(3,Math.round(w/200)))bands.push({left:p.left,right:p.right,top:p.y,bottom:p.y});
        else{
            last.left=Math.min(last.left,p.left);last.right=Math.max(last.right,p.right);last.bottom=p.y;
        }
    }
    return bands.filter(b=>b.bottom-b.top>=Math.max(4,h/310)&&b.right-b.left>=6)
        .map(b=>{
            const pad=Math.max(3,Math.round((b.bottom-b.top)*.19));
            return [Math.max(0,b.left-pad),Math.max(0,b.top-pad),Math.min(w,b.right+pad+1),Math.min(h,b.bottom+pad+1)];
        });
}
function tensor(pixels,w,box) {
    const [x,y,r,b]=box;
    const content=Math.min(1600,Math.ceil(48*(r-x)/(b-y)));
    const width=Math.max(320,Math.ceil(content/32)*32),plane=48*width;
    const input=new Float32Array(3*plane);
    for(let j=0;j<48;j++)for(let i=0;i<content;i++){
        const xx=x+Math.floor((i+.5)*(r-x)/content),yy=y+Math.floor((j+.5)*(b-y)/48);
        const k=4*(yy*w+xx);
        for(let c=0;c<3;c++)input[c*plane+j*width+i]=pixels[k+2-c]/127.5-1;
    }
    return new ort.Tensor('float32',input,[1,3,48,width]);
}
function decode(result,alphabet,arabic) {
    const [batch,steps,size]=result.dims;
    if(batch!==1||size!==alphabet.length)throw Error('Wrong alphabet');
    const scores=result.data;
    let last=-1,text='',sum=0,count=0;
    for(let k=0;k<steps;k++){
        let best=0;
        for(let j=1;j<size;j++)if(scores[k*size+j]>scores[k*size+best])best=j;
        if(best&&best!==last){
            text+=alphabet[best];sum+=scores[k*size+best];count++;
        }
        last=best;
    }
    if(arabic&&/[\u0600-\u06ff\ufb50-\ufeff]/.test(text))
        text=(text.match(/[A-Za-z0-9٠-٩.,:+%/-]+|./gu)||[]).reverse().join('').normalize('NFKC');
    return {text:text.trim(),quality:sum/(count||1)};
}
if(typeof module!=='undefined')module.exports={lineBands,decode};
else self.onmessage=async({data:{pixels,width,height,lang}})=>{
    try{
        if(!['en','arabic'].includes(lang)||pixels.length!==width*height*4||width>1600||height>1600)throw Error('Size');
        const boxes=lineBands(pixels,width,height);
        if(!boxes.length)return postMessage({done:true,lines:[]});
        if(boxes.length>32)return postMessage({error:'Too many lines. Take a closer photo of one section.'});
        const root=new URL('../vendor/amr-ocr/',self.location.href).href;
        importScripts(root+'ort.wasm.min.js');
        ort.env.wasm.wasmPaths=root;
        ort.env.wasm.numThreads=1;
        ort.env.logLevel='error';
        const [alphabet,reader]=await Promise.all([
            fetch(root+lang+'.json').then(r=>r.json()),
            ort.InferenceSession.create(root+lang+'.onnx',{executionProviders:['wasm'],logSeverityLevel:3})
        ]);
        const lines=[];
        for(const [i,box] of boxes.entries()){
            postMessage({line:i+1,total:boxes.length});
            const output=await reader.run({[reader.inputNames[0]]:tensor(pixels,width,box)});
            const result=decode(output[reader.outputNames[0]],alphabet,lang==='arabic');
            if(result.text&&result.quality>.28)lines.push(result);
        }
        await reader.release();
        postMessage({done:true,lines});
    }catch{postMessage({error:'The offline reader could not start. Check your connection or type the note.'});}
};
