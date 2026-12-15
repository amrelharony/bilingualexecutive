// Recreate Amr's locally hosted model, runtime and dependencies. Node 20+.
// In an empty directory outside the checkout:
// npm install --ignore-scripts --no-save onnxruntime-web@1.22.0 phonemizer@1.2.1
// node "<checkout>/scripts/build-amr-voice.mjs"
// The current directory is only a download cache. No keys or inference API are used.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
const out = new URL('../assets/amr-voice/', import.meta.url);
await mkdir(out,{recursive:true});
const hf = 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/';
const ms = 'https://raw.githubusercontent.com/microsoft/onnxruntime/v1.22.0/';
const ort = 'node_modules/onnxruntime-web/dist/';
const ph = 'node_modules/phonemizer/';
const write = (file, data) => writeFile(new URL(file,out), data);
async function checked(file, expected, url) {
  let bytes;
  try { bytes = await readFile(file); }
  catch (e) {
    if (e.code !== 'ENOENT' || !url) throw e;
    const response = await fetch(url);
    if (!response.ok) throw Error(file + ': HTTP ' + response.status);
    bytes = Buffer.from(await response.arrayBuffer());
  }
  const sha = createHash('sha256').update(bytes).digest('hex');
  if (sha !== expected) throw Error(file + ' checksum mismatch');
  return bytes;
}
const model = await checked('model_quantized.onnx','fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478',hf+'onnx/model_quantized.onnx');
const wasm = await checked(ort+'ort-wasm-simd-threaded.wasm','71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4');
const voice = await checked('am_michael.bin','1d1f21dd8da39c30705cd4c75d039d265e9bc4a2a93ed09bc9e1b1225eb95ba1',hf+'voices/am_michael.bin');
const tokenizer = await checked('tokenizer.json','77a02c8e164413299b4b4c403b14f8e0e1c1b727db4d46a09d6327b861060a34',hf+'tokenizer.json');
await write('kokoro-q8-fbae9257.gz',gzipSync(model));
await write('ort-1.22.0.gz',gzipSync(wasm));
await write('am_michael.bin',voice);
await write('vocab.mjs','// Kokoro tokenizer.json model.vocab, Apache-2.0\nexport default '+JSON.stringify(JSON.parse(tokenizer).model.vocab)+';\n');
await write('ort.wasm.min.mjs',await checked(ort+'ort.wasm.min.mjs','6ef726f355b791129f7ddf3f62e7877a16b9b777abe87004b8ab306e6b9cf265'));
await write('ort-wasm-simd-threaded.mjs',await checked(ort+'ort-wasm-simd-threaded.mjs','30dd851d9c00622940500f71ddd2ff8820c5cb65270816080175b958705385a8'));
await write('phonemizer.mjs',await checked(ph+'dist/phonemizer.js','193481f474f7c1ea81df3195d18b45df8ef7254dbdccb3f193d60215c4897bec'));
await write('APACHE-2.0.txt',await checked(ph+'LICENSE','c71d239df91726fc519c6eb72d318ec65820627232b2f796219e87dcf35d0ab4'));
await write('ORT.txt',await checked('ORT.txt','2f07c72751aed99790b8a4869cf2311df85a860b22ded05fa22803587a48922c',ms+'LICENSE'));
await write('ORT-NOTICES.txt',await checked('ORT-NOTICES.txt','e9e90971a8e75a9a8ac0c6412e29c1202d079998389915aa485f46c816c3b4cc',ms+'ThirdPartyNotices.txt'));
await write('ESPEAK.txt',await checked('ESPEAK.txt','8ceb4b9ee5adedde47b31e975c1d90c73ad27b6b165a1dcd80c7c545eb65b903','https://raw.githubusercontent.com/espeak-ng/espeak-ng/8941b0ef1487e8e6000b2d3ec4bdc44f3f757e77/COPYING'));
console.log('Verified and rebuilt the local voice pack.');
