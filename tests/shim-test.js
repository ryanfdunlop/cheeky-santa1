// The Android app's page bridge (android/app/src/main/assets/shim.js) against the real call page, with a stand-in for the native side.
// Serve the repository first: python3 -m http.server 8123 --bind 127.0.0.1     Then: node tests/shim-test.js
const {chromium,devices}=require('playwright');const fs=require('fs'),path=require('path');
const SHIM=fs.readFileSync(path.join(__dirname,'../android/app/src/main/assets/shim.js'),'utf8');
// the stand-in app: its clock runs 5 s ahead of the page's, and its speaker takes 100 ms to sound
const NATIVE=`window.__nat={log:[],lat:100};window.SantaNative={clock:function(){return performance.now()+5000},version:function(){return 'test'},
 start:function(j){__nat.log.push('start');setTimeout(function(){__santaEvent('connect',{conversationId:'c1'});__santaEvent('route',{route:'speaker',latency:__nat.lat,source:'typical'})},60)},
 end:function(){__nat.log.push('end');setTimeout(function(){__santaEvent('ended',{})},20)},endWithNote:function(n){__nat.note=n;this.end()},setMuted:function(){},setVolume:function(){},
 contextualUpdate:function(t){__nat.log.push('ctx')},userMessage:function(){},userActivity:function(){},toolResult:function(){}};
 /* play a reply: the text arrives, then each part's sound in 40 ms batches of 10 ms loudness readings, with a short gap between voices */
 window.__play=function(text,parts,opts){opts=opts||{};__santaEvent('part',{type:'start'});__santaEvent('part',{type:'delta',text:text});
  var t=performance.now()+(opts.wait||300),plan=[];parts.forEach(function(n,i){plan.push([t,t+n*66]);t+=n*66+(opts.gap||260)});
  if(opts.align)opts.align.forEach(function(a,i){setTimeout(function(){__santaEvent('alignment',{alignment:a,n:i+1,shape:'chars:'+a.chars.length})},50+i*40)});
  setTimeout(function(){__santaEvent('agent',{message:text})},(opts.wait||300)+700);
  clearInterval(window.__pt);window.__pt=setInterval(function(){var n=performance.now(),l=[];for(var k=0;k<4;k++){var x=n+k*10,on=plan.some(function(p){return x>=p[0]&&x<p[1]});l.push(on?0.25+0.15*Math.sin(x/38):0)}
   __santaEvent('pcm',{t:n+5000,d:10,l:l,sr:48000,ch:1,nf:480,lat:__nat.lat});if(n>t+400)clearInterval(window.__pt)},40);return t-performance.now()};`;
(async()=>{
const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const cx=await b.newContext({...devices['Pixel 7']});const p=await cx.newPage();
const errs=[];p.on('pageerror',e=>errs.push(String(e)));
await p.addInitScript(NATIVE+SHIM);
await p.route('**/cdn.jsdelivr.net/**',r=>r.fulfill({contentType:'application/javascript',body:''}));
await p.route('**/fonts.g*/**',r=>r.abort());
await p.route('**/index.html*',async r=>{const resp=await r.fetch();let t=await resp.text();const k='})();\n</script>\n</body>';if(!t.includes(k))throw new Error('hook');t=t.replace(k,'window.__eval=function(s){return eval(s)};'+k);r.fulfill({response:resp,body:t})});
const I=(fn,arg)=>p.evaluate(([src,a])=>window.__eval('('+src+')')(a),[fn.toString(),arg]);
const out={};const log=(k,v)=>{out[k]=v;console.log(k,JSON.stringify(v))};
await p.goto('http://127.0.0.1:8123/index.html?app=1&rig='+(process.env.RIG==='0'?'0':'1'));
await I(()=>{localStorage.setItem('santa.name','Mason');localStorage.setItem('santa.aud','0');localStorage.setItem('santa.room','1')});
await p.reload();await p.click('#enterBtn');
await p.waitForSelector('#lobby .scr[data-step=pick]:not([hidden])',{timeout:8000});await p.click('#lobby .card[data-c=santa]');await p.click('#answerBtn');
await p.waitForFunction(()=>document.getElementById('callState')&&/\d/.test(document.getElementById('callState').textContent),null,{timeout:8000});await p.waitForTimeout(3000);
const diag=()=>p.evaluate(()=>{var e=window.NorthPole&&NorthPole.lips&&NorthPole.lips();var po=NorthPole.pose&&NorthPole.pose();return e?Object.assign(e.diag(),{jaw:po?po.jaw:0,char:NorthPole.options().character}):null});
// ---- A: two voices, no letter timings: the app follows by ear and the page plans the mouth from the words
const a='Ho ho ho! Merry Christmas, who ate all my cookies? ',m='Hello dear, a wooden train is a lovely idea.';
let total=await p.evaluate(([a,m])=>__play(a+'<MrsClaus>'+m+'</MrsClaus>',[a.length,m.length]),[a,m]);
let seen={modes:{},peak:0,chars:{},vis:{},firstJawAt:0};const t0=Date.now();
while(Date.now()-t0<total+600){const d=await diag();if(d){seen.modes[d.mode]=1;seen.chars[d.char]=(seen.chars[d.char]||0)+1;seen.vis[d.viseme]=1;if(d.jaw>.12&&!seen.firstJawAt)seen.firstJawAt=Date.now()-t0;seen.peak=Math.max(seen.peak,d.jaw)}await p.waitForTimeout(45)}
log('A',{modes:Object.keys(seen.modes),chars:seen.chars,visemes:Object.keys(seen.vis).length,peak:+seen.peak.toFixed(2),firstJawMs:seen.firstJawAt,route:(await diag()).route,latency:(await diag()).latency});
await p.waitForTimeout(900);const rest=await diag();log('A.rest',{jaw:+rest.jaw.toFixed(3)});
// ---- B: interruption empties everything
await p.evaluate(()=>__play('Now let me tell you a very long story about the reindeer and the sleigh and the snow and the elves.',[95]));await p.waitForTimeout(1500);
await p.evaluate(()=>{clearInterval(window.__pt);__santaEvent('interruption',{})});await p.waitForTimeout(500);
const bi=await diag();log('B',{pending:await p.evaluate(()=>NorthPole.lips().pending()),jaw:+bi.jaw.toFixed(3)});
// ---- C: real letter timings arrive (two pieces, the word "Christmas" cut across them): the page uses them, pinned to the first sound
const mk=(s)=>({chars:s.split(''),char_start_times_ms:s.split('').map((_,i)=>i*66),char_durations_ms:s.split('').map(()=>66)});
total=await p.evaluate(([x,y])=>__play('Merry Christmas to you and yours!',[33],{align:[x,y]}),[mk('Merry Chris'),mk('tmas to you and yours!')]);
seen={modes:{},words:{}};const t1=Date.now();
while(Date.now()-t1<total+300){const d=await diag();if(d){seen.modes[d.mode]=1;if(d.word)seen.words[d.word]=1}await p.waitForTimeout(40)}
const cd=await diag();log('C',{modes:Object.keys(seen.modes),words:Object.keys(seen.words),splits:cd.splits,chunks:cd.chunks});
// ---- D and E: one turn, three replies (speak, tool, speak again). The words of the later replies arrive while the first is
// still being heard (as on the phone, 2026-12-14). The picture must stay on whoever is heard. D has real timings, E follows by ear.
await p.evaluate(()=>{window.__turn=function(msgs,align){__santaEvent('user',{message:'hello'});var t=performance.now()+400,gen=performance.now()+60,plan=[];
  msgs.forEach(function(m,mi){var al=[],start=t;m.parts.forEach(function(q,qi){plan.push([t,t+q[1].length*66,q[0]]);al.push(q[1]);t+=q[1].length*66+(align?0:260)});t+=align?320:0;
   var raw=m.parts.map(function(q){return '<'+q[2]+'>'+q[1]+'</'+q[2]+'>'}).join('');
   setTimeout(function(){__santaEvent('part',{type:'start'});__santaEvent('part',{type:'delta',text:raw});
    if(align)al.forEach(function(x,i){var c=x.split('');setTimeout(function(){__santaEvent('alignment',{alignment:{chars:c,char_start_times_ms:c.map(function(_,i){return i*66}),char_durations_ms:c.map(function(){return 66})},shape:'t'})},30+i*30)})},gen-performance.now());
   setTimeout(function(){__santaEvent('agent',{message:raw})},gen-performance.now()+250);gen+=700});
  window.__plan=plan;clearInterval(window.__pt);window.__pt=setInterval(function(){var n=performance.now(),l=[];for(var k=0;k<4;k++){var x=n+k*10,on=plan.some(function(p){return x>=p[0]&&x<p[1]});l.push(on?0.25+0.15*Math.sin(x/38):0)}
   __santaEvent('pcm',{t:n+5000,d:10,l:l,sr:48000,ch:1,nf:480,lat:__nat.lat});if(n>t+400)clearInterval(window.__pt)},40);return t-performance.now()};
  window.__who=function(){var n=performance.now()-__nat.lat,w=null;__plan.forEach(function(p){if(n>=p[0]+300&&n<p[1]-150)w=p[2]});return w}});
const MS=[{parts:[['santa','Ho ho ho, lovely choice, I am putting you through to the bakery right now.','Santa'],['mrs','Oh! Hello there, dear, how nice.','MrsClaus']]},
 {parts:[['mrs','Sorry, I was just taking the cookies out of the oven.','MrsClaus']]},{parts:[['rusty','Hang on, I can hear somebody stomping about in the next room.','Rusty']]}];
for(const [key,al] of [['D',true],['E',false]]){
 total=await p.evaluate(([m,al])=>__turn(m,al),[MS,al]);let ok=0,wrong=0,miss={};const t2=Date.now();
 while(Date.now()-t2<total+300){const r=await p.evaluate(()=>({w:__who(),c:NorthPole.options().character}));if(r.w){if(r.c===r.w)ok++;else{wrong++;miss[r.w+'>'+r.c]=(miss[r.w+'>'+r.c]||0)+1}}await p.waitForTimeout(45)}
 log(key,{ok,wrong,miss,mode:(await diag()).mode});await p.waitForTimeout(2200)}
await I(()=>hangUp());await p.waitForTimeout(500);
log('trace',await p.evaluate(()=>(__nat.note||'').slice(0,160)));if(process.env.TRACE)console.log(await p.evaluate(()=>__nat.note));
log('errors',errs);await b.close();
const bad=[];
if(!(out.A.modes.includes('estimated')||out.A.modes.includes('ear')))bad.push('mouth was not planned from the words');
if(!(out.A.chars.santa>3&&out.A.chars.mrs>3))bad.push('picture did not follow both voices');
if(!(out.A.peak>.25))bad.push('jaw never opened');if(!(out.A.visemes>=5))bad.push('too few mouth shapes');
if(out.A.firstJawMs<300+60)bad.push('mouth moved before the sound could be heard');
if(out.A.route!=='speaker'||out.A.latency!==100)bad.push('route not passed on');
if(out['A.rest'].jaw>.05)bad.push('mouth open at rest');if(out.B.pending!==0||out.B.jaw>.08)bad.push('interruption left speech queued');
if(!out.C.modes.includes('aligned'))bad.push('real timings were not used');if(!out.C.words.includes('Christmas'))bad.push('split word not rejoined');
if(!/^APPDIAG v6 /.test(out.trace))bad.push('trace missing');if(out.errors.length)bad.push('page errors');
if(out.D.wrong>out.D.ok*.04)bad.push('picture left the speaker (real timings)');if(out.E.wrong>out.E.ok*.15)bad.push('picture left the speaker (by ear)');
console.log(bad.length?'FAIL: '+bad.join('; '):'PASS');process.exit(bad.length?1:0);
})();
