// Standalone state test with a simulated clock, draw function and audio
const assert=require('node:assert/strict')
global.window=global
const values=new Map()
global.localStorage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)}
global.Audio=class{async play(){this.paused=false} pause(){this.paused=true}}
global.EveScene=async()=>()=>{}
let tick
global.requestAnimationFrame=f=>{tick=f;return 1}
global.cancelAnimationFrame=()=>{}
require('../northpole/eve/eve.js')
;(async()=>{
const a=createEveMode()
assert.equal(a.route('santa'),'santa')
a.enabled(true);assert.equal(a.route('santa'),'flyby')
let received=[]
const options={transfer:id=>received.push(id)}
await a.play(options);a.cancel();tick(performance.now()+18000);assert.deepEqual(received,[])
await a.play(options);assert.equal(await a.play(options),false)
tick(performance.now()+18000);tick(performance.now()+18000)
assert.deepEqual(received,['mrs'])
const b=createEveMode()
b.enabled(true);assert.equal(b.route('santa'),'mrs')
for(let id of ['mrs','rusty','rudolph'])assert.equal(b.route(id),id)
assert.equal(createEveMode('another').state(),'off')
b.replay();assert.equal(b.route('santa'),'flyby')
b.enabled(false);assert.equal(b.route('santa'),'santa')
console.log('PASS: toggle, cancel, duplicate start, one transfer, reload, other callers, profile separation and reset')
})()
