// The real call page in an emulated Android phone, with the ElevenLabs call replaced by a stand-in.
// Serve the repository first: python3 -m http.server 8123 --bind 127.0.0.1
// Then: NP_CODE=<adult passcode> node tests/app-test.js   (leave NP_CODE out to skip the adult checks)
const {chromium,devices}=require('playwright');
const CODE=process.env.NP_CODE||'';
const STUB=`window.ElevenLabsClient={Conversation:{startSession:async function(o){
  var c={o:o,ended:false,vol:1,ctx:[],sent:[],setMicMuted(){},setVolume(v){c.vol=v.volume},getOutputVolume(){return c.speak?0.3:0},sendContextualUpdate(t){c.ctx.push(t)},sendUserMessage(t){c.sent.push(t)},sendUserActivity(){},
    endSession:async function(){if(c.ended)return;c.ended=true;setTimeout(function(){o.onDisconnect&&o.onDisconnect({reason:'user'})},30)}};
  (window.__calls=window.__calls||[]).push(c);window.__conv=c;setTimeout(function(){o.onConnect&&o.onConnect({})},50);return c}}};
window.__say=function(text,ms){var c=window.__conv,o=c.o;o.onModeChange({mode:'speaking'});c.speak=true;o.onAgentChatResponsePart({type:'start'});o.onAgentChatResponsePart({type:'delta',text:text});o.onMessage({source:'ai',message:text});
  var plain=text.replace(/<[^>]*>/g,''),chars=plain.split(''),st=chars.map(function(_,i){return i*(ms||45)});o.onAudioAlignmentPlayback({alignment:{chars:chars,char_start_times_ms:st,char_durations_ms:chars.map(function(){return ms||45})}});
  var total=chars.length*(ms||45);clearTimeout(window.__st);window.__st=setTimeout(function(){c.speak=false;o.onModeChange({mode:'listening'})},total+50);return total};
window.__user=function(t){window.__conv.o.onMessage({source:'user',message:t})};`;
(async()=>{
const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
const cx=await b.newContext({...devices['Pixel 7']});const p=await cx.newPage();
const errs=[],reqs=[];p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>{if(m.type()==='error'&&!/santa-line|favicon/.test(m.text()))errs.push(m.text())});
p.on('request',r=>reqs.push(r.url().replace('http://127.0.0.1:8123/','')));
await p.route('**/cdn.jsdelivr.net/**',r=>r.fulfill({contentType:'application/javascript',body:STUB}));
await p.route('**/fonts.g*/**',r=>r.abort());
await p.route('**/index.html',async r=>{const resp=await r.fetch();let t=await resp.text();const k='})();\n</script>\n</body>';if(!t.includes(k))throw new Error('hook');t=t.replace(k,'window.__eval=function(s){return eval(s)};'+k);r.fulfill({response:resp,body:t})});
const I=(fn,arg)=>p.evaluate(([src,a])=>window.__eval('('+src+')')(a),[fn.toString(),arg]);
const out={};const log=(k,v)=>{out[k]=v;console.log(k,JSON.stringify(v))};
const shot=n=>p.screenshot({path:(process.env.NP_SHOTS||require('os').tmpdir())+'/'+n+'.png'});
const spy=()=>p.evaluate(()=>{var np=window.NorthPole;if(!np||np.__spy)return;np.__spy=true;window.__log=[];['prop','toast','fly','character'].forEach(function(k){var f=np[k];np[k]=function(){var r=f.apply(np,arguments);window.__log.push([k,arguments[k==='toast'?1:0],!!r]);return r}})});
const logs=async()=>{const l=await p.evaluate(()=>{var l=window.__log||[];window.__log=[];return l});return l.map(x=>x.join(':'))};
const adultReqs=()=>reqs.filter(u=>/adult\//.test(u));
const pick=async(who)=>{await p.waitForSelector('#lobby .scr[data-step=pick]:not([hidden])',{timeout:8000});await p.click('#lobby .card[data-c='+who+']');await p.click('#answerBtn')};
const connected=()=>p.waitForFunction(()=>window.__conv&&!window.__conv.ended&&document.getElementById('callState')&&/\d/.test(document.getElementById('callState').textContent),null,{timeout:8000});
const hang=async()=>{await I(()=>hangUp());await p.waitForTimeout(400)};

await p.goto('http://127.0.0.1:8123/index.html');
await I(()=>{localStorage.setItem('santa.name','Mason');localStorage.setItem('santa.aud','0');localStorage.setItem('santa.room','1')});
await p.reload();await p.click('#enterBtn');
// ---- A: family call to Santa
await pick('santa');await connected();await p.waitForTimeout(2500);await spy();
log('A.opening',await I(()=>__conv.o.dynamicVariables.opening.slice(0,40)));
let ms=await I(()=>__say("Ho ho! A PS5 controller, a drone and some tequila and GTA 6? Cheers to that with my cocoa!"));
await p.waitForTimeout(1500);await shot('A1-prop');await p.waitForTimeout(ms-1500+1200);await shot('A2-toast');
log('A.calls',await logs());log('A.adultRequests',adultReqs());
// ---- B: interruption during a toast and prop
await p.waitForTimeout(3000);await I(()=>{PROPS.toastAt=0;PROPS.lastAt=0});
ms=await I(()=>__say("A skateboard! Cheers!"));await p.waitForTimeout(ms+700);
await I(()=>{__conv.speak=false;__conv.o.onInterruption()});await p.waitForTimeout(500);await shot('B-after-interrupt');
log('B.calls',await logs());log('B.options',await I(()=>NorthPole.options().character));
// ---- C: transfer to Mrs. Claus, then Rudolph flies
ms=await I(()=>__say("<MrsClaus>Hello dear, a wooden train is a lovely idea.</MrsClaus>"));await p.waitForTimeout(ms+600);await shot('C-mrs');
log('C.calls',await logs());log('C.char',await I(()=>NorthPole.options().character));
log('C.fly',await I(()=>__conv.o.clientTools.rudolph({action:'fly'})));await p.waitForTimeout(3000);await shot('C-fly');
log('C.cheersTool',await I(()=>__conv.o.clientTools.cheers({character:'Mrs. Claus',drink:'champagne'})));
log('C.propTool',[await I(()=>__conv.o.clientTools.show_prop({item:'tequila'})),await I(()=>__conv.o.clientTools.show_prop({item:'https://evil.example/x.png'})),await I(()=>__conv.o.clientTools.show_prop({item:'candy canes'}))]);
await hang();log('C.afterHang',{status:await I(()=>status),flying:await I(()=>NorthPole.flying())});
// ---- D: repeat call, adult unlock, downgrade
await pick('rusty');await connected();await p.waitForTimeout(1500);
log('D.kidToasts',await I(()=>NorthPole.options().toasts));
if(CODE){
  await I(()=>{document.getElementById('sheet').hidden=false;var s=document.getElementById('audSel');s.value='2';s.dispatchEvent(new Event('change'))});
  await p.fill('#adultCode','0000');await p.click('#adultYes');await p.waitForTimeout(300);log('D.wrongCodeTier',await I(()=>V4.tier));
  await p.fill('#adultCode',CODE);await p.click('#adultYes');await p.waitForTimeout(1500);await I(()=>{document.getElementById('sheet').hidden=true});
  log('D.tier',await I(()=>V4.tier));log('D.adultToasts',await I(()=>NorthPole.options().toasts));
  ms=await I(()=>__say("<Rusty>GTA 6, now we're talking. Cheers, here's my Rusty Nail.</Rusty>"));await p.waitForTimeout(1300);await shot('D1-adult-prop');await p.waitForTimeout(ms+900);await shot('D2-adult-toast');
  log('D.calls',await logs());log('D.adultRequests',adultReqs());
  await I(()=>{var s=document.getElementById('audSel');s.value='0';s.dispatchEvent(new Event('change'))});await p.waitForTimeout(300);
  await I(()=>{PROPS.toastAt=0;PROPS.lastAt=0;PROPS.seen={}});
  ms=await I(()=>__say("<Rusty>Tequila and GTA 6 again. Cheers with a Rusty Nail.</Rusty>"));await p.waitForTimeout(ms+1500);
  log('D.afterDowngrade',await logs());log('D.toastsNow',await I(()=>NorthPole.options().toasts));await shot('D3-after-downgrade');
}
await hang();
log('D.tierAfterHang',await I(()=>V4.tier));
// ---- E: Christmas Eve, leaving soon
await I(()=>{document.querySelector('.evebox [data-e=soon]').click()});
await pick('santa');await connected();
log('E.soonOpening',await I(()=>__conv.o.dynamicVariables.opening));log('E.ctxHasEve',await I(()=>/CHRISTMAS EVE, EARLY/.test(__conv.ctx.join(' '))));
await hang();
// ---- F: Christmas Eve, in the air: flyby, hang up during it, then full run
await I(()=>{document.querySelector('.evebox [data-e=air]').click()});await p.waitForTimeout(800);
log('F.state',await I(()=>[eveSet(),eveMode().state(),eveRoute('santa'),!!window.EveScene]));
let n0=await I(()=>__calls.length);
await pick('santa');await p.waitForTimeout(3000);await shot('F1-flyby');
log('F.overlay',await I(()=>[!document.getElementById('eve').hidden,document.getElementById('eveSub').textContent]));
await p.click('#eveEnd');await p.waitForTimeout(600);
log('F.hangDuringFlyby',await I(n=>[__calls.length-n,eveMode().state(),status,document.getElementById('eve').hidden],n0));
await pick('santa');await p.waitForTimeout(8000);await shot('F2-flyby-mid');
log('F.sub8s',await I(()=>document.getElementById('eveSub').textContent));
await p.waitForTimeout(10500);await connected();await p.waitForTimeout(1500);await shot('F3-mrs');
log('F.afterFlyby',await I(n=>[__calls.length-n,eveMode().state(),from,__conv.o.dynamicVariables.opening,NorthPole.options().location,NorthPole.options().character],n0));
ms=await I(()=>__say("<MrsClaus>He is out delivering, dear.</MrsClaus> <Santa>Ho ho</Santa>"));await p.waitForTimeout(ms+300);
log('F.santaWhileSeen',await I(()=>[NorthPole.options().character,__conv.ctx[__conv.ctx.length-1].slice(0,60)]));
await hang();
log('F.cardHidden',await I(()=>document.querySelector('#lobby .card[data-c=santa]').hidden));
// call back with Santa still selected: goes to Mrs. Claus, no flyby
n0=await I(()=>__calls.length);
await I(()=>{lobby(null);from='santa';startCall()});await connected();
log('F.repeat',await I(n=>[__calls.length-n,from,__conv.o.dynamicVariables.opening.slice(0,90),document.getElementById('eve').hidden],n0));
await hang();log('F.fromRestored',await I(()=>from));
// ---- G: replay, then mid-call transfer to Santa on an operator call, and skip
await I(()=>{document.getElementById('eveReplay').click()});
log('G.replayState',await I(()=>eveMode().state()));
n0=await I(()=>__calls.length);
await p.waitForSelector('#lobby .scr[data-step=pick]:not([hidden])');await p.click('#opBtn');await connected();
log('G.opOpening',await I(()=>__conv.o.dynamicVariables.opening.slice(0,150)));
await I(()=>__say("<Operator>One moment sweetie, I'll try the sleigh radio.</Operator><Santa>sleigh radio</Santa>"));
await p.waitForTimeout(2500);log('G.midCallFlyby',await I(n=>[!document.getElementById('eve').hidden,__calls[n].ended,__calls[n].vol,status],n0));
await p.click('#eveSkip');await connected();await p.waitForTimeout(800);
log('G.afterSkip',await I(n=>[__calls.length-n,eveMode().state(),from,__conv.o.dynamicVariables.opening.slice(0,40),status],n0));
await hang();
// ---- H: failed sleigh art (offline): still one handoff
await I(()=>{document.getElementById('eveReplay').click()});
await p.route('**/northpole/eve/*.webp',r=>r.abort());
n0=await I(()=>__calls.length);
await I(()=>{lobby(null);from='santa';startCall()});await p.waitForTimeout(2500);
log('H.offlineArt',await I(n=>[__calls.length-n,eveMode().state(),from,document.getElementById('eve').hidden],n0));
await hang();
// ---- off again
await I(()=>{document.querySelector('.evebox [data-e=off]').click()});
log('I.off',await I(()=>[eveSet(),eveMode().state(),eveRoute('santa'),document.querySelector('#lobby .card[data-c=santa]').hidden]));
log('adultRequestsTotal',adultReqs());log('errors',errs);
await b.close()})().catch(e=>{console.error('FAIL',e);process.exit(1)});
