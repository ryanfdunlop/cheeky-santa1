// Christmas Eve routing and flyby, from the North Pole V4 art pack. Changes from the supplied module, all small:
// the sleigh art loads as WebP, there is no sample voice (pass the real Santa recording as voice, or none),
// skip() ends the flyby early and still hands over once, and a failed handoff is never repeated.
// Inject the same profile key on every call. Do not use a child's name.
window.createEveMode=function(key='household',storage=localStorage){
 const id='northpole.eve.v1.'+key
 let memory='off'
 try{memory=storage.getItem(id)||'off'}catch{}
 const set=v=>{memory=v;try{storage.setItem(id,v)}catch{}}
 let stop=null,finish=null
 const route=target=>target!=='santa'||memory==='off'?target:memory==='ready'?'flyby':'mrs'
 return {
  state:()=>memory, route,
  enabled:on=>{stop?.();if(!on)set('off');else if(memory==='off')set('ready')},
  replay:()=>{stop?.();set('ready')},
  cancel:()=>stop?.(),
  skip:()=>finish?.(),
  async play({canvas,root='./',transfer,voice,onError=console.warn}){
   if(stop||route('santa')!=='flyby')return false
   let ended=false,frame,timer
   const bells=new Audio(root+'bells.mp3'),speech=voice?new Audio(voice):null
   bells.volume=.78
   const cancel=()=>{ended=true;cancelAnimationFrame(frame);clearTimeout(timer);bells.pause();speech?.pause();stop=null;finish=null}
   stop=cancel
   finish=()=>{if(ended)return;cancel();set('seen');transfer('mrs')}
   // Unlock both media elements in a user gesture. Start speech at 1.8 s.
   let prep=null
   if(speech){speech.muted=true;prep=speech.play().then(()=>{speech.pause();speech.currentTime=0;speech.muted=false}).catch(onError)}
   try{
    const [draw]=await Promise.all([EveScene(canvas,root),prep,bells.play().catch(onError)])
    if(ended)return false
    bells.currentTime=0
    const start=performance.now()
    timer=setTimeout(()=>{if(!ended)speech?.play().catch(onError)},1800)
    function tick(now){
     if(ended)return
     const t=(now-start)/1000
     draw(Math.min(16,t))
     if(t>=16&&(!speech||speech.ended||speech.paused||t>25)){finish();return}
     frame=requestAnimationFrame(tick)
    }
    frame=requestAnimationFrame(tick)
    return true
   }catch(e){if(!ended){cancel();onError(e);transfer('mrs')}return false}
  }
 }
}
