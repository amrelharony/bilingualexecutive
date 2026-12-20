// The Book 1 voice worker only loads after the reader explicitly chooses Listen.
const lines = text => (text.match(/[^.!?]+(?:[.!?]+|$)/g) || [text])
  .flatMap(part => part.match(/.{1,150}(?:\s|$)|\S{1,150}/g) || [part])
  .map(s => s.trim()).filter(Boolean)

export function mountVoice(dialog, react) {
  const natural = window.AmrNaturalVoice
  const bar = dialog.querySelector('.mn-audio')
  const status = bar.querySelector('span')
  const pause = bar.querySelector('[data-pause]')
  const synth = window.speechSynthesis
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition
  const mic = dialog.querySelector('[data-mic]')
  const input = dialog.querySelector('textarea')
  const note = dialog.querySelector('.mn-note')
  let active, recognition
  const stop = () => {
    natural?.dismiss()
    const current = active
    active = null
    if (current?.audio) current.audio.close()
    else if (current?.device) synth.cancel()
    if (recognition) {
      const old = recognition
      recognition = null
      old.abort()
      mic.setAttribute('aria-pressed','false')
      note.textContent = ''
    }
    react('rest')
    bar.hidden = true
  }
  bar.querySelector('[data-stop]').onclick = stop
  function listen(el, text, device = false, confirmed = false) {
    stop()
    note.textContent = ''
    const local = natural && natural.selected && !device && !/[\u0600-\u06ff]/.test(text)
    const offer = retry => natural.prompt(el, () => listen(el,text,false,true), () => listen(el,text,true),retry)
    if (local && !confirmed && !natural.installed) return offer(false)
    if (!local && !synth) { note.textContent = 'Speech is unavailable in this browser.'; return }
    let audio
    try { if (local) audio = natural.open(el) } catch { return offer(true) }
    const session = {audio,device:!local}
    active = session
    const chunks = lines(text)
    let index = 0, paused = false
    const failed = () => {
      if (active !== session) return
      stop()
      if (local) offer(true)
      else note.textContent = 'Playback stopped. Check your audio and try Listen again.'
    }
    const playing = () => {
      if (active !== session) return
      pause.disabled = false
      pause.textContent = paused ? 'Resume' : 'Pause'
      status.textContent = paused ? 'Paused' : 'Reading aloud'
      react(paused ? 'rest' : 'talk', {hold:!paused})
    }
    pause.onclick = async () => {
      pause.disabled = true
      try {
        if (audio) {
          if (paused) { paused = false; await audio.resume(playing); return }
          await audio.pause()
        } else if (paused) synth.resume()
        else synth.pause()
        paused = !paused
        playing()
      } catch { failed() }
    }
    function next() {
      if (active !== session) return
      if (index >= chunks.length) return stop()
      pause.disabled = true
      pause.textContent = 'Pause'
      status.textContent = 'Preparing voice…'
      const part = chunks[index++]
      if (audio) {
        audio.read(part, {
          start:playing, end:next, fail:failed, ahead:chunks[index],
          progress:p => { if (active === session) status.textContent = 'Loading voice '+Math.round(p)+'%' }
        })
      } else {
        const line = new SpeechSynthesisUtterance(part)
        line.lang = /[\u0600-\u06ff]/.test(part) ? 'ar-EG' : 'en-US'
        const voices = synth.getVoices().filter(v => v.lang.startsWith(line.lang.slice(0,2)))
        const voice = voices.find(v => v.voiceURI === natural?.device) ||
          voices.find(v => /david|george|daniel|ryan|\bmale\b/i.test(v.name))
        if (voice) line.voice = voice
        line.onstart = playing
        line.onend = next
        line.onerror = failed
        synth.speak(line)
      }
    }
    document.querySelectorAll('audio,video').forEach(e => { if (!e.paused) e.pause() })
    bar.hidden = false
    next()
  }
  mic.hidden = !Speech
  mic.onclick = () => {
    if (recognition) { recognition.stop(); return }
    stop()
    const engine = new Speech()
    recognition = engine
    engine.lang = 'en-US'
    engine.onresult = event => {
      if (recognition !== engine) return
      input.value = [input.value.trim(),event.results[0][0].transcript].filter(Boolean).join(' ').slice(0,500)
      input.dispatchEvent(new Event('input'))
      note.textContent = 'Check the words before sending.'
    }
    engine.onerror = event => {
      if (recognition === engine) note.textContent = event.error === 'not-allowed'
        ? 'Allow the microphone in browser settings or type a question.' : 'I couldn’t hear that. Try again or type your question.'
    }
    engine.onend = () => {
      if (recognition !== engine) return
      recognition = null
      if (note.textContent === 'Listening…') note.textContent = ''
      mic.setAttribute('aria-pressed','false')
      react('rest')
    }
    try {
      engine.start()
      mic.setAttribute('aria-pressed','true')
      note.textContent = 'Listening…'
      react('listen',{hold:true})
    } catch { engine.onend(); note.textContent = 'Dictation couldn’t start. Type a question instead.' }
  }
  document.addEventListener('visibilitychange',() => { if (document.hidden) stop() })
  window.addEventListener('pagehide',stop)
  return {listen,stop}
}
