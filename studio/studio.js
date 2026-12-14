const $=id=>document.getElementById(id), ctx=Object.assign(document.createElement('canvas'),{width:418,height:418}).getContext('2d')
const mode=$('mode'),mood=$('mood'),now=()=>performance.now()
const art={},names=['santa','rusty','rudolph','mrs']
let who='santa',tier=-1,allowed=[],reaction='',since=0,until=0,scene=0,external=0,turn=-1,closed=-1
let audio,player,meter,samples,url,lastPose='',lastBlink=0,nextBlink=2200,amp=0
const places=new Image();places.src="places.png"
for(const n of [...names,"cookies","nog"]){
 let img=new Image()
 img.onload=()=>{
 art[n]=[]
 const d=n==="rudolph"?512:418;for(let i=0;i<(d===512?6:9);i++){
  let tile=document.createElement('canvas');tile.width=tile.height=418
  if(n==='mrs')tile.getContext('2d').drawImage(img,416*(i%3)+3,[0,419,835][Math.floor(i/3)],409,[411,407,409][Math.floor(i/3)],0,0,418,418)
  else tile.getContext('2d').drawImage(img,i%3*d+2,Math.floor(i/3)*d+2,d-4,d-4,0,0,418,418)
  art[n].push(tile)
 }
 }
 img.src=n+'.png'
 if($(n))$(n).onclick=()=>choose(n)
}
function choose(n){
 stop();who=n;names.forEach(x=>$(x).classList.toggle('active',x===n));settings()
}
function settings(){
 sips=0;snack=null;line='';story=0;foodOptions()
 allowed=['Listening','Jolly','Cheeky','Shocked','Laughing']
 if(tier<0)allowed=['Listening','Jolly','Cheeky','Laughing']
 if(tier>=0&&who==='santa')allowed.push('Sad')
 if(tier>=1)allowed.push('Grumpy')
 if(tier>=2)allowed.push('Angry','Crazed','Tipsy','Rude')
 if(tier===3)allowed.push('Furious','Drunk','Roast')
 if(who==='mrs')allowed=['Listening','Jolly','Knowing','Wink','Shocked','Laughing']
 if(who==='rudolph')allowed=['Listening','Smile','Yes','No','Shocked','Shy']
 $('guide').textContent= (who==='rusty'?(tier>=2?'Naughty Rusty. ':'Silly Rusty. '):'')+['Kind, short questions and silly giggles.','Gentle humour. No adult material.','Mild sarcasm and silly comebacks.','Adults only. Rude humour and tipsy acting.','Adults only. Stronger language and opt-in roasting.'][tier+1]+' Visual demo only.'
 mood.replaceChildren();$('buttons').replaceChildren()
 for(const r of allowed){
 if(!['Laughing','Shocked','Yes','No','Wink'].includes(r))mood.add(new Option(r,r))
 let b=document.createElement('button');b.textContent=r;b.onclick=()=>{scene=0;act(r)};$('buttons').append(b)
 }
 mood.value=who==='mrs'?'Listening':who==='rudolph'?'Listening':who==='santa'?'Jolly':tier>=2?'Cheeky':'Jolly'
}
mode.onchange=()=>{
 if(mode.selectedIndex>=3&&!confirm('Is everyone on this call 18 or older and comfortable with adult humour?')){mode.selectedIndex=tier+1;return}
 stop();tier=mode.selectedIndex-1;settings()
}
mood.onchange=()=>{scene=until=0}
function act(r,ms=2900){
 if(!allowed.includes(r))return false
 reaction=r;since=now();until=since+(r==='Laughing'?1390:ms);return true
}
function stop(){
 snack=null;line='';
 closed=turn;scene=until=amp=external=0
 if(player){player.pause();player=null}meter=null
 if(url)URL.revokeObjectURL(url);url=null
}
$('stop').onclick=stop
$('play').onclick=()=>{stop();scene=now()}
$('clip').onchange=async e=>{
 let file=e.target.files[0];if(!file)return
 stop();e.target.value=''
 try{
 audio??=new AudioContext();let p=player=new Audio(url=URL.createObjectURL(file))
 meter=audio.createAnalyser();meter.fftSize=1024;samples=new Float32Array(1024)
 audio.createMediaElementSource(p).connect(meter);meter.connect(audio.destination)
 p.onended=()=>{if(player===p)stop()}
 await audio.resume();if(player===p)await p.play()
 }catch{$('note').textContent='Could not play that clip. Try MP3 or WAV.'}
}
window.NorthPole={
 cue(id,r,ms){if(!Number.isInteger(id)||id<=closed||id<turn||!allowed.includes(r))return false
 if(id>turn){external=0;turn=id}return act(r,Math.max(200,Math.min(6000,Number(ms)||2500)))},
 level(id,v){if(id===turn&&id>closed&&Number.isFinite(v)){external=Math.min(1,Math.max(0,v));lastLevel=now()}},
 retro(id){return id===turn&&id>closed?memory():false}, interrupt:stop, end:finish, action(id,name){if(id!==turn||id<=closed)return false;return treat(name)}, options:()=>({character:who,tier,personality:mood.value,allowed:[...allowed],actions:menu(),sips,location:place.value})
}
let lastLevel=0
// Cache each painted feature once. Transparent falloff follows each eye
// and the full moving jaw, including the edges of the widest mouth.
const layers=new WeakMap()
function feature(tile, part, elf){
 let cache=layers.get(tile)
 if(!cache){cache={};layers.set(tile,cache)}
 if(!cache[part]){
  const surface=document.createElement('canvas')
  surface.width=surface.height=418
  const g=surface.getContext('2d')
  function oval(x,y,rx,ry,angle,solid){
   g.save()
   g.translate(x,y);g.rotate(angle);g.scale(rx,ry)
   const grad=g.createRadialGradient(0,0,0,0,0,1)
   grad.addColorStop(0,'white')
   for(let i=0;i<=16;i++){
    const u=i/16
    grad.addColorStop(solid+(1-solid)*u,'rgba(255,255,255,'+(1-u*u*(3-2*u))+')')
   }
   g.fillStyle=grad;g.fillRect(-1,-1,2,2);g.restore()
  }
  if(part==='mouth'){
   if(elf)oval(215,272,106,69,.12,.61)
   else oval(235,289,119,80,-.035,.59)
  }else{
   if(elf)oval(187,155,52,38,.23,.46)
   else oval(177,177,51,33,-.12,.47)
   if(part==='blink'){
    if(elf)oval(279,177,51,38,.21,.47)
    else oval(272,171,51,33,-.06,.47)
   }
  }
  g.globalCompositeOperation='source-in'
  g.drawImage(tile,0,0)
  cache[part]=surface
 }
 ctx.drawImage(cache[part],0,0)
}
function render(t){
 requestAnimationFrame(render)
 let a=art[who];if(!a)return
 const elf=who==='rusty',k=+$('power').value/100,dt=t-scene
 let r=t<until?reaction:mood.value,level=t-lastLevel<160?external:0,age=t-since
 if(scene){
 const script=['Listening','Cheeky','Shocked',tier===3?'Furious':tier===2?'Angry':tier?'Grumpy':'Jolly','Laughing','Listening']
 if(tier<0){script[2]='Jolly';script[3]='Cheeky'}
 if(who==='mrs')script.splice(0,6,'Listening','Jolly','Knowing','Shocked','Laughing','Wink')
 if(who==='rudolph')script.splice(0,6,'Smile','Yes','Shy','Shocked','No','Listening')
 let i=Math.floor(dt/1550)
 if(i>=6)scene=0
 else {r=script[i]||'Listening';age=dt%1550;if(i===1||i===3) level=Math.max(0,Math.sin(age*.021)+.25*Math.sin(age*.04))}
 }
 if(meter){meter.getFloatTimeDomainData(samples);let sum=0;for(const x of samples)sum+=x*x;level=Math.min(1,Math.max(0,Math.sqrt(sum/samples.length)-.009)*7)}
 amp+=(level-amp)*(level>amp?.65:.36)
 if(sips&&t>=until&&!scene)r=sips===1?'Cheeky':sips===2?'Tipsy':'Drunk'
 let laugh=r==='Laughing',beat=laugh&&age<1260?Math.sin(Math.PI*(age%420)/420)**2:0
 let drunk=['Tipsy','Drunk'].includes(r),mad=['Angry','Furious','Grumpy','Rude'].includes(r),wild=['Crazed','Shocked'].includes(r)
 let pose=mad?8:wild?6:r==='Sad'||(elf&&(drunk||r==='Roast'||r==='Cheeky'))?7:laugh&&beat>.36?5:r==='Jolly'?2:0
 if(t>nextBlink){lastBlink=t;nextBlink=t+2200+Math.random()*2800}
 let blink=t-lastBlink<115||drunk&&Math.sin(t*.0028)>.96
 if(who==='mrs'){
 const frame=r==='Wink'?8:r==='Knowing'?7:r==='Shocked'?6:r==='Laughing'?5:blink?1:amp>.58?3:amp>.14?(Math.sin(t*.014)>.6?4:2):r==='Jolly'?2:0
 mrsFrame=frame;paint(t,0,beat*k);$('status').textContent='Mrs. Claus · '+r;return
 }
 if(who==='rudolph'){deerState={r,age,blink};paint(t,0,0);$('status').textContent='Rudolph · '+r;return}
 ctx.drawImage(a[pose],0,0)
 // Swap registered eye and jaw drawings independently.
 if(blink&&!laugh&&pose!==8&&pose!==6)feature(a[1],'blink',elf)
 let mouth=laugh?(beat>.36?5:4):amp>.62?3:amp>.14?(Math.sin(t*.014)>.6?4:2):(player||external||scene&&[1,3].includes(Math.floor(dt/1550)))?0:pose
 if(mouth!==pose)feature(a[mouth],'mouth',elf)
 if(!blink&&r==='Cheeky'&&Math.sin(t*.003)>.98)feature(a[1],'wink',elf)
 const s=1
 // Camera push, with no stretching of individual features.
 if(s>1)ctx.drawImage(ctx.canvas,210-210*s,196-196*s,418*s,418*s)
 const sway=drunk?(r==='Drunk'?3:1.5)*Math.sin(t*.0027)*k:0
 paint(t,sway,beat*k)
 let label=(elf?'Rusty':'Santa')+' · '+r
 if(snack)label=snack.name
 if(label!==lastPose){$('status').textContent=lastPose=label}
}

const screenCtx=$('screen').getContext('2d'),place=$('place')
let sips=0,snack=null,snow=true
const rooms=['Fireside','Toy workshop','Mrs. Claus’s bakery','Reindeer stable','Sleigh rooftop','Northern lights','North Pole mailroom','Christmas tree','Ice palace']
rooms.forEach(x=>place.add(new Option(x,x)))
place.selectedIndex=5
function syncRoom(){$('meteor').hidden=![4,5,8].includes(place.selectedIndex)}
place.onchange=syncRoom
$('shuffle').onclick=()=>{place.selectedIndex=(place.selectedIndex+1+Math.floor(Math.random()*8))%9;syncRoom()}

$('snow').onclick=()=>{$('snow').textContent=(snow=!snow)?'Snow on':'Snow off'}
$('full').onclick=()=>document.body.classList.add('live')
function finish(){stop();mode.selectedIndex=0;tier=-1;choose('santa');document.body.classList.remove('live')}
$('end').onclick=finish
function menu(){if(['rudolph','mrs'].includes(who))return [];return ['Cookie','Milk',...(who==='santa'?['Gingerbread']:tier>=2?['Spiked eggnog']:[])]}
function foodOptions(){
 $('kitchen').hidden=!menu().length;$('retro').hidden=who!=='santa';$('food').replaceChildren()
 for(const name of menu()){
 let b=document.createElement('button');b.textContent=name;b.onclick=()=>treat(name);$('food').append(b)
 }
 $('stage').textContent=who==='rusty'&&tier>=2?['Rusty · On duty','Rusty · Feeling merry','Rusty · Tipsy','Rusty · Completely sauced'][sips]:''
}
function treat(name){
 if(!menu().includes(name)||snack)return false
 if(name==='Spiked eggnog'&&(tier<2||who!=='rusty'))return false
 line='';scene=until=0;snack={name,start:now(),row:menu().indexOf(name)}
 return true
}
const flakes=Array.from({length:134},(_,i)=>[i*127%450,i*193%800,1+(i%7)*.29])
const powerFX=$('ambience'),snowButton=$('snow')
const windows=[[[0,53,77,314],[404,37,46,263]],[[10,41,150,296]],[[247,0,203,270]],null,null,null,[[310,53,140,340]],[[0,66,103,400]],null]
const bulbs=[
 [[78,31],[113,19],[158,35],[172,96],[255,68],[297,109],[318,62],[210,156],[261,171],[52,299],[113,301],[391,292]],
 [[245,82],[277,26],[217,182],[331,162],[406,215],[62,601],[373,606]],
 [[55,67],[76,16],[97,56],[142,22],[203,38],[261,18],[315,53],[383,20],[426,39],[224,196],[166,182]],
 [[23,69],[41,89],[72,107],[180,84],[202,58],[250,36],[282,47],[315,64],[377,80]],
 [[64,219],[92,202],[405,272],[388,244],[26,230]],
 [],
 [[45,21],[100,54],[153,95],[188,124],[259,111],[38,96],[73,157],[20,209],[95,137]],
 [[270,59],[234,98],[289,109],[232,159],[311,152],[335,182],[183,204],[248,206],[354,221],[390,251],[144,260],[409,307],[52,468],[36,517],[424,534],[65,581],[108,624],[357,625],[404,570],[377,655],[80,728]],
 [[95,206],[162,162],[235,214],[378,205],[329,113],[281,195],[115,231],[386,275]]
]
const lamps=[[[97,218],[129,218],[341,217],[370,212]],[[209,152]],[[137,190]],[[146,183]],[[370,492]],[],[[161,236]],[[265,58]],[[24,337]]]
const mist=document.createElement('canvas');mist.width=150;mist.height=96
const fog=mist.getContext('2d'),rays=fog.createImageData(150,96)
let skyTick=-1,meteorStart=now()+7700
function aurora(c,u){
 const tick=Math.floor(u*16)
 if(tick!==skyTick){
 skyTick=tick
 const data=rays.data
 for(let x=0;x<150;x++){
 const p=x/150,a=p*6.3-u*.39,b=p*11+u*.47
 const ridge=51+15*Math.sin(a)+7*Math.sin(b)+2*Math.sin(31*p-u)
 const fold=.65+.17*Math.sin(38*p+u)+.10*Math.cos(94*p-u*2)+.08*Math.cos(167*p+u)
 const hue=.5+.5*Math.sin(a*.8+u*.75)
 for(let y=0;y<96;y++){
 const dy=y-ridge, L=fold*(.45*Math.exp(-Math.abs(dy)/5)+.52*Math.exp(-Math.abs(dy)/(dy<0?23:3))+.32*Math.exp(-Math.abs(y-24-13*Math.cos(b*.61))/9))
 const j=4*(x+150*y)
 data[j]=46+86*hue;data[j+1]=255-75*hue;data[j+2]=134+121*hue;data[j+3]=Math.min(255,245*L*Math.min(1,(95-y)/13))
 }
 }
 fog.putImageData(rays,0,0)
 }
 c.drawImage(mist,0,0,450,288)
}
function atmosphere(c,i,t){
 const k=Number(powerFX.value)/100
 if(!k)return
 const u=t/1000,out=!windows[i]
 c.save();c.globalAlpha=k;c.globalCompositeOperation='screen'
 function glow(x,y,r,color,v){
 const g=c.createRadialGradient(x,y,0,x,y,r)
 g.addColorStop(0,color);g.addColorStop(.28,color+'80');g.addColorStop(1,color+'00')
 c.globalAlpha=k*v;c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
 }
 function sparkle(x,y,v,col,size){
 glow(x,y,size*2.2,col,v*.77)
 c.globalAlpha=v*k;c.fillStyle='#fffbea'
 c.beginPath();c.arc(x,y,1+v,0,6.284);c.fill()
 if(v>.57){
 const l=(v-.57)*size*2.6
 c.beginPath();c.moveTo(x,y-l);c.lineTo(x+.9,y-.7);c.lineTo(x+l*.68,y);c.lineTo(x+.9,y+.7);c.lineTo(x,y+l);c.lineTo(x-.9,y+.7);c.lineTo(x-l*.68,y);c.lineTo(x-.9,y-.7);c.fill()
 }
 }
 if(i===5)aurora(c,u)
 bulbs[i].forEach(([x,y],n)=>sparkle(x,y,.14+.86*(.5+.5*Math.sin(n*7.81+u*(1.6+n%5*.35)))**3,'#ffad43',i===7?10:7))
 lamps[i].forEach(([x,y],n)=>{
 const f=.75+.13*Math.sin(7*u+n)+.07*Math.cos(13*u-3*n)+.05*Math.sin(u*19+n*9)
 glow(x,y,i===0?61:92,'#ff9a2d',f)
 glow(x,y,18,'#ffcf5b',f)
 if(i===0){
 const h=14*f,lean=2.1*Math.sin(u*5+n)
 c.fillStyle='#fff6c2';c.beginPath();c.moveTo(x,y+4);c.bezierCurveTo(x-6,y,x+lean,y-h*.6,x+lean,y-h);c.bezierCurveTo(x+4,y-h*.4,x+5,y+1,x,y+4);c.fill()
 }
 })
 if(i===0)glow(219,545,250,'#ff731e',.61+.12*Math.sin(7*u)+.09*Math.cos(11*u))
 if([4,5,8].includes(i)){
 for(let n=0;n<38;n++){
 const x=(n*171.43+13)%450,y=(n*79.71+15)%(i===8?105:177)
 if(y>25&&y<95&&x>84&&x<366)continue
 sparkle(x,y,(.5+.5*Math.sin(n*4.91+u*(1.06+n%4*.32)))**5,'#b1dbff',5.5)
 }
 const elapsed=t-meteorStart,cycle=Math.floor(elapsed/23000),q=(elapsed%23000)/1260
 if(elapsed>=0&&q<1){
 const dir=cycle%2?-1:1,x=dir>0?18+410*q:432-410*q,y=98+107*q,tail=100*Math.sin(Math.PI*q)
 const g=c.createLinearGradient(x-dir*tail,y-tail*.261,x,y)
 g.addColorStop(0,'#93ccff00');g.addColorStop(1,'#fffef2')
 c.globalAlpha=k*Math.sin(Math.PI*q);c.strokeStyle=g;c.lineWidth=2;c.beginPath();c.moveTo(x-dir*tail,y-tail*.261);c.lineTo(x,y);c.stroke()
 sparkle(x,y,Math.sin(Math.PI*q),'#b0e6ff',9)
 }
 }
 c.restore()
 if(snow){
 c.save()
 if(!out){c.beginPath();for(const rect of windows[i])c.rect(...rect);c.clip()}
 for(let n=0;n<flakes.length;n++){
 const [x,y,r]=flakes[n],z=r/3
 const xx=((x+u*8*z+14*Math.sin(u*.64+n*7.3)+500)%490)-20, yy=(y+u*(14+48*z*z))%812-6
 c.globalAlpha=k*(.29+.61*z);c.fillStyle='#fff';c.beginPath();c.arc(xx,yy,r*(out?.83:.48),0,Math.PI*2);c.fill()
 }
 c.restore()
 }
}
$('meteor').onclick=()=>{if(![4,5,8].includes(place.selectedIndex))return;if(!+powerFX.value)powerFX.value=75;meteorStart=now()}

const jolly=new Image();jolly.src="jolly.png";const cast=new Image();cast.src="cast.png"
const face=document.createElement('canvas');face.width=face.height=418
const patch=face.getContext('2d')
const figures=document.createElement('canvas');figures.width=450;figures.height=800
const fg=figures.getContext('2d')
function rudolph(c,t){
 const r=deerState.r,age=deerState.age
 const nod=r==='Yes',no=r==='No',shy=r==='Shy',shock=r==='Shocked'
 const wave=Math.sin(Math.min(1,Math.max(0,age/1600))*Math.PI*4)
 const frame=shy?3:no?4:shock?2:r==='Smile'||amp>.17?1:deerState.blink?5:0
 const [x,y]=[[273,292],[273,289],[273,288],[275,313],[287,294],[273,292]][frame]
 c.save()
 c.translate(225+(no?wave*17:0),560+Math.sin(t*.002)*2+(nod?wave*16:0))
 c.rotate(no?wave*.065:shy?-.06:0)
 c.scale(1.16,1.16);c.translate(-264,-264)
 c.drawImage(art.rudolph[frame],0,0,512,512)
 const strength=Math.min(1,.39+.14*Math.sin(t*.005)+.34*amp+(shock||shy?.46:nod?.25:0))
 const light=c.createRadialGradient(x,y,2,x,y,47+strength*45)
 light.addColorStop(0,'#ffac8c');light.addColorStop(.24,'#ff1414');light.addColorStop(.54,'#ff121274');light.addColorStop(1,'#ff000000')
 c.globalAlpha=strength;c.globalCompositeOperation='screen';c.fillStyle=light;c.fillRect(x-100,y-100,200,200)
 c.restore()
}
let deerState={},mrsFrame=0

function portrait(c,i,t,sway,beat){
 if(who==='mrs'){
 const h=554+3*Math.sin(t*.002)+beat*8
 c.drawImage(art.mrs[mrsFrame],i===2?-93:-69,812-h,h,h)
 return
 }
 if(who==="rudolph"){rudolph(c,t);return}
 if(!cast.naturalWidth||!jolly.naturalWidth)return
 const elf=who==='rusty',x0=elf?790:0
 patch.clearRect(0,0,418,418)
 patch.save()
 patch.translate(elf?222:227,elf?204:216)
 patch.scale(elf?115:137,elf?143:152)
 let grad=patch.createRadialGradient(0,0,0,0,0,1)
 grad.addColorStop(0,'white');grad.addColorStop(.68,'white');grad.addColorStop(.82,'#ffffffc0');grad.addColorStop(1,'#ffffff00')
 patch.fillStyle=grad;patch.fillRect(-1,-1,2,2);patch.restore()
 if(snack){
 // Preserve the painted hand and object during a closer cutaway.
 const idx=snack.row*3+((t-snack.start)<925?0:(t-snack.start)<1870?1:2)
 const edge=(elf?[
 'M0 378 Q10 351 35 344 Q58 304 107 329 Q160 261 210 327 L228 370 L197 418 H0Z',
 'M0 358 L24 329 L59 296 L111 291 L168 244 L226 289 L169 418 H0Z',
 'M0 388 L38 345 L61 339 L98 340 L134 312 L173 322 L195 365 L168 418 H0Z',
 'M0 380 L29 328 L71 324 L71 292 Q87 272 176 293 L178 418 H0Z',
 'M0 338 L48 286 L74 253 L120 247 L141 213 L218 236 L240 270 L157 418 H0Z',
 'M0 376 L20 353 L46 349 L46 303 Q85 287 154 311 L148 418 H0Z',
 'M0 321 L30 303 L50 280 L75 292 L97 290 L98 251 L110 247 L123 278 L205 279 L202 418 H0Z',
 'M0 235 L16 210 L69 192 L114 203 L183 171 L236 218 L180 350 L99 365 L0 402Z',
 'M0 350 L22 343 L38 317 L69 318 L88 320 L155 326 L194 349 L171 418 H0Z'
 ]:[
 'M0 364 L42 322 L102 310 L177 313 L236 310 L280 366 L273 418 H0Z',
 'M0 321 L80 273 L162 264 L274 248 L280 350 L200 418 H0Z',
 'M0 347 L40 314 L106 300 L221 335 L239 418 H0Z',
 'M0 364 L54 323 L68 291 L180 285 L191 418 H0Z',
 'M0 333 L54 275 L128 239 L220 201 L248 297 L187 418 H0Z',
 'M0 372 L36 345 L56 304 L163 308 L169 418 H0Z',
 'M0 336 L72 285 L200 255 L233 418 H0Z',
 'M0 315 L76 268 L218 250 L250 418 H0Z',
 'M0 373 L63 317 L142 264 L219 316 L224 418 H0Z'
 ])[idx]
 patch.fillStyle='white';patch.fill(new Path2D(edge))
 }
 patch.globalCompositeOperation='source-in';patch.drawImage(ctx.canvas,0,0);patch.globalCompositeOperation='source-over'
 fg.clearRect(0,0,450,800);fg.save()
 const z=elf?1.19:1.018,anchor=elf?1202:512,eye=elf?293:221
 if(snack){
 const k=1.19
 fg.translate(-21,800-417*k);fg.scale(k/z,k/z);fg.translate((elf?233:225)*z-anchor,(elf?164:173)*z-eye)
 }else{
 const dx=[49,-26,27,41,-30,14,-30,41,-19][i]
 const scale=(elf?.722:(i===0?.466:.61))+[0,.022,.034,0,.016,-.01,.025,0,.01][i]
 fg.translate(225+dx*(elf?1:i===0?0:.48),(elf?391:i===0?211:318)+3*Math.sin(t*.00165)-8*beat)
 fg.rotate(sway*.017453);fg.scale(scale,scale);fg.translate(-anchor,-eye)
 }
 if(!elf)fg.drawImage(jolly,0,0);else fg.drawImage(cast,x0,0,elf?746:790,1024,x0,0,elf?746:790,1024)
 fg.translate(anchor,eye);fg.rotate(elf?.015:0);fg.scale(z,z)
 fg.drawImage(face,elf?-233:-225,elf?-164:-173)
 fg.restore()
 fg.globalCompositeOperation='source-atop'
 const cool=[4,5,8].includes(i),p=Number(powerFX.value)/100
 let g=fg.createLinearGradient(0,0,450,0)
 g.addColorStop(0,cool?'#2779cc50':'#ffa24146');g.addColorStop(.53,cool?'#16235821':'#ffb13504');g.addColorStop(1,cool?'#1428435a':'#421b103a')
 fg.fillStyle=g;fg.fillRect(0,0,450,800)
 if(i===0||i===3||i===5){
 fg.globalAlpha=p*(i===5?.11+.055*Math.sin(t*.001):.11+.027*Math.sin(t*.008)+.017*Math.sin(t*.014))
 fg.fillStyle=i===5?'#70ffdf':'#ffb943';fg.fillRect(0,0,450,800)
 }
 fg.globalAlpha=1;fg.globalCompositeOperation='source-over';c.drawImage(figures,0,0)
}

function paint(t,sway,beat){
 const c=screenCtx,i=place.selectedIndex,w=941/3,h=1672/3
 if(places.naturalWidth)c.drawImage(places,i%3*w+2,Math.floor(i/3)*h+2,w-4,h-4,0,0,450,800)
 const shade=c.createLinearGradient(0,0,0,800);shade.addColorStop(0,'#0415283a');shade.addColorStop(.38,'#04152808');shade.addColorStop(.72,'#04152808');shade.addColorStop(1,'#05142247')
 c.fillStyle=shade;c.fillRect(0,0,450,800)
 atmosphere(c,i,t)
 let caption=''
 if(snack){
 const elapsed=t-snack.start,seq=art[who==='santa'?'cookies':'nog']
 if(elapsed>=3400){
 if(snack.name==='Spiked eggnog'&&tier>=2&&who==='rusty'){sips=Math.min(3,sips+1);foodOptions()}
 snack=null
 }else if(seq){
 let base=snack.row*3
 for(const [index,start] of [[0,0],[1,850],[2,1790]]){
 ctx.globalAlpha=Math.max(0,Math.min(1,(elapsed-start)/160));ctx.drawImage(seq[base+index],0,0)}
 ctx.globalAlpha=1
 caption=snack.name==='Cookie'?'Mrs. Claus makes the best cookies!':snack.name==='Milk'?'Have I got a milk moustache?':snack.name==='Gingerbread'?'He ran as fast as he could!':['Just a splash of rum…','Is the workshop spinning?','Who put two hats on you?','I’m calling a sleigh taxi.'][sips]
 }
 }
 portrait(c,i,t,sway,beat)
 $('dialogue').textContent=caption||(t<lineUntil?line.replace('|',' '):'')
}
let line='',lineUntil=0,story=0
const stories=[
 'My first Nintendo had two buttons.|How many do you need these days?',
 'Mrs. Claus named every Cabbage Patch doll.|What would you call yours?',
 'I tried a pogo stick in the workshop.|Guess who put a hole in the ceiling?',
 'Are you on the interweb?|The elves say I need a faster sleigh.',
 'Who fed the Tamagotchi?|I thought it was a very small clock.',
 'I hid a Game Boy in my mitten once.|How do you think Mrs. Claus found it?',
 'The elves made a track for Hot Wheels.|It goes all the way to the bakery!',
 'I asked for a quiet toy in the ’90s.|Rusty gave me a Furby.',
 'Do you remember the Sears Wish Book?|What page did you turn to first?'
]
function memory(){
 if(snack||who!=='santa')return false
 const choices=tier<0?[2,1,6,0,4,5,7]:stories.map((_,i)=>i)
 const id=choices[story++%choices.length]
 line=stories[id];lineUntil=now()+6800
 scene=0;act(id===2?'Laughing':'Cheeky',1800);return line.replace('|',' ')
}
$('retro').onclick=memory
choose(who);requestAnimationFrame(render)
