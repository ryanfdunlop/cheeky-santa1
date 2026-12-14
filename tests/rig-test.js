// The real call page in an emulated Android phone with the studio rig switched on, and the ElevenLabs call replaced by a stand-in.
// Serve the repository first: python3 -m http.server 8123 --bind 127.0.0.1
// Then: node tests/rig-test.js        (NP_SHOTS=<folder> to keep the screenshots)
const {chromium,devices}=require('playwright');
const STUB=`window.ElevenLabsClient={Conversation:{startSession:async function(o){
  var c={o:o,ended:false,vol:1,ctx:[],sent:[],setMicMuted(){},setVolume(v){c.vol=v.volume},getOutputVolume(){return c.speak?0.3:0},sendContextualUpdate(t){c.ctx.push(t)},sendUserMessage(t){c.sent.push(t)},sendUserActivity(){},
    endSession:async function(){if(c.ended)return;c.ended=true;setTimeout(function(){o.onDisconnect&&o.onDisconnect({reason:'user'})},30)}};
  (window.__calls=window.__calls||[]).push(c);window.__conv=c;setTimeout(function(){o.onConnect&&o.onConnect({})},50);return c}}};
window.__say=function(text,ms){var c=window.__conv,o=c.o;o.onModeChange({mode:'speaking'});c.speak=true;o.onAgentChatResponsePart({type:'start'});o.onAgentChatResponsePart({type:'delta',text:text});o.onMessage({source:'ai',message:text});
  var plain=text.replace(/<[^>]*>/g,''),chars=plain.split(''),st=chars.map(function(_,i){return i*(ms||45)});o.onAudioAlignmentPlayback({alignment:{chars:chars,char_start_times_ms:st,char_durations_ms:chars.map(function(){return ms||45})}});
  var total=chars.length*(ms||45);clearTimeout(window.__st);window.__st=setTimeout(function(){c.speak=false;o.onModeChange({mode:'listening'})},total+50);return total};
window.__user=function(t){window.__conv.o.onMessage({source:'user',message:t})};`;
(async()=>{
const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const cx=await b.newContext({...devices['Pixel 7']});const p=await cx.newPage();
const errs=[];p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>{if(m.type()==='error'&&!/favicon|ERR_FAILED|Failed to load resource/.test(m.text()))errs.push(m.text())});
await p.route('**/cdn.jsdelivr.net/**',r=>r.fulfill({contentType:'application/javascript',body:STUB}));
await p.route('**/fonts.g*/**',r=>r.abort());
await p.route('**/index.html*',async r=>{const resp=await r.fetch();let t=await resp.text();const k='})();\n</script>\n</body>';if(!t.includes(k))throw new Error('hook');t=t.replace(k,'window.__eval=function(s){return eval(s)};'+k);r.fulfill({response:resp,body:t})});
const I=(fn,arg)=>p.evaluate(([src,a])=>window.__eval('('+src+')')(a),[fn.toString(),arg]);
const out={};const log=(k,v)=>{out[k]=v;console.log(k,JSON.stringify(v))};
const shot=n=>p.screenshot({path:(process.env.NP_SHOTS||require('os').tmpdir())+'/rig-'+n+'.png'});
const rig=()=>p.evaluate(()=>window.NorthPole&&NorthPole.rig());
const pick=async(who)=>{await p.waitForSelector('#lobby .scr[data-step=pick]:not([hidden])',{timeout:8000});await p.click('#lobby .card[data-c='+who+']');await p.click('#answerBtn')};
const connected=()=>p.waitForFunction(()=>window.__conv&&!window.__conv.ended&&document.getElementById('callState')&&/\d/.test(document.getElementById('callState').textContent),null,{timeout:8000});
const hang=async()=>{await I(()=>hangUp());await p.waitForTimeout(400)};
const SWITCH=process.env.RIG==='0'?'0':'1';
await p.goto('http://127.0.0.1:8123/index.html?rig='+SWITCH);
await I(()=>{localStorage.setItem('santa.name','Mason');localStorage.setItem('santa.aud','0');localStorage.setItem('santa.room','1')});
await p.reload();await p.click('#enterBtn');
// ---- A: family call to Santa, word lips from letter times
await pick('santa');await connected();await p.waitForTimeout(3500);
log('A.rigReady',await rig());
let ms=await I(()=>__say("Ho ho ho! Merry Christmas, who ate all my cookies?",70));
await p.waitForTimeout(300);let a1=await rig(),peak=0;for(let k=0;k<8;k++){await p.waitForTimeout(90);const r=await rig();if(r)peak=Math.max(peak,r.jaw)}await shot('A-santa-talk');
log('A.midSpeech',a1&&{who:a1.who,words:a1.words,jawOpen:peak>.2});
await p.waitForTimeout(Math.max(0,ms-1000)+900);const a2=await rig();log('A.afterSpeech',a2&&{jawShut:a2.jaw<.05});
// ---- B: interruption clears the planned words
ms=await I(()=>__say("Now let me tell you a very long story about the reindeer and the sleigh and the snow.",70));await p.waitForTimeout(900);
await I(()=>{__conv.speak=false;__conv.o.onInterruption&&__conv.o.onInterruption();__conv.o.onModeChange({mode:'listening'})});await p.waitForTimeout(700);
const b1=await rig();log('B.afterInterrupt',b1&&{words:b1.words,jawShut:b1.jaw<.08});
// ---- C: Mrs. Claus takes over, the picture and the lips follow her
ms=await I(()=>__say("<MrsClaus>Hello dear, a wooden train is a lovely idea.</MrsClaus>",70));await p.waitForTimeout(900);
let c1=await rig(),cp=0;for(let k=0;k<10;k++){await p.waitForTimeout(90);const r=await rig();if(r){c1=r.words?r:c1;cp=Math.max(cp,r.jaw)}}await shot('C-mrs-talk');log('C.mrs',{char:await I(()=>NorthPole.options().character),rig:c1&&{who:c1.who,words:c1.words,jawOpen:cp>.03}});
await p.waitForTimeout(ms+800);
// ---- D: Rudolph nods, then the picture goes back
log('D.nod',await I(()=>__conv.o.clientTools.rudolph({action:'nod'})));
/* the nod waits for a pause in the talking, so wait for the cut and sample the gesture as it plays */
let d1=null;for(let k=0;k<40;k++){await p.waitForTimeout(100);const r=await rig();if(r&&r.who==='rudolph'&&r.gesture){d1=r;break}}
if(!d1)d1=await rig();await shot('D-rudolph-nod');log('D.rudolph',{char:await I(()=>NorthPole.options().character),rig:d1&&{who:d1.who,gesture:d1.gesture}});
await p.waitForTimeout(2500);log('D.back',await I(()=>NorthPole.options().character));
// ---- E: Santa eats a cookie through the snack tool, if the page offers one
log('E.tools',await I(()=>Object.keys(__conv.o.clientTools)));
await hang();log('F.afterHang',{status:await I(()=>status)});
log('errors',errs);
await b.close();
const bad=[];
if(SWITCH==='1'){
  if(!out['A.rigReady'])bad.push('rig did not load');
  if(!(out['A.midSpeech']&&out['A.midSpeech'].who==='santa'&&out['A.midSpeech'].words>0&&out['A.midSpeech'].jawOpen))bad.push('Santa lips did not follow the letters');
  if(!(out['A.afterSpeech']&&out['A.afterSpeech'].jawShut))bad.push('mouth stayed open after speech');
  if(!(out['B.afterInterrupt']&&out['B.afterInterrupt'].words===0))bad.push('interruption left planned words');
  if(!(out['C.mrs'].char==='mrs'&&out['C.mrs'].rig&&out['C.mrs'].rig.who==='mrs'&&out['C.mrs'].rig.jawOpen))bad.push('Mrs. Claus not on the rig while speaking');
  if(!(out['D.rudolph'].char==='rudolph'&&out['D.rudolph'].rig&&out['D.rudolph'].rig.gesture==='Nod yes'))bad.push('Rudolph nod');
}else if(out['A.rigReady'])bad.push('rig ran with the switch off');
if(out.errors.length)bad.push('page errors');
console.log(bad.length?'FAIL: '+bad.join('; '):'PASS');process.exit(bad.length?1:0);
})();
