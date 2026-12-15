// Run from an empty scratch directory after installing playwright-core and
// local Chrome. No speaker, microphone, real browser profile or external host.
// npm install --ignore-scripts --no-save playwright-core@1.65.1
// node "<checkout>/scripts/build-amr-voice-sample.mjs"
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const { chromium } = createRequire(resolve('amr-preview.cjs'))('playwright-core');
const voice = new URL('../assets/amr-voice/',import.meta.url);
const input = 'Hi, I’m Amr. Let’s take a look at your results together.';
const counts = new Map();
const server = createServer(async (req,res)=>{
  if (req.url === '/') {
    res.setHeader('Content-Type','text/html');
    return res.end('<!doctype html><title>Local voice rendering</title>');
  }
  const file = /^\/assets\/amr-voice\/([\w.-]+\.(?:js|mjs|bin|gz|wav))(?:\?.*)?$/.exec(req.url)?.[1];
  if (!file) return res.writeHead(404).end();
  try {
    const data = await readFile(new URL(file,voice));
    counts.set(file,(counts.get(file)||0)+1);
    res.writeHead(200,{
      'Content-Type':file.endsWith('js')?'text/javascript':file.endsWith('.wav')?'audio/wav':'application/octet-stream',
      'Content-Length':data.length
    }).end(data);
  } catch { res.writeHead(404).end(); }
});

function pcm(samples) {
  const out = Buffer.alloc(44+2*samples.length);
  out.write('RIFF',0); out.writeUInt32LE(out.length-8,4);
  out.write('WAVEfmt ',8); out.writeUInt32LE(16,16);
  out.writeUInt16LE(1,20); out.writeUInt16LE(1,22);
  out.writeUInt32LE(24000,24); out.writeUInt32LE(48000,28);
  out.writeUInt16LE(2,32); out.writeUInt16LE(16,34);
  out.write('data',36); out.writeUInt32LE(out.length-44,40);
  samples.forEach((s,i)=>out.writeInt16LE(Math.round(Math.min(1,Math.max(-1,s))*32767),44+i*2));
  return out;
}

await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try {
  browser = await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.evaluate(()=>{
    window.restart=()=>{
      window.worker?.terminate();
      window.worker = new Worker('assets/amr-voice/worker.js?v=1',{type:'module'});
    };
    window.render = (id,text)=>new Promise((resolve,reject)=>{
      let progress=0;
      const timer=setTimeout(()=>reject(Error('Voice render timeout')),180000);
      const receive = ({data})=>{
        if (id!==data.id) return;
        if ('progress' in data) {
          if (data.progress<progress || data.progress>100) reject(Error('Invalid download progress'));
          progress=data.progress;
          return;
        }
        clearTimeout(timer);
        worker.removeEventListener('message',receive);
        if (data.error) return reject(Error(data.error));
        const s=data.samples;
        if (data.rate!==24000 || !(s instanceof Float32Array) || !s.every(Number.isFinite) ||
          s.length<24000 || !s.some(x=>Math.abs(x)>.02)) return reject(Error('Invalid voice samples'));
        resolve(id===1?Array.from(s):s.length);
      };
      worker.addEventListener('message',receive);
      worker.postMessage({id,text});
    });
    restart();
  });
  const samples = await page.evaluate(text=>render(1,text),input);
  const wav=pcm(samples);
  await writeFile(new URL('sample.wav',voice),wav);
  const check = await page.evaluate(async()=>{
    const r=await fetch('assets/amr-voice/sample.wav');
    const audio = new OfflineAudioContext(1,24000,24000);
    const decoded = await audio.decodeAudioData(await r.arrayBuffer());
    return [decoded.numberOfChannels,decoded.sampleRate,decoded.length];
  });
  assert.deepEqual(check,[1,24000,samples.length]);
  await context.setOffline(true);
  const second = await page.evaluate(()=>render(2,'Your score is 75%.'));
  await context.setOffline(false);
  const third = await page.evaluate(()=>{restart();return render(3,'Let’s try that again.');});
  const packs = [...counts.entries()].filter(([name])=>/\.(gz|bin)$/.test(name));
  assert.equal(packs.length,3);
  assert(packs.every(([,count])=>count===1));
  console.log('Sample, offline and restarted worker lengths in seconds:',[samples.length,second,third].map(x=>x/24000));
} finally {
  await browser?.close();
  server.close();
}
