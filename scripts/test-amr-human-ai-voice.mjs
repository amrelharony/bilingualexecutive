import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const source = readFileSync(new URL('../human-ai/mentor-voice.js', import.meta.url))
const {mountVoice} = await import('data:text/javascript;base64,'+source.toString('base64'))

function setup(t, useDevice=false) {
  const items = new Map()
  const element = name => {
    if (!items.has(name)) items.set(name,{hidden:true,textContent:'',querySelector:element})
    return items.get(name)
  }
  const utterances = []
  const synth = {
    paused:false,
    getVoices:()=>[],
    speak(line) { utterances.push(line); line.onstart() },
    pause() { this.paused=true },
    resume() { this.paused=false },
    cancel() {}
  }
  const browser = new EventTarget()
  const doc = new EventTarget()
  doc.querySelectorAll = () => []
  browser.speechSynthesis = synth
  browser.SpeechSynthesisUtterance = class { constructor(text) { this.text=text } }
  browser.AmrNaturalVoice = {
    selected:!useDevice,installed:true,dismiss(){},
    open:()=>({
      read(text,callbacks) { utterances.push({text, ...callbacks}); callbacks.start() },
      close(){}
    })
  }
  globalThis.window = browser
  globalThis.document = doc
  t.after(()=>{ delete globalThis.window; delete globalThis.document })
  const voice = mountVoice(element('dialog'),()=>{})
  return {element,utterances,synth,voice}
}

for (const device of [false,true]) {
  test((device?'Device':'Natural')+' narration preserves amounts, percentages and decimal review times',t=>{
    const {voice,utterances,element}=setup(t,device)
    const sentences = ['Reserve 22.5 minutes.', 'The rate was 0.15%.', 'Pilot balance USD 1,243.09', 'Harder case USD -0.14']
    voice.listen({},sentences.slice(0,2).join(' ')+'\n'+sentences.slice(2).join('\n'))
    for (const [i,expected] of sentences.entries()) {
      const current=utterances[i]
      assert.equal(current.text,expected)
      if (!device) assert.equal(current.ahead,sentences[i+1])
      if (device) current.onend()
      else current.end()
    }
    assert.equal(utterances.length,sentences.length)
    assert.equal(element('.mn-audio').hidden,true)
  })
}

test('A long worksheet explanation wraps before the complete amount',t=>{
  const {voice,utterances}=setup(t)
  const message='Review this forecast '.repeat(7)+'12,345.60 USD per year.'
  voice.listen({},message)
  utterances[0].end()
  assert.equal(utterances[1].text,'12,345.60 USD per year.')
  assert.equal(utterances.map(line=>line.text).join(' '),message)
})

test('Ending a paused device utterance does not start the next sentence or strand the next Listen',async t=>{
  const {voice,synth,utterances,element}=setup(t,true)
  voice.listen({},'First sentence. Second sentence.')
  await element('[data-pause]').onclick()
  assert.equal(element('[data-pause]').textContent,'Resume')
  utterances[0].onend()
  assert.equal(element('.mn-audio').hidden,true)
  assert.equal(utterances.length,1)
  assert.equal(synth.paused,false)
  voice.listen({},'Read this instead.')
  assert.equal(utterances[1].text,'Read this instead.')
  assert.equal(element('span').textContent,'Reading aloud')
})

test('Device synthesis errors leave a retry message and no stuck playback bar',t=>{
  const {voice,synth,element}=setup(t,true)
  synth.speak=()=>{throw Error('unavailable')}
  voice.listen({},'A summary.')
  assert.equal(element('.mn-audio').hidden,true)
  assert.match(element('.mn-note').textContent,/try Listen again/)
})
