/* TV party mode: the phone mirrors its screen to the TV (Cast or Smart View), this file lays the call out sideways
   for the big screen and keeps the phone as the mic and the controls. Loaded before the main script. It only reads
   the page (ids and button states) and wraps the ElevenLabs session, so the call code does not depend on it. */
(function(){
"use strict";
function $(id){return document.getElementById(id)}
function get(k,d){try{var v=localStorage.getItem("santa."+k);return v==null?d:v}catch(e){return d}}
function set(k,v){try{localStorage.setItem("santa."+k,v)}catch(e){}}
var q=/[?&]tv=([01])/.exec(location.search);if(q)set("tv",q[1]);
var TV={on:get("tv","0")==="1",guard:get("tvguard","1")==="1",conv:null,mode:"",t:null,live:false};
/* How long the mic stays shut after a character stops talking. A mirrored TV plays sound about a second late,
   so without this the phone hears the TV and the cast answers its own voice. */
var TAIL_MS=1200;

function wide(){return window.innerWidth>window.innerHeight*1.15}
function active(){return TV.on&&wide()}
function apply(){
  var a=active();document.body.classList.toggle("tv",a);
  try{window.dispatchEvent(new Event("santa-tv"))}catch(e){}
  fitCaption();turnLight();
}
window.addEventListener("resize",apply);
try{screen.orientation.addEventListener("change",function(){setTimeout(apply,60)})}catch(e){}

/* full screen and sideways, so the TV picture has no browser bars. Needs a tap, so it runs from buttons. */
function goBig(){
  if(!TV.on)return;
  try{var d=document.documentElement,p=document.fullscreenElement?Promise.resolve():(d.requestFullscreen?d.requestFullscreen({navigationUI:"hide"}):Promise.reject());
    Promise.resolve(p).then(function(){return screen.orientation&&screen.orientation.lock?screen.orientation.lock("landscape"):null}).catch(function(){}).then(function(){setTimeout(apply,120)})}catch(e){}
}
function goSmall(){
  try{screen.orientation&&screen.orientation.unlock&&screen.orientation.unlock()}catch(e){}
  try{if(document.fullscreenElement)document.exitFullscreen().catch(function(){})}catch(e){}
}

/* captions: shrink long lines so they stay on the TV without scrolling */
function fitCaption(){var c=document.querySelector(".caption"),t=$("capText");if(!c||!t)return;var n=(t.textContent||"").length;
  c.classList.toggle("long",n>150&&n<=260);c.classList.toggle("xlong",n>260)}

/* echo guard */
function wantsMic(){var b=$("micBtn");return !!b&&b.dataset.state==="listening"}
function mute(m){try{if(TV.conv)TV.conv.setMicMuted(m)}catch(e){}}
function guarding(){return TV.guard&&active()&&!!TV.conv}
function onMode(mode){
  TV.mode=mode;clearTimeout(TV.t);
  if(!guarding()){TV.live=mode==="listening";turnLight();return}
  if(mode==="speaking"){TV.live=false;mute(true);turnLight()}
  else{TV.t=setTimeout(function(){if(TV.mode!=="listening")return;TV.live=true;if(guarding())mute(!wantsMic());turnLight()},TAIL_MS)}
}
function turnLight(){var el=$("tvTurn");if(!el)return;
  var b=$("micBtn"),st=b?b.dataset.state:"off",s,txt;
  if(!TV.conv||st==="off"){s="off";txt=""}
  else if(TV.mode==="speaking"||!TV.live){s="wait";txt="Listen"}
  else if(st==="listening"){s="go";txt="Your turn"}
  else{s="wait";txt="Mic is muted"}
  el.dataset.s=s;el.textContent=txt}

function wrapSession(){
  var EL=window.ElevenLabsClient;if(!EL||!EL.Conversation||EL.Conversation.__tv)return;
  var C=EL.Conversation,orig=C.startSession;
  C.startSession=function(opts){
    opts=opts||{};var m=opts.onModeChange,d=opts.onDisconnect;
    opts.onModeChange=function(x){try{onMode(x&&x.mode)}catch(e){}return m&&m.apply(this,arguments)};
    opts.onDisconnect=function(){TV.conv=null;TV.mode="";clearTimeout(TV.t);turnLight();return d&&d.apply(this,arguments)};
    return orig.call(C,opts).then(function(c){TV.conv=c;TV.mode=TV.mode||"listening";TV.live=TV.mode==="listening";turnLight();
      try{var end=c.endSession;c.endSession=function(){TV.conv=null;clearTimeout(TV.t);turnLight();return end.apply(c,arguments)}}catch(e){}
      return c});
  };
  C.__tv=true;
}
wrapSession();

function sync(){
  var on=$("tvOn"),off=$("tvOff");if(!on)return;
  on.setAttribute("aria-pressed",String(TV.on));off.setAttribute("aria-pressed",String(!TV.on));
  $("tvMore").hidden=!TV.on;
  $("tvGuardOn").setAttribute("aria-pressed",String(TV.guard));$("tvGuardOff").setAttribute("aria-pressed",String(!TV.guard));
  $("tvHint").textContent=!TV.on?"Shows the call sideways with big captions for a TV. Your phone stays the mic and the buttons.":
    wide()?"Party mode is on.":"Party mode is on. Turn the phone sideways to see the TV layout.";
}
function setOn(v){TV.on=v;set("tv",v?"1":"0");if(v)goBig();else goSmall();apply();sync()}

function init(){
  var cap=document.querySelector(".caption");
  if(cap&&!$("tvTurn")){var p=document.createElement("span");p.id="tvTurn";p.dataset.s="off";p.setAttribute("aria-hidden","true");
    var bar=document.querySelector(".controls .dock");if(bar)bar.insertBefore(p,bar.firstChild)}
  if($("tvOn")){
    $("tvOn").addEventListener("click",function(){setOn(true)});
    $("tvOff").addEventListener("click",function(){setOn(false)});
    $("tvGuardOn").addEventListener("click",function(){TV.guard=true;set("tvguard","1");sync()});
    $("tvGuardOff").addEventListener("click",function(){TV.guard=false;set("tvguard","0");if(TV.conv){clearTimeout(TV.t);TV.live=TV.mode!=="speaking";mute(!wantsMic())}turnLight();sync()});
    var g=$("gearBtn"),lg=$("lobbyGear");[g,lg].forEach(function(b){if(b)b.addEventListener("click",sync)});
  }
  ["enterBtn","answerBtn","opBtn","callBtn"].forEach(function(id){var b=$(id);if(b)b.addEventListener("click",function(){if(TV.on&&!document.fullscreenElement)goBig()})});
  try{var t=$("capText");if(t)new MutationObserver(fitCaption).observe(t,{childList:true,characterData:true,subtree:true})}catch(e){}
  try{var mb=$("micBtn");if(mb)new MutationObserver(function(){
    /* the person tapped the mic button: follow them unless a character is mid-line */
    if(guarding()&&TV.live)mute(!wantsMic());turnLight()}).observe(mb,{attributes:true,attributeFilter:["data-state"]})}catch(e){}
  apply();sync();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
window.SantaTV={state:TV,apply:apply,set:setOn};
})();
