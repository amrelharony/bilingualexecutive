# Amr’s English voice

This is a synthetic voice. The preview and English narration use Kokoro’s American English **Michael** voice (`am_michael`) by hexgrad. No recording of the author was used to train, clone or condition a voice here. For spoken attribution, use “Amr’s English voice is generated on this device with Kokoro by hexgrad, using the Michael voice.”

## What the device downloads

The preview (`sample.wav`) is a local 4.7-second, mono 24 kHz PCM file. Its line is “Hi, I’m Amr. Let’s take a look at your results together.” It needs no inference runtime. The worker and its pack total approximately 66 MB before browser cache savings. Only instantiate it after the reader requests speech.

The worker loads only fixed files from the app origin. It checks the decompressed model, WASM and voice against their SHA-256 hashes. It caches those three fixed resources in `amr-voice-v1` when Cache Storage is available. Clearing site data or browser storage eviction can require another download. The JS modules use the ordinary browser cache. An already loaded worker can read new lines offline. Opening an uncached page or reloading the app offline can still fail.

The worker never sends reply text to a speech API. It does not persist input text, generated audio, tokens or speech history. This statement applies to this English engine. The book chat, device voice fallback and dictation have separate behaviors.

## Runtime and integration

Use HTTPS or localhost. Serve JS and MJS as JavaScript modules. The `.gz` files are gzip payloads. Serving them with a gzip content type and no content encoding works. The worker also accepts a transport layer that sends `Content-Encoding: gzip` and returns decompressed bytes to Fetch. The engine requires WebAssembly SIMD, Web Crypto, streams and DecompressionStream. It runs in a single dedicated worker without cross-origin isolation or a GPU.

Send one short English sentence or a natural phrase at a time. The engine processes requests serially and transfers mono floating-point samples. The caller handles playback, ordering, interruption and accessibility. Progress near 98 means the model is generating audio. The elapsed time depends on the device and line length.

```js
const worker = new Worker('assets/amr-voice/worker.js?v=1', { type: 'module' });
worker.onmessage = ({ data }) => {
  if (data.error) return showError(data.id, data.error);
  if ('progress' in data) return showProgress(data.id, data.progress);
  queueForPlayback(data.id, data.samples, data.rate);
};
worker.postMessage({ id: 1, text: 'Let’s take a look at your results together.' });
```

## Source, distribution and credits

Keep [NOTICE.txt](NOTICE.txt) and the included license and third-party notices alongside the assets when distributing this pack. The links below provide the published source and files without accounts or keys.

* **Kokoro** by hexgrad, [original model](https://huggingface.co/hexgrad/Kokoro-82M/tree/f3ff3571791e39611d31c381e3a41a3af07b4987) and [Kokoro.js reference implementation](https://github.com/hexgrad/kokoro/tree/664c76a704021239ba59c84dcbaa4d3dece01fe9/kokoro.js), [Apache 2.0](APACHE-2.0.txt).
* **ONNX Community** published the [quantized graph](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/onnx/model_quantized.onnx), [voice weights](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/voices/am_michael.bin) and [tokenizer](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/tokenizer.json) under [Apache 2.0](APACHE-2.0.txt). The vocabulary table is extracted into `vocab.mjs`. The local worker performs English normalization, phoneme conversion, padding, tensor construction and inference. Graph and voice parameters are unchanged.
* **Microsoft ONNX Runtime Web 1.22.0** provides the unmodified JS runtime and WASM binary. See [source](https://github.com/microsoft/onnxruntime/tree/v1.22.0), [npm archive](https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.22.0.tgz), [MIT license](ORT.txt) and [third-party notices](ORT-NOTICES.txt). The WASM and ONNX model are losslessly gzip-compressed.
* **Phonemizer.js 1.2.1** by Xenova supplies the English phoneme converter. Its [source archive](https://github.com/xenova/phonemizer.js/archive/6835144b7ee9043129222549c1ed2f6a27216278.tar.gz) includes the JS wrapper, eSpeak worker, English data, package lock and build configuration. The file `phonemizer.mjs` is identical to `dist/phonemizer.js` in the [npm archive](https://registry.npmjs.org/phonemizer/-/phonemizer-1.2.1.tgz). The JS wrapper is distributed under [Apache 2.0](APACHE-2.0.txt). To build it, unpack the source archive, enter the source directory and run `npm ci` followed by `npm run build`.
* **eSpeak NG**, by Jonathan Duddington and contributors, supplies the pronunciation engine embedded inside Phonemizer.js. Keep its [GNU GPL v3 license](ESPEAK.txt) with the wrapper. The [exact distributed worker source](https://github.com/xenova/phonemizer.js/blob/6835144b7ee9043129222549c1ed2f6a27216278/src/espeakng.worker.js) includes the embedded Emscripten engine. The upstream project publishes the [C and C++ source, dictionaries and build files](https://github.com/espeak-ng/espeak-ng/archive/8941b0ef1487e8e6000b2d3ec4bdc44f3f757e77.tar.gz) and [Emscripten port instructions](https://github.com/espeak-ng/espeak-ng/tree/8941b0ef1487e8e6000b2d3ec4bdc44f3f757e77/emscripten). This is the upstream snapshot at the time the Phonemizer project imported its worker. Phonemizer does not identify a precise underlying C revision. Retain these source links when redistributing and verify the corresponding source with upstream before relying on an exact native rebuild.

## Rebuilding

The two Node scripts use a separate temporary directory so the app has no added package dependencies. Use Node 20+ and installed Chrome. Run these commands in an empty directory **outside** the repository, replacing `<checkout>` with the project location.

```sh
npm install --ignore-scripts --no-save onnxruntime-web@1.22.0 phonemizer@1.2.1 playwright-core@1.65.1
node "<checkout>/scripts/build-amr-voice.mjs"
node "<checkout>/scripts/build-amr-voice-sample.mjs"
```

The first script verifies package files and downloaded assets against pinned hashes. The second uses [Playwright Core](https://www.npmjs.com/package/playwright-core/v/1.65.1) in a temporary muted Chrome profile. It renders and decodes the preview, tests a new line offline, starts a fresh worker and checks that the three binary packs were fetched only once. No audio output is required. Rebuilding can vary slightly across hardware.
