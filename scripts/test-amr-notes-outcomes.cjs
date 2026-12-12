const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {lineBands,decode}=require('../js/mascot/amr-note-reader.js');

test('offline reader assets match both pinned model versions and alphabets',()=>{
    const files=path.join(__dirname,'../js/vendor/amr-ocr');
    for(const [lang,num,sha] of [
        ['en',438,'b5f833dfc5d0eb71da397b4efa06ebeee9b431b690a47d6af40d77d8eabc557f'],
        ['arabic',749,'799113ebf267fbe742deb99eb36e8d42c9ddc5291ceacf92add41b4d52a59110']
    ]){
        const alphabet=JSON.parse(fs.readFileSync(path.join(files,lang+'.json'),'utf8'));
        assert.equal(alphabet.length,num);
        assert.equal(alphabet[0],'');
        assert.equal(alphabet.at(-1),' ');
        assert.equal(createHash('sha256').update(fs.readFileSync(path.join(files,lang+'.onnx'))).digest('hex'),sha);
    }
    const wasm=fs.readFileSync(path.join(files,'ort-wasm-simd-threaded.wasm'));
    assert.equal(wasm.readUInt32BE(0),0x0061736d);
});

test('blank paper yields no words, separate rows remain distinct in a shadow',()=>{
    const w=320,h=130,paper=new Uint8ClampedArray(w*h*4).fill(255);
    assert.deepEqual(lineBands(paper,w,h),[]);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const ink=(y>12&&y<39||y>83&&y<108)&&x>40&&x<200&&x%10<6;
        const i=4*(w*y+x);
        paper.fill(ink?20:248-x/4,i,i+3);
    }
    const bands=lineBands(paper,w,h);
    assert.equal(bands.length,2);
    assert.ok(bands[0][3]<bands[1][1]);
});
test('local recognition merges duplicate frames, keeps repeated characters and restores Arabic order',()=>{
    function read(alphabet,ids,rtl){
        const size=alphabet.length,data=new Float32Array(size*ids.length);
        ids.forEach((n,i)=>data[i*size+n]=.95);
        return decode({data,dims:[1,ids.length,size]},alphabet,rtl).text;
    }
    assert.equal(read(['','s','e'],[1,1,2,0,2,2],false),'see');
    assert.equal(read(['','م','ا','ل','س',' ','1','2'],[6,7,5,1,2,3,4],true),'سلام 12');
    assert.throws(()=>decode({dims:[1,4,3]},[''],false));
});
