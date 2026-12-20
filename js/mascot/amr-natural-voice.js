// English speech stays on this device. Only the static voice files are fetched.
(() => {
  'use strict';
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context || !window.Worker || !window.WebAssembly || !window.fetch) return;
  const preference = 'amr_english_voice_v1';
  const model = 'amr-male-1';
  const base = typeof document !== 'undefined' && document.currentScript?.hasAttribute?.('data-book-two')
    ? '../assets/amr-voice/' : 'assets/amr-voice/';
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
    // On Android an OS audio interruption can leave resume() pending, or
    // suspend a started buffer without delivering its ended event.
    const bounded = operation => {
      let timeout;
      const limit = new Promise((_, reject) => {
        timeout = setTimeout(() => reject(Error('interrupted')), 4500);
      });
      return Promise.race([operation, limit]).finally(() => clearTimeout(timeout));
    };
    const unlocked = bounded(ctx.resume()).catch(() => { throw Error('interrupted'); });
    unlocked.catch(() => {});
    const cancel = new AbortController();
    let closed = false, current, pending, watch, manual = false;
    let clock, lastAdvance, resumed;
    function resetClock() {
      clock = ctx.currentTime;
      lastAdvance = performance.now();
    }
    async function pause() {
      manual = true;
      await bounded(ctx.suspend());
      if (ctx.state !== 'suspended') throw Error('interrupted');
    }
    async function resume(onPlayback) {
      await bounded(ctx.resume());
      if (ctx.state !== 'running' || closed) throw Error('interrupted');
      resetClock();
      manual = false;
      if (Number.isFinite(clock)) resumed = onPlayback;
      else onPlayback?.();
    }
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
        if (ctx.state !== 'running') throw Error('interrupted');
        if (!buffer?.duration) throw Error('Audio not ready');
        const source = ctx.createBufferSource();
        current = source;
        source.buffer = buffer;
        source.connect(ctx.destination);
        let started = false;
        const begin = () => {
          if (resumed) {
            const notify = resumed;
            resumed = null;
            notify();
          }
          if (started) return;
          started = true;
          start(buffer.duration);
        };
        // An accepted start() is not evidence of playback. Confirm that
        // the clock advances, including after a user-initiated resume.
        const check = () => {
          if (closed || source !== current || manual) return;
          if (ctx.state === 'running' && ctx.currentTime > clock) {
            resetClock();
            begin();
          } else if (ctx.state === 'closed' || performance.now() - lastAdvance >= 2000) {
            clearInterval(watch);
            fail('interrupted');
          }
        };
        source.onended = () => {
          source.disconnect();
          if (closed || source !== current) return;
          clearInterval(watch);
          if (manual || ctx.state !== 'running' || ((!started || resumed) && !(ctx.currentTime > clock))) {
            fail('interrupted');
            return;
          }
          current = null;
          begin();
          end();
        };
        resetClock();
        source.start();
        if (Number.isFinite(clock)) watch = setInterval(check, 250);
        else begin();
        if (ahead && !sample) {
          // Synthesize one line ahead without sending any text outside the tab.
          generate(ahead,null).catch(() => {});
        }
      } catch (error) {
        if (!closed) fail(error?.message === 'interrupted' ? 'interrupted' : 'unavailable');
      }
    }
    function close() {
      if (closed) return;
      closed = true;
      clearInterval(watch);
      cancel.abort();
      pending?.abort();
      if (current) { current.onended = null; current.stop(); current.disconnect(); }
      ctx.close().catch(()=>{});
      idle = setTimeout(release, 90000);
    }
    return {read,close,pause,resume};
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
