import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'

const file = new URL('../human-ai/amr-figure.js', import.meta.url)
// Exercise the CSS path without either optional rig, as on a cold connection.
const source = readFileSync(file,'utf8')
  .replace(/import\('[^']+'\)/g, 'Promise.reject(new Error("offline"))')
  .replace('import.meta.url', JSON.stringify(file.href))
const {followDevice, mountFigure} = await import('data:text/javascript;base64,' +
  Buffer.from(source + '\nexport {followDevice}').toString('base64'))

function event(target, type, values) {
  const e = Object.assign(new Event(type,{cancelable:true}), values)
  target.dispatchEvent(e)
  return e
}
function phone(t, playful = true) {
  const poses = []
  globalThis.window = new EventTarget()
  globalThis.screen = {orientation:{angle:0}}
  let now = 0
  t.mock.method(performance,'now',()=>now)
  const stop = followDevice({style:{setProperty(){},removeProperty(){}}},pose=>poses.push(pose),playful)
  t.after(stop)
  return {
    poses,
    tilt(beta,alpha = 0,ms = 80,gamma = 0) {
      now += ms
      event(window,'deviceorientation',{alpha,beta,gamma})
    }
  }
}
test('A real set-down re-arms a different pickup, with no reward for rocking the phone',t=>{
  const {poses,tilt}=phone(t,false)
  tilt(0)
  tilt(55)
  tilt(10)
  tilt(63)
  tilt(65,0,3500)
  tilt(0)
  tilt(58,0,1200)
  assert.deepEqual(poses,['pickup','pickup-book'])
  tilt(0)
  tilt(56,0,31000)
  assert.deepEqual(poses,['pickup','pickup-book','pickup'])
})
test('A flat swivel can cross north but one heading jump and a brief flip do nothing',t=>{
  const {poses,tilt}=phone(t)
  tilt(0,0)
  tilt(0,325,500)
  tilt(0,90)
  tilt(-85)
  tilt(52)
  assert.deepEqual(poses,[])
  for (const angle of [330,345,0,20]) tilt(0,angle)
  assert.deepEqual(poses,['spin'])
  tilt(-85,0,5500)
  tilt(60,0,650)
  assert.deepEqual(poses,['spin','peek'])
  screen.orientation.angle=90
  tilt(0,0,5000,-75)
  tilt(0,0,160,-75)
  assert.deepEqual(poses,['spin','peek','look-around'])
})
test('Balanced mode leaves spin, inversion and landscape gestures off',t=>{
  const {poses,tilt}=phone(t,false)
  for (const angle of [330,345,0,20]) tilt(0,angle)
  tilt(-85,0,5500)
  screen.orientation.angle=90
  tilt(0,0,5500,75)
  assert.deepEqual(poses,[])
})

class Element extends EventTarget {
  dataset={}
  style={setProperty(){},removeProperty(){}}
  setAttribute(){}
  append(child){this.child=child}
  getBoundingClientRect(){return {top:0,left:0,width:75,height:100}}
  remove(){}
}
const flush = () => new Promise(resolve=>setImmediate(resolve))
test('Taps chat, holds pause at contact, cancelled touches and quiet mode stay still without a rig',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  globalThis.window = new EventTarget()
  // Node 20 has no navigator. Supply the same minimum browser environment as newer runners.
  if (!globalThis.navigator) {
    globalThis.navigator = {onLine:true}
    t.after(()=>{delete globalThis.navigator})
  }
  globalThis.document = Object.assign(new EventTarget(),{createElement:()=>new Element(),querySelector:()=>null})
  globalThis.matchMedia = () => new EventTarget()
  globalThis.IntersectionObserver = class {
    constructor(cb){this.callback=cb}
    observe(){this.callback([{isIntersecting:true}])}
    disconnect(){}
  }
  globalThis.Image = class {set src(value){this.url=value;queueMicrotask(()=>this.onload())}get src(){return this.url}}
  const button=new Element()
  const figure=mountFigure(button,{view:'tools',chapter:3})
  t.after(()=>figure.destroy())
  const sprite=button.child.child
  const point=(clientY=55)=>({pointerId:1,button:0,isPrimary:true,clientX:12,clientY})
  const click=(detail=1)=>event(button,'click',{detail}).defaultPrevented
  const advance=async ms=>{t.mock.timers.tick(ms);await flush()}
  await flush()
  assert.match(sprite.style.background,/stratcompass/)
  event(button,'pointerdown',point())
  event(document,'pointerup',point())
  assert.equal(click(),false)
  // Number 1 in the artist's notes is slot 0.
  for (const [y,pose,slot] of [[55,'high-five',3],[12,'pat',2]]) {
    event(button,'pointerdown',point(y))
    await advance(465)
    for(let n=0;n<5;n++)await advance(330)
    assert.equal(sprite.dataset.frame,'motion/'+pose+':'+slot,'the hand stays where it is')
    event(document,'pointerup',point(y))
    assert.equal(click(),true)
    assert.equal(click(0),false)
    await flush()
    await advance(320)
    assert.equal(sprite.dataset.frame,'motion/'+pose+':'+(slot+1))
    figure.react('rest')
    await flush()
  }
  for (const [clientX,clientY,pose] of [[29,22,'ear'],[37,90,'shoe']]) {
    const target={...point(clientY),clientX}
    event(button,'pointerdown',target)
    await advance(465)
    for(let n=0;n<5;n++)await advance(330)
    assert.equal(sprite.dataset.pose,pose)
    event(document,'pointerup',target)
    assert.equal(click(),true)
    figure.react('rest')
    await flush()
  }
  event(button,'pointerdown',point())
  event(document,'pointermove',point(80))
  await advance(950)
  assert.equal(sprite.dataset.pose,'rest')
  assert.equal(click(),true)
  figure.setStyle('quiet')
  event(button,'pointerdown',point())
  await advance(960)
  event(document,'pointerup',point())
  assert.equal(click(),false)
  assert.equal(sprite.dataset.pose,'rest')
  figure.setStyle('playful')
  event(window,'offline')
  await flush()
  assert.equal(sprite.dataset.pose,'offline')
  figure.react('rest')
  event(window,'online')
  await flush()
  assert.equal(sprite.dataset.pose,'online')
  // A page cue waits for rest, unless it replaces the one it names.
  figure.react('spot-left-up')
  await flush()
  assert.equal(sprite.style.transform,'')
  assert.equal(figure.free(),false)
  assert.equal(figure.free('catch-book'),false)
  assert.equal(figure.free('spot-left-up'),true)
  figure.react('spot-right-up')
  await flush()
  assert.match(sprite.style.transform,/scaleX\(-1\)/)
  // Three quick taps, and he knocks back.
  t.mock.method(performance,'now',()=>1e6)
  assert.deepEqual([figure.tapped(),figure.tapped(),figure.tapped()],[false,false,true])
  await flush()
  assert.equal(sprite.dataset.pose,'knock-glass')
  figure.setStyle('quiet')
  assert.deepEqual([figure.tapped(),figure.tapped(),figure.tapped()],[false,false,false])
})
