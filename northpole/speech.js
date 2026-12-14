/* North Pole speech engine: turns the words a character is saying, and the sound of the voice, into mouth poses.
   No drawing and no network here, so the same file runs in the call page, the studio and in node tests,
   and can be reused for any painted character.

   What goes in
     words(who, chars, times, end, est)  letters with the time each is heard (page clock, ms). est=true when the times are an estimate.
     script(who, text)                   no times at all: follow these words by ear from the voice level.
     level(t, v)                         loudness of the voice (0..1) at the time it is HEARD (page clock, ms).
     levels(t0, step, array)             the same, many samples at once (the Android app sends them in small batches).
     interrupt(), reset()
   What comes out, once per picture frame
     sample(now) -> pose {jaw, wide, round, press, teeth, tongue, level, talking, who, word, phoneme, viseme, classic}

   Written letters are never treated as sounds: each word is first turned into phonemes (a small exception dictionary
   plus spelling rules, English and French), each phoneme into a viseme, and visemes are blended with dominance curves
   so a mouth shape is approached, held and released into the next one (coarticulation). */
(function(root){
"use strict";
var VERSION="8.1";
function clamp(x,a,b){return x<a?a:x>b?b:x}
function smooth(x){x=clamp(x,0,1);return x*x*(3-2*x)}

/* ---------- visemes ---------- */
var VIS=["REST","MBP","FV","TH","L","T","S","SH","R","W","O","AH","AA","EH","EE"];
var V={};VIS.forEach(function(n,i){V[n]=i});
/* pose targets: jaw opening, lip corners wide, lips rounded, lips pressed shut, lower lip to upper teeth, tongue showing */
var POSE=[
  [0,0,0,0,0,0],      /* REST */
  [0,0,0,1,0,0],      /* M B P: lips fully closed */
  [.13,0,0,0,1,0],    /* F V: lower lip against the upper teeth */
  [.2,.1,0,0,0,1],    /* TH: tongue between the teeth */
  [.3,.1,0,0,0,.7],   /* L: tongue tip up */
  [.2,.15,0,0,0,.12], /* T D N K G: small neutral opening */
  [.1,.42,0,0,0,0],   /* S Z: narrow, teeth together */
  [.2,0,.6,0,0,0],    /* SH CH J: lips pushed forward */
  [.25,0,.48,0,0,0],  /* R */
  [.18,0,1,0,0,0],    /* OO W: tight round */
  [.56,0,.8,0,0,0],   /* O OH: round and open */
  [.62,.05,0,0,0,0],  /* AH: open jaw */
  [.92,.3,0,0,0,0],   /* AA AE: wide open */
  [.46,.5,0,0,0,0],   /* EH */
  [.22,1,0,0,0,0]     /* EE IH: spread */
];
/* how strongly each viseme insists on its lip shape and on its jaw height when blended with its neighbours */
var DOM_LIP=[.3,3.5,3,.6,.35,.2,.5,.7,.45,.95,.85,.6,.8,.6,.75];
var DOM_JAW=[.4,3.5,1.6,.5,.35,.3,.7,.45,.4,.7,.9,.9,1,.8,.75];
/* the classic painted mouth tiles: 0 closed, 1 parted, 2 EH, 3 AH, 4 OO, 5 EE, 6 F/V, 7 L, 8 M/B/P */
var CLASSIC=[0,8,6,7,7,1,1,4,1,4,4,3,3,2,5];

/* ---------- phonemes ---------- */
/* name: [viseme, strength, typical length ms, vowel?]. Diphthongs glide between two visemes. */
var PH={
  AA:[V.AA,1,120,1],AE:[V.AA,.92,120,1],AH:[V.AH,.8,80,1],AO:[V.O,1,120,1],EH:[V.EH,1,95,1],ER:[V.R,.9,110,1],
  IH:[V.EE,.6,75,1],IY:[V.EE,1,110,1],UH:[V.W,.7,80,1],UW:[V.W,1,115,1],AX:[V.AH,.5,55,1],
  AW:[V.AA,1,160,1,V.W],AY:[V.AA,1,160,1,V.EE],EY:[V.EH,1,140,1,V.EE],OW:[V.O,1,140,1,V.W],OY:[V.O,1,160,1,V.EE],
  P:[V.MBP,1,65],B:[V.MBP,1,65],M:[V.MBP,1,72],F:[V.FV,1,85],V:[V.FV,1,70],TH:[V.TH,1,80],DH:[V.TH,.8,50],
  T:[V.T,1,55],D:[V.T,1,55],N:[V.T,1,60],L:[V.L,1,60],S:[V.S,1,90],Z:[V.S,.9,75],
  SH:[V.SH,1,95],ZH:[V.SH,.9,80],CH:[V.SH,1,90],JH:[V.SH,.9,80],K:[V.T,.8,65],G:[V.T,.8,60],NG:[V.T,.7,70],
  R:[V.R,1,60],W:[V.W,1,60],Y:[V.EE,.5,50],HH:[V.T,.5,50],
  /* French */
  A:[V.AA,.85,105,1],E:[V.EH,.9,90,1],I:[V.EE,1,95,1],O:[V.O,.95,105,1],U:[V.W,1,100,1],UY:[V.W,.95,95,1],
  EU:[V.W,.55,90,1],AN:[V.AH,.9,115,1],ON:[V.O,.9,115,1],IN:[V.EH,.8,110,1],RR:[V.T,.6,55]
};

/* ---------- English: exception dictionary (words spelling rules get wrong) ---------- */
var EN_LEX={};
("a=AX|i=AY|maybe=M EY B IY|baby=B EY B IY|the=DH AX|of=AH V|to=T UW|too=T UW|two=T UW|do=D UW|does=D AH Z|done=D AH N|you=Y UW|your=Y AO R|you're=Y AO R|yours=Y AO R Z|"+
"are=AA R|were=W ER|was=W AH Z|is=IH Z|his=HH IH Z|has=HH AE Z|have=HH AE V|said=S EH D|says=S EH Z|one=W AH N|once=W AH N S|"+
"who=HH UW|whose=HH UW Z|what=W AH T|where=W EH R|there=DH EH R|their=DH EH R|they=DH EY|they're=DH EH R|some=S AH M|come=K AH M|"+
"love=L AH V|lovely=L AH V L IY|above=AX B AH V|give=G IH V|live=L IH V|gone=G AO N|none=N AH N|oh=OW|ho=HH OW|ha=HH AA|hey=HH EY|"+
"ooh=UW|ah=AA|aw=AO|hmm=HH M|mm=M|mmm=M|uh=AH|um=AH M|ok=OW K EY|okay=OW K EY|yeah=Y EH|yes=Y EH S|no=N OW|know=N OW|knew=N UW|"+
"would=W UH D|could=K UH D|should=SH UH D|wouldn't=W UH D AX N T|couldn't=K UH D AX N T|shouldn't=SH UH D AX N T|"+
"don't=D OW N T|won't=W OW N T|can't=K AE N T|didn't=D IH D AX N T|doesn't=D AH Z AX N T|isn't=IH Z AX N T|wasn't=W AH Z AX N T|aren't=AA R N T|"+
"i'm=AY M|i'll=AY L|i've=AY V|i'd=AY D|we're=W IH R|we'll=W IY L|we've=W IY V|he's=HH IY Z|she's=SH IY Z|it's=IH T S|that's=DH AE T S|"+
"what's=W AH T S|let's=L EH T S|there's=DH EH R Z|who's=HH UW Z|you'll=Y UW L|you've=Y UW V|you'd=Y UW D|"+
"people=P IY P AX L|little=L IH T AX L|because=B IH K AH Z|friend=F R EH N D|friends=F R EH N D Z|again=AX G EH N|against=AX G EH N S T|"+
"any=EH N IY|many=M EH N IY|only=OW N L IY|other=AH DH ER|another=AX N AH DH ER|mother=M AH DH ER|brother=B R AH DH ER|father=F AA DH ER|"+
"every=EH V R IY|everyone=EH V R IY W AH N|everything=EH V R IY TH IH NG|very=V EH R IY|sorry=S AA R IY|busy=B IH Z IY|pretty=P R IH T IY|"+
"been=B IH N|great=G R EY T|break=B R EY K|sure=SH UH R|sugar=SH UH G ER|woman=W UH M AX N|women=W IH M IH N|eye=AY|eyes=AY Z|"+
"laugh=L AE F|laughs=L AE F S|laughing=L AE F IH NG|enough=IH N AH F|tough=T AH F|rough=R AH F|though=DH OW|through=TH R UW|thought=TH AO T|"+
"bought=B AO T|brought=B R AO T|caught=K AO T|daughter=D AO T ER|night=N AY T|tonight=T AX N AY T|right=R AY T|light=L AY T|might=M AY T|"+
"sleigh=S L EY|eight=EY T|weigh=W EY|neighbour=N EY B ER|neighbor=N EY B ER|height=HH AY T|"+
"christmas=K R IH S M AX S|santa=S AE N T AX|claus=K L AO Z|mrs=M IH S IH Z|mr=M IH S T ER|rudolph=R UW D AO L F|rusty=R AH S T IY|"+
"twinkle=T W IH NG K AX L|reindeer=R EY N D IH R|cookie=K UH K IY|cookies=K UH K IY Z|gingerbread=JH IH N JH ER B R EH D|"+
"north=N AO R TH|pole=P OW L|elf=EH L F|elves=EH L V Z|present=P R EH Z AX N T|presents=P R EH Z AX N T S|chimney=CH IH M N IY|"+
"naughty=N AO T IY|nice=N AY S|workshop=W ER K SH AA P|tequila=T AX K IY L AX|eggnog=EH G N AA G|muffins=M AH F IH N Z|blueberry=B L UW B EH R IY|"+
"hello=HH AX L OW|goodness=G UH D N AX S|good=G UH D|look=L UH K|book=B UH K|took=T UH K|foot=F UH T|put=P UH T|pull=P UH L|full=F UH L|push=P UH SH|"+
"wonderful=W AH N D ER F AX L|beautiful=B Y UW T IH F AX L|favourite=F EY V R IH T|favorite=F EY V R IH T|chocolate=CH AO K L AX T|"+
"year=Y IH R|years=Y IH R Z|hour=AW ER|our=AW ER|heart=HH AA R T|listen=L IH S AX N|often=AO F AX N|answer=AE N S ER|island=AY L AX N D|"+
"two's=T UW Z|want=W AA N T|wanted=W AA N T IH D|water=W AO T ER|watch=W AA CH|wash=W AA SH|walk=W AO K|talk=T AO K|half=HH AE F|calm=K AA M|"+
"move=M UW V|prove=P R UW V|lose=L UW Z|shoe=SH UW|shoes=SH UW Z|blood=B L AH D|flood=F L AH D|door=D AO R|floor=F L AO R|poor=P UH R|"+
"here=HH IH R|hear=HH IH R|heard=HH ER D|early=ER L IY|earth=ER TH|learn=L ER N|work=W ER K|word=W ER D|world=W ER L D|worse=W ER S|worst=W ER S T|"+
"minute=M IH N IH T|money=M AH N IY|monkey=M AH NG K IY|honey=HH AH N IY|front=F R AH N T|month=M AH N TH|young=Y AH NG|country=K AH N T R IY|"+
"cousin=K AH Z AX N|trouble=T R AH B AX L|double=D AH B AX L|couple=K AH P AX L|touch=T AH CH|special=S P EH SH AX L|ocean=OW SH AX N|"+
"piper=P AY P ER|peter=P IY T ER|pickled=P IH K AX L D|peppers=P EH P ER Z|fluffy=F L AH F IY|frozen=F R OW Z AX N|forest=F AO R IH S T|"+
"bonjour=B ON ZH U R|merci=M EH R S I|oui=W I|noël=N O EH L|noel=N OW EH L|iphone=AY F OW N|dj=D IY JH EY|tv=T IY V IY|vi=S IH K S|"+
"mischievous=M IH S CH IH V AX S|ridiculous=R IH D IH K Y AX L AX S|delicious=D IH L IH SH AX S|precious=P R EH SH AX S|"+
"hohoho=HH OW HH OW HH OW|whoa=W OW|wow=W AW|yay=Y EY|hee=HH IY|heh=HH EH|shh=SH|psst=P S T|ugh=AH G|phew=F Y UW|"+
"us=AH S|bus=B AH S|plus=P L AH S|this=DH IH S|thus=DH AH S|gas=G AE S|yes=Y EH S|its=IH T S|as=AE Z|always=AO L W EY Z|"+
"mrs.=M IH S IH Z|mr.=M IH S T ER|dr=D AA K T ER|st=S EY N T|vs=V ER S AX S|etc=EH T S EH T ER AX").split("|").forEach(function(p){var i=p.indexOf("=");EN_LEX[p.slice(0,i)]=p.slice(i+1).split(" ")});

/* ---------- English spelling rules: [letters, what must come before (regex, end-anchored), what must follow (regex, start-anchored), phonemes] ---------- */
var VW="[aeiouy]",CN="[bcdfghjklmnpqrstvwxz]";
var EN_RULES=[
  /* suffixes and letter groups first */
  ["tion",null,null,"SH AX N"],["sion",VW+"$",null,"ZH AX N"],["sion",null,null,"SH AX N"],["ssion",null,null,"SH AX N"],["cian",null,null,"SH AX N"],
  ["tious",null,null,"SH AX S"],["cious",null,null,"SH AX S"],["tial",null,null,"SH AX L"],["cial",null,null,"SH AX L"],
  ["ture",".$","$","CH ER"],["sure",VW+"$","$","ZH ER"],["ough",null,"t","AO"],["ough",null,null,"OW"],["augh",null,null,"AO"],
  ["eigh",null,null,"EY"],["igh",null,null,"AY"],["tch",null,null,"CH"],["dge",null,null,"JH"],["dg",null,null,"JH"],
  ["ing",".$","$","IH NG"],["ings",".$","$","IH NG Z"],["ed",CN+"$","$","_ED"],["es","(s|z|x|ch|sh)$","$","IH Z"],
  ["le",CN+"$","$","AX L"],["les",CN+"$","$","AX L Z"],["ous",null,"$","AX S"],["ful",null,"$","F AX L"],["ly",".$","$","L IY"],
  ["ness",null,"$","N AX S"],["less",null,"$","L AX S"],["ment",".$","$","M AX N T"],["able",".$","$","AX B AX L"],["ible",".$","$","AX B AX L"],
  ["age",CN+"$","$","IH JH"],["ture",null,null,"CH ER"],["que",null,"$","K"],["gue",null,"$","G"],
  /* consonant pairs */
  ["ph",null,null,"F"],["th","^$","(e$|is$|at$|an$|en$|em$|ose$|ese$|ey$|eir|ere|ough$|us$|eirs$)","DH"],["th",VW+"$","(er|e$|ing)","DH"],["th",null,null,"TH"],
  ["sh",null,null,"SH"],["ch","^$","(r|l|o(r|i)|ao|em|ar(a|i))","K"],["sch",null,null,"S K"],["ch",null,null,"CH"],["ck",null,null,"K"],
  ["wh",null,"o","HH"],["wh",null,null,"W"],["wr","^$",null,"R"],["kn","^$",null,"N"],["gn","^$",null,"N"],["gn",null,"$","N"],["ps","^$",null,"S"],
  ["mb",null,"$","M"],["mn",null,"$","M"],["ng",null,"(er|le)","NG G"],["ng",null,null,"NG"],["nk",null,null,"NG K"],["qu",null,null,"K W"],
  ["gh","^$",null,"G"],["gh",null,null,""],["ll",null,null,"L"],["ss",null,null,"S"],["ff",null,null,"F"],["tt",null,null,"T"],["pp",null,null,"P"],
  ["bb",null,null,"B"],["dd",null,null,"D"],["gg",null,"(e|i|y)","G"],["gg",null,null,"G"],["mm",null,null,"M"],["nn",null,null,"N"],["rr",null,null,"R"],
  ["zz",null,null,"Z"],["cc",null,"(e|i|y)","K S"],["cc",null,null,"K"],["sc",null,"(e|i|y)","S"],["ce",null,"$","S"],["x","^$",null,"Z"],["x",null,null,"K S"],
  /* vowels with r */
  ["air",null,null,"EH R"],["are",CN+"$","$","EH R"],["ear",null,CN,"ER"],["ear",null,null,"IH R"],["eer",null,null,"IH R"],["ier",null,"$","IY ER"],
  ["oar",null,null,"AO R"],["oor",null,null,"AO R"],["our",null,"$","AW ER"],["our",null,null,"AO R"],["ore",null,null,"AO R"],
  ["ar",null,VW,"EH R"],["ar","w$",null,"AO R"],["ar",null,null,"AA R"],["er",null,VW,"EH R"],["er",null,null,"ER"],["ir",null,VW,"AY R"],["ir",null,null,"ER"],
  ["or","w$",null,"ER"],["or",null,null,"AO R"],["ur",null,VW,"Y UH R"],["ur",null,null,"ER"],["yr",null,null,"ER"],
  /* vowel teams */
  ["eau",null,null,"OW"],["eou",null,null,"IY AX"],["iou",null,null,"IY AX"],["ee",null,null,"IY"],["ea",null,"(d$|lth|ther|sure|vy|dy|th$)","EH"],["ea",null,null,"IY"],
  ["oo",null,"k","UH"],["oo",null,null,"UW"],["ou",null,"(s$|ble|ple|ntry)","AH"],["ou",null,"(ld|l$)","UH"],["ou",null,null,"AW"],["ow",null,"(n|l|el|er$|d)","AW"],
  ["ow","^(h|n|c|w|br|pl|v|all)$",null,"AW"],["ow",null,null,"OW"],["oi",null,null,"OY"],["oy",null,null,"OY"],["oa",null,null,"OW"],["oe",null,"$","OW"],
  ["ai",null,null,"EY"],["ay",null,null,"EY"],["au",null,null,"AO"],["aw",null,null,"AO"],["ei",null,null,"EY"],["ey",null,"$","IY"],["ey",null,null,"EY"],
  ["ie",null,"$","AY"],["ie","^.$","(s|d)$","AY"],["ie",null,null,"IY"],["ue",null,"$","UW"],["ui",null,null,"UW"],["ew",null,null,"UW"],["eu",null,null,"Y UW"],
  ["ia",null,null,"IY AX"],["io",null,null,"IY OW"],["ua",null,null,"UW AX"],
  /* single vowels: long before one consonant and e, short otherwise */
  ["a",null,CN+"(e$|es$|ed$|ing$|er$|y$)","EY"],["a",null,"(nge|ste)","EY"],["a",null,"(ll|lk|lt)","AO"],["a","w$",CN,"AA"],["a",CN+"$","$","AX"],["a",null,null,"AE"],
  ["e",null,CN+"(e$|es$)","IY"],["e","^"+CN+"*$","$","IY"],["e",".$","$",""],["e",VW+CN+"+$","s$",""],["e",VW+CN+"+$","(ly|ment|ful|less|ness)$",""],["e",null,null,"EH"],
  ["i",null,CN+"(e$|es$|ed$|ing$|er$|y$)","AY"],["i",null,"(nd$|ld$|gn)","AY"],["i","^"+CN+"*$","$","AY"],["i",null,null,"IH"],
  ["o",null,CN+"(e$|es$|ed$|ing$|er$|y$)","OW"],["o",null,"(ld|lt|st$|ll$)","OW"],["o",CN+"$","$","OW"],["o",null,"(m|n|v|th)e?","AH"],["o",null,null,"AA"],
  ["u",null,CN+"(e$|es$|ed$|ing$|er$|y$)","UW"],["u","(r|l|j|ch)$",CN+"?"+VW,"UW"],["u",null,CN+VW,"Y UW"],["u",null,null,"AH"],
  ["y","^$",VW,"Y"],["y",CN+"$","$","_Y"],["y",null,CN+"e$","AY"],["y",VW+"$",null,""],["y",null,null,"IH"],
  /* single consonants */
  ["b",null,null,"B"],["c",null,"(e|i|y)","S"],["c",null,null,"K"],["d",null,null,"D"],["f",null,null,"F"],["g",null,"(e|i|y)","JH"],["g",null,null,"G"],
  ["h",null,null,"HH"],["j",null,null,"JH"],["k",null,null,"K"],["l",null,null,"L"],["m",null,null,"M"],["n",null,null,"N"],["p",null,null,"P"],
  ["q",null,null,"K"],["r",null,null,"R"],["s",VW+"$",VW,"Z"],["s","(.)$","$","_S"],["s",null,null,"S"],["t",null,null,"T"],["v",null,null,"V"],
  ["w",null,null,"W"],["z",null,null,"Z"]
].map(function(r){return {g:r[0],l:r[1]?new RegExp(r[1]):null,r:r[2]?new RegExp("^"+r[2]):null,p:r[3]}});
var EN_BY={};EN_RULES.forEach(function(r){(EN_BY[r.g.charAt(0)]=EN_BY[r.g.charAt(0)]||[]).push(r)});
var HARD_G={get:1,gets:1,getting:1,gift:1,gifts:1,give:1,gives:1,giving:1,girl:1,girls:1,giggle:1,giggles:1,begin:1,anger:1,finger:1,tiger:1,together:1,forget:1,forgive:1,gear:1,geese:1,target:1,eager:1,bigger:1,biggest:1};
var VOICELESS={P:1,T:1,K:1,F:1,S:1,SH:1,CH:1,TH:1};

function enWord(w){
  if(EN_LEX.hasOwnProperty(w))return EN_LEX[w].slice();
  var out=[],i=0,n=w.length;
  /* plural and possessive of a dictionary word */
  var m=/^(.+?)(?:'s|s')$/.exec(w)||/^(.+?)s$/.exec(w);
  if(m&&EN_LEX.hasOwnProperty(m[1])){out=EN_LEX[m[1]].slice();var last=out[out.length-1];out.push(VOICELESS[last]?"S":/^(S|Z|SH|CH|JH|ZH)$/.test(last)?"IH":"Z");if(out[out.length-1]==="IH")out.push("Z");return out}
  w=w.replace(/'/g,"");n=w.length;
  while(i<n){
    var c=w.charAt(i),list=EN_BY[c],hit=null;
    if(list)for(var k=0;k<list.length;k++){
      var r=list[k];
      if(w.substr(i,r.g.length)!==r.g)continue;
      if(r.l&&!r.l.test(w.slice(0,i)))continue;
      if(r.r&&!r.r.test(w.slice(i+r.g.length)))continue;
      hit=r;break;
    }
    if(!hit){i++;continue}
    var ph=hit.p;
    if(c==="g"&&ph==="JH"&&HARD_G[w])ph="G";
    if(ph==="_ED"){var p0=out[out.length-1];ph=p0==="T"||p0==="D"?"IH D":VOICELESS[p0]?"T":"D"}
    else if(ph==="_S"){var p1=out[out.length-1];ph=VOICELESS[p1]?"S":/^(S|Z|SH|CH|JH|ZH)$/.test(p1)?"IH Z":i>0?"Z":"S"}
    else if(ph==="_Y"){ph=/[aeiou]/.test(w.slice(0,i))?"IY":"AY"}
    if(ph)ph.split(" ").forEach(function(x){if(x&&!(out.length&&out[out.length-1]===x&&!PH[x][3]))out.push(x)});
    i+=hit.g.length;
  }
  if(!out.length)out.push("AX");
  return out;
}

/* ---------- French spelling rules ---------- */
var FV="[aàâeéèêëiîïoôuùûüyœ]",FC="[bcçdfghjklmnpqrstvwxz]";
var FR_LEX={};
("est=E|et=E|que=K EU|le=L EU|je=ZH EU|de=D EU|me=M EU|te=T EU|se=S EU|ne=N EU|ce=S EU|les=L E|des=D E|mes=M E|tes=T E|ses=S E|ces=S E|un=IN|une=UY N|tu=T UY|as=A|a=A|à=A|ou=U|où=U|eu=UY|monsieur=M EU S Y EU|"+
"femme=F A M|fils=F I S|noël=N O E L|père=P E RR|mère=M E RR|oui=W I|non=N ON|bonjour=B ON ZH U RR|merci=M E RR S I|six=S I S|dix=D I S|"+
"sept=S E T|huit=UY I T|neuf=N EU F|cinq=S IN K|vingt=V IN|cent=S AN|hiver=I V E RR|cher=SH E RR|mer=M E RR|ho=O|oh=O|ah=A|"+
"sage=S A ZH|été=E T E|année=A N E|est-ce=E S|qu'est-ce=K E S|aujourd'hui=O ZH U RR D UY I|rudolph=RR UY D O L F|santa=S AN T A|rusty=RR EU S T I|twinkle=T W I N K EU L").split("|").forEach(function(p){var i=p.indexOf("=");FR_LEX[p.slice(0,i)]=p.slice(i+1).split(" ")});
var FR_RULES=[
  ["eaux",null,"$","O"],["eau",null,null,"O"],["aux",null,"$","O"],["au",null,null,"O"],["oeu",null,null,"EU"],["œu",null,null,"EU"],["œ",null,null,"EU"],
  ["ouill",null,null,"U Y"],["eill",null,null,"E Y"],["aill",null,null,"A Y"],["euil",null,null,"EU Y"],["ill",FC+"$",null,"I Y"],["ail",null,"$","A Y"],["eil",null,"$","E Y"],
  ["oin",null,"("+FC+"|$)","W IN"],["oi",null,null,"W A"],["oy",null,null,"W A Y"],["ou",null,null,"U"],["où",null,null,"U"],["oû",null,null,"U"],
  ["ain",null,"("+FC+"|$)","IN"],["ein",null,"("+FC+"|$)","IN"],["aim",null,"("+FC+"|$)","IN"],["ien",null,"("+FC+"|$)","Y IN"],
  ["an",null,"([bcçdfgjklpqrstvxz]|$)","AN"],["am",null,"[bp]","AN"],["en",null,"([bcçdfgjklpqrstvxz]|$)","AN"],["em",null,"[bp]","AN"],
  ["on",null,"([bcçdfgjklpqrstvxz]|$)","ON"],["om",null,"([bp]|$)","ON"],["in",null,"([bcçdfgjklpqrstvxz]|$)","IN"],["im",null,"[bp]","IN"],
  ["un",null,"([bcçdfgjklpqrstvxz]|$)","IN"],["um",null,"[bp]","IN"],["yn",null,"("+FC+"|$)","IN"],["ym",null,"[bp]","IN"],
  ["ai",null,null,"E"],["aî",null,null,"E"],["ei",null,null,"E"],["eu",null,null,"EU"],["eû",null,null,"EU"],["ay",null,null,"E Y"],
  ["er",".{2,}$","$","E"],["ez",null,"$","E"],["ed",null,"$","E"],["et",null,"$","E"],["es","^"+FC+"$","$","E"],
  ["ent",FC+"$","$","_ENT"],["ts",null,"$",""],["ds",null,"$",""],["ch",null,null,"SH"],["ph",null,null,"F"],["th",null,null,"T"],["gn",null,null,"N Y"],["qu",null,null,"K"],["gu",null,"[eiy]","G"],
  ["ge",null,"[ao]","ZH"],["tion",null,null,"S Y ON"],["ss",null,null,"S"],["ll",null,null,"L"],["mm",null,null,"M"],["nn",null,null,"N"],["tt",null,null,"T"],
  ["pp",null,null,"P"],["rr",null,null,"RR"],["ff",null,null,"F"],["cc",null,"[eiy]","K S"],["cc",null,null,"K"],
  ["é",null,null,"E"],["è",null,null,"E"],["ê",null,null,"E"],["ë",null,null,"E"],["à",null,null,"A"],["â",null,null,"A"],["î",null,null,"I"],["ï",null,null,"I"],
  ["ô",null,null,"O"],["û",null,null,"UY"],["ù",null,null,"UY"],["ü",null,null,"UY"],["ç",null,null,"S"],
  ["e",null,"$",""],["e",null,"s$",""],["e",null,FC+FC,"E"],["e",null,"x","E"],["e",null,FC+"$","E"],["e",null,null,"EU"],
  ["a",null,null,"A"],["i",null,FV,"Y"],["i",null,null,"I"],["o",null,null,"O"],["u",null,"i","UY"],["u","[gq]$",null,""],["u",null,null,"UY"],["y",null,FV,"Y"],["y",null,null,"I"],
  ["b",null,"$",""],["b",null,null,"B"],["c",null,"[eiyéèê]","S"],["c",null,null,"K"],["d",null,"$",""],["d",null,null,"D"],["f",null,null,"F"],
  ["g",null,"[eiyéèê]","ZH"],["g",null,"$",""],["g",null,null,"G"],["h",null,null,""],["j",null,null,"ZH"],["k",null,null,"K"],["l",null,null,"L"],
  ["m",null,null,"M"],["n",null,null,"N"],["p",null,"$",""],["p",null,null,"P"],["q",null,null,"K"],["r",null,null,"RR"],
  ["s",FV+"$",FV,"Z"],["s",null,"$",""],["s",null,null,"S"],["t",null,"$",""],["t",null,null,"T"],["v",null,null,"V"],["w",null,null,"W"],
  ["x",null,"$",""],["x",null,null,"K S"],["z",null,"$",""],["z",null,null,"Z"]
].map(function(r){return {g:r[0],l:r[1]?new RegExp(r[1]):null,r:r[2]?new RegExp("^"+r[2]):null,p:r[3]}});
var FR_BY={};FR_RULES.forEach(function(r){(FR_BY[r.g.charAt(0)]=FR_BY[r.g.charAt(0)]||[]).push(r)});
var FR_VERB_ENT=/(aient|èrent|irent|urent|[^m]ent)$/;
function frWord(w){
  if(FR_LEX.hasOwnProperty(w))return FR_LEX[w].slice();
  /* elision: j'ai, l'ami, qu'il, c'est, d'accord */
  var el=/^([cdjlmnst]|qu|jusqu|lorsqu|puisqu)'(.+)$/.exec(w);
  if(el){var head=el[1]==="c"?["S"]:el[1]==="j"?["ZH"]:/qu$/.test(el[1])?frWord(el[1].replace(/qu$/,"que")):frWord(el[1]+"e");if(head[head.length-1]==="EU")head.pop();return head.concat(frWord(el[2]))}
  w=w.replace(/['-]/g,"");
  var out=[],i=0,n=w.length;
  while(i<n){
    var c=w.charAt(i),list=FR_BY[c],hit=null;
    if(list)for(var k=0;k<list.length;k++){
      var r=list[k];
      if(w.substr(i,r.g.length)!==r.g)continue;
      if(r.l&&!r.l.test(w.slice(0,i)))continue;
      if(r.r&&!r.r.test(w.slice(i+r.g.length)))continue;
      hit=r;break;
    }
    if(!hit){i++;continue}
    var ph=hit.p;
    if(ph==="_ENT")ph=n>5&&FR_VERB_ENT.test(w)&&!/(ment|vent|dent|gent|cent|lent|sent)$/.test(w)?"":"AN";
    if(ph)ph.split(" ").forEach(function(x){if(x&&!(out.length&&out[out.length-1]===x&&!PH[x][3]))out.push(x)});
    i+=hit.g.length;
  }
  if(!out.length)out.push("EU");
  return out;
}
var FR_HINT=/[àâçéèêëîïôùûœ]|\b(le|la|les|des|est|une|que|qui|tu|je|vous|nous|avec|pour|dans|bonjour|merci|oui|père|noël|joyeux|cette|année|sage|très|bien|mais|pas|sur|mon|ton|son|ma|ta|sa|ce|cet|elle|il|ils|elles|été|as|ai|suis|es|sommes|êtes|sont|petit|petite|cadeau|cadeaux|rennes?|lutins?)\b/gi;
function isFrench(text){var m=String(text||"").match(FR_HINT);return !!m&&m.length>=Math.max(2,Math.ceil(String(text).split(/\s+/).length*.3))}

/* ---------- numbers, as they are spoken ---------- */
var EN_1=["zero","one","two","three","four","five","six","seven","eight","nine","ten","eleven","twelve","thirteen","fourteen","fifteen","sixteen","seventeen","eighteen","nineteen"];
var EN_10=["","","twenty","thirty","forty","fifty","sixty","seventy","eighty","ninety"];
function enNumber(n){
  n=Math.floor(Math.abs(n));if(n<20)return EN_1[n];
  if(n<100)return EN_10[Math.floor(n/10)]+(n%10?" "+EN_1[n%10]:"");
  if(n<1000)return EN_1[Math.floor(n/100)]+" hundred"+(n%100?" and "+enNumber(n%100):"");
  if(n>=1100&&n<2100&&n%100&&n%1000>=100)return enNumber(Math.floor(n/100))+" "+(n%100<10?"oh "+EN_1[n%100]:enNumber(n%100)); /* years */
  if(n<1e6)return enNumber(Math.floor(n/1000))+" thousand"+(n%1000?" "+enNumber(n%1000):"");
  if(n<1e9)return enNumber(Math.floor(n/1e6))+" million"+(n%1e6?" "+enNumber(n%1e6):"");
  return String(n).split("").map(function(d){return EN_1[+d]}).join(" ");
}
var FR_1=["zéro","un","deux","trois","quatre","cinq","six","sept","huit","neuf","dix","onze","douze","treize","quatorze","quinze","seize","dix-sept","dix-huit","dix-neuf"];
var FR_10=["","","vingt","trente","quarante","cinquante","soixante","soixante","quatre-vingt","quatre-vingt"];
function frNumber(n){
  n=Math.floor(Math.abs(n));if(n<20)return FR_1[n];
  if(n<100){var t=Math.floor(n/10),u=n%10;if(t===7||t===9)return FR_10[t]+" "+FR_1[10+u];return FR_10[t]+(u?(u===1&&t<8?" et ":" ")+FR_1[u]:"")}
  if(n<1000)return (n<200?"":FR_1[Math.floor(n/100)]+" ")+"cent"+(n%100?" "+frNumber(n%100):"");
  if(n<1e6)return (n<2000?"":frNumber(Math.floor(n/1000))+" ")+"mille"+(n%1000?" "+frNumber(n%1000):"");
  return String(n).split("").map(function(d){return FR_1[+d]}).join(" ");
}
var ORD={"1st":"first","2nd":"second","3rd":"third","5th":"fifth","8th":"eighth","9th":"ninth","12th":"twelfth"};
/* one written token -> the words actually spoken */
function spoken(tok,fr){
  var t=tok.toLowerCase().replace(/[’`]/g,"'");
  if(/\d/.test(t)){
    if(ORD[t])return [ORD[t]];
    var out=[];
    t.replace(/(\$|£|€)?(\d[\d,]*)(?:\.(\d+))?(st|nd|rd|th|%|s)?|([a-zà-ÿ']+)/g,function(_,cur,int,dec,suf,word){
      if(word){out.push(word);return ""}
      var n=parseInt(int.replace(/,/g,""),10),w=(fr?frNumber:enNumber)(n).split(/[ -]/);
      if(suf==="th"||suf==="st"||suf==="nd"||suf==="rd")w[w.length-1]=w[w.length-1].replace(/y$/,"ie")+"th";
      out=out.concat(w);
      if(dec){out.push(fr?"virgule":"point");dec.split("").forEach(function(d){out.push((fr?FR_1:EN_1)[+d])})}
      if(cur)out.push(cur==="$"?"dollars":cur==="£"?"pounds":"euros");
      if(suf==="%")out.push(fr?"pour":"percent");if(suf==="s")out[out.length-1]+="s";
      return "";
    });
    return out.length?out:[t];
  }
  return [t];
}
/* word -> phonemes */
function phonemes(word,fr){
  var w=String(word||"").toLowerCase().replace(/[’`]/g,"'").replace(/^[^a-zà-ÿœ0-9]+|[^a-zà-ÿœ0-9]+$/g,"");
  if(!w)return [];
  var out=[];
  spoken(w,fr).forEach(function(x){
    x=x.replace(/[^a-zà-ÿœ'\-]/g,"");if(!x)return;
    if(fr)x.split("-").forEach(function(y){if(y)out=out.concat(frWord(y))});
    else x.split("-").forEach(function(y){if(y)out=out.concat(enWord(y))});
  });
  return out;
}

/* ---------- a word's phonemes laid out in time ---------- */
/* returns segments {s,e,v,k,ph,vowel} filling [start,end] */
function layout(phs,start,end,cfg){
  var segs=[],total=0,i,parts=[];
  for(i=0;i<phs.length;i++){
    var p=PH[phs[i]];if(!p)continue;
    var len=p[2]*(p[3]?cfg.vowelHold:1);
    if(p[4]!==undefined){parts.push({v:p[0],k:p[1],len:len*.58,ph:phs[i],vowel:1});parts.push({v:p[4],k:.7,len:len*.42,ph:phs[i],vowel:1})}
    else parts.push({v:p[0],k:p[1],len:len,ph:phs[i],vowel:p[3]?1:0});
  }
  /* neighbours that make the same shape become one longer shape, so the mouth does not flutter */
  var merged=[];
  parts.forEach(function(x){var l=merged[merged.length-1];if(l&&l.v===x.v&&!(x.v===V.MBP&&l.ph!==x.ph&&false)){l.len+=x.len*.8;l.k=Math.max(l.k,x.k);l.vowel=l.vowel||x.vowel}else merged.push(x)});
  merged.forEach(function(x){total+=x.len});
  if(!merged.length||!(end>start))return segs;
  var scale=(end-start)/total,t=start;
  /* when the word is said very fast, the weakest consonants are swallowed rather than flicked through */
  if(scale<.62&&merged.length>2){
    merged=merged.filter(function(x,j){return x.vowel||DOM_LIP[x.v]>=.5||j===0||x.len*scale>=cfg.minShape*.6});
    total=0;merged.forEach(function(x){total+=x.len});scale=(end-start)/total;
  }
  merged.forEach(function(x){var d=x.len*scale;segs.push({s:t,e:t+d,v:x.v,k:x.k,ph:x.ph,vowel:x.vowel});t+=d});
  return segs;
}
function nominal(phs,cfg){var n=0;phs.forEach(function(x){var p=PH[x];if(p)n+=p[2]*(p[3]?cfg.vowelHold:1)});return n}

/* ---------- defaults: every one of these is a calibration control ---------- */
var DEFAULTS={
  offset:0,          /* ms: positive moves the mouth earlier than the sound */
  anticipation:60,   /* ms a shape starts forming before its sound */
  release:75,        /* ms a shape lingers after its sound */
  smoothing:26,      /* ms of smoothing on the lips */
  jawSmoothing:34,   /* ms of smoothing on the jaw */
  jawGain:1,         /* overall jaw opening */
  maxJaw:1,          /* the widest the jaw may open */
  minShape:45,       /* ms: shapes shorter than this are merged or swallowed */
  consonant:1,       /* how firmly consonants (M B P, F V) close */
  vowelHold:1.15,    /* how much of a word's time the vowels take */
  rest:95,           /* ms to relax back to rest in silence */
  silence:.035,      /* voice level under this counts as silence */
  silenceHold:110,   /* ms of silence before the mouth relaxes */
  ampFloor:.5,       /* how much a vowel opens on a quiet syllable (0 = loudness decides everything) */
  ampGain:1,         /* how strongly loudness opens the jaw */
  emotion:1          /* expression intensity (used by the renderer) */
};
var ROUTES={web:0,speaker:0,wired:0,bluetooth:0,unknown:0};

function create(opts){
  opts=opts||{};
  var cfg={},k;for(k in DEFAULTS)cfg[k]=DEFAULTS[k];
  var actors={};          /* per character: {jawGain, maxJaw, wide, round} */
  var routes={},route="web";for(k in ROUTES)routes[k]=ROUTES[k];
  var latency=0;          /* ms from the level's own timestamp to the ear, already included by the caller; shown only */
  var segs=[],words=[],who="",est=false,lastWordsAt=-1e9,chunkEnd=-1e9,tail=null,lang="";
  /* voice level: a ring of (time, value), newest last */
  var LN=512,lt=new Float64Array(LN),lv=new Float32Array(LN),lh=0,ln=0,peak=.12,hasLevel=false,lastLoud=-1e9,lastLevelT=-1e9,env=0,envT=-1e9;
  var follow=null;
  var out={jaw:0,wide:0,round:0,press:0,teeth:0,tongue:0,level:0,talking:false,who:"",word:"",phoneme:"",viseme:"REST",classic:0,mode:"idle"};
  var st={jaw:0,wide:0,round:0,press:0,teeth:0,tongue:0,t:-1e9};
  var diag={chunks:0,estChunks:0,lead:0,late:0,queue:0,pos:0,first:-1e9,lag:0,lagN:0,dropped:0,fps:0,splits:0,resets:0,words:0,gapClamp:0};
  var hist={n:0,plan:new Float32Array(240),voice:new Float32Array(240),t:0};

  function actor(n){return actors[n]||(actors[n]={jawGain:1,maxJaw:1,wide:1,round:1})}
  function clearPlan(){segs.length=0;words.length=0;tail=null;chunkEnd=-1e9}
  function setLang(text){lang=opts.lang||(isFrench(text)?"fr":"en")}

  /* ----- timed words ----- */
  function addWord(text,s,e,isEst){
    if(!(e>s))return;
    var phs=phonemes(text,lang==="fr");if(!phs.length)return;
    var list=layout(phs,s,e,cfg),wi=words.length;
    words.push({text:text,s:s,e:e,est:isEst});diag.words++;
    for(var i=0;i<list.length;i++){list[i].w=wi;segs.push(list[i])}
  }
  function dropFrom(t){while(segs.length&&segs[segs.length-1].s>=t)segs.pop();while(words.length&&words[words.length-1].s>=t)words.pop()}
  var WORD=/[A-Za-zÀ-ÿœŒ0-9'’]/;
  function wordsIn(w,chars,times,end,isEst){
    if(!chars||!chars.length){if(!w){clearPlan();follow=null;who=""}return}
    if(w!==who){clearPlan();who=w}
    follow=null;est=!!isEst;lastWordsAt=+times[0];
    var text=typeof chars==="string"?chars:chars.join("");
    if(!lang||words.length===0)setLang(text);
    var n=chars.length,first=+times[0],i;
    /* pieces of one reply play back to back: a piece that claims to start before the last one ended is moved to its end */
    if(isFinite(chunkEnd)&&first<chunkEnd&&chunkEnd-first<400){var shift=chunkEnd-first;diag.gapClamp++;times=Array.prototype.map.call(times,function(x){return +x+shift});end=+end+shift;first=+times[0]}
    /* a word cut in two by the edge of a piece is put back together */
    var word="",start=0;
    if(tail&&WORD.test(String(chars[0]))&&first-tail.e<180){dropFrom(tail.s);word=tail.text;start=tail.s;diag.splits++}
    tail=null;
    for(i=0;i<=n;i++){
      var ch=i<n?String(chars[i]):" ",t=i<n?+times[i]:+end;
      if(!isFinite(t))continue;
      if(WORD.test(ch)){if(!word)start=t;word+=ch}
      else if(word){addWord(word,start,Math.max(t,start+40),isEst);word=""}
    }
    if(WORD.test(String(chars[n-1]))&&words.length){var lw=words[words.length-1];tail={text:lw.text,s:lw.s,e:lw.e}}
    chunkEnd=+end;
    if(isEst)diag.estChunks++;else diag.chunks++;
    if(segs.length>1600){var cut=segs.length-1200;segs.splice(0,cut)}
    if(words.length>600)words.splice(0,words.length-400);
  }

  /* ----- no times: follow the script by ear ----- */
  function script(w,text){
    if(!text){follow=null;return false}
    if(segs.length&&segs[segs.length-1].e>lastLevelT-400)return false; /* timed words are in charge */
    setLang(text);
    var phrases=[],cur=null,m,re=/[A-Za-zÀ-ÿœŒ0-9'’]+[^A-Za-zÀ-ÿœŒ0-9'’]*/g,clean=String(text).replace(/\[[^\]]*\]/g," ");
    while((m=re.exec(clean))){
      var phs=phonemes(m[0],lang==="fr");if(!phs.length)continue;
      var len=nominal(phs,cfg);
      if(!cur){cur={segs:[],words:[],length:0};phrases.push(cur)}
      var list=layout(phs,cur.length,cur.length+len,cfg);
      for(var i=0;i<list.length;i++){list[i].w=cur.words.length;cur.segs.push(list[i])}
      cur.words.push({text:m[0].replace(/[^A-Za-zÀ-ÿœŒ0-9'’]+$/,""),s:cur.length,e:cur.length+len});
      cur.length+=len+22;
      if(/[.!?,;:…]/.test(m[0]))cur=null;
    }
    if(!phrases.length){follow=null;return false}
    who=w;follow={who:w,phrases:phrases,i:0,off:0,voiced:0,silent:0,over:0,heard:false,rate:follow?follow.rate:1,t:-1e9};
    return true;
  }
  function followNext(F,ph){
    if(F.voiced>120)F.rate=F.rate+(clamp(Math.min(F.off,ph.length)/F.voiced,.6,1.8)-F.rate)*.5;
    F.i++;F.off=0;F.voiced=0;F.over=0;F.heard=false;
  }
  function followStep(now,level){
    var F=follow,dt=F.t<-1e8?0:clamp(now-F.t,0,80);F.t=now;
    var ph=F.phrases[F.i];if(!ph){follow=null;return null}
    if(level>cfg.silence*1.6){
      F.silent=0;F.heard=true;F.off+=dt*F.rate;F.voiced+=dt;
      if(F.off>=ph.length){F.over+=dt;if(F.over>260&&F.i+1<F.phrases.length){followNext(F,ph);ph=F.phrases[F.i]}}
    }else{
      F.silent+=dt;
      if(F.heard&&F.silent>150&&F.off>ph.length*.45){followNext(F,ph);ph=F.phrases[F.i]}
    }
    return ph||null;
  }

  /* ----- voice level ----- */
  function pushLevel(t,v){
    v=clamp(+v||0,0,1);
    lt[lh]=t;lv[lh]=v;lh=(lh+1)%LN;if(ln<LN)ln++;
    hasLevel=true;lastLevelT=t;
    peak=Math.max(peak*.9992,v,.05);
  }
  /* loudness heard at time t (samples may run a little into the future; they are held until their moment) */
  function levelAt(t){
    if(!ln)return 0;
    var best=0,i,idx,found=false;
    for(i=1;i<=ln;i++){
      idx=(lh-i+LN)%LN;
      if(lt[idx]<=t){
        if(t-lt[idx]>140)return 0;
        /* the loudest of the last 30 ms, so one quiet sample between syllables does not snap the jaw shut */
        best=lv[idx];
        for(var j=i+1;j<=ln&&j<i+4;j++){var id2=(lh-j+LN)%LN;if(t-lt[id2]>34)break;if(lv[id2]>best)best=lv[id2]}
        found=true;break;
      }
    }
    return found?best:0;
  }

  /* ----- blend the shapes around time t ----- */
  var acc=new Float64Array(6),wsum=new Float64Array(2),cursor=0;
  function blend(list,t,res){
    var i,c,tA=Math.max(8,cfg.anticipation),tR=Math.max(8,cfg.release),top=-1,topW=0;
    for(c=0;c<6;c++)acc[c]=0;wsum[0]=.02;wsum[1]=.02; /* a faint pull to rest, so with nothing nearby the mouth is at rest */
    /* start a little before the first shape that can still matter */
    if(list===segs){while(cursor<list.length&&list[cursor].e<t-400)cursor++;if(cursor>list.length)cursor=list.length;while(cursor>0&&list[cursor-1].e>=t-400)cursor--}
    var from=list===segs?cursor:0;
    for(i=from;i<list.length;i++){
      var g=list[i];
      if(g.s>t+320)break;
      if(g.e<t-400)continue;
      var d=g.e-g.s,core=Math.min(d*.5,Math.max(d*.2,10)),a=g.s+core*.5,b=g.e-core*.5,w;
      var hard=g.v===V.MBP||g.v===V.FV;
      if(hard){var need=Math.min(cfg.minShape,d+30);if(b-a<need){var mid=(g.s+g.e)/2-Math.min(12,d*.2);a=mid-need/2;b=mid+need/2}}
      if(t<a)w=Math.exp(-(a-t)/(hard?tA*.3:g.vowel?tA:tA*.7));
      else if(t>b)w=Math.exp(-(t-b)/(hard?tR*.28:g.vowel?tR:tR*.7));
      else w=1;
      var kk=g.k*(g.vowel?1:hard?cfg.consonant:Math.min(1,cfg.consonant)),P=POSE[g.v];
      var wl=w*DOM_LIP[g.v]*(hard?cfg.consonant:1)*kk,wj=w*DOM_JAW[g.v]*(hard?cfg.consonant:1)*kk;
      acc[0]+=P[0]*g.k*wj;wsum[1]+=wj;
      for(c=1;c<6;c++)acc[c]+=P[c]*g.k*wl;wsum[0]+=wl;
      if(wl>topW){topW=wl;top=i}
    }
    res.jaw=acc[0]/wsum[1];res.wide=acc[1]/wsum[0];res.round=acc[2]/wsum[0];res.press=acc[3]/wsum[0];res.teeth=acc[4]/wsum[0];res.tongue=acc[5]/wsum[0];
    res.top=top;res.near=topW;
    return res;
  }
  var tgt={jaw:0,wide:0,round:0,press:0,teeth:0,tongue:0,top:-1,near:0};

  function sample(now){
    var t=now+cfg.offset+(routes[route]||0);
    var lvl=hasLevel?levelAt(now):0;
    /* loudness against this voice's own recent peak, so quiet and loud voices both open the mouth */
    var rel=clamp((lvl-cfg.silence)/(peak*.62),0,1),gain=Math.pow(rel,.6);
    if(lvl>cfg.silence)lastLoud=now;
    var quiet=hasLevel&&now-lastLoud>cfg.silenceHold;
    var mode="idle",list=null,tt=t,word="",ph="",vis=0;
    if(follow&&follow.who===who&&!(segs.length&&segs[segs.length-1].e>t-250)){
      var phr=followStep(now,lvl);
      if(phr){list=phr.segs;tt=follow.off;mode="ear"}
    }else if(segs.length&&segs[segs.length-1].e>t-420&&segs[0].s<t+320){list=segs;mode=est?"estimated":"aligned"}
    var talking=false;
    if(list){
      blend(list,tt,tgt);
      if(tgt.top>=0){var g=list[tgt.top];ph=g.ph;vis=tgt.near>.25?g.v:0;var wl=list===segs?words:follow.phrases[follow.i].words;if(wl[g.w])word=wl[g.w].text}
      /* loudness shapes the jaw: a shouted vowel opens wide, a mumbled one barely, and nothing opens in silence */
      var amp=hasLevel?(cfg.ampFloor+(1-cfg.ampFloor)*gain*cfg.ampGain):1;
      tgt.jaw*=amp;
      if(quiet&&(mode!=="aligned"||now-lastLoud>cfg.silenceHold*2)){tgt.jaw=0;tgt.wide*=.3;tgt.round*=.3;tgt.press=0;tgt.teeth=0;tgt.tongue=0;vis=0;ph=""}
      talking=tgt.near>.08&&!quiet;
    }else if(hasLevel&&lvl>cfg.silence&&now-lastLevelT<200){
      /* no words known: the loudness alone moves the jaw */
      mode="level";tgt.jaw=gain*.78*cfg.ampGain;tgt.wide=.18*gain;tgt.round=0;tgt.press=0;tgt.teeth=0;tgt.tongue=0;tgt.top=-1;
      vis=gain>.55?V.AA:gain>.25?V.EH:gain>.06?V.T:0;talking=true;
    }else{tgt.jaw=tgt.wide=tgt.round=tgt.press=tgt.teeth=tgt.tongue=0}
    var A=actors[who];
    var jaw=clamp(tgt.jaw*cfg.jawGain*(A?A.jawGain:1),0,Math.min(cfg.maxJaw,A?A.maxJaw:1));
    /* smoothing that does not depend on the frame rate */
    var dt=st.t<-1e8?16:clamp(now-st.t,0,100);st.t=now;
    var resting=!talking;
    var kj=1-Math.exp(-dt/Math.max(4,resting?cfg.rest*.5:cfg.jawSmoothing)),kl=1-Math.exp(-dt/Math.max(4,resting?cfg.rest*.5:cfg.smoothing));
    /* lips closing for M B P must not be softened away */
    var kp=tgt.press>st.press?Math.max(kl,1-Math.exp(-dt/10)):kl;
    st.jaw+=(jaw-st.jaw)*(jaw<st.jaw&&tgt.press>.5?Math.max(kj,1-Math.exp(-dt/12)):kj);
    st.wide+=(tgt.wide*(A?A.wide:1)-st.wide)*kl;st.round+=(tgt.round*(A?A.round:1)-st.round)*kl;
    st.press+=(tgt.press-st.press)*kp;st.teeth+=(tgt.teeth-st.teeth)*kp;st.tongue+=(tgt.tongue-st.tongue)*kl;
    out.jaw=st.jaw*(1-.85*clamp(st.press,0,1));out.wide=st.wide;out.round=st.round;out.press=st.press;out.teeth=st.teeth;out.tongue=st.tongue;
    out.level=lvl;out.talking=talking;out.who=who;out.word=word;out.phoneme=ph;out.viseme=VIS[vis];out.classic=CLASSIC[vis];out.mode=mode;
    /* diagnostics */
    var ahead=0;if(list===segs){for(var q=segs.length-1;q>=0&&segs[q].s>t;q--)ahead++;diag.pos=segs.length?t-segs[0].s:0}else diag.pos=follow&&list?follow.off:0;
    diag.queue=ahead;
    if(hasLevel&&list){var hi=hist.n%240;hist.plan[hi]=tgt.jaw>0||mode==="ear"?blendOpen(list,tt):0;hist.voice[hi]=rel;hist.n++;hist.t=dt}
    return out;
  }
  var tmp={jaw:0,wide:0,round:0,press:0,teeth:0,tongue:0,top:-1,near:0};
  function blendOpen(list,tt){blend(list,tt,tmp);return tmp.jaw}
  /* how far the planned mouth runs ahead of (+) or behind (-) the sound, from the last four seconds: a guide, not a measurement of the speaker */
  function lag(){
    var n=Math.min(hist.n,240);if(n<90)return null;
    var best=-1e9,bl=0,step=hist.t||16,L,i;
    for(L=-12;L<=12;L++){
      var s=0;
      for(i=0;i<n;i++){var a=(hist.n-1-i+2400)%240,j=i+L;if(j<0||j>=n)continue;var b=(hist.n-1-j+2400)%240;s+=hist.plan[a]*hist.voice[b]}
      if(s>best){best=s;bl=L}
    }
    return Math.round(bl*step);
  }

  return {
    version:VERSION,
    words:function(w,chars,times,end,isEst){
      if(!w){clearPlan();follow=null;who="";return}
      if(typeof chars==="string"){ /* a whole line with only a start and an end: spread the words over it */
        var text=chars,s=+times,e=+end,toks=[],off=0,m,re=/[A-Za-zÀ-ÿœŒ0-9'’]+[^A-Za-zÀ-ÿœŒ0-9'’]*/g;
        if(w!==who){clearPlan();who=w}setLang(text);follow=null;est=true;
        while((m=re.exec(text))){var len=nominal(phonemes(m[0],lang==="fr"),cfg)||60,pause=/[.!?]/.test(m[0])?285:/[,;:]/.test(m[0])?155:22;toks.push({w:m[0],at:off,len:len});off+=len+pause}
        if(!toks.length||!(e>s))return;var k=(e-s)/off;
        toks.forEach(function(x){addWord(x.w,s+x.at*k,s+(x.at+x.len)*k,true)});diag.estChunks++;return;
      }
      var lead=+times[0]-(root.performance&&root.performance.now?root.performance.now():0);
      if(isFinite(lead)){diag.lead=lead;if(lead<-30)diag.late++}
      wordsIn(w,chars,times,end,isEst);
    },
    script:script,
    level:function(t,v){pushLevel(+t,v)},
    levels:function(t0,step,arr){for(var i=0;i<arr.length;i++)pushLevel(t0+i*step,arr[i])},
    sample:sample,
    interrupt:function(){clearPlan();follow=null;lastLoud=-1e9;diag.resets++},
    reset:function(){clearPlan();follow=null;who="";lang="";ln=0;lh=0;hasLevel=false;peak=.12;lastLoud=-1e9;st.jaw=st.wide=st.round=st.press=st.teeth=st.tongue=0;st.t=-1e9;hist.n=0;
      diag.chunks=diag.estChunks=diag.late=diag.splits=diag.words=diag.gapClamp=0},
    speaker:function(){return who},
    pending:function(){return segs.length+(follow?1:0)},
    config:cfg,
    defaults:function(){var o={};for(var k in DEFAULTS)o[k]=DEFAULTS[k];return o},
    actor:actor,actors:function(){return actors},
    route:function(name,ms){if(name!==undefined){route=String(name||"unknown");if(!(route in routes))routes[route]=0}if(ms!==undefined)latency=+ms||0;return {name:route,latency:latency,offset:routes[route]||0}},
    routes:routes,
    /* everything a calibration preset holds */
    preset:function(p){
      if(p===undefined){var o={v:VERSION,cfg:{},actors:{},routes:{}},k;for(k in cfg)o.cfg[k]=cfg[k];for(k in actors)o.actors[k]={jawGain:actors[k].jawGain,maxJaw:actors[k].maxJaw,wide:actors[k].wide,round:actors[k].round};for(k in routes)o.routes[k]=routes[k];return o}
      if(!p||typeof p!=="object")return false;var k2;
      if(p.cfg)for(k2 in DEFAULTS)if(isFinite(p.cfg[k2]))cfg[k2]=+p.cfg[k2];
      if(p.actors)for(k2 in p.actors){var a=actor(k2),b=p.actors[k2]||{};["jawGain","maxJaw","wide","round"].forEach(function(n){if(isFinite(b[n]))a[n]=+b[n]})}
      if(p.routes)for(k2 in p.routes)if(isFinite(p.routes[k2]))routes[k2]=+p.routes[k2];
      return true;
    },
    restore:function(){for(var k in DEFAULTS)cfg[k]=DEFAULTS[k];for(k in actors)delete actors[k];for(k in routes)routes[k]=0},
    diag:function(){return {mode:out.mode,who:who,word:out.word,phoneme:out.phoneme,viseme:out.viseme,level:out.level,queue:diag.queue,pos:Math.round(diag.pos),
      lead:Math.round(diag.lead),late:diag.late,chunks:diag.chunks,estChunks:diag.estChunks,splits:diag.splits,clamped:diag.gapClamp,words:diag.words,resets:diag.resets,
      lag:lag(),route:route,latency:latency,lang:lang,rate:follow?+follow.rate.toFixed(2):null}}
  };
}

var API={version:VERSION,create:create,phonemes:phonemes,visemes:function(word,fr){return phonemes(word,fr).map(function(p){var x=PH[p];return x?VIS[x[0]]+(x[4]!==undefined?">"+VIS[x[4]]:""):"?"})},
  spoken:spoken,isFrench:isFrench,VISEMES:VIS,POSE:POSE,CLASSIC:CLASSIC,DEFAULTS:DEFAULTS};
if(typeof module!=="undefined"&&module.exports)module.exports=API;
root.NorthPoleSpeech=API;
})(typeof window!=="undefined"?window:typeof globalThis!=="undefined"?globalThis:this);
