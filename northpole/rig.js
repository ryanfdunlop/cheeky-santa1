/* Santa Studio v5 rig for the live call.
   Ported from santa-studio/index.html (Ryan's upload). The painting is warped on a WebGL mesh: brows, cheeks,
   lip corners, jaw and beard move on damped springs, the eyelids slide over a still iris, and the mouth makes
   speech shapes planned word by word. No studio controls here. northpole.js owns the room, lighting and API.
   Public: window.NorthPoleRig.create({tiles,body,cookies}) -> rig or null when WebGL is not available. */
(function(){
"use strict";
function clamp(x,a,b){if(a===undefined)a=0;if(b===undefined)b=1;return Math.max(a,Math.min(b,x))}
function mix(x,y,t){return x+(y-x)*t}
function smooth(x){x=clamp(x);return x*x*(3-2*x)}
function canvas(w,h){var c=document.createElement("canvas");c.width=w;c.height=h;return c}
function ramp(t,a,b){return smooth((t-a)/(b-a))}
function pulse(t,a,b,c,d){return ramp(t,a,b)*(1-ramp(t,c,d))}
function closeLid(t,down,hold,up){
  if(down===undefined)down=.095;if(hold===undefined)hold=.029;if(up===undefined)up=.17;
  if(t<0)return 0;
  return t<down?smooth(t/down):1-smooth((t-down-hold)/up);
}

/* ---------- speech: visual cues per word, not letter-by-letter mouth flaps ----------
   M seal, F lip contact, T light consonant, E spread, A open, O round, W purse. [open, round, relative length] */
var SHAPES={M:[0,0,96],F:[.13,0,76],T:[.24,0,64],E:[.44,0,132],A:[.82,0,154],O:[.57,1,174],W:[.36,.94,110],H:[.32,0,75]};
var LEXICON={a:"E",i:"AE",the:"TE",and:"ET",are:"A",you:"WO",your:"WO",my:"MAE",milk:"MET",oh:"O",ho:"HO",ha:"HA",hello:"HETO",hi:"HAE",no:"TO",yes:"ET",please:"MET",me:"ME",more:"MO",mine:"MAET",santa:"TATE",claus:"TA T",christmas:"TEMET",cookie:"TOWE",cookies:"TOWET",gingerbread:"TETEMET",reindeer:"TETE",sleigh:"TE",north:"TOT",pole:"MOT",all:"AT",right:"TAET",what:"WAT",really:"TETE",who:"HO",know:"TO",now:"TAO",would:"WOT",this:"TET",that:"TAT",those:"TOT",goodness:"TOTET",hohoho:"HOHOHO",enough:"ETAF",biscuits:"METET",listen:"TET",listening:"TETET",very:"FETE",five:"FAEF",special:"TMETE","for":"FO",it:"ET",to:"TO",go:"TO","do":"TO",have:"HAF",let:"TET",out:"AOT",hmm:"M",wake:"WET",woke:"WOT",up:"AM",sorry:"TATE",mouth:"MAOT",merry:"METE",happy:"HAME",beautiful:"MWOTEFE",one:"WAT",two:"TO",three:"TE",laugh:"TAF",through:"TO",little:"TET",wait:"WET",big:"MET",love:"TAF",snow:"TO",here:"HE",come:"TAM",wonderful:"WATEFOT",closer:"TO TE",was:"WET",ate:"ET",last:"TAT",how:"HAO",why:"WAE",over:"OFE",welcome:"WETAM",dear:"TE",too:"TO",back:"MAT",rudolph:"WOTOF",rusty:"WATE",elf:"ETF",elves:"ETFT",naughty:"TOTE",nice:"TAET",list:"TET",present:"MWETET",presents:"MWETET",eve:"EF",mrs:"METET"};
function cues(word){
  var key=word.toLowerCase().replace(/[^a-z]/g,"");
  var seq=LEXICON.hasOwnProperty(key)?LEXICON[key]:key.replace(/([^aeiou])e$/,"$1").replace(/ph|gh|[fv]/g,"F")
    .replace(/th|ch|sh|ck|ng|qu/g,"T").replace(/oo|ou|ow|oa|au|or|aw|[ou]/g,"O")
    .replace(/ee|ea|ie|ai|ay|ey|[eiy]/g,"E").replace(/a/g,"A").replace(/[bmp]/g,"M")
    .replace(/[wr]/g,"W").replace(/[a-z]/g,"T");
  seq=seq.replace(/L/g,"T").replace(/ /g,"").replace(/(.)\1+/g,"$1").replace(/T(?=M|F)/g,"")||"T";
  return seq.split("").map(function(k){return SHAPES[k]});
}
var WORD=/[A-Za-z0-9'’]/;

function create(src){
  if(!src||!src.tiles||!src.body)return null;
  var tiles=src.tiles,body=src.body,cookies=src.cookies||null;
  var P={anchor:[512,221],eyes:[[177,175],[273,169]],mouth:[235,288]};
  var CFG={transition:620,flex:62,breath:65,eyes:85,motion:60,beard:55};
  /* call moods (northpole.js names) on the v5 sheet: pose tile, smile, brows, head tilt, resting lids, sway */
  var MOODS={
    Listening:{pose:0},Jolly:{pose:2,smile:.62},Cheeky:{pose:2,smile:.84,brow:3,tilt:.065,wink:1},Roast:{pose:2,smile:.84,brow:3,tilt:.065},
    Shocked:{pose:6,brow:4},Crazed:{pose:6,brow:4,smile:.4},Laughing:{pose:5,brow:-2},Sad:{pose:7,smile:-.55,tilt:-.05},
    Grumpy:{pose:8,smile:-.55},Angry:{pose:8,smile:-.95,brow:-5},Furious:{pose:8,smile:-.95,brow:-5},Rude:{pose:8,smile:-.8,brow:-4},
    Tipsy:{pose:2,smile:.7,lids:.28,sway:.02},Drunk:{pose:2,smile:.8,lids:.46,sway:.042}};

  /* ---------- WebGL mesh ---------- */
  var out=canvas(900,1600),gl=null;
  try{gl=out.getContext("webgl",{alpha:true,premultipliedAlpha:true,antialias:true})}catch(e){gl=null}
  if(!gl)return null;
  var ax=P.anchor[0],ay=P.anchor[1];
  var program=gl.createProgram();
  function shader(type,code){
    var s=gl.createShader(type);gl.shaderSource(s,code);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program,s);
  }
  try{
    shader(gl.VERTEX_SHADER,[
    "attribute vec2 point;",
    "uniform vec4 neck;uniform vec4 expression;uniform vec3 secondary;uniform vec4 muscles;uniform vec3 view;",
    "varying vec2 uv;",
    "float zone(vec2 p,vec2 centre,vec2 size){vec2 d=(p-centre)/size;return exp(-dot(d,d));}",
    "void main(){",
    "  vec2 p=point;uv=p;",
    "  float head=1.-smoothstep(130.,350.,p.y);",
    "  float chest=1.-smoothstep(260.,850.,p.y);",
    "  float beard=zone(p,vec2(4.,222.),vec2(141.,94.));",
    "  float chin=zone(p,vec2(7.,142.),vec2(88.,62.));",
    "  float eyes=zone(p,vec2(-49.,2.),vec2(14.,9.))+zone(p,vec2(49.,-4.),vec2(14.,9.));",
    "  float brow=zone(p,vec2(-50.,-31.),vec2(40.,17.));",
    "  p+=expression.xy*eyes;",
    "  float rightBrow=zone(p,vec2(48.,-36.),vec2(38.,16.));",
    "  p.y-=brow*expression.z+rightBrow*muscles.x;",
    "  float cheek=zone(p,vec2(sign(p.x)*74.,53.),vec2(38.,34.));",
    "  float corners=zone(p,vec2(8.+sign(p.x-8.)*42.,106.),vec2(23.,22.));",
    "  float lowerLip=zone(p,vec2(6.,124.),vec2(34.,15.));",
    "  float upperLip=zone(p,vec2(6.,90.),vec2(36.,15.));",
    "  p.y-=muscles.y*(cheek*4.4+corners*3.7);",
    "  p.x+=sign(p.x-6.)*(muscles.y*(cheek*1.6+corners*3.1)-muscles.z*corners*2.);",
    "  p.y+=muscles.z*(lowerLip*2.5-upperLip*1.2);",
    "  p.y+=muscles.w*zone(p,vec2(0.,35.),vec2(80.,78.));",
    "  p.y+=expression.w*(chin*6.+beard*3.);",
    "  p.x+=beard*secondary.x;p.y+=beard*secondary.y;",
    "  p.x+=secondary.z*zone(p,vec2(0.,45.),vec2(118.,134.));",
    "  float a=head*neck.z;",
    "  mat2 rot=mat2(cos(a),sin(a),-sin(a),cos(a));",
    "  p=rot*(p-vec2(0.,138.))+vec2(0.,138.);",
    "  p+=neck.xy*head;",
    "  p.y+=neck.w*chest;",
    "  p.x*=1.-neck.w*.0012*chest;",
    /* the call picture is 450 by 800: view = where the anchor sits and how big the figure is */
    "  vec2 s=view.xy+p*view.z;",
    "  gl_Position=vec4(s.x/225.-1.,1.-s.y/400.,0.,1.);",
    "}"].join("\n"));
    shader(gl.FRAGMENT_SHADER,[
    "precision highp float;",
    "uniform sampler2D bodyTex;uniform sampler2D faceTex;varying vec2 uv;",
    "void main(){",
    "  vec4 base=texture2D(bodyTex,(uv+vec2("+ax+".,"+ay+".))/vec2(1024.,1536.));",
    "  vec4 overlay=texture2D(faceTex,(uv/1.018+vec2(225.,173.))/418.);",
    "  gl_FragColor=overlay+base*(1.-overlay.a);",
    "}"].join("\n"));
    gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  }catch(e){return null}
  gl.useProgram(program);
  function loc(k){return gl.getUniformLocation(program,k)}
  /* the mesh covers the whole body painting (1024 by 1536), 7 px cells */
  var grid=[],indices=[],cols=146,rows=220,x,y;
  for(y=0;y<=rows;y++)for(x=0;x<=cols;x++){
    grid.push((x-cols/2)*7,y*7-ay);
    if(x<cols&&y<rows){var i0=y*(cols+1)+x;indices.push(i0,i0+1,i0+cols+1,i0+1,i0+cols+2,i0+cols+1)}
  }
  function buffer(type,data){gl.bindBuffer(type,gl.createBuffer());gl.bufferData(type,data,gl.STATIC_DRAW)}
  buffer(gl.ARRAY_BUFFER,new Float32Array(grid));buffer(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices));
  var pa=gl.getAttribLocation(program,"point");gl.enableVertexAttribArray(pa);gl.vertexAttribPointer(pa,2,gl.FLOAT,false,0,0);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
  var face=canvas(418,418),f=face.getContext("2d"),mask=canvas(418,418),g=mask.getContext("2d");
  function upload(img){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img)}
  for(var ti=0;ti<2;ti++){
    gl.activeTexture(gl.TEXTURE0+ti);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);upload(ti?face:body);gl.uniform1i(loc(ti?"faceTex":"bodyTex"),ti);
  }
  gl.activeTexture(gl.TEXTURE1);
  var uNeck=loc("neck"),uExpr=loc("expression"),uSecondary=loc("secondary"),uMuscles=loc("muscles"),uView=loc("view");
  var lost=false;
  out.addEventListener("webglcontextlost",function(e){e.preventDefault();lost=true});

  /* ---------- the painted face ---------- */
  function tile(c,i){c.drawImage(tiles[i],0,0)}
  function oval(c,x,y,w,h,hard){
    if(hard===undefined)hard=.67;
    c.save();c.translate(x,y);c.scale(w,h);var r=c.createRadialGradient(0,0,0,0,0,1);
    r.addColorStop(0,"white");r.addColorStop(hard,"white");r.addColorStop(1,"rgba(255,255,255,0)");c.fillStyle=r;c.fillRect(-1,-1,2,2);c.restore();
  }
  oval(g,227,216,137,152);
  var layers={};
  function layer(i,region){
    var key=i+region;if(layers[key])return layers[key];
    var a=canvas(418,418),c=a.getContext("2d");
    if(region==="eyes")P.eyes.forEach(function(e){oval(c,e[0],e[1]+5,54,32)});
    else oval(c,P.mouth[0],P.mouth[1],73,50,.64);
    c.globalCompositeOperation="source-in";tile(c,i);layers[key]=a;return a;
  }
  /* the painted eyelid is sampled along the curved lash line; the open iris stays still under a moving opaque edge */
  var lids={};
  function lidPatch(side,amount,wide){
    var frame=Math.round(amount*64);if(frame===0)return;
    var id=side*1000+wide*100+frame;
    var cx=P.eyes[side][0],cy=P.eyes[side][1],X=cx-38,Y=cy-31;
    if(!lids[id]){
      var a=canvas(76,64),c=a.getContext("2d"),t=frame/64,closed=layer(1,"eyes");
      for(var x=0;x<76;x++){
        var u=(x-38)/26,mid=clamp(1-u*u);
        var lash=31+(side?10:11)*mid+(side?-2:-3)*u;
        var lift=(1-t)*(mid*(wide?26:20)+2);
        var bottom=lash-lift;
        var height=Math.min(63,bottom+3+15*smooth((t-.72)/.28));
        if(height>0)c.drawImage(closed,X+x,Y+lift,1,height,x,0,1,height);
      }
      c.globalCompositeOperation="destination-in";
      oval(c,38,32,37,29,.76);
      c.globalAlpha=smooth(t*5);
      c.fillStyle="white";c.fillRect(0,0,76,64);
      lids[id]=a;
    }
    f.drawImage(lids[id],X,Y);
  }
  function neutral(){return [1,0,0,0,0,0,0,0,0]}
  var topMix=neutral(),lowMix=neutral(),fromTop=neutral(),fromLow=neutral(),phase=1,mood="Listening",since=0;
  function beginLook(){fromTop=topMix.slice();fromLow=lowMix.slice();phase=0}
  function blendLook(from,progress,upper){
    var target=(MOODS[mood]||MOODS.Listening).pose,v=smooth(progress);
    /* strong poses relax through a resting face before the new muscles engage */
    var rest=(target!==0&&from[0]<.65&&from[target]<.3)?.86*Math.pow(Math.sin(Math.PI*v),2):0;
    var smile=(mood==="Laughing"||from[5]>.6)&&!upper?.65*Math.pow(Math.sin(Math.PI*v),2):0;
    return from.map(function(value,i){return mix(mix(mix(value,+(i===target),v),+(i===0),rest),+(i===2),smile)});
  }
  var lower=canvas(418,418),lc=lower.getContext("2d"),falloff=lc.createLinearGradient(0,191,0,241);
  falloff.addColorStop(0,"rgba(255,255,255,0)");falloff.addColorStop(1,"white");
  function composite(c,weights){
    c.clearRect(0,0,418,418);var total=0;
    weights.forEach(function(v,i){if(v<.0005)return;total+=v;c.globalAlpha=v/total;tile(c,i)});
    c.globalAlpha=1;
  }
  function paintFace(dt,jaw,blink,rounded,talking){
    phase=clamp(phase+dt*1000/CFG.transition);
    topMix=blendLook(fromTop,phase/.76,true);lowMix=blendLook(fromLow,(phase-.14)/.86,false);
    composite(f,topMix);
    if(phase<1){
      composite(lc,lowMix);lc.globalCompositeOperation="destination-in";lc.fillStyle=falloff;lc.fillRect(0,0,418,418);
      lc.globalCompositeOperation="source-over";f.drawImage(lower,0,0);
    }
    var openness=1-topMix[5];
    if(openness>.5)for(var i=0;i<2;i++)lidPatch(i,blink[i],+(topMix[6]>.45));
    if(talking){
      f.drawImage(layer(0,"mouth"),0,0);
      f.globalAlpha=clamp(jaw*2.6);f.drawImage(layer(2,"mouth"),0,0);
      f.globalAlpha=clamp((jaw-.38)*1.65);f.drawImage(layer(3,"mouth"),0,0);
      f.globalAlpha=rounded*clamp(jaw*2);f.drawImage(layer(4,"mouth"),0,0);f.globalAlpha=1;
    }
    f.globalCompositeOperation="destination-in";f.drawImage(mask,0,0);f.globalCompositeOperation="source-over";
  }

  /* ---------- speech plan: words with real start and end times from the voice ---------- */
  var plan=[];
  function addWord(word,start,end){
    if(!(end>start))return;
    var parts=cues(word),length=parts.reduce(function(a,b){return a+b[2]},0);
    plan.push({start:start,end:end,parts:parts,length:length});
  }
  /* letters with the time each one is heard (ElevenLabs alignment) */
  function speech(chars,times,end){
    if(!chars){plan=[];follow=null;return}
    follow=null;
    var word="",start=0;
    for(var i=0;i<=chars.length;i++){
      var ch=i<chars.length?String(chars[i]):" ",t=i<chars.length?+times[i]:+end;
      if(!isFinite(t))continue;
      if(WORD.test(ch)){if(!word)start=t;word+=ch}
      else if(word){addWord(word,start,Math.max(t,start+40));word=""}
    }
    plan.sort(function(a,b){return a.start-b.start});
    if(plan.length>400)plan.splice(0,plan.length-400);
  }
  /* no letter times: estimate them from the words, stretched to fill the time the voice takes */
  function speechText(text,start,end){
    var words=[],off=0,m,re=/[A-Za-z0-9'’]+[^A-Za-z0-9'’]*/g;
    while((m=re.exec(String(text||"")))){
      var w=m[0],parts=cues(w),length=parts.reduce(function(a,b){return a+b[2]},0);
      var pause=/[.!?]/.test(w)?285:/[,;:]/.test(w)?155:24;
      words.push({word:w,at:off,length:length});off+=length+pause;
    }
    if(!words.length||!(end>start))return;
    var k=(end-start)/off;
    words.forEach(function(w){addWord(w.word,start+w.at*k,start+(w.at+w.length)*k)});
    plan.sort(function(a,b){return a.start-b.start});
  }
  /* no times at all (the Android app's connection sends none): follow the script by ear. The words run at a learned
     pace while the voice is sounding, wait at a full stop or comma until the voice pauses, and close whenever it is quiet. */
  var follow=null,lastTimed=-1e9,fs={open:0,round:0};
  function script(text){
    if(!text||plan.length){if(!text)follow=null;return false}
    var phrases=[],cur=null,m,re=/[A-Za-z0-9'\u2019]+[^A-Za-z0-9'\u2019]*/g;
    while((m=re.exec(String(text)))){
      var parts=cues(m[0]),length=parts.reduce(function(a,b){return a+b[2]},0);
      if(!cur){cur={words:[],length:0};phrases.push(cur)}
      cur.words.push({parts:parts,length:length,at:cur.length});cur.length+=length+24;
      if(/[.!?,;:\u2026]/.test(m[0]))cur=null;
    }
    if(!phrases.length)return false;
    follow={phrases:phrases,i:0,off:0,voiced:0,silent:0,over:0,heard:false,rate:follow?follow.rate:1};return true;
  }
  function followNext(F,ph){
    if(F.voiced>120)F.rate=mix(F.rate,clamp(Math.min(F.off,ph.length)/F.voiced,.6,1.8),.5);
    F.i++;F.off=0;F.voiced=0;F.over=0;F.heard=false;
  }
  function followAt(ms,dtms,level){
    var F=follow;if(!F||ms-lastTimed<3000)return null;
    var ph=F.phrases[F.i];if(!ph){follow=null;return null}
    if(level>.07){
      F.silent=0;F.heard=true;F.off+=dtms*F.rate;F.voiced+=dtms;
      if(F.off>=ph.length){F.over+=dtms;if(F.over>260&&F.i+1<F.phrases.length){followNext(F,ph);ph=F.phrases[F.i]}}
    }else{
      F.silent+=dtms;
      if(F.heard&&F.silent>150&&F.off>ph.length*.45)followNext(F,ph);
      fs.open=0;fs.round=0;return fs;
    }
    if(F.off>=ph.length)return null;
    var gate=clamp(level*3.2);
    for(var n=0;n<ph.words.length;n++){
      var w=ph.words[n],d=F.off-w.at;
      if(d<0)break;
      if(d<w.length){
        for(var j=0;j<w.parts.length;j++){
          var part=w.parts[j];
          if(d<part[2]){var next=w.parts[j+1]||part,a=smooth((d/part[2]-.65)/.35);fs.open=mix(part[0],next[0],a)*gate;fs.round=mix(part[1],next[1],a);return fs}
          d-=part[2];
        }
      }
    }
    fs.open=0;fs.round=0;return fs;
  }
  var sp={open:0,round:0};
  function speechAt(ms){
    while(plan.length&&plan[0].end<ms-600)plan.shift();
    var prev=null;
    for(var n=0;n<plan.length;n++){
      var w=plan[n];
      if(w.start>ms){
        /* between words: hold the last shape over a tiny gap, otherwise close; no plan nearby means the voice level drives */
        if(prev&&ms-prev.end<110&&w.start-prev.end<110){var l=prev.parts[prev.parts.length-1];sp.open=l[0];sp.round=l[1];return sp}
        if(w.start-ms<260||(prev&&ms-prev.end<260)){sp.open=0;sp.round=0;return sp}
        return null;
      }
      if(ms<w.end){
        var d=(ms-w.start)/(w.end-w.start)*w.length;
        for(var j=0;j<w.parts.length;j++){
          var part=w.parts[j];
          if(d<part[2]){
            var next=w.parts[j+1]||part,a=smooth((d/part[2]-.65)/.35);
            sp.open=mix(part[0],next[0],a);sp.round=mix(part[1],next[1],a);return sp;
          }
          d-=part[2];
        }
        sp.open=0;sp.round=0;return sp;
      }
      prev=w;
    }
    if(prev&&ms-prev.end<260){sp.open=0;sp.round=0;return sp}
    return null;
  }

  /* ---------- treats: hand-painted cut-outs, the wrist turns independently of the forearm ---------- */
  var snack=null,residue=null;
  var grip=new Path2D("M12 188 Q20 123 55 105 Q78 87 98 81 Q130 80 168 98 C192 111 183 139 164 130 Q123 111 92 115 Q136 112 169 135 C192 150 181 179 160 170 Q105 145 70 153 Q124 150 155 176 Q164 186 144 189 Q70 199 12 188Z");
  var biscuit=new Path2D("M151 94 Q177 74 219 81 Q260 87 271 118 Q285 162 242 189 L177 189 L137 169 Z");
  var ginger=new Path2D("M65 94 Q67 74 105 79 Q84 46 109 27 Q142 1 174 30 Q191 50 178 81 Q217 81 222 106 Q226 133 189 130 L213 166 Q219 178 210 189 L167 189 L150 165 L135 189 L81 189 L104 134 Q60 129 65 94Z");
  var armTexture=canvas(200,400);
  (function(){
    var c=armTexture.getContext("2d");
    c.save();c.beginPath();c.moveTo(32,10);c.bezierCurveTo(2,92,22,192,27,243);c.bezierCurveTo(4,279,15,322,32,363);c.bezierCurveTo(69,323,134,325,182,357);c.bezierCurveTo(182,300,194,258,168,233);c.lineTo(175,0);c.closePath();c.clip();c.drawImage(body,0,850,200,400,0,0,200,400);c.restore();
  })();
  function finishTreat(ok){var s=snack;snack=null;if(s&&s.cb){try{s.cb(ok)}catch(e){}}}
  function action(ms){
    if(!snack)return null;
    var s=snack,row=s.row,drink=row%2,shot=row===3,elapsed=(ms-s.start)/1000;
    var t=(ms-s.bite)/1000;
    var end=shot?1.66:drink?2.32:1.28;
    var exit=s.release?(ms-s.release)/1000:t-end-1.35;
    if(exit>.76){finishTreat(!s.release);return null}
    var enter=ramp(elapsed,0,.72)*(1-ramp(exit,0,.74));
    var reach=pulse(t,.04,.94,end,end+.91);
    var tilt=drink?pulse(t,.85,end-.26,end,end+.5):0;
    var chew=drink?0:pulse(t,1.24,1.44,3.03,3.46)*(.5+.5*Math.cos((t-1.44)*15.6));
    var swallow=pulse(t,end-.22,end+.12,end+.23,end+.55);
    var jaw=drink?.36*pulse(t,.6,.89,end,end+.21):.92*pulse(t,.44,.88,.98,1.23)+.11*chew;
    var blink=drink?pulse(t,1.02,1.18,end-.12,end+.17):closeLid(t-.99,.1,.09,.19);
    if(!s.marked&&t>=(drink?end-.02:1.15)){s.marked=true;if(!shot)residue={row:row,start:ms}}
    return {row:row,drink:drink,shot:shot,t:t,end:end,reach:reach,enter:enter,chew:chew,tilt:tilt,swallow:swallow,jaw:jaw,blink:blink,
      nod:reach*9-tilt*(shot?34:20)+chew*3+swallow*8,roll:reach*-.044+tilt*.087+chew*.011};
  }
  function arm(c,x,y){
    var dx=x+12,dy=y-906,L=Math.hypot(dx,dy);
    c.save();c.translate(x,y);c.rotate(Math.atan2(-dx,dy));
    c.save();c.beginPath();c.ellipse(0,-5,58,61,0,0,7);c.clip();c.drawImage(body,71,1210,97,118,-60,-68,120,126);c.restore();
    c.drawImage(armTexture,-108,-L-115,216,L+130);c.restore();
  }
  function glass(c,shot,angle,amount,t){
    var w=shot?34:53,H=shot?86:138;
    var outline=new Path2D();outline.moveTo(-w,0);outline.lineTo(-w*.84,H);outline.quadraticCurveTo(0,H+14,w*.84,H);outline.lineTo(w,0);outline.quadraticCurveTo(0,-15,-w,0);outline.closePath();
    c.save();c.clip(outline);c.fillStyle="rgba(153,194,203,.21)";c.fillRect(-w,-12,w*2,H+28);
    /* the surface of the drink stays level as the glass tips */
    if(amount>.001){
      c.save();c.rotate(-angle);
      var top=Math.max(w*Math.sin(angle),H*(1-amount)*Math.cos(angle))+Math.sin(14*t)*1.4;
      if(amount<.16)top=mix(H*Math.cos(angle)+w*Math.sin(angle)+12,top,amount/.16);
      var grad=c.createLinearGradient(-w,0,w,0);
      grad.addColorStop(0,shot?"#bf6614":"#d6b48b");grad.addColorStop(.45,shot?"#ffcd54":"#fff3d5");grad.addColorStop(1,shot?"#d58b29":"#ecd3aa");
      c.fillStyle=grad;c.fillRect(-260,top,520,300);c.fillStyle=shot?"#ffe9a6":"#fff9e8";c.fillRect(-260,top,520,3);c.restore();
    }
    var light=c.createLinearGradient(-w,0,w,0);
    [[0,.07],[.09,.64],[.18,.03],[.75,0],[.85,.52],[1,.04]].forEach(function(p){light.addColorStop(p[0],"rgba(255,245,220,"+p[1]+")")});
    c.fillStyle=light;c.fillRect(-w,-10,w*2,H+24);c.restore();
    c.strokeStyle="#ffedd5bb";c.lineWidth=2;c.stroke(outline);c.beginPath();c.ellipse(0,0,w,8,0,0,7);c.stroke();
    c.beginPath();c.ellipse(0,H-2,w*.84,6,0,0,7);c.stroke();
  }
  function prop(c,a,V0,ms){
    var row=a.row,t=a.t,drink=a.drink,shot=a.shot,tilt=a.tilt,reach=a.reach,enter=a.enter,end=a.end;
    var z=shot?.76:row===2?.89:1;
    var angle=drink?-.08+.22*reach+(shot?.94:.72)*tilt:-.19+.24*reach+.05*Math.sin(4*t)*reach;
    var X=mix(244,370,reach)-30*Math.sin(Math.PI*reach)-68*(1-enter);
    var Y=mix(634+4*Math.sin(ms*.002),476,reach)+425*(1-enter);
    c.save();c.translate(X,Y);c.rotate(angle);
    if(drink)c.translate(shot?-30:-48,0);
    var wrist=drink?[-95*z,83*z]:row===0?[-145,80]:[-111,128];
    /* the forearm is drawn in the body's own space (it does not follow the head), from the shoulder to the wrist */
    var m=V0.inverse().multiply(c.getTransform());
    c.save();c.setTransform(V0);
    arm(c,m.a*wrist[0]+m.c*wrist[1]+m.e,m.b*wrist[0]+m.d*wrist[1]+m.f);c.restore();
    c.save();c.translate(wrist[0],wrist[1]);c.beginPath();c.ellipse(0,0,61*z,45*z,-.6,0,7);c.clip();c.drawImage(body,74,1220,90,94,-65,-60,130,120);c.restore();
    if(drink){
      glass(c,shot,angle,mix(.79,shot?0:.34,ramp(t,.95,end-.04)),t);
      c.scale(z,z);c.translate(-154,-57);
    }else if(cookies){
      var gingerbread=row===2;c.scale(z,z);c.translate(gingerbread?-145:-238,gingerbread?-17:-88);
      c.save();c.clip(gingerbread?ginger:biscuit);
      /* a scalloped bite is cut out at contact, and the beard shows through it */
      var depth=ramp(t,1.035,1.195);
      if(depth>0){
        var cut=new Path2D();cut.rect(-10,-10,360,240);
        var x=gingerbread?145:232,y=(gingerbread?16:81)+depth*27-32;
        cut.moveTo(x-37,y-50);cut.lineTo(x-37,y+10);
        for(var j=-3;j<=3;j++)cut.quadraticCurveTo(x+j*10,y+21-j*j*1.6,x+j*10+5,y+12-j*j*1.5);
        cut.lineTo(x+38,y-50);cut.closePath();c.clip(cut,"evenodd");
      }
      c.drawImage(cookies,0,228+row*418,320,190,0,0,320,190);c.restore();
      if(gingerbread)c.translate(-53,-3);
    }
    if(cookies){c.clip(grip);c.drawImage(cookies,0,228,320,190,0,0,320,190)}
    c.restore();
  }
  function marks(c,ms){
    if(!residue)return;
    var age=(ms-residue.start)/1000,opacity=1-ramp(residue.wipe?(ms-residue.wipe)/1000:age-10,0,.65);
    if(!opacity){residue=null;return}
    c.save();c.globalAlpha=opacity;
    var j;
    if(residue.row===1){
      c.globalAlpha*=ramp(age,0,.26)*.34;
      c.fillStyle="#fff4db";
      for(j=-40;j<=40;j+=2){
        var y=459+Math.abs(j)*.18+Math.cos(j*.24)*1.2+Math.sin(j*7)*1.6;
        c.beginPath();c.ellipse(370+j,y,1.3,3+3*Math.pow(Math.cos(j*.11),2),-Math.sign(j)*.8,0,7);c.fill();
      }
      for(j=0;j<28;j++){c.beginPath();c.arc(337+j*2.4,462+4*Math.sin(j*7),.7+j%3*.36,0,7);c.fill()}
    }else{
      for(j=0;j<39;j++){
        var dt=age-(j%8)*.058;if(dt<0)continue;
        var dx=Math.sin(j*2.39996)*(.25+(j%5)*.19)*102,dy=13+(j*67%153);
        var u=clamp(dt/(.19+dy*.0025)),r=1.5+(j*19%8)*.47;
        var x=370+dx*(1-Math.pow(1-u,2)),y2=484+dy*u*u-15*Math.sin(Math.PI*u);
        c.save();c.translate(x,y2);c.rotate(j+u*3);c.fillStyle="#59260ec9";c.fillRect(-r,-r*.44+1,r*2,r*1.5);
        c.fillStyle=j%4===0?"#733619":"#cf8437";c.fillRect(-r,-r*.7,r*1.9,r*1.25);c.fillStyle="#ffcc7c";c.fillRect(-r,-r*.7,r*.9,r*.6);c.restore();
      }
    }
    c.restore();
  }

  /* ---------- one frame ---------- */
  var prev=0,nextBlink=2,blinkAt=-1,lookAt=0,aimX=0,aimY=0,state={},musclesState={},swing=0,velocity=0;
  var last={x:0,y:0,angle:0,breath:0,act:null,vx:225,vy:300,vs:.6},frames=0;
  function ease(k,v,rate,dt){return state[k]=mix(state[k]||0,v,1-Math.exp(-rate*dt))}
  /* damped muscles keep a little momentum even when the next cue arrives early */
  function spring(k,goal,speed,dt){
    var s=musclesState[k]||(musclesState[k]={x:0,v:0});
    var count=Math.ceil(dt*180),h=dt/count;
    for(var i=0;i<count;i++){s.v+=((goal-s.x)*speed*speed-1.42*speed*s.v)*h;s.x+=s.v*h}
    return s.x;
  }
  /* o: mood, level (0..1 voice level), talking, x, y, scale (where the anchor sits in the 450 by 800 picture), ss (1 or 2) */
  function frame(ms,o){
    if(lost)return null;
    var t=ms/1000,dt=clamp(t-prev,.001,.05);prev=t;
    var want=MOODS[o.mood]?o.mood:"Listening";
    if(want!==mood){beginLook();mood=want;since=ms}
    var M=MOODS[mood],age=(ms-since)/1000,laugh=mood==="Laughing";
    /* on a call he mostly looks at the caller, with the odd glance away */
    if(t>lookAt){lookAt=t+1.2+Math.random()*2.6;if(Math.random()<.55){aimX=0;aimY=0}else{aimX=(Math.random()-.5)*.7;aimY=(Math.random()-.5)*.4}}
    var winking=M.wink&&age<.9;
    if(t>=nextBlink&&!laugh&&!winking){blinkAt=t;nextBlink=t+2.2+Math.random()*2.7+(Math.random()<.15?2:0)}
    var rest=ease("sleep",M.lids||0,6,dt);
    var blink=[0,1].map(function(i){return Math.max(rest,closeLid(t-blinkAt-i*.006),M.wink&&!i?closeLid(age-.28,.12,.24,.21):0)});
    var act=action(ms);if(act)blink=blink.map(function(v){return Math.max(v,act.blink)});
    var said=act?null:speechAt(ms);
    if(said)lastTimed=ms;else if(!act)said=followAt(ms,dt*1000,clamp(o.level||0));
    var amp=said?said.open:clamp(o.level||0)*.8;
    if(act)amp=act.jaw;
    var jaw=ease("jaw",amp,act?29:said?(amp<.04?35:21):amp>(state.jaw||0)?20:12,dt);
    var round=ease("round",said?said.round:0,21,dt);
    var bounce=ease("bounce",laugh?Math.abs(Math.sin(age*11)):0,18,dt);
    var flex=CFG.flex/62,movement=CFG.motion/60;
    var effort=clamp(age*3)*Math.sin(Math.min(age*4,Math.PI));
    var smile=spring("smile",laugh?.9+bounce*.45:M.smile!==undefined?M.smile:.08*Math.sin(t*1.9),12,dt)*flex;
    if(act)smile+=act.chew*.52;
    var raised=M.brow||0;
    var left=spring("left",raised+effort*2.1+1.1*Math.sin(t*1.9),19,dt)*flex;
    var right=spring("right",.64*raised+.64*Math.sin(t*1.9-.4)+effort*1.8,14,dt)*flex;
    var tension=spring("jaw",jaw,33,dt)*flex;
    var squash=spring("squash",bounce*2.2+effort*1.5-jaw*.7,16,dt)*flex;
    var eyesOpen=1-Math.max(blink[0],blink[1]);
    var gx=ease("gx",aimX*CFG.eyes/100,20,dt),gy=ease("gy",aimY*CFG.eyes/100,20,dt);
    var tilt=ease("tilt",(M.tilt||0)+(M.sway?M.sway*Math.sin(t*2.7):0),4,dt);
    var angle=movement*(tilt+.011*Math.sin(t*1.41)+.008*Math.sin(t*.7)+gx*.03);
    var x=movement*(gx*8+Math.sin(t*.94)*2.2),y=movement*(Math.sin(t*1.5)*1.7+gy*6+2*jaw-10*bounce+ease("nod",laugh?-8:0,5,dt));
    var breath=CFG.breath/65*(3.4*Math.sin(t*1.53+.22*Math.sin(t*.71))+.8*Math.sin(t*3));
    if(act){y+=act.nod;angle+=act.roll;gx-=.38*(1-act.reach);gy+=.48*(1-act.reach);squash+=act.chew*2.8;tension+=act.chew*.88+act.swallow*.5}
    var offset=x-angle*108;
    velocity+=((offset-swing)*83-velocity*13)*dt;swing+=velocity*dt;
    paintFace(dt,jaw,blink,act&&act.drink?1:said?round:0,!!said||!!o.talking||jaw>.015);
    /* a treat brings the picture in a little closer */
    var push=ease("push",act?act.enter:0,5,dt),vs=mix(o.scale,Math.max(o.scale*1.3,.74),push),vx=mix(o.x,225,push*.7),vy=o.y+push*18; /* close enough that his resting hands are out of the picture */
    var ss=o.ss===1?1:2,W=450*ss,H=800*ss;
    if(out.width!==W){out.width=W;out.height=H}
    gl.viewport(0,0,W,H);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);upload(face);
    gl.uniform3f(uView,vx,vy,vs);
    gl.uniform4f(uNeck,x,y,angle,breath);gl.uniform4f(uExpr,gx*3.3*eyesOpen,gy*2.6*eyesOpen,left,mix(jaw,tension,.42));
    gl.uniform4f(uMuscles,right,smile,tension,squash);
    gl.uniform3f(uSecondary,(swing-offset)*CFG.beard/60,CFG.beard/60*(bounce*4+Math.sin(t*2)*.6),gx*5*eyesOpen);
    gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
    last.x=x;last.y=y;last.angle=angle;last.breath=breath;last.act=act;last.vx=vx;last.vy=vy;last.vs=vs;last.jaw=jaw;last.round=round;frames++;
    return out;
  }
  /* crumbs, milk and the hand with the treat, drawn on the 450 by 800 picture after the figure */
  function treats(c,ms){
    if(!last.act&&!residue)return;
    c.save();c.translate(last.vx,last.vy);c.scale(last.vs,last.vs);c.translate(-360,-373);
    var V0=c.getTransform();
    c.translate(360+last.x,511+last.y+last.breath);c.rotate(last.angle);c.translate(-360,-511);
    marks(c,ms);if(last.act)prop(c,last.act,V0,ms);
    c.restore();
  }
  var ROWS={Cookie:0,Milk:1,Gingerbread:2,Tequila:3};
  return {
    frame:frame,treats:treats,speech:speech,speechText:speechText,script:script,
    treat:function(name,cb){
      if(snack||!ROWS.hasOwnProperty(name))return false;
      if(ROWS[name]%2===0&&!cookies)return false;
      var n=performance.now();residue=null;snack={row:ROWS[name],start:n,bite:n+710,release:null,cb:cb};return true;
    },
    busy:function(){return !!snack},
    cancel:function(){if(snack&&!snack.release){snack.release=performance.now();var c=snack.cb;snack.cb=null;if(c){try{c(false)}catch(e){}}}},
    wipe:function(){if(residue)residue.wipe=performance.now()},
    reset:function(){plan=[];follow=null;snack=null;residue=null},
    lost:function(){return lost},
    stats:function(){return {frames:frames,words:plan.length,follow:follow?follow.i+"/"+follow.phrases.length+"@"+follow.rate.toFixed(2):"",jaw:last.jaw||0,round:last.round||0,mood:mood,treat:snack?snack.row:-1}}
  };
}
window.NorthPoleRig={create:create,cues:cues,version:"5.0"};
})();
