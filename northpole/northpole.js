/* North Pole V4 live renderer.
   Ported from the V4 debug studio (studio/studio.js) for the live call page.
   No studio controls, no captions or labels on the image, no file picker.
   Public API: window.NorthPole (see README "North Pole V4"). */
(function(){
"use strict";
var BASE=(document.currentScript&&document.currentScript.src||"").replace(/[^\/]*$/,"");
var now=function(){return performance.now()};
var CAST=["santa","mrs","rusty","rudolph","operator"]; /* operator: the switchboard, room only, nobody on screen */
var ROOMS=["Fireside","Toy workshop","Mrs. Claus's bakery","Reindeer stable","Sleigh rooftop","Northern lights","North Pole mailroom","Christmas tree","Ice palace"];
var SKY=[4,5,8];
var NEEDS={santa:["santa","jolly"],mrs:["mrs"],rusty:["rusty","cast"],rudolph:["rudolph"],operator:[]};
var art={operator:[]};

/* ---------- settings (validated) ---------- */
var S={who:"santa",tier:-1,location:0,personality:"",intensity:.74,ambience:.75,snow:true,fps:30};
function clamp(v,a,b,d){v=Number(v);return isFinite(v)?Math.min(b,Math.max(a,v)):d}

/* ---------- assets: textures cached once, active character first ---------- */
var imgs={},waiting={};
function loadImg(n){
  if(imgs[n])return imgs[n];
  imgs[n]=new Promise(function(res){var i=new Image();i.crossOrigin="anonymous";i.decoding="async";i.onload=function(){res(i)};i.onerror=function(){res(null)};i.src=BASE+n+".webp"});
  return imgs[n];
}
function tiles(img,count,d,mrs){
  var out=[];
  for(var i=0;i<count;i++){
    var tile=document.createElement("canvas");tile.width=tile.height=418;var g=tile.getContext("2d");
    if(mrs)g.drawImage(img,416*(i%3)+3,[0,419,835][Math.floor(i/3)],409,[411,407,409][Math.floor(i/3)],0,0,418,418);
    else g.drawImage(img,i%3*d+2,Math.floor(i/3)*d+2,d-4,d-4,0,0,418,418);
    out.push(tile);
  }
  return out;
}
function need(n){
  if(art[n]||waiting[n])return waiting[n]||Promise.resolve();
  waiting[n]=loadImg(n).then(function(img){
    if(!img)return;
    if(n==="santa"||n==="rusty"||n==="cookies")art[n]=tiles(img,9,418);
    else if(n==="mrs")art[n]=tiles(img,9,418,true);
    else if(n==="rudolph")art[n]=tiles(img,6,512);
    else if(n==="rusty-snacks")art.nog=tiles(img,6,418).concat(art.nog?art.nog.slice(6):[]);
    else if(n==="rusty-nog"){var row=tiles(img,3,418);art.nog=(art.nog||[]).slice(0,6);while(art.nog.length<6)art.nog.push(null);art.nog=art.nog.concat(row)}
    else if(/-face$/.test(n))faces[n.slice(0,-5)]={img:img,parts:{}};
    else if(n==="rudolph-turns")art.turns=turnTiles(img);
    else if(/cheers-/.test(n)){var cw=n.replace(/^.*cheers-/,""),ad=n.indexOf("adult/")===0;if(ad&&S.tier<2)return;(ad?cheersAdult:cheers)[cw]=tiles(img,Math.round(img.height/418)*3,418)}
    else art[n]=img;
  });
  return waiting[n];
}
/* adult assets are gated: the eggnog row is a separate file, only fetched for adult tiers */
/* Locked-head face parts (the Christmas Eve art pack). Each actor has one small sheet: nine mouth shapes on the top
   row and nine eye states on the bottom row, already fitted to the head this renderer draws and already cut to a
   soft mask, so only the part of the face that changes is ever drawn. FACE holds where each row sits on the 418 tile. */
var FACE={"santa":{"mx":139,"my":217,"ex":104,"ey":74,"cw":237,"ch":153},"rusty":{"mx":119,"my":206,"ex":122,"ey":70,"cw":226,"ch":158},"mrs":{"mx":170,"my":205,"ex":146,"ey":122,"cw":175,"ch":110}},faces={};
function facePart(who,row,k){
  var f=faces[who],F=FACE[who];if(!f)return null;
  var key=row*9+k,c=f.parts[key];
  if(!c){c=f.parts[key]=mk(F.cw,F.ch);c.getContext("2d").drawImage(f.img,k*F.cw,row*F.ch,F.cw,F.ch,0,0,F.cw,F.ch)}
  return c;
}
/* Rudolph's nine head turns, fitted to his bust: straight, left, right, down, up, lean left, lean right, left-down, right-up */
var TURN_NOSE=[[271.5,291.7],[198.2,289.3],[337.9,290.2],[269.2,346.6],[268.2,228.9],[287.9,280.6],[273.0,283.5],[211.8,332.4],[344.9,252.7]];
function turnTiles(img){
  var out=[],d=img.width/3;
  for(var i=0;i<9;i++){var tl=mk(418,418);tl.getContext("2d").drawImage(img,i%3*d+d*2/512,Math.floor(i/3)*d+d*2/512,d*508/512,d*508/512,0,0,418,418);out.push(tl)}
  return out;
}
/* toasts: kid-safe rows and the rows with alcohol are separate files; the adult file is only asked for on an adult call */
var cheers={},cheersAdult={};
var TOASTS={santa:[["Cocoa","Milk and cookie"],["Tequila"]],mrs:[["Cocoa"],["Peppermint martini","Champagne"]],rusty:[["Cocoa"],["Rusty Nail","Rum"]]};
function toastMenu(){var m=TOASTS[S.who];return m?m[0].concat(S.tier>=2?m[1]:[]):[]}
function toastSheets(){return TOASTS[S.who]?["cheers-"+S.who].concat(S.tier>=2?["adult/cheers-"+S.who]:[]):[]}
function toastTile(i){var w=S.who,a=cheers[w]||[];return i<a.length?a[i]:S.tier>=2&&cheersAdult[w]?cheersAdult[w][i-a.length]:null}
/* leaving an adult call: forget every adult picture and anything queued, so nothing adult can be drawn on a kids' call */
function dropAdult(){
  cheersAdult={};if(art.nog)art.nog=art.nog.slice(0,6);
  Object.keys(imgs).forEach(function(k){if(k.indexOf("adult/")===0||k==="rusty-nog"){delete imgs[k];delete waiting[k]}});
  if(prop&&prop.adult)prop=null;if(toast){var c=toast.cb;toast=null;if(c)try{c(false)}catch(e){}}
  /* the studio rig forgets a drink in progress and what it left on the face */
  if(RIG.rig)try{RIG.rig.reset()}catch(e){}
}
function snackSheets(){return S.who==="santa"?["cookies"]:S.who==="rusty"?(S.tier>=2?["rusty-snacks","rusty-nog"]:["rusty-snacks"]):[]}
function ready(who){return NEEDS[who].every(function(n){return n==="jolly"||n==="cast"?!!art[n]:!!art[n]})&&!!art.places}
function extras(who){return (FACE[who]?[who+"-face"]:who==="rudolph"?["rudolph-turns"]:[])}
function loadFor(who){extras(who).forEach(need);return Promise.all(["places"].concat(NEEDS[who]).map(need))}
function preloadRest(){
  var later=CAST.filter(function(c){return c!==S.who});
  var go=function(){later.forEach(function(c){NEEDS[c].forEach(need);extras(c).forEach(need)});snackSheets().forEach(need);toastSheets().forEach(need)};
  if(window.requestIdleCallback)requestIdleCallback(go,{timeout:2500});else setTimeout(go,800);
}

/* ---------- Santa Studio v5 rig (switch: ?rig=1 once, ?rig=0 to turn off; needs WebGL, else the classic picture stays) ---------- */
var RIG={want:false,rig:null,loading:null,r:"Listening",level:0,talk:false};
/* Speech engine (speech.js): plans every mouth shape from the words and the sound. One instance, sampled once a frame,
   shared by the classic picture and the rig. NorthPoleSync is the door the Android app feeds the timed voice level through. */
var lastSum="",lastSumAt=-1e9,base0=[0,0,0];
var ENG=window.NorthPoleSpeech?window.NorthPoleSpeech.create():null,LIPS=null,voiceFn=null,fedAt=-1e9,planned=false;
/* calibration saved on this device by the developer panel (calib.js) */
try{var savedLips=JSON.parse(localStorage.getItem("santa.lips")||"null");if(ENG&&savedLips)ENG.preset(savedLips)}catch(e){}
var dryUntil=-1e9;
window.NorthPoleSync={engine:ENG,version:1,
  levels:function(t0,step,arr){if(ENG&&arr&&arr.length){ENG.levels(+t0,+step,arr);fedAt=now()}},
  route:function(name,ms){return ENG?ENG.route(name,ms):null},
  /* one line of real measurements from this call, added to the app's hang-up note so they can be read afterwards */
  summary:function(){if(lastSum&&now()-lastSumAt<4000)return lastSum;try{var st=NP.stats(),d=ENG?ENG.diag():{},r=ENG?ENG.route():{};
    return "V8 "+["s"+Math.round(st.seconds),"f"+(st.frames-base0[0]),"fps"+(st.seconds>1?Math.round((st.frames-base0[0])/st.seconds):0),"set"+st.fps,"paint"+st.paintMs,"miss"+(st.missed-base0[1]),"gaps"+(st.longGaps-base0[2]),
      "rig"+(RIG.want&&RIG.rig?1:0),"al"+(d.chunks||0),"est"+(d.estChunks||0),"late"+(d.late||0),"lead"+(d.lead||0),"lag"+(d.lag==null?"x":d.lag),"rt"+(r.name||"")+"/"+(r.latency||0)+"/"+(r.offset||0)].join(" ")}catch(e){return "V8 err"}}};
try{var rq=/[?&]rig=([01])/.exec(location.search);if(rq)localStorage.setItem("santa.rig",rq[1]);RIG.want=localStorage.getItem("santa.rig")==="1"}catch(e){RIG.want=/[?&]rig=1/.test(location.search)}
function rigOn(){return RIG.want&&!!RIG.rig&&!snack&&!toast&&flyAt<-1e8&& /* toasts and the flight use the classic frames */ RIG.rig.has(S.who)&&!RIG.rig.lost()}
function rigLoad(){
  if(!RIG.want||RIG.loading)return RIG.loading;
  RIG.loading=new Promise(function(res){var sc=document.createElement("script");sc.src=BASE+"rig.js?v=8.0";sc.onload=res;sc.onerror=res;document.head.appendChild(sc)})
    .then(function(){return Promise.all([need("santa"),need("jolly"),loadImg("cookies"),loadImg("mrs"),loadImg("rusty"),loadImg("cast"),loadImg("rudolph")])})
    .then(function(r){try{if(window.NorthPoleRig&&art.santa&&art.jolly)RIG.rig=window.NorthPoleRig.create({tiles:art.santa,body:art.jolly,cookies:r[2],mrs:r[3],rusty:r[4],cast:r[5],rudolph:r[6],speech:ENG})}catch(e){RIG.rig=null}});
  return RIG.loading;
}

/* ---------- acting state ---------- */
var allowed=[],reaction="",since=0,until=0,external=0,lastLevel=0,turn=-1,closed=-1,amp=0;
var lastBlink=0,nextBlink=2200,sips=0,snack=null,deerState={r:"Listening",age:0,blink:false,lean:0,open:false,openAt:0},mrsFrame=0;
var rareAt=now()+15000;
/* motion state: everything is driven by elapsed time, nothing by frame counts */
var DT=33,prevT=0,shape=0,shapeAt=0,blinkDur=140,twoBlink=false,lastR="",kickAt=-1e9,noseX=273,noseY=292;
var M={b:0,x:0,r:0,talk:0,say:0,kick:0,px:0,py:0};
/* mouth model: one continuous "how open" value, eased twice so it has no sudden starts or stops.
   The mid and wide mouth shapes fade in over the resting mouth by how open it is, instead of switching. */
var mouthOpen=0,wMid=0,wWide=0,midShape=2,midFree=true,closing=0;
/* speech shapes: 0 closed, 1 parted, 2 EH, 3 AH, 4 OO, 5 EE, 6 F/V, 7 L, 8 M/B/P. The page sends the shape of each letter
   as the voice plays it; when none has arrived lately the smoothed voice level picks one instead. */
var vis=0,visAt=-1e9,visNow=0,visSince=0,browA=0,gaze={k:0,a:0,on:false,until:0,next:0},turnK=0,turnUntil=0,turnNext=0;
var toast=null,toastMix=null,prop=null,visMix=null;
function visemeNow(t,talking){
  var want=!talking?0:planned?LIPS.classic:t-visAt<210?vis:amp>.5?3:amp>.24?2:amp>.07?1:0;
  if(want!==visNow&&t-visSince>=38){visNow=want;visSince=t}
  return visNow;
}
/* eyes: a look to the side or up now and then while listening, and the brows lift on the loud syllables */
function eyesNow(t,talking,calm){
  browA+=((talking&&calm&&mouthOpen>.62?1:0)-browA)*(1-Math.exp(-DT/(talking?150:260)));
  if(!gaze.next)gaze.next=t+2500+Math.random()*3000;
  if(gaze.on&&(t>gaze.until||talking||!calm))gaze.on=false;
  if(!gaze.on&&gaze.a<.03&&!talking&&calm&&t>gaze.next){
    var pick=Math.random();gaze.k=pick<.3?1:pick<.6?2:pick<.78?3:pick<.9?6:8;gaze.on=true;
    gaze.until=t+500+Math.random()*900;gaze.next=gaze.until+2800+Math.random()*5200;
  }
  gaze.a+=((gaze.on?1:0)-gaze.a)*(1-Math.exp(-DT/90));
}
function mouthModel(talking){
  mouthOpen+=(amp-mouthOpen)*(1-Math.exp(-DT/26));
  wMid=ease((mouthOpen-.07)/.19);wWide=ease((mouthOpen-.48)/.24);
  /* the mid shape is only swapped while the mouth is shut, so the swap is never seen */
  if(wMid<.04){if(midFree){midShape=Math.random()<.34?4:2;midFree=false}}else if(wMid>.3)midFree=true;
  closing+=((talking?1:0)-closing)*(1-Math.exp(-DT/(talking?70:160)));
}
/* nose glow show: boost 0..1.5 builds the light, flashAt fires a bright burst */
var NOSE={boost:0,want:0,flashAt:-1e9,flashK:1};
var RAD=.017453;
function ease(q){q=q<0?0:q>1?1:q;return q*q*(3-2*q)}
/* mouth shape from the smoothed voice level, with hysteresis and a short hold so it never chatters:
   0 quiet, 2 or 4 mid shapes, 3 wide */
function voiced(t){
  var want=amp>(shape===3?.52:.62)?3:amp>(shape?.09:.14)?(Math.sin(t*.014)>.6?4:2):0;
  if(want!==shape&&t-shapeAt>=(want?50:45)){shape=want;shapeAt=t}
  return shape;
}
/* blink envelope 0..1: quick close, slower open */
function lid(t){var x=t-lastBlink;return x>=blinkDur?0:ease(Math.min(x/45,(blinkDur-x)/70))}
function allowList(who,tier){
  var a=["Listening","Jolly","Cheeky","Shocked","Laughing"];
  if(tier<0)a=["Listening","Jolly","Cheeky","Laughing"];
  if(tier>=0&&who==="santa")a.push("Sad");
  if(tier>=1)a.push("Grumpy");
  if(tier>=2)a.push("Angry","Crazed","Tipsy","Rude");
  if(tier===3)a.push("Furious","Drunk","Roast");
  if(who==="mrs")a=["Listening","Jolly","Knowing","Wink","Shocked","Laughing"];
  if(who==="rudolph")a=["Listening","Smile","Yes","No","Shocked","Shy"];
  if(who==="operator")a=["Listening"];
  return a;
}
function baselines(){return allowed.filter(function(r){return ["Laughing","Shocked","Yes","No","Wink"].indexOf(r)<0})}
function defaultMood(){return S.who==="mrs"||S.who==="rudolph"?"Listening":S.who==="santa"?"Jolly":S.tier>=2?"Cheeky":"Jolly"}
function menu(){if(S.who==="rudolph"||S.who==="mrs"||S.who==="operator")return [];return ["Cookie","Milk"].concat(S.who==="santa"?["Gingerbread"]:S.tier>=2?["Spiked eggnog"]:[])}
function refresh(keepMood){
  allowed=allowList(S.who,S.tier);
  var base=baselines();
  if(!keepMood||base.indexOf(S.personality)<0)S.personality=base.indexOf(S.personality)>=0?S.personality:defaultMood();
  if(allowed.indexOf(reaction)<0){reaction="";until=0}
}
function act(r,ms){
  if(allowed.indexOf(r)<0)return false;
  reaction=r;since=now();until=since+(r==="Laughing"?1390:(ms||2900));return true;
}

/* ---------- canvases ---------- */
var screen=null,sc=null,ctx=null,face,patch,figures,fg,mist,fog,rays,xfade,xf,faceMix,mouthMix,deerMix;
var fadeAt=-1e9,fadeMs=380,zoomAt=-1e9,holding=0;
function mk(w,h){var c=document.createElement("canvas");c.width=w;c.height=h;return c}
function makeBuffers(){
  ctx=mk(418,418).getContext("2d");
  face=mk(418,418);patch=face.getContext("2d");
  figures=mk(450,800);fg=figures.getContext("2d");
  faceMix=mixer(418);mouthMix=mixer(418);deerMix=mixer(418);toastMix=mixer(418);visMix=mixer(240);
  mist=mk(150,96);fog=mist.getContext("2d");rays=fog.createImageData(150,96);
  xfade=mk(450,800);xf=xfade.getContext("2d");
}

/* running dissolve: a small buffer that eases toward its target image (exact linear blend, alpha safe).
   It costs one extra draw only while something is changing, and holds no frame history. */
function mixer(d){var c=mk(d,d);return {c:c,g:c.getContext("2d"),d:d,key:null,group:null,left:0,last:0}}
function mixTo(m,src,key,group,t,tau,ox,oy){
  var g=m.g;ox=ox||0;oy=oy||0;
  if(m.group!==group||m.key===null){m.group=group;m.key=key;m.left=0;g.globalCompositeOperation="copy";g.drawImage(src,ox,oy);g.globalCompositeOperation="source-over"}
  else{
    if(key!==m.key){m.key=key;m.left=1}
    if(m.left>0){
      var a=1-Math.exp(-Math.min(120,Math.max(1,t-m.last))/tau);m.left*=1-a;
      if(m.left<.03){m.left=0;g.globalCompositeOperation="copy";g.drawImage(src,ox,oy)}
      else{g.globalCompositeOperation="destination-out";g.globalAlpha=a;g.fillStyle="#000";g.fillRect(0,0,m.d,m.d);g.globalCompositeOperation="lighter";g.drawImage(src,ox,oy);g.globalAlpha=1}
      g.globalCompositeOperation="source-over";
    }
  }
  m.last=t;return m.c;
}
/* dissolve the whole picture from a snapshot of what is on screen now (character, room and snack changes) */
function snapshot(ms,t){
  if(!screen||!xf)return false;
  xf.globalCompositeOperation="copy";xf.drawImage(screen,0,0);xf.globalCompositeOperation="source-over";
  fadeAt=t||now();fadeMs=ms;return true;
}

/* feathered feature masks (V2 masks, kept as supplied) */
var layers=new WeakMap();
function layer(tile,part,elf){
  var cache=layers.get(tile);if(!cache){cache={};layers.set(tile,cache)}
  if(!cache[part]){
    var surface=mk(418,418),g=surface.getContext("2d");
    var oval=function(x,y,rx,ry,angle,solid){
      g.save();g.translate(x,y);g.rotate(angle);g.scale(rx,ry);
      var grad=g.createRadialGradient(0,0,0,0,0,1);grad.addColorStop(0,"white");
      for(var i=0;i<=16;i++){var u=i/16;grad.addColorStop(solid+(1-solid)*u,"rgba(255,255,255,"+(1-u*u*(3-2*u))+")")}
      g.fillStyle=grad;g.fillRect(-1,-1,2,2);g.restore();
    };
    if(part==="mouth"){if(elf)oval(215,272,106,69,.12,.61);else oval(235,289,119,80,-.035,.59)}
    else{
      if(elf)oval(187,155,52,38,.23,.46);else oval(177,177,51,33,-.12,.47);
      if(part==="blink"){if(elf)oval(279,177,51,38,.21,.47);else oval(272,171,51,33,-.06,.47)}
    }
    g.globalCompositeOperation="source-in";g.drawImage(tile,0,0);cache[part]=surface;
  }
  return cache[part];
}
function feature(tile,part,elf,alpha){
  if(alpha<=.01)return;
  ctx.globalAlpha=alpha>1?1:alpha;ctx.drawImage(layer(tile,part,elf),0,0);ctx.globalAlpha=1;
}

/* ---------- atmosphere (behind the faces) ---------- */
var flakes=[];for(var n=0;n<134;n++)flakes.push([n*127%450,n*193%800,1+(n%7)*.29]);
var windows=[[[0,53,77,314],[404,37,46,263]],[[10,41,150,296]],[[247,0,203,270]],null,null,null,[[310,53,140,340]],[[0,66,103,400]],null];
var bulbs=[
 [[78,31],[113,19],[158,35],[172,96],[255,68],[297,109],[318,62],[210,156],[261,171],[52,299],[113,301],[391,292]],
 [[245,82],[277,26],[217,182],[331,162],[406,215],[62,601],[373,606]],
 [[55,67],[76,16],[97,56],[142,22],[203,38],[261,18],[315,53],[383,20],[426,39],[224,196],[166,182]],
 [[23,69],[41,89],[72,107],[180,84],[202,58],[250,36],[282,47],[315,64],[377,80]],
 [[64,219],[92,202],[405,272],[388,244],[26,230]],
 [],
 [[45,21],[100,54],[153,95],[188,124],[259,111],[38,96],[73,157],[20,209],[95,137]],
 [[270,59],[234,98],[289,109],[232,159],[311,152],[335,182],[183,204],[248,206],[354,221],[390,251],[144,260],[409,307],[52,468],[36,517],[424,534],[65,581],[108,624],[357,625],[404,570],[377,655],[80,728]],
 [[95,206],[162,162],[235,214],[378,205],[329,113],[281,195],[115,231],[386,275]]
];
var lamps=[[[97,218],[129,218],[341,217],[370,212]],[[209,152]],[[137,190]],[[146,183]],[[370,492]],[],[[161,236]],[[265,58]],[[24,337]]];
var skyTick=-1,meteorStart=-1;
function aurora(c,u){
  var tick=Math.floor(u*16);
  if(tick!==skyTick){
    skyTick=tick;var data=rays.data;
    for(var x=0;x<150;x++){
      var p=x/150,a=p*6.3-u*.39,b=p*11+u*.47;
      var ridge=51+15*Math.sin(a)+7*Math.sin(b)+2*Math.sin(31*p-u);
      var fold=.65+.17*Math.sin(38*p+u)+.10*Math.cos(94*p-u*2)+.08*Math.cos(167*p+u);
      var hue=.5+.5*Math.sin(a*.8+u*.75);
      for(var y=0;y<96;y++){
        var dy=y-ridge,L=fold*(.45*Math.exp(-Math.abs(dy)/5)+.52*Math.exp(-Math.abs(dy)/(dy<0?23:3))+.32*Math.exp(-Math.abs(y-24-13*Math.cos(b*.61))/9));
        var j=4*(x+150*y);
        data[j]=46+86*hue;data[j+1]=255-75*hue;data[j+2]=134+121*hue;data[j+3]=Math.min(255,245*L*Math.min(1,(95-y)/13));
      }
    }
    fog.putImageData(rays,0,0);
  }
  c.drawImage(mist,0,0,450,288);
}
function atmosphere(c,i,t){
  var k=S.ambience;
  if(k){
    var u=t/1000;
    c.save();c.globalAlpha=k;c.globalCompositeOperation="screen";
    var glow=function(x,y,r,color,v){var g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(.28,color+"80");g.addColorStop(1,color+"00");
      c.globalAlpha=k*v;c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)};
    var sparkle=function(x,y,v,col,size){
      glow(x,y,size*2.2,col,v*.77);c.globalAlpha=v*k;c.fillStyle="#fffbea";c.beginPath();c.arc(x,y,1+v,0,6.284);c.fill();
      if(v>.57){var l=(v-.57)*size*2.6;c.beginPath();c.moveTo(x,y-l);c.lineTo(x+.9,y-.7);c.lineTo(x+l*.68,y);c.lineTo(x+.9,y+.7);c.lineTo(x,y+l);c.lineTo(x-.9,y+.7);c.lineTo(x-l*.68,y);c.lineTo(x-.9,y-.7);c.fill()}
    };
    if(i===5)aurora(c,u);
    bulbs[i].forEach(function(p,n){sparkle(p[0],p[1],.14+.86*Math.pow(.5+.5*Math.sin(n*7.81+u*(1.6+n%5*.35)),3),"#ffad43",i===7?10:7)});
    lamps[i].forEach(function(p,n){
      var x=p[0],y=p[1],f=.75+.13*Math.sin(7*u+n)+.07*Math.cos(13*u-3*n)+.05*Math.sin(u*19+n*9);
      glow(x,y,i===0?61:92,"#ff9a2d",f);glow(x,y,18,"#ffcf5b",f);
      if(i===0){var h=14*f,lean=2.1*Math.sin(u*5+n);c.fillStyle="#fff6c2";c.beginPath();c.moveTo(x,y+4);c.bezierCurveTo(x-6,y,x+lean,y-h*.6,x+lean,y-h);c.bezierCurveTo(x+4,y-h*.4,x+5,y+1,x,y+4);c.fill()}
    });
    if(i===0)glow(219,545,250,"#ff731e",.61+.12*Math.sin(7*u)+.09*Math.cos(11*u));
    if(SKY.indexOf(i)>=0){
      for(var n2=0;n2<38;n2++){
        var sx=(n2*171.43+13)%450,sy=(n2*79.71+15)%(i===8?105:177);
        if(sy>25&&sy<95&&sx>84&&sx<366)continue;
        sparkle(sx,sy,Math.pow(.5+.5*Math.sin(n2*4.91+u*(1.06+n2%4*.32)),5),"#b1dbff",5.5);
      }
      /* rare shooting star, spaced out at random, only in sky scenes */
      if(meteorStart<0&&startAt&&t>rareAt){meteorStart=t;rareAt=t+40000+Math.random()*50000;meteorDir=-meteorDir;if(NP.onstar)setTimeout(NP.onstar,0)}
      if(meteorStart>=0){
        var q=(t-meteorStart)/1260;
        if(q>=1)meteorStart=-1;
        else{
          var dir=meteorDir,mx=dir>0?18+410*q:432-410*q,my=98+107*q,tail=100*Math.sin(Math.PI*q);
          var g2=c.createLinearGradient(mx-dir*tail,my-tail*.261,mx,my);g2.addColorStop(0,"#93ccff00");g2.addColorStop(1,"#fffef2");
          c.globalAlpha=k*Math.sin(Math.PI*q);c.strokeStyle=g2;c.lineWidth=2;c.beginPath();c.moveTo(mx-dir*tail,my-tail*.261);c.lineTo(mx,my);c.stroke();
          sparkle(mx,my,Math.sin(Math.PI*q),"#b0e6ff",9);
        }
      }
    }
    c.restore();
  }
  if(S.snow){
    var out=!windows[i],u2=t/1000,kk=Math.max(.35,k||.35);
    c.save();
    if(!out){c.beginPath();windows[i].forEach(function(r){c.rect(r[0],r[1],r[2],r[3])});c.clip()}
    for(var f=0;f<flakes.length;f++){
      var fl=flakes[f],z=fl[2]/3;
      var xx=((fl[0]+u2*8*z+14*Math.sin(u2*.64+f*7.3)+500)%490)-20,yy=(fl[1]+u2*(14+48*z*z))%812-6;
      c.globalAlpha=kk*(.29+.61*z);c.fillStyle="#fff";c.beginPath();c.arc(xx,yy,fl[2]*(out?.83:.48),0,Math.PI*2);c.fill();
    }
    c.restore();
  }
}
var meteorDir=1;

/* ---------- characters ---------- */
function rudolph(c,t){
  var r=deerState.r,age=deerState.age,nod=r==="Yes",no=r==="No",shy=r==="Shy",shock=r==="Shocked";
  var wave=Math.sin(Math.min(1,Math.max(0,age/1600))*Math.PI*4);
  /* his mouth opens on the peaks of the voice (above its own running average), so it flaps with syllables */
  var open=shape===3||(shape>0&&amp>M.talk*.95+.02);
  if(open!==deerState.open&&t-deerState.openAt>=80){deerState.open=open;deerState.openAt=t}
  var frame=shy?3:no?4:shock?2:r==="Smile"||deerState.open||flyAt>-1e8?1:deerState.blink?5:0;
  var xy=[[273,292],[273,289],[273,288],[275,313],[287,294],[273,292]][frame];
  /* idle head turns: only while he is quiet and plain, one pose at a time and always back through straight */
  var quiet=art.turns&&r==="Listening"&&frame===0&&t-lastLevel>700&&flyAt<-1e8&&NOSE.want<.05;
  if(!turnNext)turnNext=t+1800+Math.random()*2500;
  if(turnK&&(!quiet||t>turnUntil)){turnK=0;turnNext=t+2600+Math.random()*4200}
  else if(!turnK&&quiet&&t>turnNext&&deerMix.left<.02){turnK=1+Math.floor(Math.random()*8);turnUntil=t+900+Math.random()*1500}
  if(turnK&&quiet)xy=TURN_NOSE[turnK];
  /* the nose light glides with the dissolve instead of jumping between frames */
  var turning=turnK&&quiet||deerMix.group==="deer"&&String(deerMix.key).charAt(0)==="t";
  var f=1-Math.exp(-DT/(turning?120:45));noseX+=(xy[0]-noseX)*f;noseY+=(xy[1]-noseY)*f;
  deerState.lean+=((shy?-.06:0)-deerState.lean)*(1-Math.exp(-DT/110));
  var x=noseX,y=noseY,sy=.006*M.b+.004*M.talk+M.kick;
  /* where he stands: pulled back so his whole head, ears and shoulders are in the picture */
  var px=225+M.x+(no?wave*17:0),py=DEER_Y-248*DEER_S*sy-1.2*M.talk+(nod?wave*16:0);
  var rot=(no?wave*.065:0)+deerState.lean+M.r*.8*RAD,zx=DEER_S*(1+.002*M.b+.011*M.say),zy=DEER_S*(1+sy+.011*M.say);
  var fly=flight(t),sprite=turnK&&quiet?mixTo(deerMix,art.turns[turnK],"t"+turnK,"deer",t,130):mixTo(deerMix,art.rudolph[frame],frame,"deer",t,turning?130:45);
  var w=fly?fly.w:0,flip=fly?fly.flip:1;
  if(fly){
    /* in the air: glide between his standing spot and the flight path, so take-off and landing have no jump */
    px+=(fly.x-px)*w;py+=(fly.y-py)*w;rot+=(fly.rot-rot)*w;zx+=(fly.s-zx)*w;zy+=(fly.s-zy)*w;
    stardust(c,t,fly);
  }
  /* drawn through a buffer so the room's light sits on him and, in the air, his cut-off chest melts away */
  fg.clearRect(0,0,450,800);fg.save();fg.translate(px,py);fg.rotate(rot);fg.scale(flip*zx,zy);fg.translate(-264,-264);
  if(fly&&art.fly){var fq=t/170%4,fa=Math.floor(fq);fg.drawImage(art.fly[fa],0,0,512,512);fg.globalAlpha=ease((fq-fa-.55)/.45);fg.drawImage(art.fly[(fa+1)%4],0,0,512,512);fg.globalAlpha=1}
  else{
    fg.drawImage(sprite,0,0,512,512);
    if(fly){
      var melt=fg.createLinearGradient(0,512-150*w,0,512);melt.addColorStop(0,"rgba(0,0,0,0)");melt.addColorStop(1,"rgba(0,0,0,"+w+")");
      fg.globalCompositeOperation="destination-out";fg.fillStyle=melt;fg.fillRect(0,300,512,212);fg.globalCompositeOperation="source-over";
    }
  }
  fg.restore();
  relight(S.location,t,1);
  if(fly){
    /* distance haze: the further away he is, the more he takes on the room's own dark */
    fg.globalCompositeOperation="source-atop";fg.globalAlpha=w*.42*(1-fly.near);fg.fillStyle=SKY.indexOf(S.location)>=0?"#16304f":"#3a1d10";fg.fillRect(0,0,450,800);
    /* and the room's own lamp, fire or sky catches him on the side that faces it */
    var FL=FLY_LIGHT[flyRoom()],lx=3+FL[1]*444,ly=105+FL[2]*590,lamp=fg.createRadialGradient(lx,ly,10,lx,ly,330);
    lamp.addColorStop(0,FL[0]);lamp.addColorStop(1,"rgba(0,0,0,0)");fg.globalAlpha=w*.3;fg.fillStyle=lamp;fg.fillRect(0,0,450,800);
    fg.globalAlpha=1;fg.globalCompositeOperation="source-over";
  }
  c.drawImage(figures,0,0);
  c.save();
  c.translate(px,py);c.rotate(rot);c.scale(zx,zy);c.translate(-264,-264);
  if(fly&&art.fly){x=noseX+(FLY_NOSE[0]-noseX)*w;y=noseY+(FLY_NOSE[1]-noseY)*w;if(fly.flip<0)x=528-x}
  noseLight(c,x,y,t,shock||shy?.46:nod?.25:0);
  c.restore();
  noseRoom(c);
}
/* Rudolph's nose light at (x,y) in his 512 px picture space, then the red light it throws on the room */
function noseLight(c,x,y,t,extra){
  NOSE.boost+=(NOSE.want-NOSE.boost)*(1-Math.exp(-DT/(NOSE.want>NOSE.boost?60:260)));
  var fq=(t-NOSE.flashAt)/520,fl=fq>=0&&fq<1?NOSE.flashK*Math.pow(1-fq,2):0,bo=NOSE.boost+fl;
  var strength=Math.min(1,.39+.14*Math.sin(t*.005)+.34*amp+extra+bo);NOSE.bo=bo;NOSE.fl=fl;
  var light=c.createRadialGradient(x,y,2,x,y,47+strength*45+bo*120);
  light.addColorStop(0,"#ffac8c");light.addColorStop(.24,"#ff1414");light.addColorStop(.54,"#ff121274");light.addColorStop(1,"#ff000000");
  c.globalAlpha=strength;c.globalCompositeOperation="screen";c.fillStyle=light;var R=100+bo*130;c.fillRect(x-R,y-R,2*R,2*R);
  if(bo>.02){var hot=c.createRadialGradient(x,y,0,x,y,10+bo*26);hot.addColorStop(0,"#ffe6dc");hot.addColorStop(.35,"#ff5a46");hot.addColorStop(1,"#ff201000");
    c.globalAlpha=Math.min(.9,bo*.6);c.fillStyle=hot;c.fillRect(x-60,y-60,120,120)}
  c.globalAlpha=1;c.globalCompositeOperation="source-over";
}
function noseRoom(c){
  var bo=NOSE.bo||0,fl=NOSE.fl||0;
  /* the whole room catches the red light as it builds, and blooms on a flash */
  if(bo>.05){c.save();c.globalCompositeOperation="screen";var room=c.createRadialGradient(225,380,20,225,380,520);
    room.addColorStop(0,"rgba(255,30,20,"+Math.min(.42,bo*.22+fl*.25)+")");room.addColorStop(1,"rgba(110,0,0,0)");c.fillStyle=room;c.fillRect(0,0,450,800);
    if(fl>.05){c.globalAlpha=Math.min(.45,fl*.3);c.fillStyle="#ff3a28";c.fillRect(0,0,450,800)}c.restore()}
}
/* Rudolph's flight: a few seconds around the room and back to his spot. The path is a pure function of time,
   so it is smooth at any frame rate. "near" (0 far, 1 close) drives his size, so he sweeps away and back. */
var DEER_S=.9,DEER_Y=594,flyAt=-1e9,flyMs=9000,FLY_NOSE=[384,219];
function flyTiles(img){
  var out=[],d=img.width/2;
  for(var i=0;i<4;i++){var tl=mk(512,512);tl.getContext("2d").drawImage(img,i%2*d,Math.floor(i/2)*d,d,d,0,0,512,512);out.push(tl)}
  return out;
}
/* V8 routes: one hand-laid lap per room, nine stops each (x, y, how close 0..100), in the studio's 720 x 960 crop.
   Every lap starts and ends at his standing spot. A saved set from the studio's route editor (same format) replaces them. */
var ROUTES=[
[[360,610,78],[168,429,30],[254,190,25],[556,344,34],[417,546,60],[197,645,45],[333,355,25],[551,518,38],[360,610,78]],
[[360,610,78],[169,330,24],[350,258,26],[553,414,32],[340,456,50],[186,572,38],[259,306,28],[523,536,47],[360,610,78]],
[[360,610,78],[173,433,30],[373,320,26],[545,192,23],[463,439,44],[196,560,33],[388,422,40],[543,603,40],[360,610,78]],
[[360,610,78],[521,482,30],[430,275,18],[250,302,20],[171,501,33],[411,592,51],[542,368,29],[251,426,40],[360,610,78]],
[[360,610,78],[540,344,35],[321,181,25],[163,247,21],[380,397,50],[548,481,42],[327,305,34],[189,443,45],[360,610,78]],
[[360,610,78],[179,452,33],[384,252,24],[557,175,19],[386,428,46],[181,601,41],[344,527,51],[513,649,54],[360,610,78]],
[[360,610,78],[519,434,31],[491,198,25],[232,242,21],[161,442,24],[384,403,29],[546,559,37],[225,577,48],[360,610,78]],
[[360,610,78],[184,443,41],[223,218,27],[499,179,17],[551,368,24],[353,528,38],[169,536,33],[432,646,51],[360,610,78]],
[[360,610,78],[172,389,29],[292,183,22],[530,284,24],[418,509,42],[184,593,39],[308,334,27],[535,534,41],[360,610,78]]];
/* where each room's main light is (colour, x, y as shares of the crop): it tints him as he passes */
var FLY_LIGHT=[["#ff9835",.51,.72],["#ffbc63",.29,.13],["#ffdcac",.82,.26],["#ffac46",.35,.14],["#80a0ff",.66,.11],["#62efd6",.74,.15],["#ffd15c",.7,.47],["#ffbe52",.66,.4],["#c4ddff",.2,.27]];
function okRoutes(a){return Array.isArray(a)&&a.length===9&&a.every(function(r){return Array.isArray(r)&&r.length===9&&r.every(function(p){return Array.isArray(p)&&p.length===3&&p.every(function(n){return typeof n==="number"&&isFinite(n)})&&p[0]>=0&&p[0]<=720&&p[1]>=0&&p[1]<=960&&p[2]>=0&&p[2]<=100})})}
try{var savedRoutes=JSON.parse(localStorage.getItem("santa.routes")||"null");if(okRoutes(savedRoutes))ROUTES=savedRoutes}catch(e){}
function flyRoom(){var i=ROOMS.indexOf(S.location);return i<0?0:i}
function flyPoint(q){
  var list=ROUTES[flyRoom()],u=Math.max(0,Math.min(1,q))*8,i=Math.min(7,Math.floor(u)),v=u-i;
  var a=list[Math.max(0,i-1)],b=list[i],d=list[i+1],e=list[Math.min(8,i+2)],o=[0,0,0],k;
  for(k=0;k<3;k++)o[k]=b[k]+.5*v*(d[k]-a[k]+v*(2*a[k]-5*b[k]+4*d[k]-e[k]+v*(3*(b[k]-d[k])+e[k]-a[k])));
  /* studio crop to the live 450 x 800 picture; he is kept whole inside the frame */
  var z=Math.max(0,Math.min(100,o[2])),s=(.34+.0064*z)*.617,r=165*s+6;
  return {x:Math.max(r,Math.min(450-r,2.87+.617*o[0])),y:Math.max(104+r,Math.min(700-r*.4,104.8+.615*o[1])),near:Math.max(0,Math.min(1,(z-15)/65)),s:s};
}
function flight(t){
  var e=t-flyAt;if(e<0)return null; /* asked for a moment after this frame began: he takes off on the next one */
  if(e>=flyMs){if(flyAt>-1e8){flyAt=-1e9;if(NP.onland)setTimeout(NP.onland,0)}return null}
  /* the lap itself runs between take-off and landing, as in the studio (1 s up, 13 s around, 1 s down at 15 s) */
  var q=Math.max(0,Math.min(1,(e-flyMs/15)/(flyMs*13/15))),p=flyPoint(q),p2=flyPoint(Math.min(1,q+.004));
  var vx=(p2.x-p.x)/(.004*flyMs)*1000;
  /* a little crouch, then up; the last stretch eases him back down onto his spot */
  p.w=ease(e/900)*ease((flyMs-e)/1100);
  p.rot=Math.max(-.3,Math.min(.3,vx*.0011));p.flip=art.fly&&vx<0?-1:1;
  p.y+=7*p.s*Math.sin(t*.0125);p.q=q;
  return p;
}
/* a fading trail of sparkles where he has just been */
function stardust(c,t,fly){
  c.save();c.globalCompositeOperation="screen";
  for(var n=1;n<=16;n++){
    var q=fly.q-n*.0052;if(q<0)break;
    var p=flyPoint(q),k=fly.w*(1-n/17),r=(1.2+3.2*p.s)*(.6+.4*Math.sin(n*5.3+t*.02));
    var x=p.x+9*p.s*Math.sin(n*12.9),y=p.y+60*p.s+9*p.s*Math.cos(n*7.7)+n*1.3;
    c.globalAlpha=k*.8;c.fillStyle=n%3?"#fff3c4":"#ffb0a0";c.beginPath();c.arc(x,y,r,0,6.284);c.fill();
    c.globalAlpha=k*.22;c.beginPath();c.arc(x,y,r*3.2,0,6.284);c.fill();
  }
  c.restore();
}
var EDGES={elf:[
 "M0 378 Q10 351 35 344 Q58 304 107 329 Q160 261 210 327 L228 370 L197 418 H0Z",
 "M0 358 L24 329 L59 296 L111 291 L168 244 L226 289 L169 418 H0Z",
 "M0 388 L38 345 L61 339 L98 340 L134 312 L173 322 L195 365 L168 418 H0Z",
 "M0 380 L29 328 L71 324 L71 292 Q87 272 176 293 L178 418 H0Z",
 "M0 338 L48 286 L74 253 L120 247 L141 213 L218 236 L240 270 L157 418 H0Z",
 "M0 376 L20 353 L46 349 L46 303 Q85 287 154 311 L148 418 H0Z",
 "M0 321 L30 303 L50 280 L75 292 L97 290 L98 251 L110 247 L123 278 L205 279 L202 418 H0Z",
 "M0 235 L16 210 L69 192 L114 203 L183 171 L236 218 L180 350 L99 365 L0 402Z",
 "M0 350 L22 343 L38 317 L69 318 L88 320 L155 326 L194 349 L171 418 H0Z"],
 santa:[
 "M0 364 L42 322 L102 310 L177 313 L236 310 L280 366 L273 418 H0Z",
 "M0 321 L80 273 L162 264 L274 248 L280 350 L200 418 H0Z",
 "M0 347 L40 314 L106 300 L221 335 L239 418 H0Z",
 "M0 364 L54 323 L68 291 L180 285 L191 418 H0Z",
 "M0 333 L54 275 L128 239 L220 201 L248 297 L187 418 H0Z",
 "M0 372 L36 345 L56 304 L163 308 L169 418 H0Z",
 "M0 336 L72 285 L200 255 L233 418 H0Z",
 "M0 315 L76 268 L218 250 L250 418 H0Z",
 "M0 373 L63 317 L142 264 L219 316 L224 418 H0Z"]};
var MRS_DX=[0,5,11,0,4,10,-1,4,8],MRS_DY=[0,0,0,1,1,1,0,0,0];
/* Her nine paintings are separate portraits, so the head sits a little differently in each. MRS_FIT places the mouth
   (or, for frame 1, the closed eyes) of one painting onto the head of another: key = head frame * 10 + part frame,
   value = canvas transform. Measured once from the art by image registration of the skin around each feature. */
var MRS_FIT={2:[1,-.0051,.0051,1,.34,2.62],3:[.9994,.0339,-.0339,.9994,3.13,-2.67],4:[.9999,.0148,-.0148,.9999,.93,5.97],
 20:[1,.0018,-.0018,1,-1.15,-1.85],23:[.9969,.0784,-.0784,.9969,10.36,-15.57],24:[.9996,.0288,-.0288,.9996,1.8,.24],
 70:[1,.001,-.001,1,3.38,1.85],72:[.9997,-.0225,.0225,.9997,.08,8.56],73:[.9976,.0694,-.0694,.9976,13.36,-14.62],
 80:[1,-.0088,.0088,1,4.9,6.29],82:[.999,-.0438,.0438,.999,.32,17.12],83:[.9796,.201,-.201,.9796,50.55,-41.73],
 1:[1,.0009,-.0009,1,2.44,1.04],21:[1,-.0041,.0041,1,.13,.31]};
var mrsParts={};
function soft(g,x,y,rx,ry,solid){
  g.save();g.translate(x,y);g.scale(rx,ry);
  var grad=g.createRadialGradient(0,0,0,0,0,1);grad.addColorStop(0,"white");
  for(var i=0;i<=16;i++){var u=i/16;grad.addColorStop(solid+(1-solid)*u,"rgba(255,255,255,"+(1-u*u*(3-2*u))+")")}
  g.fillStyle=grad;g.fillRect(-1,-1,2,2);g.restore();
}
function mrsPart(b,k,alpha){
  if(alpha<=.01||b===k)return;
  var key=b*10+k,fit=MRS_FIT[key];if(!fit)return;
  var p=mrsParts[key];
  if(!p){
    p=mrsParts[key]=mk(418,418);var g=p.getContext("2d");
    if(k===1){soft(g,200,177,38,25,.5);soft(g,266,174,38,25,.5)}else soft(g,235,247,58,38,.5);
    g.globalCompositeOperation="source-in";g.setTransform(fit[0],fit[1],fit[2],fit[3],fit[4],fit[5]);
    g.drawImage(art.mrs[k],MRS_DX[k],MRS_DY[k]);
  }
  ctx.globalAlpha=alpha>1?1:alpha;ctx.drawImage(p,0,0);ctx.globalAlpha=1;
}
/* a locked-head face part (already in the space of her first painting) placed onto head b */
function mrsFace(b,c,x,y,alpha){
  if(!c||alpha<=.01)return;
  var fit=b===0?null:MRS_FIT[b*10];if(b!==0&&!fit)return;
  ctx.save();if(fit)ctx.setTransform(fit[0],fit[1],fit[2],fit[3],fit[4],fit[5]);
  ctx.globalAlpha=alpha>1?1:alpha;ctx.drawImage(c,x,y);ctx.restore();
}
var edgePaths={};
function edge(elf,idx){var k=(elf?"e":"s")+idx;return edgePaths[k]||(edgePaths[k]=new Path2D(EDGES[elf?"elf":"santa"][idx]))}
/* a toast: lift, cheers, sip, cheers, lift. The painted cut-out is the whole picture, so no mouth or eyes are stamped on it. */
var TOAST_AT=[0,400,1100,1950,2170,2470],TOAST_COL=[0,1,2,1,0];
function toastDraw(c,i,t){
  var e=t-toast.start,n=0;while(n<4&&e>=TOAST_AT[n+1])n++;
  var idx=toast.row*3+TOAST_COL[n],tile=toastTile(idx);if(!tile)return false;
  var h=S.who==="mrs"?566:650,lift=TOAST_COL[n]===1?1:0;toast.lift+=(lift-toast.lift)*(1-Math.exp(-DT/120));
  fg.clearRect(0,0,450,800);fg.save();fg.translate(225+M.x,812);fg.rotate(M.r*.5*RAD);
  fg.scale(1+.0025*M.b+.012*toast.lift,1+.0065*M.b+.012*toast.lift);
  fg.drawImage(mixTo(toastMix,tile,idx,"toast"+S.who,t,75),-h/2,-h,h,h);fg.restore();
  /* the cut-out stops at the top of its tile: melt that edge away instead of showing a hard line */
  var top=812-h,melt=fg.createLinearGradient(0,top-6,0,top+70);melt.addColorStop(0,"rgba(0,0,0,1)");melt.addColorStop(1,"rgba(0,0,0,0)");
  fg.globalCompositeOperation="destination-out";fg.fillStyle=melt;fg.fillRect(0,top-12,450,84);fg.globalCompositeOperation="source-over";
  relight(i,t,1);c.drawImage(figures,0,0);return true;
}
/* a prop picture beside whoever is talking: top right, clear of every face, about three seconds */
function propDraw(c,t){
  var e=t-prop.start;if(e>=prop.ms||!prop.img){if(e>=prop.ms)prop=null;return}
  var a=ease(e/260)*ease((prop.ms-e)/320),pop=1+.16*Math.pow(1-Math.min(1,e/420),3)*Math.sin(Math.min(1,e/420)*Math.PI*1.5);
  var im=prop.img,k=132/Math.max(im.width,im.height),w=im.width*k*pop,h=im.height*k*pop,x=352,y=196+3*Math.sin(t*.0031);
  c.save();c.globalAlpha=a*.5;var g=c.createRadialGradient(x,y,10,x,y,96);g.addColorStop(0,"rgba(255,226,160,.75)");g.addColorStop(.6,"rgba(255,190,90,.18)");g.addColorStop(1,"rgba(255,190,90,0)");
  c.globalCompositeOperation="screen";c.fillStyle=g;c.fillRect(x-96,y-96,192,192);
  c.globalCompositeOperation="source-over";c.globalAlpha=a;c.shadowColor="rgba(0,0,0,.55)";c.shadowBlur=14;c.shadowOffsetY=5;
  c.translate(x,y);c.rotate(.05*Math.sin(t*.0017));c.drawImage(im,-w/2,-h/2,w,h);c.restore();
}
function portrait(c,i,t,sway,beat){
  if(S.who==="operator")return;
  if(toast&&toastDraw(c,i,t))return;
  if(rigOn()){
    /* studio rig: same place and size in the room as the classic picture; the rig moves the head, breath, lips and lids itself */
    var deer=S.who==="rudolph",rr=RIG.r;
    fg.clearRect(0,0,450,800);
    if(RIG.rig.render(fg,t,{who:S.who,mood:rr,level:RIG.level,talking:RIG.talk,pose:LIPS,room:i,ss:slowFps?1:2,
      nose:deer?function(g,x,y){noseLight(g,x,y,t,rr==="Shocked"||rr==="Shy"?.46:rr==="Yes"?.25:0)}:null})){
      tint(i,t);c.drawImage(figures,0,0);if(deer)noseRoom(c);return;
    }
  }
  if(S.who==="mrs"){
    /* whole-frame character, composed in render(): she breathes from the bottom edge (which stays off screen) */
    var h=554,grow=.004*M.talk+beat*.0145+M.kick+.011*M.say;
    fg.clearRect(0,0,450,800);fg.save();fg.translate((i===2?-93:-69)+h/2+M.x,812);fg.rotate(M.r*.6*RAD);
    fg.scale(1+.0025*M.b+grow,1+.0065*M.b+grow);
    /* her nine frames sit a few pixels apart on the sheet; MRS_DX and MRS_DY line them up so her body holds still when the frame changes */
    fg.drawImage(ctx.canvas,-h/2,-h,h,h);fg.restore();relight(i,t,1);c.drawImage(figures,0,0);return;
  }
  if(S.who==="rudolph"){rudolph(c,t);return}
  var elf=S.who==="rusty",body=elf?art.cast:art.jolly;
  if(!body)return;
  var x0=elf?790:0;
  patch.clearRect(0,0,418,418);patch.save();
  patch.translate(elf?222:227,elf?204:216);patch.scale(elf?115:137,elf?143:152);
  var grad=patch.createRadialGradient(0,0,0,0,0,1);
  grad.addColorStop(0,"white");grad.addColorStop(.68,"white");grad.addColorStop(.82,"#ffffffc0");grad.addColorStop(1,"#ffffff00");
  patch.fillStyle=grad;patch.fillRect(-1,-1,2,2);patch.restore();
  if(snack){var idx=snack.row*3+((t-snack.start)<925?0:(t-snack.start)<1870?1:2);patch.fillStyle="white";patch.fill(edge(elf,idx))}
  patch.globalCompositeOperation="source-in";patch.drawImage(ctx.canvas,0,0);patch.globalCompositeOperation="source-over";
  fg.clearRect(0,0,450,800);fg.save();
  var z=elf?1.19:1.018,anchor=elf?1202:512,eye=elf?293:221;
  if(snack){var k=1.19;fg.translate(-21,800-417*k);fg.scale(k/z,k/z);fg.translate((elf?233:225)*z-anchor,(elf?164:173)*z-eye)}
  else{
    var dx=[49,-26,27,41,-30,14,-30,41,-19][i];
    var scale=(elf?.722:(i===0?.466:.61))+[0,.022,.034,0,.016,-.01,.025,0,.01][i];
    /* breathing: the group swells a touch from the bottom of the picture, so the head and shoulders rise and fall */
    var y0=elf?391:i===0?211:318,sy=.006*M.b+.004*M.talk+M.kick;
    fg.translate(225+dx*(elf?1:i===0?0:.48)+M.x,y0-(800-y0)*sy-1.2*M.talk-8*beat);
    fg.rotate((sway+M.r)*RAD);scale*=1+.011*M.say;fg.scale(scale*(1+.0025*M.b+.5*M.kick),scale*(1+sy));fg.translate(-anchor,-eye);
  }
  if(!elf)fg.drawImage(body,0,0);else fg.drawImage(body,x0,0,746,1024,x0,0,746,1024);
  fg.translate(anchor,eye);fg.rotate(elf?.015:0);fg.scale(z,z);
  fg.drawImage(face,elf?-233:-225,elf?-164:-173);
  fg.restore();
  relight(i,t,1);c.drawImage(figures,0,0);
}
/* Room light on whoever is in the figures buffer. Each room's own picture says where its light comes from:
   the colour and brightness of its left and right halves are measured once, the bright side lights that side of
   the character in the room's colour and the dark side shades it, and fire, candles and the aurora flicker on top. */
var tones=null;
function roomTones(){
  var w=941/3,h=1672/3,probe=mk(24,24),g=probe.getContext("2d",{willReadFrequently:true});tones=[];
  for(var i=0;i<9;i++){
    g.drawImage(art.places,i%3*w+2,Math.floor(i/3)*h+2,w-4,h-4,0,0,24,24);
    var d=g.getImageData(0,0,24,24).data,side=[[0,0,0],[0,0,0]];
    for(var y=0;y<24;y++)for(var x=0;x<24;x++){if(x>8&&x<15)continue;var j=4*(x+24*y),sd=side[x<12?0:1];sd[0]+=d[j];sd[1]+=d[j+1];sd[2]+=d[j+2]}
    tones.push(side.map(function(v){
      var r=v[0]/216,gr=v[1]/216,b=v[2]/216,lum=(.3*r+.59*gr+.11*b)/255,top=Math.max(r,gr,b,1);
      /* a bright side is a light in the room's colour; a dim side is a shadow in the room's own dark */
      return lum>.3?[255*r/top,255*gr/top,255*b/top,.07+.3*(lum-.3)]:[r*.55,gr*.55,b*.55,.3-.5*lum];
    }));
  }
}
function rgba(v,k){return "rgba("+Math.round(v[0])+","+Math.round(v[1])+","+Math.round(v[2])+","+Math.max(0,Math.min(1,v[3]*k)).toFixed(3)+")"}
function relight(i,t,k){
  if(!tones)roomTones();
  var cool=SKY.indexOf(i)>=0,p=S.ambience,tn=tones[i];
  fg.globalCompositeOperation="source-atop";fg.globalAlpha=k;
  var g=fg.createLinearGradient(0,0,450,0);
  g.addColorStop(0,cool?"#2779cc50":"#ffa24146");g.addColorStop(.53,cool?"#16235821":"#ffb13504");g.addColorStop(1,cool?"#1428435a":"#421b103a");
  fg.fillStyle=g;fg.fillRect(0,0,450,800);
  g=fg.createLinearGradient(0,0,450,0);
  var tk=cool?.65:1;g.addColorStop(0,rgba(tn[0],tk));g.addColorStop(.38,rgba(tn[0],.12));g.addColorStop(.62,rgba(tn[1],.12));g.addColorStop(1,rgba(tn[1],tk));
  fg.fillStyle=g;fg.fillRect(0,0,450,800);
  /* flicker: firelight and candles indoors, the aurora outside */
  var fire=i===0||i===3,sky=i===5,f=sky?.11+.055*Math.sin(t*.001):(fire?.11:.05)+.027*Math.sin(t*.008)+.017*Math.sin(t*.014);
  if(fire||sky||!cool){fg.globalAlpha=k*p*f;fg.fillStyle=sky?"#70ffdf":"#ffb943";fg.fillRect(0,0,450,800)}
  fg.globalAlpha=1;fg.globalCompositeOperation="source-over";
}
function tint(i,t){relight(i,t,1)}
function paint(t,sway,beat){
  var c=sc,i=S.location,w=941/3,h=1672/3;
  /* the room sits a hair oversized and drifts very slowly, like a hand-held camera; it never shows an edge */
  c.save();c.translate(225+M.px,400+M.py);c.scale(1.016,1.016);c.translate(-225,-400);
  if(art.places)c.drawImage(art.places,i%3*w+2,Math.floor(i/3)*h+2,w-4,h-4,0,0,450,800);
  var shade=c.createLinearGradient(0,0,0,800);shade.addColorStop(0,"#0415283a");shade.addColorStop(.38,"#04152808");shade.addColorStop(.72,"#04152808");shade.addColorStop(1,"#05142247");
  c.fillStyle=shade;c.fillRect(0,0,450,800);
  atmosphere(c,i,t);
  c.restore();
  if(snack){
    var elapsed=t-snack.start,seq=art[S.who==="santa"?"cookies":"nog"];
    if(seq){
      var base=snack.row*3;
      [[0,0],[1,850],[2,1790]].forEach(function(p){var tile=seq[base+p[0]];if(!tile)return;ctx.globalAlpha=Math.max(0,Math.min(1,(elapsed-p[1])/200));ctx.drawImage(tile,0,0)});
      ctx.globalAlpha=1;
    }
  }
  portrait(c,i,t,sway,beat);
}

/* ---------- frame loop: elapsed time, never frame counting ---------- */
var raf=0,running=false,lastDraw=0,drops=0,frames=0,startAt=0;
/* Frame pacing: frames are due on a fixed beat (so a late frame does not push every later one back), a missed beat is
   counted as soon as a frame arrives more than half a beat late, and if painting cannot keep up with 60 a second the
   picture settles at 30 instead of stuttering between the two. */
var nextDue=0,slowFps=0,costAvg=0,lateRun=0,missed=0;
function frame(t){
  raf=requestAnimationFrame(frame);
  var fps=slowFps&&S.fps>slowFps?slowFps:S.fps,iv=1000/fps;
  if(nextDue&&t<nextDue-2)return;
  var gap=lastDraw?t-lastDraw:iv;
  if(lastDraw&&gap>250)drops++;
  if(lastDraw&&gap>iv*1.5){missed++;lateRun+=2}else lateRun=Math.max(0,lateRun-1);
  nextDue=(!nextDue||t-nextDue>iv*2)?t+iv:nextDue+iv;
  lastDraw=t;frames++;
  var c0=now();render(t);costAvg+=(now()-c0-costAvg)*.08;
  if(!slowFps&&S.fps>30&&frames>40&&(costAvg>11||lateRun>40)){slowFps=30;nextDue=0}
}
function render(t){
  var a=art[S.who];
  if(!a||!art.places){
    /* art still loading: keep the last picture up for a moment instead of flashing an empty screen */
    if(holding&&t-holding<4000){sc.drawImage(xfade,0,0);fadeAt=t;zoomAt=t}
    else{holding=0;sc.fillStyle="#0b1620";sc.fillRect(0,0,450,800)}
    prevT=t;return;
  }
  holding=0;
  DT=Math.min(120,Math.max(1,t-prevT));prevT=t;
  if(snack&&t-snack.start>=3400){
    var done=snack;snack=null;snapshot(240,t);
    if(done.name==="Spiked eggnog"&&S.tier>=2&&S.who==="rusty")sips=Math.min(3,sips+1);
    if(done.cb)try{done.cb(true)}catch(e){}
  }
  if(toast&&t-toast.start>=TOAST_AT[5]){var td=toast;toast=null;snapshot(260,t);if(td.cb)try{td.cb(true)}catch(e){}}
  var elf=S.who==="rusty",k=S.intensity;
  var r=t<until?reaction:S.personality,level=t-lastLevel<160?external:0,age=t-since;
  /* the planned mouth for this frame; the page's own level is only the fallback when no words are known */
  if(ENG){
    if(voiceFn&&t-fedAt>400){var vv=0;try{vv=+voiceFn()||0}catch(e){}ENG.level(t,vv)}
    LIPS=ENG.sample(t);
    planned=(turn>closed||t<dryUntil)&&LIPS.who===S.who&&(LIPS.mode==="aligned"||LIPS.mode==="estimated"||LIPS.mode==="ear");
    if(planned)level=Math.min(1,LIPS.jaw*1.12);
  }
  amp+=(level-amp)*(1-Math.exp(-DT/(planned?14:level>amp?31:74)));
  if(sips&&t>=until)r=sips===1?"Cheeky":sips===2?"Tipsy":"Drunk";
  if(allowed.indexOf(r)<0)r=S.personality;
  var laugh=r==="Laughing",beat=laugh&&age<1260?Math.pow(Math.sin(Math.PI*(age%420)/420),2):0;
  var drunk=r==="Tipsy"||r==="Drunk",mad=["Angry","Furious","Grumpy","Rude"].indexOf(r)>=0,wild=r==="Crazed"||r==="Shocked";
  var pose=mad?8:wild?6:r==="Sad"||(elf&&(drunk||r==="Roast"||r==="Cheeky"))?7:laugh&&beat>.36?5:r==="Jolly"?2:0;
  var sh=voiced(t);
  /* a change of expression gives a tiny settle, and people often blink as their face changes */
  if(r!==lastR){if(lastR){kickAt=t;if(Math.random()<.4&&nextBlink-t>250)nextBlink=t+60}lastR=r}
  /* blinks: uneven gaps, the odd quick double blink, the odd long stare */
  if(t>nextBlink){
    lastBlink=t-18;blinkDur=125+Math.random()*60;
    if(!twoBlink&&Math.random()<.13){twoBlink=true;nextBlink=t+blinkDur+70+Math.random()*90}
    else{twoBlink=false;nextBlink=t+(Math.random()<.18?900+Math.random()*900:2000+Math.random()*3400)+(Math.random()<.15?2600:0)}
  }
  var shut=lid(t),blink=shut>.45;
  /* idle life: breathing, a slow drift of the head and shoulders, a small lift while speaking */
  var ph=t*.0015,kq=(t-kickAt)/340;
  M.b=Math.sin(ph+.35*Math.sin(ph));
  M.x=2.2*Math.sin(t*.00041+.7)+1.1*Math.sin(t*.00093);
  M.r=.45*Math.sin(t*.00033)+.22*Math.sin(t*.00079+2.1);
  M.talk+=(amp-M.talk)*(1-Math.exp(-DT/110));
  /* while speaking the head keeps gently moving, the way people nod along to their own words */
  var talking=t-lastLevel<400;
  M.say+=((talking?1:0)-M.say)*(1-Math.exp(-DT/(talking?260:520)));
  M.r+=M.say*(.6*Math.sin(t*.0029)+.34*Math.sin(t*.0047+1.3));
  M.x+=M.say*1.4*Math.sin(t*.0021+.5);
  mouthModel(talking);
  M.kick=kq<1?.007*Math.sin(Math.PI*Math.min(1,kq*1.6))*(1-kq):0;
  M.px=2*Math.sin(t*.00023+1.3)+.8*Math.sin(t*.00061);M.py=2.2*Math.sin(t*.00019)+.8*Math.cos(t*.00053);
  if(rigOn()){RIG.r=r;RIG.level=level;RIG.talk=t-lastLevel<400&&level>.02;show(t,0,0);return}
  if(S.who==="mrs"){
    /* her head holds one steady painting per mood; only her mouth and eyelids move on top of it */
    mrsFrame=r==="Wink"?8:r==="Knowing"?7:r==="Shocked"?6:r==="Laughing"?5:r==="Jolly"?2:0;
    var b=mrsFrame;
    ctx.globalAlpha=1;ctx.globalCompositeOperation="copy";
    ctx.drawImage(mixTo(faceMix,a[b],b,"mrs",t,70,MRS_DX[b],MRS_DY[b]),0,0);
    ctx.globalCompositeOperation="source-atop";
    if(faces.mrs&&b!==5&&b!==6){
      /* locked-head art: her lips close on an open-mouthed head, then the spoken shape and her eyes go on top */
      var Fm=FACE.mrs,vm=visemeNow(t,talking);eyesNow(t,talking,b===0||b===2);
      if(b!==0&&b!==7)mrsPart(b,0,closing);
      mrsFace(b,mixTo(visMix,facePart("mrs",0,vm),vm,"mrs",t,34),Fm.mx,Fm.my,closing);
      if(b<3){
        mrsFace(b,facePart("mrs",1,gaze.k),Fm.ex,Fm.ey,gaze.a);mrsFace(b,facePart("mrs",1,6),Fm.ex,Fm.ey,browA*.75);
        mrsFace(b,facePart("mrs",1,5),Fm.ex,Fm.ey,shut);
      }
    }else if(b!==5&&b!==6){
      /* on an open-mouthed head her lips close for speech, then open again through her own smile */
      var own=b===2&&midShape===2;
      if(b!==0&&b!==7)mrsPart(b,0,closing*(own?1-wMid:1));
      if(!own)mrsPart(b,b>2?2:midShape,wMid);
      mrsPart(b,3,wWide);
      if(b<3)mrsPart(b,1,shut);
    }
    ctx.globalCompositeOperation="source-over";
    show(t,0,beat*k);return;
  }
  if(S.who==="operator"){show(t,0,0);return}
  if(S.who==="rudolph"){deerState.r=r;deerState.age=age;deerState.blink=blink;show(t,0,0);return}
  /* the face: pose, mouth and eyes each ease to their target, so nothing snaps */
  ctx.globalAlpha=1;ctx.drawImage(mixTo(faceMix,a[pose],pose,S.who,t,60),0,0);
  var F=FACE[S.who],nf=faces[S.who],lids=drunk?Math.max(shut,ease((Math.sin(t*.0028)-.9)/.07)):shut;
  if(nf&&!laugh&&pose!==8&&pose!==6){
    /* locked-head eyes: a glance, the brows on loud syllables, then the lids */
    eyesNow(t,talking,pose===0||pose===2);
    ctx.globalAlpha=gaze.a;if(gaze.a>.01)ctx.drawImage(facePart(S.who,1,gaze.k),F.ex,F.ey);
    ctx.globalAlpha=browA*.8;if(browA>.01)ctx.drawImage(facePart(S.who,1,6),F.ex,F.ey);
    ctx.globalAlpha=lids>1?1:lids;if(lids>.01)ctx.drawImage(facePart(S.who,1,5),F.ex,F.ey);ctx.globalAlpha=1;
  }else if(!laugh&&pose!==8&&pose!==6)feature(a[1],"blink",elf,lids);
  var mouth=laugh?(beat>.36?5:4):talking?0:pose;
  ctx.drawImage(mixTo(mouthMix,layer(a[mouth],"mouth",elf),mouth,S.who,t,laugh?30:60),0,0);
  if(!laugh&&nf){
    /* the spoken mouth shape, dissolving from one to the next, over the resting mouth */
    var vk=visemeNow(t,talking);ctx.globalAlpha=closing>1?1:closing;
    if(closing>.01)ctx.drawImage(mixTo(visMix,facePart(S.who,0,vk),vk,S.who,t,34),F.mx,F.my);ctx.globalAlpha=1;
  }else if(!laugh){feature(a[midShape],"mouth",elf,wMid);feature(a[3],"mouth",elf,wWide)}
  if(r==="Cheeky"&&shut<.05)feature(a[1],"wink",elf,ease((Math.sin(t*.003)-.965)/.025));
  var sway=drunk?(r==="Drunk"?3:1.5)*Math.sin(t*.0027)*k:0;
  show(t,sway,beat*k);
}
/* one finished picture: a character change lands with a small eased push-in (always at or above full size,
   so no edge can show), then any running dissolve from the previous picture goes on top */
function show(t,sway,beat){
  var zq=(t-zoomAt)/640,zoom=zq>=0&&zq<1;
  if(zoom){var z=1+.034*Math.pow(1-zq,3);sc.save();sc.translate(225,330);sc.scale(z,z);sc.translate(-225,-330)}
  paint(t,sway,beat);
  if(zoom)sc.restore();
  if(prop)propDraw(sc,t);
  var q=(t-fadeAt)/fadeMs;
  if(q<1){sc.globalAlpha=1-ease(q);sc.drawImage(xfade,0,0);sc.globalAlpha=1}
}

/* ---------- public API ---------- */
function validTurn(id){return Number.isInteger(id)&&id>closed&&id>=turn}
function setWho(who,snap){
  if(CAST.indexOf(who)<0||who===S.who)return false;
  if(snap!==false&&screen&&art[S.who]&&snapshot(480)){zoomAt=fadeAt;holding=fadeAt}
  if(snack){var c=snack.cb;snack=null;if(c)try{c(false)}catch(e){}}
  if(RIG.rig)RIG.rig.cancel();
  if(toast){var tc=toast.cb;toast=null;if(tc)try{tc(false)}catch(e){}}
  prop=null;vis=0;visNow=0;visAt=-1e9;gaze.on=false;gaze.a=0;browA=0;turnK=0;turnNext=0;
  S.who=who;S.personality="";reaction="";until=0;shape=0;lastR="";mouthOpen=0;closing=0;flyAt=-1e9;loadFor(who);snackSheets().forEach(need);toastSheets().forEach(need);refresh(false);return true;
}
var NP={
  rooms:ROOMS.slice(),
  init:function(canvas,opts){
    screen=canvas;canvas.width=450;canvas.height=800;sc=canvas.getContext("2d");makeBuffers();
    NP.setup(opts||{});
    document.addEventListener("visibilitychange",function(){if(document.hidden)NP.pause();else if(startAt)NP.resume()});
    return loadFor(S.who).then(function(){preloadRest();rigLoad()});
  },
  /* validated session settings adapter */
  setup:function(o){
    o=o||{};
    if(CAST.indexOf(o.character)>=0&&o.character!==S.who)setWho(o.character,false);
    if(o.tier!==undefined){var tr=Math.round(clamp(o.tier,-1,3,-1));if(tr!==S.tier){var wasAdult=S.tier>=2;S.tier=tr;sips=0;snack=null;if(wasAdult&&tr<2)dropAdult()}}
    if(o.location!==undefined){var l=o.location;if(typeof l==="string")l=ROOMS.indexOf(l);l=Math.round(clamp(l,0,8,0));if(l!==S.location&&running&&startAt)snapshot(420);S.location=l}
    if(o.intensity!==undefined)S.intensity=clamp(o.intensity,.1,1,.74);
    if(o.ambience!==undefined)S.ambience=clamp(o.ambience,0,1,.75);
    if(o.snow!==undefined)S.snow=!!o.snow;
    if(o.fps!==undefined){var nf=Math.round(clamp(o.fps,15,60,30));if(nf!==S.fps){S.fps=nf;nextDue=0;lateRun=0}}
    if(o.rig!==undefined){RIG.want=!!o.rig;if(RIG.want&&screen)rigLoad()}
    refresh(false);
    if(typeof o.personality==="string"&&baselines().indexOf(o.personality)>=0)S.personality=o.personality;
    snackSheets().forEach(need);toastSheets().forEach(need);
    return NP.options();
  },
  character:function(who){return setWho(who)},
  options:function(){return {character:S.who,tier:S.tier,personality:S.personality,allowed:allowed.slice(),actions:menu(),toasts:toastMenu(),sips:sips,location:ROOMS[S.location],locationIndex:S.location,baseline:baselines(),sky:SKY.indexOf(S.location)>=0}},
  start:function(){startAt=now();base0=[frames,missed,drops];rareAt=startAt+20000+Math.random()*30000;NP.resume()},
  pause:function(){running=false;cancelAnimationFrame(raf)},
  resume:function(){if(running||!sc)return;running=true;lastDraw=0;raf=requestAnimationFrame(frame)},
  cue:function(id,r,ms){
    if(!validTurn(id)||allowed.indexOf(r)<0)return false;
    if(id>turn){external=0;turn=id}
    return act(r,Math.max(200,Math.min(6000,Number(ms)||2500)));
  },
  level:function(id,v){if(id===turn&&id>closed&&isFinite(v)){external=Math.min(1,Math.max(0,+v));lastLevel=now()}},
  action:function(id,name,cb){
    if(id!==turn||id<=closed||menu().indexOf(name)<0||snack)return false;
    if(name==="Spiked eggnog"&&(S.tier<2||S.who!=="rusty"))return false;
    /* studio rig: Santa's treats use his own arm; Rusty's spiked eggnog (adult tiers only, checked above) uses his sleeve and glass */
    if(rigOn()&&(S.who==="santa"||name==="Spiked eggnog")){
      var rusty=S.who==="rusty";
      if(!RIG.rig.treat(name,function(ok){if(ok&&rusty&&S.tier>=2)sips=Math.min(3,sips+1);if(cb)try{cb(ok)}catch(e){}}))return false;
      reaction="";until=0;return true;
    }
    if(S.who==="rusty"&&!(art.nog&&art.nog[menu().indexOf(name)*3]))return false;
    if(S.who==="santa"&&!art.cookies)return false;
    reaction="";until=0;if(running)snapshot(240);snack={name:name,start:now(),row:menu().indexOf(name),cb:cb};return true;
  },
  /* the mouth shape of the letter being spoken now (0 to 8, see above) */
  viseme:function(id,k){if(id===turn&&id>closed){k=Math.round(+k);if(k>=0&&k<=8){vis=k;visAt=now()}}},
  /* a toast by whoever is on screen. name is one of options().toasts, which already leaves out alcohol on kids' calls */
  toast:function(id,name,cb){
    var row=toastMenu().indexOf(name);
    if(id!==turn||id<=closed||row<0||toast||snack||!toastTile(row*3))return false;
    reaction="";until=0;if(running)snapshot(240);toast={name:name,row:row,start:now(),cb:cb,lift:0};return true;
  },
  /* show one prop picture. path is "props/<id>" or "adult/props/<id>" from the page's fixed list, never from the model */
  prop:function(path,ms){
    path=String(path||"");if(!/^(adult\/)?props\/[a-z0-9-]{1,40}$/.test(path))return false;
    var adult=path.indexOf("adult/")===0;if(adult&&S.tier<2)return false;
    if(prop&&now()-prop.start<prop.ms)return false;
    var mine=prop={img:null,adult:adult,start:now(),ms:Math.round(clamp(ms,1500,6000,3200))};
    loadImg(path).then(function(img){if(prop!==mine)return;if(!img||(adult&&S.tier<2)){prop=null;return}mine.img=img;mine.start=now()});
    return true;
  },
  propOff:function(){prop=null},
  retro:function(id){return id===turn&&id>closed?memory():false},
  /* Rudolph flies a lap of the room and lands back in place. Only while he is the one on screen. Returns the
     length in ms, or false. Optional full-body flying art (northpole/rudolph-fly.webp, four 512 px frames in a
     2 by 2 sheet) is picked up when present; until then his portrait flies. */
  fly:function(ms){
    if(S.who!=="rudolph"||!art.rudolph||flyAt>-1e8)return false;
    flyMs=Math.round(clamp(ms,4000,20000,15000));flyAt=now()+(running?0:50);
    if(!waiting["rudolph-fly"])waiting["rudolph-fly"]=loadImg("rudolph-fly").then(function(img){if(img)art.fly=flyTiles(img)});
    return flyMs;
  },
  flying:function(){return flyAt>-1e8},
  /* flight routes: read them all, or replace them with a set saved from the studio's route editor (kept on this device) */
  routes:function(set){if(set===null){try{localStorage.removeItem("santa.routes")}catch(e){}return ROUTES}if(set!==undefined){if(!okRoutes(set))return false;ROUTES=set;try{localStorage.setItem("santa.routes",JSON.stringify(set))}catch(e){}}return ROUTES},
  flyAt:function(q){return flyPoint(q)},
  onland:null,
  star:function(){if(SKY.indexOf(S.location)<0||meteorStart>=0)return false;meteorStart=now();meteorDir=-meteorDir;return true},
  onstar:null,
  /* v5 rig speech: who is speaking, the letters and the time each is heard (performance.now clock), and when the piece ends.
     With no letter times pass the words as one string and the start time: speech(who,"text",start,end). speech(null) clears. */
  speech:function(who,chars,times,end,est){
    if(!ENG)return false;
    if(!who){ENG.words("");return true}
    ENG.words(who,chars,times,end,!!est);
    return true;
  },
  /* the raw loudness of the cast's voice, read once a frame (the page hands in a function); the Android app feeds timed levels instead */
  voice:function(fn){voiceFn=typeof fn==="function"?fn:null},
  /* the speech engine itself: calibration controls and live diagnostics */
  lips:function(){return ENG},
  pose:function(){return LIPS},
  /* developer dry run: let planned mouth shapes show for this long without a call */
  dry:function(ms){dryUntil=now()+Math.max(0,+ms||0);lastLevel=now()+Math.max(0,+ms||0)-400},
  /* no letter times (the Android app): give the rig the words now being spoken and it follows them by ear */
  script:function(who,text){if(!ENG)return false;return ENG.script(who,text)},
  rig:function(){return RIG.rig&&RIG.want?RIG.rig.stats():null},
  glow:function(level,flash){NOSE.want=Math.max(0,Math.min(1.5,+level||0));if(flash){NOSE.flashAt=now();NOSE.flashK=Math.max(.3,Math.min(1.6,+flash))}},
  interrupt:function(){
    closed=turn;until=0;reaction="";external=0;vis=0;visNow=0;visAt=-1e9;prop=null;
    if(ENG)ENG.interrupt();
    if(RIG.rig)RIG.rig.cancel();
    if(toast){if(running)snapshot(220);var tc=toast.cb;toast=null;if(tc)try{tc(false)}catch(e){}}
    if(snack){if(running)snapshot(220);var c=snack.cb;snack=null;if(c)try{c(false)}catch(e){}}
  },
  end:function(){NOSE.want=0;NOSE.flashAt=-1e9;
    if(startAt){lastSumAt=-1e9;lastSum=window.NorthPoleSync.summary();lastSumAt=now()}
    NP.interrupt();sips=0;storyUsed=[];startAt=0;flyAt=-1e9;NP.onland=null;turnK=0;if(RIG.rig)RIG.rig.reset();if(ENG)ENG.reset();voiceFn=null;
    NP.pause();
    if(sc){sc.fillStyle="#0b1620";sc.fillRect(0,0,450,800)}
  },
  stats:function(){return {frames:frames,longGaps:drops,missed:missed,fps:slowFps&&S.fps>slowFps?slowFps:S.fps,paintMs:Math.round(costAvg*10)/10,seconds:startAt?(now()-startAt)/1000:0,turn:turn}}
};

/* toy memories: returned as text for Santa to riff on, never drawn on the image */
var stories=[
 "My first Nintendo had two buttons. How many do you need these days?",
 "Mrs. Claus named every Cabbage Patch doll. What would you call yours?",
 "I tried a pogo stick in the workshop. Guess who put a hole in the ceiling?",
 "Are you on the interweb? The elves say I need a faster sleigh.",
 "Who fed the Tamagotchi? I thought it was a very small clock.",
 "I hid a Game Boy in my mitten once. How do you think Mrs. Claus found it?",
 "The elves made a track for Hot Wheels. It goes all the way to the bakery!",
 "I asked for a quiet toy in the 90s. Rusty gave me a Furby.",
 "Do you remember the Sears Wish Book? What page did you turn to first?"];
var storyUsed=[];
function memory(){
  if(snack||S.who!=="santa"||(RIG.rig&&RIG.rig.busy()))return false;
  var choices=(S.tier<0?[2,1,6,0,4,5,7]:stories.map(function(_,i){return i})).filter(function(i){return storyUsed.indexOf(i)<0});
  if(!choices.length)return false;
  var id=choices[Math.floor(Math.random()*choices.length)];storyUsed.push(id);
  act(id===2?"Laughing":"Cheeky",1800);return stories[id];
}

window.NorthPole=NP;
})();
