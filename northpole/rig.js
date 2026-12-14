/* North Pole Studio 7.3 rig for the live call (Santa, Mrs. Claus, Rusty, Rudolph).
   Ported from santa-studio/index.html (Ryan's upload). The paintings are warped on a WebGL mesh, the eyelids slide
   over a still iris, and the mouth makes speech shapes planned word by word. No studio controls, no browser voice,
   no second animation loop: northpole.js calls render() once a frame and owns the room, lighting, nose show and API.
   Public: window.NorthPoleRig.create({tiles,body,cookies,mrs,rusty,cast,rudolph}) -> rig, or null without WebGL. */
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
function oval(c,x,y,w,h,hard){
  if(hard===undefined)hard=.67;
  c.save();c.translate(x,y);c.scale(w,h);var r=c.createRadialGradient(0,0,0,0,0,1);
  r.addColorStop(0,"white");r.addColorStop(hard,"white");r.addColorStop(1,"rgba(255,255,255,0)");c.fillStyle=r;c.fillRect(-1,-1,2,2);c.restore();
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


var CAST=["santa","mrs","rusty","rudolph"];

function create(src){
  if(!src||!src.tiles||!src.body)return null;
  var tiles=src.tiles,body=src.body,cookies=src.cookies||null;
  var P={anchor:[512,221],eyes:[[177,175],[273,169]],mouth:[235,288]};
  var cfg={transition:620,flex:62,breath:65,eyes:85,motion:60,beard:55};
  /* the speech engine plans the mouth; the call renderer hands in its own, the studio makes one */
  var ENG=src.speech||(window.NorthPoleSpeech?window.NorthPoleSpeech.create():null),livePose=null;
  var customizing=false,customImage=null;
  /* Santa: call moods (northpole.js names) on his sheet: pose tile, smile, brows, head tilt, resting lids, sway */
  var MOODS={
    Listening:{pose:0},Jolly:{pose:2,smile:.62},Cheeky:{pose:2,smile:.84,brow:3,tilt:.065,wink:1},Roast:{pose:2,smile:.84,brow:3,tilt:.065},
    Shocked:{pose:6,brow:4},Crazed:{pose:6,brow:4,smile:.4},Laughing:{pose:5,brow:-2},Sad:{pose:7,smile:-.55,tilt:-.05},
    Grumpy:{pose:8,smile:-.55},Angry:{pose:8,smile:-.95,brow:-5},Furious:{pose:8,smile:-.95,brow:-5},Rude:{pose:8,smile:-.8,brow:-4},
    Tipsy:{pose:2,smile:.7,lids:.28,sway:.02},Drunk:{pose:2,smile:.8,lids:.46,sway:.042}};
  /* the others: call mood -> studio mood, and a gesture that starts with it */
  var GUEST=[null,
    {Listening:"Listening",Jolly:"Delighted",Knowing:"Cheeky",Wink:"Wink",Shocked:"Surprised",Laughing:"Laughing"},
    {Listening:"Listening",Jolly:"Delighted",Cheeky:"Cheeky",Roast:"Cheeky",Shocked:"Surprised",Crazed:"Surprised",Laughing:"Laughing",Sad:"Concerned",
     Grumpy:"Grumpy",Angry:"Angry",Furious:"Angry",Rude:"Angry",Tipsy:"Stoned",Drunk:"Wasted"},
    {Listening:"Listening",Smile:"Delighted",Yes:"Listening",No:"Listening",Shocked:"Super nervous",Shy:"Embarrassed"}];
  var GESTURE=[null,{Knowing:"Peek over glasses",Laughing:"Giggle"},{Laughing:"Chuckles",Shocked:"Double take"},{Yes:"Nod yes",No:"Shake no"}];
  var STUDIO={Laughing:{brow:-2},Delighted:{smile:1.25},Wink:{smile:.84},Cheeky:{smile:.84,brow:3,tilt:.065},Angry:{smile:-.95,brow:-5},
    Grumpy:{smile:-.55},Concerned:{smile:-.55,tilt:-.05},Surprised:{brow:4}};
  var mishaps=["Super nervous","Embarrassed"];
  // Coordinates in source portrait pixels. Every human uses the same named controls.
  const templates=[
[[177,175],[273,169],[177,165],[273,159],[177,143],[273,137],[233,218],[189,273],[264,271],[233,267],[233,285],[230,328],[154,225],[299,221],[95,190],[352,183],[222,92],[147,279],[310,275],[232,374],[146,175],[303,169],[225,116],[230,350]],
[[201,184],[266,180],[201,176],[266,172],[199,158],[266,154],[240,215],[206,239],[270,233],[239,241],[239,252],[237,278],[179,223],[288,217],[141,203],[316,194],[230,123],[174,251],[287,248],[233,312],[175,184],[290,177],[233,143],[233,290]],
[[187,151],[277,176],[187,141],[277,166],[188,121],[278,149],[222,217],[174,243],[265,257],[219,243],[219,260],[214,315],[159,202],[293,224],[86,149],[352,192],[237,78],[138,250],[289,272],[210,372],[154,145],[309,183],[235,99],[210,339]]];

  var fitFlat=templates.map(function(t){return new Float32Array([].concat.apply([],t))});

  /* ---------- portraits of the guests, cut from the live sheets ---------- */
  var portraits=[],pieces=new Map();
  var anchors=[null,[[197,181],[261,176],[234,240]],[[187,151],[277,176],[219,252]],[[160,194],[278,194],[218,277]]];
  function makePortraits(id,img){
    portraits[id]=Array.from({length:id===3?6:9},function(_,n){
      var q=canvas(418,418),c=q.getContext("2d"),x=n%3,y=Math.floor(n/3);
      if(id===1)c.drawImage(img,416*x+3,[0,419,835][y],409,[411,407,409][y],[0,5,11,0,4,10,-1,4,8][n],0,418,418);
      else{var d=id===2?418:512;c.drawImage(img,x*d+2,y*d+2,d-4,d-4,0,0,418,418)}
      return q;
    });
  }
  if(src.mrs)makePortraits(1,src.mrs);
  if(src.rusty&&src.cast)makePortraits(2,src.rusty);
  if(src.rudolph)makePortraits(3,src.rudolph);
  var cast=src.cast||null;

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
    shader(gl.VERTEX_SHADER,`
 uniform float role;
 attribute vec2 point;
 uniform vec4 neck;
 uniform vec4 expression;
 uniform vec3 secondary;
 uniform vec4 muscles;
 uniform vec3 view;
 varying vec2 uv;
 float zone(vec2 p,vec2 centre,vec2 size){vec2 d=(p-centre)/size;return exp(-dot(d,d));}
 uniform vec2 anchor[24];
 uniform vec4 feeling;
 uniform vec4 tissue;
 uniform vec2 lids;
 uniform float custom;
 uniform vec4 lip;
 vec2 warp(vec2 p){
   float size=clamp(length(anchor[1]-anchor[0])/66.,.56,1.9);
   vec2 r=vec2(0.);
   float soft=tissue.z;
   for(int i=0;i<2;i++){
     float signX=i==0?-1.:1.;
     float lift=i==0?expression.z:muscles.x;
     float close=i==0?lids.x:lids.y;
     float eye=zone(p,anchor[i],vec2(11.,7.)*size);
     vec2 brow=anchor[i+4];
     float browWeight=zone(p,brow,vec2(24.,13.)*size);
     float inner=zone(p,brow-vec2(signX*13.*size,0.),vec2(13.,14.)*size);
     float lid=zone(p,anchor[i+2],vec2(17.,7.)*size);
     r+=expression.xy*eye*(1.-close)*.84;
     r.y+=lid*(close*(custom>.5?7.:1.6)-feeling.x*2.3);
     r.y-=lift*browWeight+inner*(feeling.y*6.-feeling.z*4.);
     r.x-=signX*feeling.z*browWeight*2.2;
     float crease=zone(p,anchor[i+20],vec2(11.,10.)*size);
     r+=crease*vec2(signX*1.6,-2.6)*muscles.y;
     float cheek=zone(p,anchor[i+12],vec2(25.,21.)*size);
     r+=cheek*vec2(signX*(muscles.y*2.+soft),-muscles.y*5.+tissue.x*.75+soft*.4);
     float corner=zone(p,anchor[i+7],vec2(19.,13.)*size);
     r+=corner*vec2(signX*(muscles.y*3.-feeling.w*4.),-muscles.y*5.5+feeling.y*2.+feeling.z*3.);
     r+=zone(p,anchor[i+17],vec2(24.,25.)*size)*vec2(signX*expression.w*1.8,tissue.x+expression.w*4.);
     r+=zone(p,anchor[i+14],vec2(20.,24.)*size)*vec2(signX*soft,tissue.x-1.6*muscles.y);
   }
   r.y-=zone(p,anchor[16],vec2(46.,32.)*size)*(expression.z+muscles.x)*.14;
   r.y-=zone(p,anchor[22],vec2(52.,11.)*size)*(expression.z+muscles.x)*.23;
   r.y+=zone(p,anchor[6],vec2(14.,13.)*size)*(muscles.w-muscles.y*1.5+expression.w*.55);
   r.y-=zone(p,anchor[9],vec2(23.,7.)*size)*expression.w*(custom>.5?2.2:.6);
   r.y+=zone(p,anchor[10],vec2(25.,8.)*size)*expression.w*(custom>.5?4.:1.);
   r.y+=zone(p,anchor[11],vec2(38.,24.)*size)*(expression.w*5.4+tissue.x);
   r.y+=zone(p,anchor[23],vec2(39.,16.)*size)*(tissue.y+expression.w*1.8);
   r+=zone(p,anchor[19],vec2(44.,22.)*size)*vec2(tissue.x*.5,tissue.y*.75);
   return r*size;
 }


 void main(){
   if(role>.5){
     vec2 q=vec2((point.x+448.)/896.,(point.y+221.)/864.)*418.;
     uv=q/418.;
     bool deer=role>2.5;
     bool mrs=role<1.5;
     vec2 l=mrs?vec2(197.,181.):(deer?vec2(160.,194.):vec2(187.,151.));
     vec2 r=mrs?vec2(261.,176.):(deer?vec2(278.,194.):vec2(277.,176.));
     vec2 m=mrs?vec2(234.,240.):(deer?vec2(218.,277.):vec2(219.,252.));
     vec2 eyeSize=deer?vec2(25.,32.):(mrs?vec2(10.,6.):vec2(14.,9.));
     vec2 shift=expression.xy*(zone(q,l,eyeSize)+zone(q,r,eyeSize))*(deer?2.2:.75);
     vec2 brow=vec2(0.,mrs?21.:30.);
     shift.y-=.65*(expression.z*zone(q,l-brow,vec2(25.,12.))+muscles.x*zone(q,r-brow,vec2(25.,12.)));
     float side=sign(q.x-m.x);
     float corners=zone(q,m+vec2(side*(mrs?29.:44.),0.),vec2(18.,14.));
     shift.y-=corners*muscles.y*3.;
     shift.x+=side*corners*muscles.y*2.;
     shift.y+=expression.w*zone(q,m+vec2(0.,18.),vec2(47.,21.))*(mrs?2.7:6.);
     shift.y+=muscles.w*zone(q,m,vec2(88.,75.));
     /* speech: corners spread for EE, lips sealed for M B P, lower lip tucked up for F V */
     float lipScale=mrs?.7:1.;
     shift.x+=side*corners*lip.x*2.4*lipScale;
     shift.y+=lipScale*(lip.y*(zone(q,m-vec2(0.,7.),vec2(30.,8.))*1.3-zone(q,m+vec2(0.,9.),vec2(30.,9.))*1.7)-lip.z*zone(q,m+vec2(0.,10.),vec2(26.,9.))*2.4);
     if(deer)shift.y+=secondary.x*zone(q,vec2(q.x<209.?79.:340.,80.),vec2(58.,52.));
     if(!deer){shift=warp(q);if(!mrs)shift.x+=secondary.x*zone(q,anchor[14],vec2(38.,40.));if(mrs)shift.y+=secondary.y*zone(q,vec2(232.,207.),vec2(85.,13.));}
     q+=shift;
     if(mrs){
       float w=1.-smoothstep(236.,328.,q.y);
       float tilt=neck.z*w;
       q=mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt))*(q-vec2(228.,266.))+vec2(228.,266.);
       q+=neck.xy*w;
     }
     gl_Position=vec4(q.x/209.-1.,1.-q.y/209.,0.,1.);return;
   }
   vec2 p=point;
   uv=p;
   float head=1.-smoothstep(130.,350.,p.y);
   float chest=1.-smoothstep(260.,850.,p.y);
   float beard=zone(p,vec2(4.,222.),vec2(141.,94.));
   float chin=zone(p,vec2(7.,142.),vec2(88.,62.));
   p+=warp(p/1.018+vec2(225.,173.));
   float cheek=zone(p,vec2(sign(p.x)*74.,53.),vec2(38.,34.));
   float corners=zone(p,vec2(8.+sign(p.x-8.)*42.,106.),vec2(23.,22.));
   float lowerLip=zone(p,vec2(6.,124.),vec2(34.,15.));
   float upperLip=zone(p,vec2(6.,90.),vec2(36.,15.));
   p.y-=muscles.y*(cheek*4.4+corners*3.7);
   p.x+=sign(p.x-6.)*(muscles.y*(cheek*1.6+corners*3.1)-muscles.z*corners*2.);
   p.y+=muscles.z*(lowerLip*2.5-upperLip*1.2);
   p.x+=sign(p.x-6.)*corners*lip.x*2.8;
   p.y+=lip.y*(upperLip*1.5-lowerLip*2.2)-lip.z*lowerLip*3.;
   p.y+=muscles.w*zone(p,vec2(0.,35.),vec2(80.,78.));
   p.y+=expression.w*(chin*6.+beard*3.);
   p.x+=beard*secondary.x;
   p.y+=beard*secondary.y;
   p.x+=secondary.z*zone(p,vec2(0.,45.),vec2(118.,134.));
   float a=head*neck.z;
   mat2 rot=mat2(cos(a),sin(a),-sin(a),cos(a));
   p=rot*(p-vec2(0.,138.))+vec2(0.,138.);
   p+=neck.xy*head;
   p.y+=neck.w*chest;
   p.x*=1.-neck.w*.0012*chest;
   vec2 s=view.xy+p*view.z;
   gl_Position=vec4(s.x/225.-1.,1.-s.y/400.,0.,1.);
 }`);
    shader(gl.FRAGMENT_SHADER,`
 precision highp float;
 uniform float role;
 uniform sampler2D bodyTex;
 uniform sampler2D faceTex;
 varying vec2 uv;
 void main(){
 if(role>.5){gl_FragColor=texture2D(faceTex,uv);return;}
 vec4 base=texture2D(bodyTex,(uv+vec2(${ax}.,${ay}.))/vec2(1024.,1536.));
 vec4 overlay=texture2D(faceTex,(uv/1.018+vec2(225.,173.))/418.);
 gl_FragColor=overlay+base*(1.-overlay.a);
 }`);
    gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  }catch(e){try{console.warn("North Pole rig: "+e.message)}catch(_){}return null}
  gl.useProgram(program);
  function loc(k){return gl.getUniformLocation(program,k)}
  /* the mesh covers the whole body painting (1024 by 1536), 7 px cells */
  var grid=[],indices=[],cols=146,rows=220,gx0,gy0;
  for(gy0=0;gy0<=rows;gy0++)for(gx0=0;gx0<=cols;gx0++){
    grid.push((gx0-cols/2)*7,gy0*7-ay);
    if(gx0<cols&&gy0<rows){var i0=gy0*(cols+1)+gx0;indices.push(i0,i0+1,i0+cols+1,i0+1,i0+cols+2,i0+cols+1)}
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
  var uNeck=loc("neck"),uExpr=loc("expression"),uSecondary=loc("secondary"),uMuscles=loc("muscles"),uView=loc("view"),uRole=loc("role");
  var uAnchor=loc("anchor[0]"),uFeel=loc("feeling"),uTissue=loc("tissue"),uLids=loc("lids"),uCustom=loc("custom"),uLip=loc("lip");
  gl.uniform1f(uCustom,0);
  var lost=false;
  out.addEventListener("webglcontextlost",function(e){e.preventDefault();lost=true});
  /* p: the frame's pose. Santa is drawn straight into the 450 by 800 call picture; a guest's face tile is warped into a square */
  function drawActor(p,ss){
    var W=who?836:450*ss,H=who?836:800*ss;
    if(out.width!==W||out.height!==H){out.width=W;out.height=H}
    gl.viewport(0,0,W,H);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2fv(uAnchor,fitFlat[who<3?who:1]);
    gl.uniform4fv(uFeel,p.feel);gl.uniform4fv(uTissue,p.soft);gl.uniform2fv(uLids,p.close);
    gl.uniform1f(uRole,who);upload(face);
    gl.uniform3f(uView,p.vx||0,p.vy||0,p.vs||1);
    gl.uniform4f(uNeck,p.x,p.y,p.angle,p.breath);gl.uniform4f(uExpr,p.gx,p.gy,p.brow,p.jaw);
    gl.uniform4f(uLip,p.wide||0,p.press||0,p.teeth||0,p.tongue||0);
    gl.uniform4f(uMuscles,p.right,p.smile,p.tension,p.squash);gl.uniform3f(uSecondary,p.swing,p.lift,p.turn);
    gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
  }

  /* ---------- Santa's painted face ---------- */
  function tile(c,i){c.drawImage(tiles[i],0,0)}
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
  var topMix=neutral(),lowMix=neutral(),fromTop=neutral(),fromLow=neutral(),phase=1;
  var who=0,mood="Listening",callMood="Listening",since=0,gesture="",gestureStart=-9000;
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
    phase=clamp(phase+dt*1000/cfg.transition);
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

  /* ---------- the guests' painted faces (studio 7.3 code) ---------- */
  var state={},musclesState={};
  function ease(k,v,rate,dt){return state[k]=mix(state[k]||0,v,1-Math.exp(-rate*dt))}
  /* damped muscles keep a little momentum even when the next cue arrives early */
  function spring(k,goal,speed,dt){
    var s=musclesState[k]||(musclesState[k]={x:0,v:0});
    var count=Math.ceil(dt*180),h=dt/count;
    for(var i=0;i<count;i++){s.v+=((goal-s.x)*speed*speed-1.42*speed*s.v)*h;s.x+=s.v*h}
    return s.x;
  }
  function patch6(n,region,opacity,dx=0,dy=0){
 if(opacity<.002)return;
 const key=[who,n,region,dx,dy].join('/');
 if(!pieces.has(key)){
  let q=canvas(418,418),c=q.getContext('2d');
  let [l,r,m]=anchors[who];
  if(region==='mouth')oval(c,...m,...(who===1?[47,31,.63]:who===2?[79,54,.58]:[55,42,.6]));
  else if(region==='brows'){for(let [x,y] of [l,r])oval(c,x,y-24,36,20,.42)}
  else oval(c,...(region==='left'?l:r),...(who===1?[30,16,.77]:who===2?[42,29,.76]:[57,59,.82]));
  c.globalCompositeOperation='source-in';c.drawImage(portraits[who][n],dx,dy);pieces.set(key,q)
 }
 f.globalAlpha=clamp(opacity);f.drawImage(pieces.get(key),0,0);f.globalAlpha=1
}

  // Painted details registered to a shared eye line. Only soft skin at
  // the edges of each patch blends with the underlying portrait.
  const mrsParts=new Map();
function detail(n,kind,x,y,rx,ry,dx,dy,opacity,hard=.7){
 if(opacity<.003)return;
 const k=n+':'+kind;
 if(!mrsParts.has(k)){
   let q=canvas(418,418),c=q.getContext('2d');
   oval(c,x,y,rx,ry,hard);c.globalCompositeOperation='source-in';
   c.drawImage(portraits[1][n],dx,dy);
   // The narrow space between the lower lash and rim slopes toward her right.
   c.globalCompositeOperation='destination-in';
   c.save();c.translate(230,0);c.rotate(-.065);
   let edge=c.createLinearGradient(0,kind==='lips'?224:kind==='laugh'?178:187,0,kind==='lips'?234:kind==='laugh'?186:194);
   edge.addColorStop(0,kind==='lips'?'#fff0':'white');
   edge.addColorStop(1,kind==='lips'?'white':'#fff0');
   c.fillStyle=edge;c.fillRect(-300,-50,600,530);c.restore();
   mrsParts.set(k,q)
 }
 f.globalAlpha=clamp(opacity);f.drawImage(mrsParts.get(k),0,0);f.globalAlpha=1
}
function mrsLid(i,v){
 if(v<.008)return;
 const n=Math.round(v*80),key='lid'+i+'-'+n;
 const cx=i?266:201,cy=i?180:184;
 if(!mrsParts.has(key)){
   const q=canvas(58,36),c=q.getContext('2d'),u=n/80;
   // Travel along the curve of the lash. The pupil stays underneath.
   for(let j=0;j<58;j++){
     const z=(j-29)/19,k=clamp(1-z*z);
     const lift=(1-u)*(k*14+1);
     const edge=18+5*k-2*z-lift;
     const height=Math.min(36,edge+2+12*smooth((u-.67)/.33));
     c.drawImage(portraits[1][1],cx-29+j,cy-18+lift,1,height,j,0,1,height)
   }
   c.globalCompositeOperation='destination-in';oval(c,29,18,27,16,.74);
   mrsParts.set(key,q)
 }
 f.globalAlpha=smooth(v*5);f.drawImage(mrsParts.get(key),cx-29,cy-18);f.globalAlpha=1
}
// Whole mouth landmarks: upper centre, lower lip and corners, all in tile space.
// Preserve painted enamel at its natural height. Never draw a second lip outline.
const lipArt=[[237,244,254],[237,244,254],[238,243,261],[241,240,268],[246,240,266],[247,220,247],[245,241,271],[244,248,260],[247,245,265]];
function lips7(n,a){
 let [x,y,bottom]=lipArt[n];
 let dx=237-x,dy=243-y;
 detail(n,'lips',237,248,51,Math.max(25,bottom-y+10),dx,dy,a,.76)
}
function paintMrs(dt,p,blink,round,talk,ms,joy,surprise,scowl){
 if(customizing){f.clearRect(0,0,418,418);f.drawImage(customImage,0,0);return}
 let speed=clamp(5800/cfg.transition,5,20);
 let value=(name,goal)=>ease('mrs'+name,+goal,speed,dt);
 let arch=value('arch',mood==='Cheeky'||mood==='Thinking'||mood==='Curious');
 let worry=value('worry',mood==='Concerned');
 let grin=value('grin',mood==='Delighted'||mood==='Wink');
 let awake=value('awake',mood==='Talking');
 const lift=Math.max(surprise,worry*.45);
 // Upper-face regions stop before the glasses.
 detail(6,'eyes',233,164,82,37,-3,9,lift,.77);
 detail(7,'eyes',233,163,82,38,-6,-2,arch,.72);
 detail(2,'eyes',233,165,82,35,1,2,Math.max(grin,awake*.45),.73);
 detail(5,'laugh',232,149,83,20,-5,12,joy*.74,.56);
 for(let i=0;i<2;i++)mrsLid(i,Math.max(blink[i],joy));
 const mouth=ease('mrsJaw',talk?p.jaw:0,29,dt);
 const speech=ease('mrsTalk',talk?1:0,27,dt);
 const o=ease('mrsRound',round,21,dt);
 const unspoken=1-speech;
 lips7(7,arch*.85*unspoken);
 lips7(8,grin*unspoken);
 lips7(6,surprise*unspoken);
 lips7(5,joy*unspoken);
 if(mouth>.028){
   lips7(2,smooth((mouth-.03)/.28));
   lips7(3,smooth((mouth-.4)/.41));
   lips7(4,o*smooth((mouth-.06)/.26))
 }
}

  const lidBlend=canvas(176,116);
function rustyLid(side,v){
 if(v<.002)return;
 const cx=side?278:188,cy=side?175:151;
 function frame(n){
   const key='rustySmooth'+side+'-'+n;
   if(pieces.has(key))return pieces.get(key);
   const q=canvas(176,116),c=q.getContext('2d'),u=n/64;
   c.scale(2,2);
   const shift=(1-u)*23;
   c.drawImage(portraits[2][1],cx-44,cy-29+shift,88,58,0,0,88,58);
   const mask=canvas(176,116),g=mask.getContext('2d');g.scale(2,2);
   const slope=side?6:-3,mid=43-shift+13*smooth((u-.68)/.32);
   g.beginPath();g.moveTo(0,0);g.lineTo(88,0);g.lineTo(82,31+slope);
   g.quadraticCurveTo(44,2*mid-31,6,31-slope);g.closePath();g.fill();
   c.globalCompositeOperation='destination-in';c.filter='blur(2px)';c.drawImage(mask,0,0,88,58);c.filter='none';
   oval(c,44,32,42,26,.62);pieces.set(key,q);return q
 }
 const a=64*clamp(v),n=Math.floor(a),part=a-n;
 const blend=lidBlend.getContext('2d');blend.clearRect(0,0,176,116);
 blend.globalCompositeOperation='lighter';blend.globalAlpha=1-part;blend.drawImage(frame(n),0,0);
 if(part){blend.globalAlpha=part;blend.drawImage(frame(n+1),0,0)}
 f.save();f.globalAlpha=smooth(v*5);f.drawImage(lidBlend,cx-44,cy-29,88,58);
 f.restore()
}

  function rustyFace(dt,p,blink,round,talk,open,joy,surprise,scowl){
 let arch=ease('rArch',+(mood==='Curious'||mood==='Thinking'||mood==='Cheeky'),11,dt);
 let trouble=ease('rTrouble',+(mood==='Concerned'),9,dt);
 let happy=ease('rHappy',+(mood==='Delighted'||mood==='Wink'),11,dt);
 for(let side of ['left','right']){
   patch6(2,side,Math.max(happy,arch*(side==='right'?1:.25)));
   patch6(6,side,Math.max(surprise,trouble*.66));
   patch6(8,side,scowl*.95);
   patch6(5,side,joy)
 }
 patch6(6,'brows',Math.max(arch*.64,surprise));patch6(8,'brows',scowl);
 for(let i=0;i<2;i++)rustyLid(i,blink[i]*(1-joy));
 let chat=ease('rSpeaking',+talk,22,dt);
 patch6(7,'mouth',(1-chat)*Math.max(arch,happy,(state.haze||0)*.85,(state.sway||0)*.55),-1,-10);
 patch6(8,'mouth',(1-chat)*scowl,0,-4);
 patch6(5,'mouth',(1-chat)*joy,0,2);
 let v=ease('rLips',Math.max(talk?p.jaw:0,surprise*.83*(1-chat)),23,dt);
 patch6(2,'mouth',smooth((v-.025)/.33));
 patch6(3,'mouth',smooth((v-.42)/.43),0,-3);
 patch6(4,'mouth',round*smooth((v-.035)/.24),0,-4)
}

  const deerEye=canvas(228,244);
function eyelid(side,v){
 if(v<.002)return;
 const cx=side?276:150,cy=182,ctx=deerEye.getContext('2d');
 ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,114,122);
 ctx.save();ctx.translate(57,61);
 const gap=1-v,dy=gap*58,low=gap*44;
 // Upper and lower lids close over the iris from opposite directions.
 ctx.save();ctx.beginPath();ctx.moveTo(-56,-62);ctx.lineTo(56,-62);ctx.lineTo(56,36-dy);
 ctx.quadraticCurveTo(0,-7-dy,-56,36-dy);ctx.closePath();ctx.clip();
 ctx.drawImage(portraits[3][5],-cx,-cy-dy);ctx.restore();
 ctx.beginPath();ctx.moveTo(-56,62);ctx.lineTo(56,62);ctx.lineTo(56,28+low);
 ctx.quadraticCurveTo(0,-4+low,-56,28+low);ctx.closePath();ctx.clip();
 ctx.drawImage(portraits[3][5],-cx,-cy+low-12*gap);ctx.restore();
 ctx.globalCompositeOperation='destination-in';oval(ctx,57,61,57,61,.84);ctx.globalCompositeOperation='source-over';
 f.globalAlpha=smooth(v*4);f.drawImage(deerEye,cx-57,cy-61,114,122);f.globalAlpha=1
}

  var sip=null,hand=canvas(204,242);
  var elfMask=canvas(418,418);oval(elfMask.getContext("2d"),224,197,128,148,.72);
  function paintGuest(dt,p,blink,round,talk,ms){
    var id=who,life=(ms-gestureStart)/1000;
    var blinkForce=gesture==="Giggle"||gesture==="Chuckles"?pulse(life,.08,.24,.78,1.13):0;
    var joy=ease("joy",mood==="Laughing"||blinkForce>.1?1:0,10,dt);
    var surprise=ease("surprise",mood==="Surprised"?1:0,9,dt);
    var scowl=ease("scowl",mood==="Grumpy"||mood==="Angry"?1:0,8,dt);
    var i;
    if(id===3){
      var n=ease("panic",+(mood===mishaps[0]),7,dt),b=ease("bashful",+(mood==="Embarrassed"),6,dt),t=ms*.001;
      p.panic=n;p.shy=b;
      p.angle+=cfg.motion/60*(b*.076+n*.014*Math.sin(29*t));p.y+=b*21+n*4*Math.sin(22*t);
      p.swing+=n*6*Math.sin(28*t)+b*6;
      for(i=0;i<2;i++)blink[i]=Math.max(blink[i],b*.16,n*closeLid(t%2.7-.36,.1,.02,.15),n*closeLid(t%2.7-.69,.1,.02,.16));
    }
    var open=clamp(Math.max(p.jaw,talk?0:Math.max(joy*(.68+.18*Math.sin(ms*.016)),surprise*.69)));
    f.clearRect(0,0,418,418);f.drawImage(portraits[id][0],0,0);
    if(id===1){paintMrs(dt,p,blink,round,talk,ms,joy,surprise,scowl);return}
    else if(id===2){
      rustyFace(dt,p,blink,sip?1:round,talk||!!sip,open,joy,surprise,scowl);
    }else{
      if(p.panic>.001){f.globalAlpha=p.panic;f.drawImage(portraits[3][2],0,0);f.globalAlpha=1}
      if(p.shy>.001){f.globalAlpha=p.shy;f.drawImage(portraits[3][3],0,0);f.globalAlpha=1}
      if(talk&&(p.panic||p.shy))patch6(0,"mouth",Math.max(p.panic,p.shy));
      patch6(1,"mouth",smooth(open*1.65),0,1);
      patch6(2,"mouth",Math.max(round*clamp(open*3),surprise));
      ["left","right"].forEach(function(side){patch6(4,side,scowl)});
    }
    if(id===3)for(i=0;i<2;i++)eyelid(i,Math.max(blink[i],joy*.98));
    if(id===2){
      f.globalCompositeOperation="destination-in";f.drawImage(elfMask,0,0);f.globalCompositeOperation="source-over";
    }
  }

  /* ---------- speech plan: words with real start and end times from the voice ---------- */
  var plan=[],planWho="";
  function addWord(word,start,end){
    if(!(end>start))return;
    var parts=cues(word),length=parts.reduce(function(a,b){return a+b[2]},0);
    plan.push({start:start,end:end,parts:parts,length:length});
  }
  /* letters with the time each one is heard (ElevenLabs alignment, or the app's estimate) */
  function speech(w,chars,times,end,est){
    if(ENG){if(!chars||CAST.indexOf(w)<0)ENG.words("");else ENG.words(w,chars,times,end,est);return}
    if(!chars||CAST.indexOf(w)<0){plan=[];follow=null;planWho="";return}
    if(w!==planWho){plan=[];planWho=w}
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
  function speechText(w,text,start,end){
    if(ENG){if(CAST.indexOf(w)>=0)ENG.words(w,String(text||""),start,end);return}
    if(CAST.indexOf(w)<0)return;
    if(w!==planWho){plan=[];planWho=w}
    var words=[],off=0,m,re=/[A-Za-z0-9'’]+[^A-Za-z0-9'’]*/g;
    while((m=re.exec(String(text||"")))){
      var wd=m[0],parts=cues(wd),length=parts.reduce(function(a,b){return a+b[2]},0);
      var pause=/[.!?]/.test(wd)?285:/[,;:]/.test(wd)?155:24;
      words.push({word:wd,at:off,length:length});off+=length+pause;
    }
    if(!words.length||!(end>start))return;
    var k=(end-start)/off;
    words.forEach(function(x){addWord(x.word,start+x.at*k,start+(x.at+x.length)*k)});
    plan.sort(function(a,b){return a.start-b.start});
  }
  /* no times at all: follow the script by ear. The words run at a learned pace while the voice is sounding,
     wait at a full stop or comma until the voice pauses, and close whenever it is quiet. */
  var follow=null,lastTimed=-1e9,fs={open:0,round:0};
  function script(w,text){
    if(ENG){if(!text||CAST.indexOf(w)<0){ENG.script(w,"");return false}return ENG.script(w,text)}
    if(!text||CAST.indexOf(w)<0||plan.length){if(!text||CAST.indexOf(w)<0)follow=null;return false}
    var phrases=[],cur=null,m,re=/[A-Za-z0-9'’]+[^A-Za-z0-9'’]*/g;
    while((m=re.exec(String(text)))){
      var parts=cues(m[0]),length=parts.reduce(function(a,b){return a+b[2]},0);
      if(!cur){cur={words:[],length:0};phrases.push(cur)}
      cur.words.push({parts:parts,length:length,at:cur.length});cur.length+=length+24;
      if(/[.!?,;:…]/.test(m[0]))cur=null;
    }
    if(!phrases.length)return false;
    follow={who:w,phrases:phrases,i:0,off:0,voiced:0,silent:0,over:0,heard:false,rate:follow?follow.rate:1};return true;
  }
  function followNext(F,ph){
    if(F.voiced>120)F.rate=mix(F.rate,clamp(Math.min(F.off,ph.length)/F.voiced,.6,1.8),.5);
    F.i++;F.off=0;F.voiced=0;F.over=0;F.heard=false;
  }
  function followAt(ms,dtms,level){
    var F=follow;if(!F||F.who!==CAST[who]||ms-lastTimed<3000)return null;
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
    if(planWho!==CAST[who])return null;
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
  var biscuit=new Path2D("M151 94 Q177 74 219 81 Q260 87 271 118 Q281 157 247 180 Q217 197 177 181 L137 169 Z");
  var ginger=new Path2D("M65 94 Q67 74 105 79 Q84 46 109 27 Q142 1 174 30 Q191 50 178 81 Q217 81 222 106 Q226 133 189 130 L213 166 Q219 186 207 188 Q186 191 167 185 L150 165 L135 189 L81 189 L104 134 Q60 129 65 94Z");
  var armTexture=canvas(202,453);
  (function(){
    var c=armTexture.getContext("2d");
    // Keep the velvet, cuff and leather as one continuous painted piece.
    c.save();c.beginPath();
    c.moveTo(32,0);c.lineTo(170,0);c.quadraticCurveTo(192,56,173,100);
    c.lineTo(163,203);c.quadraticCurveTo(180,216,183,250);
    c.bezierCurveTo(198,303,190,327,171,337);
    c.lineTo(176,396);c.bezierCurveTo(163,451,89,452,71,415);
    c.lineTo(61,365);c.quadraticCurveTo(24,357,23,322);c.lineTo(16,258);
    c.lineTo(27,219);c.quadraticCurveTo(7,142,24,101);c.closePath();
    c.clip();c.drawImage(body,0,879,202,453,0,0,202,453);c.restore();
    // Single connected four-finger painting from the milk sheet. All coordinates
    // are in glove-local pixels, with the wrist joint at (70,187).
    if(cookies){
      var h=hand.getContext("2d");
      var silhouette=new Path2D("M18 174 C24 161 21 128 39 111 Q48 96 60 89 C76 74 91 57 111 56 C145 54 175 69 175 82 Q175 94 162 99 C188 106 182 131 167 135 C187 141 181 166 161 168 L146 171 C175 176 169 201 151 201 L88 200 Q72 223 36 217 Q9 208 18 174 Z");
      h.save();h.clip(silhouette);h.drawImage(cookies,418,616,202,220,0,0,202,220);h.restore();
    }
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
  function arm(c,x,y,size){
    // The elbow slides inwards as the hand approaches his face.
    var ex=48+.15*(x-160),ey=865+.13*(y-560);
    var dx=x-ex,dy=y-ey,L=Math.max(140,Math.hypot(dx,dy));
    c.save();c.translate(x,y);c.rotate(Math.atan2(-dx,dy));c.scale(size,size);
    var reach=L/size;
    // Only stretch the red sleeve. The cuff ends 72 px below the palm.
    c.save();c.beginPath();c.roundRect(-123,-reach-95,203,reach+16,86);c.clip();
    c.drawImage(body,29,880,130,190,-124,-reach-96,205,reach+22);c.restore();
    c.drawImage(armTexture,0,0,202,200,-123,-reach-31,202,Math.max(0,reach-129));
    c.drawImage(armTexture,0,196,202,257,-123,-164,202,257);
    c.restore();
  }
  function glass(c,shot,angle,amount,t){
 const w=shot?34:53,H=shot?86:138;
 const outline=new Path2D();outline.moveTo(-w,0);outline.lineTo(-w*.84,H);outline.quadraticCurveTo(0,H+14,w*.84,H);outline.lineTo(w,0);outline.quadraticCurveTo(0,-15,-w,0);outline.closePath();
 c.save();c.clip(outline);c.fillStyle='rgba(153,194,203,.21)';c.fillRect(-w,-12,w*2,H+28);
 // Keep the free surface level in world space as the glass tips.
 if(amount>.001){
   c.save();c.rotate(-angle);
   let top=Math.max(w*Math.sin(angle),H*(1-amount)*Math.cos(angle))+Math.sin(14*t)*1.4;
   if(amount<.16)top=mix(H*Math.cos(angle)+w*Math.sin(angle)+12,top,amount/.16);
   let grad=c.createLinearGradient(-w,0,w,0);
   grad.addColorStop(0,shot?'#bf6614':'#d6b48b');grad.addColorStop(.45,shot?'#ffcd54':'#fff3d5');grad.addColorStop(1,shot?'#d58b29':'#ecd3aa');
   c.fillStyle=grad;c.fillRect(-260,top,520,300);c.fillStyle=shot?'#ffe9a6':'#fff9e8';c.fillRect(-260,top,520,3);c.restore()
 }
 let light=c.createLinearGradient(-w,0,w,0);
 for(let [a,v] of [[0,.07],[.09,.64],[.18,.03],[.75,0],[.85,.52],[1,.04]])light.addColorStop(a,'rgba(255,245,220,'+v+')');
 c.fillStyle=light;c.fillRect(-w,-10,w*2,H+24);c.restore();
 c.strokeStyle='#ffedd5bb';c.lineWidth=2;c.stroke(outline);c.beginPath();c.ellipse(0,0,w,8,0,0,7);c.stroke();
 c.beginPath();c.ellipse(0,H-2,w*.84,6,0,0,7);c.stroke()
}

  function prop(c,a,V0,ms){
    var row=a.row,t=a.t,drink=a.drink,shot=a.shot,tilt=a.tilt,reach=a.reach,enter=a.enter,end=a.end;
    var z=row===2?.89:1;
    var angle=drink?-.08+.22*reach+(shot?.94:.72)*tilt:-.19+.24*reach+.05*Math.sin(4*t)*reach;
    var X=mix(244,370,reach)-30*Math.sin(Math.PI*reach)-68*(1-enter);
    var Y=mix(634+4*Math.sin(ms*.002),476,reach)+425*(1-enter);
    c.save();c.translate(X,Y);c.rotate(angle);
    if(drink)c.translate(shot?-30:-48,0);
    var wrist=shot?[-96,138]:drink?[-92,148]:row===0?[-158,119]:[-124,171];
    var wristAngle=shot?-.065-.035*tilt:drink?-.15-.035*tilt:row===0?.045:-.08;
    /* the arm is drawn in the body's own space (it does not follow the head), from the elbow to the wrist */
    var m=V0.inverse().multiply(c.getTransform());
    c.save();c.setTransform(V0);
    arm(c,m.a*wrist[0]+m.c*wrist[1]+m.e,m.b*wrist[0]+m.d*wrist[1]+m.f,1);c.restore();
    if(drink){
      glass(c,shot,angle,mix(.79,shot?0:.34,ramp(t,.95,end-.04)),t);
    }else if(cookies){
      var gingerbread=row===2;c.scale(z,z);c.translate(gingerbread?-145:-238,gingerbread?-17:-88);
      c.save();c.clip(gingerbread?ginger:biscuit);
      // Cut a scalloped bite out at contact, leaving the beard visible through it.
      var depth=ramp(t,1.035,1.195);
      if(depth>0){
        var cut=new Path2D();cut.rect(-10,-10,360,240);
        var x=gingerbread?145:232,y=(gingerbread?16:81)+depth*27-32;
        cut.moveTo(x-37,y-50);cut.lineTo(x-37,y+10);
        for(var j=-3;j<=3;j++)cut.quadraticCurveTo(x+j*10,y+21-j*j*1.6,x+j*10+5,y+12-j*j*1.5);
        cut.lineTo(x+38,y-50);cut.closePath();c.clip(cut,"evenodd");
      }
      c.drawImage(cookies,0,228+row*418,320,190,0,0,320,190);c.restore();
      c.translate(gingerbread?145:238,gingerbread?17:88);c.scale(1/z,1/z);
    }
    c.translate(wrist[0],wrist[1]);c.rotate(wristAngle);
    c.shadowColor="#230c0670";c.shadowBlur=5;c.shadowOffsetY=3;
    c.drawImage(hand,-70,-187);c.restore();
  }
  function marks(c,ms){
 if(!residue)return;
 let age=(ms-residue.start)/1000,opacity=1-ramp(residue.wipe?(ms-residue.wipe)/1000:age-10,0,.65);
 if(!opacity){residue=null;return}
 c.save();c.globalAlpha=opacity;
 if(residue.row===1){
   c.globalAlpha*=ramp(age,0,.26)*.34;
   c.fillStyle='#fff4db';
   for(let j=-40;j<=40;j+=2){
     let y=459+Math.abs(j)*.18+Math.cos(j*.24)*1.2+Math.sin(j*7)*1.6;
     c.beginPath();c.ellipse(370+j,y,1.3,3+3*Math.cos(j*.11)**2,-Math.sign(j)*.8,0,7);c.fill()
   }
   for(let j=0;j<28;j++){c.beginPath();c.arc(337+j*2.4,462+4*Math.sin(j*7),.7+j%3*.36,0,7);c.fill()}
 }else{
   for(let j=0;j<39;j++){
     let dt=age-(j%8)*.058;if(dt<0)continue;
     let dx=Math.sin(j*2.39996)*(.25+(j%5)*.19)*102,dy=13+(j*67%153);
     let u=clamp(dt/(.19+dy*.0025)),r=1.5+(j*19%8)*.47;
     let x=370+dx*(1-(1-u)**2),y=484+dy*u*u-15*Math.sin(Math.PI*u);
     c.save();c.translate(x,y);c.rotate(j+u*3);c.fillStyle='#59260ec9';c.fillRect(-r,-r*.44+1,r*2,r*1.5);
     c.fillStyle=j%4===0?'#733619':'#cf8437';c.fillRect(-r,-r*.7,r*1.9,r*1.25);c.fillStyle='#ffcc7c';c.fillRect(-r,-r*.7,r*.9,r*.6);c.restore()
   }
 }
 c.restore()
}

  /* Rusty's after hours drink: shot, rum bottle or eggnog, with his own sleeve */
  function rustyDrink(c,ms,V0){
    var t=(ms-sip.start)/1000,shot=sip.i===0,rum=sip.i===1;
    var enter=pulse(t,0,.57,3.38,4.15),reach=pulse(t,.48,1.13,2.39,3.22);
    if(!enter)return;
    var tilt=pulse(t,1.08,1.65,2.03,2.53),a=.06+reach*.18+tilt*(rum?1.51:shot?1.06:.81);
    c.save();c.translate(mix(140,219,reach)-26*Math.sin(reach*Math.PI),mix(361,259,reach)+310*(1-enter));c.rotate(a);c.scale(.58,.58);
    c.translate(rum?0:shot?-30:-48,0);
    var wx=rum?-78:-94,wy=rum?214:shot?138:148;
    var m=V0.inverse().multiply(c.getTransform()),x=m.a*wx+m.c*wy+m.e,y=m.b*wx+m.d*wy+m.f;
    c.save();c.setTransform(V0);c.translate(x,y);c.rotate(Math.atan2(x-35,Math.max(70,895-y)));
    var g2=c.createLinearGradient(-62,0,62,0);["#142016","#38412a","#5b6337","#30381f","#151e11"].forEach(function(v,i){g2.addColorStop(i/4,v)});
    c.fillStyle=g2;c.beginPath();c.roundRect(-61,-15,122,590,44);c.fill();
    c.save();c.clip();c.globalCompositeOperation="soft-light";c.globalAlpha=.85;
    for(var k=0;k<5;k++)c.drawImage(body,33,898,122,140,-61,-15+129*k,122,130);
    c.restore();
    for(var i=0;i<3;i++){c.fillStyle=i===1?"#a77a37":"#342315";c.fillRect(-62,17+i*8,124,8)}
    c.restore();
    if(rum){
      var bottle=new Path2D("M-17 0H17V64C17 93 50 85 50 124V264Q50 276 40 276H-40Q-50 276 -50 264V124C-50 85 -17 93 -17 64Z");
      var glassG=c.createLinearGradient(-50,0,50,0);
      ["#230e05","#9c5521","#4a1b06","#bd6716","#421604","#1e0b03"].forEach(function(v,i){glassG.addColorStop(i/5,v)});
      c.fillStyle=glassG;c.fill(bottle);c.strokeStyle="#c69754";c.lineWidth=2;c.stroke(bottle);
      c.fillStyle="#d9ac63";c.fillRect(-20,-2,40,10);c.fillRect(-18,48,36,5);
      c.fillStyle="#fff4ce77";c.fillRect(-12,11,4,50);c.fillRect(-43,121,5,134);
      c.fillStyle="#ecce8e";c.fillRect(-46,148,92,88);c.fillStyle="#53190c";c.textAlign="center";c.font="bold 23px Georgia";c.fillText("RUM",0,195);
    }else glass(c,shot,a,mix(.82,shot?0:.38,ramp(t,1.28,2.18)),t);
    c.translate(wx,wy);c.rotate(-.09);c.shadowBlur=5;c.shadowColor="#13080288";c.drawImage(hand,-70,-187);c.restore();
  }

  /* ---------- where each character sits in the 450 by 800 call picture (same as the classic renderer) ---------- */
  var DX=[49,-26,27,41,-30,14,-30,41,-19],ADJ=[0,.022,.034,0,.016,-.01,.025,0,.01];
  function place(i){
    if(who===0)return {x:225+DX[i]*(i===0?0:.48),y:i===0?211:318,s:(i===0?.466:.61)+ADJ[i]};
    if(who===1){var xc=(i===2?-93:-69)+277,s1=554/418;return {x:xc-277+229*s1,y:258+179*s1,s:s1}}
    if(who===2)return {x:225+DX[i],y:391,s:(.722+ADJ[i])*1.19};
    return {x:224,y:526,s:1.16*512/418};
  }
  /* a guest: the warped face square, the body or chest around it, gestures, and the drink or nose light on top */
  function guestRender(c,p,ms,o){
    var t=(ms-gestureStart)/1000,wave=pulse(t,0,.3,1.07,1.65),u=Math.sin(t*9)*wave;
    var deer=who===3,mrs=who===1;
    var dip=(gesture==="Nod yes"||gesture==="Warm nod")?u*18:0;
    var peek=gesture==="Peek over glasses"?wave:0;
    var laugh=gesture==="Giggle"||gesture==="Chuckles"?wave:0;
    var shake=gesture==="Shake no"||gesture==="Bell shake"?u:0;
    var twist=gesture==="Double take"?Math.sin(6*t)*wave:0;
    var angle=p.angle*(mrs?.64:1.13)+shake*.058+twist*.115+peek*.042;
    var PL=place(o.room),zs=mrs?2.46:deer?2.29:1.34;
    /* a drink brings the picture in closer, so the end of his sleeve stays out of it */
    var push=ease("push",sip?pulse((ms-sip.start)/1000,0,.5,3.5,4.15):0,6,p.dt),s=PL.s*(1+.34*push),k=s/zs;
    var dx=(mrs?.18:1)*p.x+shake*17+twist*24,dy=(mrs?.2:1)*p.y+p.breath+(mrs?0:dip+peek*18)-laugh*9*Math.abs(Math.sin(13*t));
    var z=s*(1+peek*.055+p.tension*.006),px=mix(PL.x,225,push*.5),py=PL.y+26*push;
    var pivot=mrs?[229,179]:deer?[215,192]:[233,164];
    c.save();
    var V0=null;
    if(who===2&&sip){c.save();c.translate(px,py);c.scale(k,k);c.translate(-360,-388);V0=c.getTransform();c.restore()}
    c.translate(px+k*dx,py+k*dy);c.rotate(mrs?angle*.17:angle);c.scale(z,z);c.translate(-pivot[0],-pivot[1]);
    if(who===2)c.drawImage(cast,790,0,746,1024,233-(1202-790)/1.19,164-290/1.19,746/1.19,1024/1.19);
    if(deer){
      // Continue the painted chest below the original crop during nods and rolls.
      var W=out.width,H=out.height;c.drawImage(out,0,0,418,418);
      c.drawImage(out,0,H*402/418,W,H*15/418,0,402,418,124);
    }else c.drawImage(out,0,0,418,418);
    if(who===2&&sip&&V0)rustyDrink(c,ms,V0);
    if(deer){
      var ny=238+17*p.shy-3*p.panic;
      if(o.nose){c.save();c.scale(418/512,418/512);o.nose(c,223*512/418,ny*512/418);c.restore()}
      else{
        var light=.24+.09*Math.sin(ms*.005)+p.jaw*.42,r=40+light*62,glow=c.createRadialGradient(223,ny,1,223,ny,r);
        glow.addColorStop(0,"#fff2af");glow.addColorStop(.24,"#ff3015");glow.addColorStop(1,"#ff001000");
        c.globalCompositeOperation="screen";c.globalAlpha=clamp(light);c.fillStyle=glow;c.fillRect(223-r,ny-r,2*r,2*r);
      }
    }
    c.restore();
  }

  /* ---------- one frame ---------- */
  var prev=0,nextBlink=2,blinkAt=-1,lookAt=0,aimX=0,aimY=0,swing=0,velocity=0;
  var last={jaw:0,round:0},frames=0;
  function setWho(n,ms){
    if(n===who)return;
    who=n;state={};musclesState={};swing=velocity=0;nextBlink=ms/1000+1.8;blinkAt=-2;gesture="";gestureStart=-9000;
    if(snack){var c1=snack.cb;snack=null;if(c1){try{c1(false)}catch(e){}}}
    if(sip){var c2=sip.cb;sip=null;if(c2){try{c2(false)}catch(e){}}}
    residue=null;mood="Listening";callMood="";topMix=neutral();lowMix=neutral();phase=1;
  }
  function has(name){var n=CAST.indexOf(name);return n===0||(n>0&&!!portraits[n])}
  /* c: the figure layer of the call picture (450 by 800, already cleared).
     o: who, mood (call name), level (0..1 voice level), talking, room (0..8), ss (1 or 2), nose (Rudolph's light, optional) */
  function render(c,ms,o){
    if(lost)return false;
    var n=CAST.indexOf(o.who);if(!has(o.who))return false;
    setWho(n,ms);
    var t=ms/1000,dt=clamp(t-prev,.001,.05);prev=t;
    if(o.mood!==callMood){
      callMood=o.mood;
      var want=who?(GUEST[who][o.mood]||"Listening"):(MOODS[o.mood]?o.mood:"Listening");
      if(want!==mood){if(!who)beginLook();mood=want;since=ms}
      var ges=who?GESTURE[who][o.mood]:"";if(ges){gesture=ges;gestureStart=ms}
    }
    var M=who?(STUDIO[mood]||{}):MOODS[mood],age=(ms-since)/1000,laugh=mood==="Laughing",i;
    /* on a call they mostly look at the caller, with the odd glance away */
    if(t>lookAt){lookAt=t+1.2+Math.random()*2.6;if(Math.random()<.55){aimX=0;aimY=0}else{aimX=(Math.random()-.5)*.7;aimY=(Math.random()-.5)*.4}}
    var winking=(M.wink||mood==="Wink")&&age<.9;
    if(t>=nextBlink&&!laugh&&!winking){blinkAt=t;nextBlink=t+2.2+Math.random()*2.7+(Math.random()<.15?2:0)}
    var rest=ease("sleep",M.lids||0,6,dt);
    var blink=[0,1].map(function(j){return Math.max(rest,who===3?closeLid(t-blinkAt-j*.006,.152,.046,.235):who===2?closeLid(t-blinkAt-j*.006,.125,.038,.205):closeLid(t-blinkAt-j*.006),(M.wink||mood==="Wink")&&!j?closeLid(age-.28,.12,.24,.21):0)});
    if(sip&&(who!==2||ms-sip.start>4200)){var done=sip;sip=null;if(done.cb){try{done.cb(who===2)}catch(e){}}}
    if(sip){var st=(ms-sip.start)/1000;sip.touch=pulse(st,.94,1.21,2.25,2.6);blink=blink.map(function(v){return Math.max(v,sip.touch*.93)})}
    var late=who===2;
    var haze=late?ease("haze",+(mood==="Stoned"),3.2,dt):0;
    var sway=late?ease("sway",+(mood==="Wasted"),4.1,dt):0;
    if(haze+sway>.001)blink=blink.map(function(v,j){return mix(v,1,haze*(.42+.045*Math.sin(t*1.35)+j*.035)+sway*(.31+.17*j+.12*Math.sin(t*2.1+j)))});
    var act=who?null:action(ms);if(act)blink=blink.map(function(v){return Math.max(v,act.blink)});
    var said=null,lipPose=null;
    if(ENG){
      /* one sample a frame: the call renderer has already taken it, the studio takes it here */
      var ps=o.pose||(ENG.level(ms,clamp(o.level||0)),ENG.sample(ms));livePose=ps;
      if(!act&&!sip&&ps.who===CAST[who]&&(ps.mode==="aligned"||ps.mode==="estimated"||ps.mode==="ear")){lipPose=ps;sp.open=ps.jaw;sp.round=ps.round;said=sp}
    }else{
      said=act||sip?null:speechAt(ms);
      if(said)lastTimed=ms;else if(!act&&!sip)said=followAt(ms,dt*1000,clamp(o.level||0));
    }
    var movement=cfg.motion/60,amp=said?said.open:clamp(o.level||0)*.8;
    if(act)amp=act.jaw;
    if(sip)amp=sip.touch*.35;
    var jaw=ease("jaw",amp,lipPose?70:act?29:said?(amp<.04?35:21):amp>(state.jaw||0)?20:12,dt);
    var round=ease("round",said?said.round:0,lipPose?70:21,dt);
    var bounce=ease("bounce",laugh?Math.abs(Math.sin(age*11)):0,18,dt);
    var flex=cfg.flex/62;
    var effort=clamp(age*3)*Math.sin(Math.min(age*4,Math.PI));
    var smile=spring("smile",laugh?.9+bounce*.45:M.smile!==undefined?M.smile:.08*Math.sin(t*1.9),12,dt)*flex;
    if(act)smile+=act.chew*.52;
    var raised=M.brow||0;
    var left=spring("left",raised+effort*2.1+1.1*Math.sin(t*1.9),19,dt)*flex;
    var right=spring("right",.64*raised+.64*Math.sin(t*1.9-.4)+effort*1.8,14,dt)*flex;
    var tension=spring("jaw",jaw,33,dt)*flex;
    var squash=spring("squash",bounce*2.2+effort*1.5-jaw*.7,16,dt)*flex;
    var eyesOpen=1-Math.max(blink[0],blink[1]);
    var gx=ease("gx",aimX*cfg.eyes/100,20,dt),gy=ease("gy",aimY*cfg.eyes/100,20,dt);
    var tilt=ease("tilt",(M.tilt||0)+(M.sway?M.sway*Math.sin(t*2.7):0),4,dt);
    var angle=movement*(tilt+.011*Math.sin(t*1.41)+.008*Math.sin(t*.7)+gx*.03);
    var x=movement*(gx*8+Math.sin(t*.94)*2.2),y=movement*(Math.sin(t*1.5)*1.7+gy*6+2*jaw-10*bounce+ease("nod",laugh?-8:0,5,dt));
    var breath=cfg.breath/65*(3.4*Math.sin(t*1.53+.22*Math.sin(t*.71))+.8*Math.sin(t*3));
    if(act){y+=act.nod;angle+=act.roll;gx-=.38*(1-act.reach);gy+=.48*(1-act.reach);squash+=act.chew*2.8;tension+=act.chew*.88+act.swallow*.5}
    var offset=x-angle*108;
    velocity+=((offset-swing)*83-velocity*13)*dt;swing+=velocity*dt;
    var talking=!!said||!!o.talking;
    if(!who)paintFace(dt,jaw,blink,act&&act.drink?1:said?round:0,talking||jaw>.015);
    var p={dt:dt,x:x,y:y,angle:angle,breath:breath,gx:gx*3.3*eyesOpen,gy:gy*2.6*eyesOpen,jaw:mix(jaw,tension,.42),swing:(swing-offset)*cfg.beard/60,
      lift:cfg.beard/60*(bounce*4+Math.sin(t*2)*.6),turn:gx*5*eyesOpen,brow:left,right:right,smile:smile,tension:tension,squash:squash,panic:0,shy:0};
    var lag=spring("tissue",jaw*2.7-bounce*2,10,dt);
    p.soft=[lag-jaw*2.7,lag+.65*Math.sin(t*1.5),spring("cheek",smile+1.1*jaw,12,dt),0];
    p.feel=[ease("startle",+(mood==="Surprised"||mood==="Shocked"||mood==="Crazed"),10,dt),ease("worried",+(mood==="Concerned"||mood==="Sad"),9,dt),
      ease("cross",mood==="Angry"||mood==="Furious"||mood==="Rude"?1:mood==="Grumpy"?.65:0,12,dt),round];
    if(haze+sway>.001){
      var roll=Math.sin(t*1.94)+.32*Math.sin(t*3.41);
      p.angle+=movement*(haze*(.055+.025*Math.sin(t*.85))+sway*.085*roll);
      p.x+=movement*(sway*9*roll+haze*3*Math.sin(t*.85));
      p.y+=movement*(haze*5+sway*(5+6*Math.sin(t*3.88-.7)));
      p.smile+=haze*.7+sway*.35;
      p.right+=sway*4;
      p.gx=mix(p.gx,2*Math.sin(t*.72),haze);
      p.gy+=haze*1.2;
    }
    p.close=blink;
    p.wide=lipPose?lipPose.wide*(1-.5*clamp(smile)):0;p.press=lipPose?lipPose.press:0;p.teeth=lipPose?lipPose.teeth:0;p.tongue=lipPose?lipPose.tongue:0;
    var ss=o.ss===1?1:2;
    if(!who){
      /* a treat brings the picture in closer, so his resting hands are out of it */
      var PL=place(o.room),push=ease("push",act?act.enter:0,5,dt);
      p.vs=mix(PL.s,Math.max(PL.s*1.3,.74),push);p.vx=mix(PL.x,225,push*.7);p.vy=PL.y+push*18;
      drawActor(p,ss);
      c.drawImage(out,0,0,450,800);
      if(act||residue){
        c.save();c.translate(p.vx,p.vy);c.scale(p.vs,p.vs);c.translate(-360,-373);
        var V0=c.getTransform();
        c.translate(360+x,511+y+breath);c.rotate(angle);c.translate(-360,-511);
        marks(c,ms);if(act)prop(c,act,V0,ms);
        c.restore();
      }
    }else{
      var gt=(ms-gestureStart)/1000;
      p.swing=who===3?7*Math.sin(t*22)*Math.pow(Math.max(0,Math.sin(t*1.55)),12):7*Math.sin(gt*15)*pulse(gt,0,.15,1,1.7);
      p.lift=gesture==="Peek over glasses"?4*pulse(gt,0,.4,1.1,1.65):0;
      paintGuest(dt,p,blink,said?round:0,talking,ms);
      if(who===3)p.gx+=p.panic*3.2*Math.tanh(4*Math.sin(t*6))*(1-Math.max(blink[0],blink[1]));
      var bodyPose=Object.assign({},p);
      if(who===1){
        var look=p.lift/4;
        p.angle=.62*p.angle+.04*look;
        p.x*=.29;
        p.y=.32*p.y+(gesture==="Warm nod"?Math.sin(gt*9)*pulse(gt,0,.3,1.07,1.65)*6:look*7);
      }
      drawActor(p,ss);guestRender(c,bodyPose,ms,o);
    }
    last.jaw=jaw;last.round=round;frames++;
    return true;
  }
  var ROWS={Cookie:0,Milk:1,Gingerbread:2,Tequila:3},SIPS={Shot:0,"Rum bottle":1,"Spiked eggnog":2,Eggnog:2};
  return {
    render:render,has:has,engine:function(){return ENG},speech:speech,speechText:speechText,script:script,
    /* Santa's treats and Rusty's drinks; cb(true) when finished, cb(false) when cut short */
    treat:function(name,cb){
      var n=performance.now();
      if(snack||sip)return false;
      if(who===0&&ROWS.hasOwnProperty(name)){
        if(!cookies)return false;
        residue=null;snack={row:ROWS[name],start:n,bite:n+710,release:null,cb:cb};return true;
      }
      if(who===2&&SIPS.hasOwnProperty(name)){gesture="";sip={i:SIPS[name],start:n,cb:cb};return true}
      return false;
    },
    busy:function(){return !!snack||!!sip},
    cancel:function(){
      if(snack&&!snack.release){snack.release=performance.now();var c=snack.cb;snack.cb=null;if(c){try{c(false)}catch(e){}}}
      if(sip){var c2=sip.cb;sip=null;if(c2){try{c2(false)}catch(e){}}}
    },
    wipe:function(){if(residue)residue.wipe=performance.now()},
    reset:function(){if(ENG&&!src.speech)ENG.reset();plan=[];planWho="";follow=null;snack=null;sip=null;residue=null;gesture=""},
    lost:function(){return lost},
    stats:function(){return {frames:frames,who:CAST[who],speech:livePose?livePose.mode+":"+livePose.viseme:"",words:ENG?ENG.pending():plan.length,follow:follow?follow.i+"/"+follow.phrases.length+"@"+follow.rate.toFixed(2):"",jaw:last.jaw||0,round:last.round||0,mood:mood,gesture:gesture,treat:snack?snack.row:sip?10+sip.i:-1}}
  };
}
window.NorthPoleRig={create:create,cues:cues,version:"8.0"};
})();
