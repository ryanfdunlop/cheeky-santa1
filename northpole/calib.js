/* Lip sync calibration panel. Developer tool: only loaded with ?calib=1 (the V8 test app adds it), never in a normal call.
   Works during a real call: the sliders change the speech engine (speech.js) live, and the read-out shows what the
   engine is doing on every frame. Settings are kept on this device and can be exported and imported as a file. */
(function(){
"use strict";
if(window.NorthPoleCalib)return;
var KEY="santa.lips",np=function(){return window.NorthPole},eng=function(){var n=np();return n&&n.lips?n.lips():null};
var CONTROLS=[
  ["offset","Sound to picture offset","ms",-300,300,5,"Positive moves the mouth earlier."],
  ["anticipation","Lip anticipation","ms",10,160,5,"How early a shape starts forming."],
  ["release","Shape release","ms",10,200,5,"How long a shape lingers (transition out)."],
  ["smoothing","Mouth smoothing","ms",4,90,2,"Lip smoothing."],
  ["jawSmoothing","Jaw smoothing","ms",4,120,2,""],
  ["jawGain","Jaw opening","x",.3,2,.05,""],
  ["maxJaw","Maximum jaw opening","",.3,1,.05,""],
  ["minShape","Minimum shape time","ms",15,120,5,"Shorter shapes are merged or swallowed."],
  ["consonant","Consonant emphasis","x",.3,2,.05,"How firmly M B P and F V close."],
  ["vowelHold","Vowel hold","x",.7,1.8,.05,"Share of each word the vowels take."],
  ["rest","Return to rest","ms",30,300,5,""],
  ["silence","Silence threshold","",.005,.15,.005,"Voice level that counts as silence."],
  ["silenceHold","Silence before relaxing","ms",40,300,10,""],
  ["ampFloor","Quiet syllable opening","",0,1,.05,"0 means loudness alone decides the jaw."],
  ["ampGain","Loudness to jaw","x",.3,2,.05,""],
  ["emotion","Expression intensity","x",.3,1.6,.05,"Reserved for the expression layer."]
];
var ACTOR=[["jawGain","Jaw","x",.4,1.8,.05],["maxJaw","Max jaw","",.3,1,.05],["wide","Wide","x",0,1.6,.05],["round","Round","x",0,1.6,.05]];
var LINES=["Maybe Mrs. Claus baked me blueberry muffins.","Ho ho ho! Who took my Christmas cookies?","Peter Piper picked a peck of pickled peppers.",
  "Five fluffy reindeer flew over the frozen forest.","Oh no, Rudolph! What have you done this time?","Bonjour! Est-ce que tu as été sage cette année?"];
var CAST=[["santa","Santa"],["mrs","Mrs. Claus"],["rusty","Rusty"],["rudolph","Rudolph"]];
function el(tag,css,text){var e=document.createElement(tag);if(css)e.style.cssText=css;if(text!==undefined)e.textContent=text;return e}
function load(k){try{return JSON.parse(localStorage.getItem(k||KEY)||"null")}catch(e){return null}}
function save(k,p){try{localStorage.setItem(k||KEY,JSON.stringify(p));return true}catch(e){return false}}

var chip=el("button","position:fixed;left:8px;top:calc(8px + env(safe-area-inset-top));z-index:9998;font:600 12px system-ui;padding:8px 10px;border-radius:10px;border:1px solid #e5bf83;background:#10221fd0;color:#ffe9bd","Lips");
var sheet=el("div","position:fixed;left:0;right:0;bottom:0;height:56%;z-index:9999;background:#0b1919f2;color:#faf0d8;font:13px system-ui;overflow:auto;-webkit-overflow-scrolling:touch;border-top:1px solid #816641;padding:10px 12px 28px;display:none");
var read=el("pre","margin:0 0 8px;font:12px ui-monospace,Menlo,monospace;white-space:pre-wrap;color:#b3dac4;min-height:8.2em");
var meter=el("div","height:6px;background:#19302e;border-radius:3px;overflow:hidden;margin:0 0 10px"),bar=el("div","height:100%;width:0;background:#e9be79");meter.appendChild(bar);
var note=el("div","color:#e6ca90;margin:6px 0;min-height:1.2em");
var rows={},actorRows={},whoSel=el("select","background:#19302e;color:#fff3d9;border:1px solid #405650;border-radius:8px;padding:6px"),routeRow=null;
CAST.forEach(function(c){var o=el("option","",c[1]);o.value=c[0];whoSel.appendChild(o)});
function btn(text,fn){var b=el("button","background:#19302e;color:#fff3d9;font:inherit;padding:9px 10px;border-radius:9px;border:1px solid #405650;margin:0 6px 6px 0",text);b.addEventListener("click",fn);return b}
function slider(label,unit,min,max,step,get,set,hint){
  var row=el("label","display:grid;grid-template-columns:44% 1fr 52px;align-items:center;gap:6px;margin:5px 0"),name=el("span","",label),inp=el("input","min-width:0;accent-color:#e9be79"),out=el("output","text-align:right;color:#e6ca90");
  inp.type="range";inp.min=min;inp.max=max;inp.step=step;if(hint)name.title=hint;
  var show=function(){var v=get();inp.value=v;out.textContent=(Math.round(v*1000)/1000)+(unit==="ms"?"":unit)};
  inp.addEventListener("input",function(){set(+inp.value);show()});
  row.appendChild(name);row.appendChild(inp);row.appendChild(out);row.show=show;return row;
}
function refresh(){var k;for(k in rows)rows[k].show();for(k in actorRows)actorRows[k].show();if(routeRow)routeRow.show()}
function build(){
  var e=eng();if(!e)return false;
  sheet.appendChild(el("div","font:600 15px Georgia;margin:0 0 6px","Lip sync calibration"));
  sheet.appendChild(read);sheet.appendChild(meter);
  var close=btn("Close",function(){sheet.style.display="none"});close.style.cssText+=";position:absolute;right:8px;top:6px";sheet.appendChild(close);
  /* test lines: the real ElevenLabs voice says them during a call */
  sheet.appendChild(el("div","font:600 13px system-ui;margin:8px 0 4px","Test a line (during a call the real voice says it)"));
  var top=el("div","margin:0 0 6px");top.appendChild(whoSel);sheet.appendChild(top);
  var box=el("div","");LINES.forEach(function(t,i){box.appendChild(btn((i+1)+". "+t.slice(0,26)+"…",function(){say(t)}))});sheet.appendChild(box);
  sheet.appendChild(note);
  /* output route */
  sheet.appendChild(el("div","font:600 13px system-ui;margin:10px 0 2px","This sound output"));
  routeRow=slider("Extra offset for this output","ms",-300,300,5,function(){var r=e.route();return e.routes[r.name]||0},function(v){e.routes[e.route().name]=v},"Kept separately for speaker, wired and Bluetooth.");
  sheet.appendChild(routeRow);
  sheet.appendChild(el("div","font:600 13px system-ui;margin:10px 0 2px","Timing and shape"));
  CONTROLS.forEach(function(c){var r=slider(c[1],c[2],c[3],c[4],c[5],function(){return e.config[c[0]]},function(v){e.config[c[0]]=v},c[6]);rows[c[0]]=r;sheet.appendChild(r)});
  sheet.appendChild(el("div","font:600 13px system-ui;margin:10px 0 2px","This character's mouth (uses the character picked above)"));
  ACTOR.forEach(function(c){var r=slider(c[1],c[2],c[3],c[4],c[5],function(){return e.actor(whoSel.value)[c[0]]},function(v){e.actor(whoSel.value)[c[0]]=v});actorRows[c[0]]=r;sheet.appendChild(r)});
  whoSel.addEventListener("change",refresh);
  sheet.appendChild(el("div","font:600 13px system-ui;margin:10px 0 4px","Presets"));
  var file=el("input","display:none");file.type="file";file.accept="application/json,.json";
  var area=el("textarea","width:100%;height:70px;background:#10221f;color:#b3dac4;border:1px solid #405650;border-radius:8px;font:11px ui-monospace,monospace;display:none");
  var slot="";
  [["Save",function(){note.textContent=save(KEY,e.preset())?"Saved on this device. Calls use these settings from now on.":"Could not save here. Use Export."}],
   ["Restore defaults",function(){e.restore();try{localStorage.removeItem(KEY)}catch(x){}refresh();note.textContent="Back to defaults."}],
   ["Export",function(){var t=JSON.stringify(e.preset(),null,1);area.style.display="";area.value=t;try{var a=document.createElement("a");a.download="santa-lips-preset.json";a.href=URL.createObjectURL(new Blob([t],{type:"application/json"}));a.click()}catch(x){}note.textContent="Preset shown below and offered as a file."}],
   ["Import",function(){area.style.display="";if(area.value.trim()&&area.value.trim().charAt(0)==="{"){try{note.textContent=e.preset(JSON.parse(area.value))?"Preset loaded. Press Save to keep it.":"That is not a preset.";refresh()}catch(x){note.textContent="That text is not a valid preset."}}else{file.click();note.textContent="Pick a preset file, or paste one in the box and press Import again."}}],
   ["Keep as A",function(){save(KEY+"A",e.preset());note.textContent="Kept as A."}],
   ["Keep as B",function(){save(KEY+"B",e.preset());note.textContent="Kept as B."}],
   ["Swap A / B",function(){slot=slot==="A"?"B":"A";var p=load(KEY+slot);if(p){e.preset(p);refresh();note.textContent="Now using "+slot+"."}else note.textContent="Nothing kept as "+slot+" yet."}]
  ].forEach(function(b){sheet.appendChild(btn(b[0],b[1]))});
  file.addEventListener("change",function(){var f=file.files&&file.files[0];if(!f)return;var rd=new FileReader();rd.onload=function(){try{note.textContent=e.preset(JSON.parse(String(rd.result)))?"Preset loaded. Press Save to keep it.":"That is not a preset.";refresh()}catch(x){note.textContent="That file is not a valid preset."}};rd.readAsText(f)});
  sheet.appendChild(file);sheet.appendChild(area);
  refresh();return true;
}
function say(text){
  var who=whoSel.value,name=CAST.filter(function(c){return c[0]===who})[0][1],dev=window.SantaDev;
  if(dev&&dev.connected&&dev.connected()){dev.say("(Sound check from the grown-up holding the phone, not part of the chat.) "+name+", please say exactly this line, word for word, and nothing else: \""+text+"\"");note.textContent=name+" was asked to say line: "+text;return}
  /* no call: a silent dry run on whoever is on screen, so the shapes can be looked at */
  var e=eng(),n=np();if(!e||!n)return;
  var on=n.options().character,t0=performance.now()+250,dur=text.length*68,lv=[],i;
  for(i=0;i<dur/10;i++)lv.push(.22+.14*Math.sin(i/3.7)+.06*Math.sin(i/1.3));
  if(n.dry)n.dry(dur+600);
  e.words(on,text,t0,t0+dur);if(window.NorthPoleSync)window.NorthPoleSync.levels(t0,10,lv);
  note.textContent=n.pose&&n.pose()?"Silent dry run on the character on screen. Start a call to hear the real voice.":"The picture is not running yet. Start a call, then press a line: the real voice will say it.";
}
var built=false,timer=null;
function tick(){
  var e=eng(),n=np();if(!e||!n||sheet.style.display==="none")return;
  var d=e.diag(),s=n.stats?n.stats():{},p=n.pose?n.pose():null,r=e.route();
  bar.style.width=Math.round(Math.min(1,d.level*2.2)*100)+"%";
  read.textContent=
    "mode "+d.mode+"   who "+(d.who||"-")+"   lang "+(d.lang||"-")+"\n"+
    "word "+(d.word||"-")+"   sound "+(d.phoneme||"-")+"   shape "+d.viseme+"\n"+
    "jaw "+(p?p.jaw.toFixed(2):"-")+" wide "+(p?p.wide.toFixed(2):"-")+" round "+(p?p.round.toFixed(2):"-")+" closed "+(p?p.press.toFixed(2):"-")+"   level "+d.level.toFixed(2)+"\n"+
    "queued shapes "+d.queue+"   position "+d.pos+" ms   pieces "+d.chunks+" timed, "+d.estChunks+" estimated, "+d.late+" late\n"+
    "last piece arrived "+d.lead+" ms before its sound   mouth vs sound guess "+(d.lag==null?"-":(d.lag>0?"+":"")+d.lag+" ms")+"\n"+
    "output "+r.name+"   device delay "+r.latency+" ms   extra "+(r.offset||0)+" ms\n"+
    "picture "+(s.fps||"-")+" fps   paint "+(s.paintMs||0)+" ms   missed frames "+(s.missed||0)+"   long gaps "+(s.longGaps||0);
}
chip.addEventListener("click",function(){
  if(!built){built=build();if(!built){chip.textContent="Lips (start the painted picture first)";return}chip.textContent="Lips"}
  sheet.style.display=sheet.style.display==="none"?"block":"none";refresh();
  if(!timer)timer=setInterval(tick,200);
});
function mount(){document.body.appendChild(chip);document.body.appendChild(sheet)}
if(document.body)mount();else document.addEventListener("DOMContentLoaded",mount);
window.NorthPoleCalib={open:function(){chip.click()},lines:LINES};
})();
