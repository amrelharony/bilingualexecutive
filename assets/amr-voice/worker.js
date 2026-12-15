// Local English narration. Only this worker receives the spoken text. Every
// request URL is fixed and same-origin. No user text, tokens or audio are cached.
import * as ort from './ort.wasm.min.mjs';
import { phonemize } from './phonemizer.mjs';
import vocabulary from './vocab.mjs';

ort.env.wasm.numThreads = 1; // Also works without SharedArrayBuffer / isolation.
ort.env.wasm.proxy = false;
ort.env.wasm.wasmPaths = { mjs: new URL('./ort-wasm-simd-threaded.mjs',import.meta.url).href };
ort.env.logLevel = 'error';

const weights = ['kokoro-q8-fbae9257.gz', 92361116, 'fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478'];
const backend = ['ort-1.22.0.gz', 11210254, '71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4'];
const voice = ['am_michael.bin', 522240, '1d1f21dd8da39c30705cd4c75d039d265e9bc4a2a93ed09bc9e1b1225eb95ba1'];

async function asset(cache, [name, length, sha], onBytes) {
  const url = new URL(name, import.meta.url).href;
  async function decode(response) {
    if (!response?.ok || !response.body) throw Error('download');
    let size = 0;
    const count = new TransformStream({
      transform(chunk, controller) {
        size += chunk.length;
        onBytes?.(size);
        controller.enqueue(chunk);
      }
    });
    let stream = response.body.pipeThrough(count);
    // Some CDNs already decompress resources that carry Content-Encoding.
    if (name.endsWith('.gz') && !/gzip/i.test(response.headers.get('content-encoding') || '')) {
      stream = stream.pipeThrough(new DecompressionStream('gzip'));
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    const reader = stream.getReader();
    for (;;) {
      const {value,done} = await reader.read();
      if (done) break;
      if (offset + value.length > length) {
        await reader.cancel();
        throw Error('oversize');
      }
      bytes.set(value, offset);
      offset += value.length;
    }
    if (offset !== length) throw Error('incomplete');
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const hash = Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('');
    if (hash !== sha) throw Error('checksum');
    return bytes;
  }

  const saved = await cache?.match(url).catch(()=>null);
  if (saved) {
    try { return await decode(saved); }
    catch { await cache.delete(url).catch(()=>{}); }
  }
  const response = await fetch(url, {credentials:'omit', mode:'same-origin', redirect:'error'});
  // Cache errors (private browsing or quota) cannot invalidate usable speech.
  const saving = response.ok && cache?.put(url,response.clone()).catch(()=>{});
  try {
    const result = await decode(response);
    await saving;
    return result;
  } catch (e) {
    await saving;
    await cache?.delete(url).catch(()=>{});
    throw e;
  }
}

let engine;
async function initialize(progress) {
  if (engine) return engine;
  progress(1);
  let cache;
  try { cache = await caches.open('amr-voice-v1'); } catch {}
  const wasm = await asset(cache, backend);
  ort.env.wasm.wasmBinary = wasm;
  progress(5);
  const style = new Float32Array((await asset(cache, voice)).buffer);
  const bytes = await asset(cache, weights, n=>progress(6 + Math.min(84,Math.floor(n*84/61551019))));
  progress(94);
  const session = await ort.InferenceSession.create(bytes, {
    executionProviders:['wasm'], executionMode:'sequential', graphOptimizationLevel:'all',
    enableMemPattern:false
  });
  engine = {session,style};
  ort.env.wasm.wasmBinary = undefined;
  return engine;
}

// Preserve the model's punctuation tokens and a single syllable for Amr.
// English eSpeak's default “Ammer” pronunciation adds an extra vowel.
async function tokens(input) {
  const text = input.replace(/[’‘]/g, "'").replace(/(\d),(\d{3})\b/g, '$1$2')
    .replace(/(\d)\/(\d)/g, '$1 out of $2').replace(/\bROI\b/g,'R O I')
    .replace(/\bKPI\b/g,'K P I').replace(/\bAI\b/g,'A I')
    .replace(/(\d)\.(\d+)/g,(_,i,f)=>i+' point '+[...f].join(' '))
    .replace(/[–—]/g,' — ').replace(/\s+/g,' ').trim();
  const parts = text.split(/(\bAmr\b|[;:,.!?—…"“”()]+|\s+(?=Amr\b))/iu);
  let ipa = '';
  for (const piece of parts) {
    if (!piece) continue;
    if (/^amr$/i.test(piece)) ipa += 'ˈɑmɹ';
    else if (/^[\s;:,.!?—…"“”()]+$/.test(piece)) ipa += piece;
    else {
      if (/^\s/.test(piece)) ipa += ' ';
      ipa += (await phonemize(piece.trim(),'en-us')).join(' ');
      if (/\s$/.test(piece)) ipa += ' ';
    }
  }
  ipa = ipa.replace(/ʲ/g,'j').replace(/r/g,'ɹ').replace(/x/g,'k').replace(/ɬ/g,'l')
    .replace(/\s+/g,' ').trim();
  return Array.from(ipa,c=>vocabulary[c]).filter(Number.isInteger);
}

async function render(model, text) {
  const ids = await tokens(text);
  if (!ids.length) throw Error('empty');
  // Split long or number-heavy lines at natural boundaries to bound mobile
  // inference memory. A 190-character reply can expand to many more phones.
  if (ids.length > 205 && text.length > 2) {
    const mid = Math.floor(text.length/2);
    const points = Array.from(text.matchAll(/\s+/gu),m=>m.index);
    const split = points.sort((a,b)=>Math.abs(a-mid)-Math.abs(b-mid))[0] || mid;
    const first = await render(model,text.slice(0,split).trim());
    const second = await render(model,text.slice(split).trim());
    const combined = new Float32Array(first.length+second.length);
    combined.set(first);
    combined.set(second,first.length);
    return combined;
  }
  const start = ids.length * 256;
  const feeds = {
    input_ids:new ort.Tensor('int64',BigInt64Array.from([0,...ids,0],BigInt),[1,ids.length+2]),
    style:new ort.Tensor('float32',model.style.subarray(start,start+256),[1,256]),
    speed:new ort.Tensor('float32',Float32Array.of(1),[1])
  };
  const {waveform} = await model.session.run(feeds);
  if (!waveform?.data?.length || !waveform.data.every(Number.isFinite)) throw Error('waveform');
  return waveform.data;
}

let queue = Promise.resolve();
self.onmessage = ({data}) => {
  const {id, text} = data || {};
  queue = queue.then(async()=>{
    let previous = 0;
    const progress = value=>{
      if (value > previous) self.postMessage({id, progress:previous=value});
    };
    let error = 'Could not load the English voice. Check your connection and try again.';
    try {
      if (typeof text !== 'string' || !text.trim() || text.length > 1000) {
        self.postMessage({id,error:'Please supply a short English line.'});
        return;
      }
      const model = await initialize(progress);
      progress(98);
      error = 'This device could not read the line. Try the device voice.';
      const samples = await render(model,text.trim());
      progress(100);
      self.postMessage({id,samples,rate:24000},[samples.buffer]);
    } catch {
      self.postMessage({id,error});
    }
  });
};
