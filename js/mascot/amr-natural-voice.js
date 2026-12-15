// English speech stays on this device. Only the static voice files are fetched.
(() => {
  'use strict';
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context || !window.Worker || !window.WebAssembly || !window.fetch) return;
  const preference = 'amr_english_voice_v1';
  const model = 'amr-male-1';
  const base = 'assets/amr-voice/';
  let worker, next = 0, idle, choice = '', offer;
  try { choice = localStorage.getItem(preference) || ''; } catch { /* This visit only. */ }
  function select(value) {
    choice = value;
    try { localStorage.setItem(preference, value); } catch { /* This visit only. */ }
  }

  function dismiss() {
    offer?.remove();
    offer = null;
  }
  function prompt(button, play, useDevice, retry) {
    dismiss();
    const box = document.createElement('section');
    offer = box;
    box.className = 'amr-voice-offer';
    box.setAttribute('aria-label', 'English voice');
    const heading = document.createElement('strong');
    heading.textContent = retry ? 'Amr’s voice couldn’t load' : 'Amr’s natural male voice';
    const note = document.createElement('span');
    note.textContent = retry ? 'Check your connection or use a voice already on this device.' :
      'Download about 66 MB once to read English replies on this device. The text stays here.';
    const action = (label, handler) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.textContent = label;
      el.onclick = () => {
        dismiss();
        button.focus({preventScroll: true});
        handler();
      };
      return el;
    };
    const primary = action(retry ? 'Try again' : 'Download & listen', play);
    box.append(heading, note, primary, action('Use device voice', useDevice), action('Cancel', () => {}));
    (button.closest('.amr-answer-source,.amr-welcome-actions') || button).after(box);
    primary.focus({preventScroll: true});
    box.scrollIntoView({block: 'nearest'});
  }

  // Keep an initialized model warm through a conversation, then release its memory.
  function release() {
    clearTimeout(idle);
    worker?.terminate();
    worker = null;
  }
  // Reuse the most recent reply for replay only while its chat is open.
  let replay;
  function forget() { replay = null; }
  function open(button) {
    clearTimeout(idle);
    if (!button || replay?.button !== button) replay = {button, cache:new Map()};
    const cache = replay.cache;
    const ctx = new Context();
    const unlocked = ctx.resume();
    unlocked.catch(() => {});
    const cancel = new AbortController();
    let closed = false, current, pending;
    function generate(text, progress) {
      if (closed) return Promise.reject(new Error('Canceled'));
      if (cache.has(text)) return Promise.resolve(cache.get(text));
      if (pending?.text === text) {
        pending.progress = progress;
        return pending.promise;
      }
      const id = ++next;
      if (!worker) worker = new Worker(base + 'worker.js?v=1', {type:'module'});
      const engine = worker;
      const request = {text,progress};
      pending = request;
      request.promise = new Promise((resolve,reject) => {
        let timer;
        function finish(error, result) {
          clearTimeout(timer);
          engine.onmessage = engine.onerror = engine.onmessageerror = null;
          if (pending === request) pending = null;
          if (error) {
            release();
            reject(error);
          } else {
            // Only retain the most recent chunks in memory, never in browser storage.
            if (cache.size >= 4) cache.delete(cache.keys().next().value);
            cache.set(text, result);
            if (choice !== model) select(model);
            resolve(result);
          }
        }
        const fail = () => finish(new Error('Voice unavailable'));
        const watch = () => {
          clearTimeout(timer);
          timer = setTimeout(fail, 90000);
        };
        request.abort = fail;
        engine.onmessage = ({data}) => {
          if (data.id !== id || closed) return;
          watch();
          if (data.error) return fail();
          if (data.samples instanceof Float32Array && data.samples.length && data.rate > 0) {
            const buffer = ctx.createBuffer(1,data.samples.length,data.rate);
            buffer.copyToChannel(data.samples,0);
            finish(null,buffer);
          } else if (Number.isFinite(data.progress)) request.progress?.(data.progress);
        };
        engine.onerror = engine.onmessageerror = fail;
        watch();
        engine.postMessage({id,text});
      });
      return request.promise;
    }
    async function read(text, {sample, progress, start, end, fail, ahead}) {
      try {
        const loaded = sample ? fetch(base+'sample.wav?v=2', {signal:cancel.signal})
          .then(r=>{if (!r.ok) throw Error('Voice preview unavailable');return r.arrayBuffer()})
          .then(raw=>ctx.decodeAudioData(raw)) : generate(text,progress);
        const [,buffer] = await Promise.all([unlocked,loaded]);
        if (closed) return;
        if (ctx.state !== 'running' || !buffer?.duration) throw Error('Audio not ready');
        const source = ctx.createBufferSource();
        current = source;
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.onended = () => {
          source.disconnect();
          if (closed || source !== current) return;
          current = null;
          end();
        };
        source.start();
        start(buffer.duration);
        if (ahead && !sample) {
          // Synthesize one line ahead without sending any text outside the tab.
          generate(ahead,null).catch(() => {});
        }
      } catch {
        if (!closed) fail();
      }
    }
    function close() {
      if (closed) return;
      closed = true;
      cancel.abort();
      pending?.abort();
      if (current) { current.onended = null; current.stop(); current.disconnect(); }
      ctx.close().catch(()=>{});
      idle = setTimeout(release, 90000);
    }
    return {read,close,pause:()=>ctx.suspend(),resume:()=>ctx.resume()};
  }
  window.addEventListener('pagehide', () => { forget(); release(); });
  window.AmrNaturalVoice = {
    get selected() { return !choice || choice === model; },
    get installed() { return choice === model; },
    get device() { return choice.startsWith('device:') ? choice.slice(7) : ''; },
    chooseDevice: id => select('device:'+id),
    chooseMale: () => { if (choice !== model) select(''); },
    open, prompt, dismiss, forget
  };
})();
