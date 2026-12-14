/* Draw from an absolute clock in seconds. No network or UI dependencies. */
window.EveScene=async function(canvas,root='./'){
 const c=canvas.getContext('2d'), W=720,H=1280, tau=2*Math.PI,{sin,cos,exp}=Math
 const [sky,santa,pair,lead]=await Promise.all(['sky','santa','pair','lead'].map(async n=>{let img=new Image;img.src=root+n+'.webp';await img.decode();return img}))
 const body=[pair,lead].map((im,i)=>{
  let s=document.createElement('canvas');s.width=600;s.height=300
  let g=s.getContext('2d')
  g.clip(new Path2D(i?'M90 0H600V146L450 173Q436 238 386 223L226 216Q137 256 157 167L95 156Z':'M50 30H324V171L260 188L247 218Q245 252 213 242L126 235Q66 260 85 200L50 197Z'))
  g.drawImage(im,0,0,600,300)
  return s
 })
 let seed=631;const rand=()=>((seed=seed*16807%2147483647)/2147483647)
 const stars=Array.from({length:210},()=>[rand()*W,rand()*750,rand()*tau,rand()*1.5])
 const flakes=Array.from({length:185},()=>[rand()*W,rand()*H,rand()*tau,rand()**2])
 function glow(x,y,r,col,a){
  let g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba('+col+','+a+')');g.addColorStop(1,'rgba('+col+',0)');c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
 }
 function dot(x,y,r,col){c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,tau);c.fill()}
 function leg(front,far,p,light){
  // Shoulder/hip, knee or hock, fetlock and hoof. Opposite pairs lead slightly.
  let u=(1+cos(p+(far?.88:0)+(front?0:.64)))/2
  let x=front?224:108,y=front?223:218
  let a=front?1.09-1.28*u:1.08+1.63*u,b=front?2.77-2.30*u:1.99+.56*u+.38*sin(p)
  let x1=x+54*cos(a),y1=y+54*sin(a),x2=x1+45*cos(b),y2=y1+45*sin(b)
  let color=far?'#231923':'#603726'
  function bone(x,y,X,Y,w,col){c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()}
  bone(x,y,x1,y1,22,color);bone(x1,y1,x2,y2,14,color)
  if(!far){bone(x,y-8,x1,y1-8,4,light);bone(x1,y1-5,x2,y2-5,3,light)}
  bone(x2,y2,x2+10*cos(b),y2+10*sin(b),16,'#1c1421')
 }
 return function draw(seconds,duration=16){
 const t=Math.max(0,+seconds||0),u=Math.min(1,t/duration),near=Math.max(0,sin(Math.PI*u))**1.35
 c.setTransform(canvas.width/W,0,0,canvas.height/H,0,0)
 c.drawImage(sky,0,0,W,H)
 c.save();c.globalCompositeOperation='screen'
 for(let k=0;k<2;k++){
 for(let x=0;x<W;x+=4){
 let y=185+k*330-.24*x+38*sin(x*.008+t*.5+k)+10*sin(x*.026+t*.7)
 let h=85+50*sin(x*.012+t*.68)+25*sin(.08*x+t)
 let g=c.createLinearGradient(0,y-h,0,y+30)
 let color=k?'82,192,232':'57,237,193'
 let power=(.11+.075*sin(.011*x+t*.9))*(.84+.16*sin(x*.21+t))
 g.addColorStop(0,'rgba('+color+',0)');g.addColorStop(.8,'rgba('+color+','+power+')');g.addColorStop(1,'rgba('+color+',0)')
 c.fillStyle=g;c.fillRect(x,y-h,4,h+30)
 }}
 for(let [x,y,p,r] of stars){let a=(.5+.5*cos(t*2+p+x))**4;dot(x,y,r,'rgba(255,244,211,'+a+')');if(r>1.25)glow(x,y,7,'170,213,255',a*.46)}
 for(let [x,y] of [[64,905],[35,994],[107,1069],[279,999],[614,999],[525,1054],[397,1017],[263,1036],[204,975],[493,1025]])glow(x,y,22,'255,164,45',.18+.18*sin(3*t+x))
 glow(482,321,150,'255,222,158',.09+.05*cos(t*1.7))
 let sx=-170+1060*u,sy=393-117*u-10*sin(u*Math.PI)+7*sin(1.4*t)
 let scale=.091+.192*near
 let moon=exp(-(((sx-482)/143)**2)),pulse=.65+.35*sin(6*t)
 glow(sx,sy,104,'255,221,142',.11*near)
 for(let j=0;j<47;j++){let a=(t*.59+j/47)%1;dot(sx-scale*800-130*a,sy+scale*92+42*a*sin(j*83)+20*a,near*(1-a)*1.9,'rgba(255,225,151,'+(1-a)*.79+')')}
 c.restore()
 c.save();c.translate(sx,sy);c.rotate(-.105+.022*sin(t));c.scale(scale,scale);c.lineCap='round'
 const step=t*tau*1.49
 const team=[]
 for(let i=0;i<9;i++){
 let j=i>>1,far=i%2===0&&i!==8,p=step-i*.57
 let x=-465+301*j+(far?78:0),y=(far?-29:25)+9*sin(p*2)+5*sin(p)
 if(i===8){x=775;y=-21+10*sin(p*2)}
 team.push({x,y,p,far})
 }
 for(let side=0;side<2;side++){
 c.strokeStyle=side?'#e7b066':'#412133';c.lineWidth=side?2.2:4;c.beginPath();c.moveTo(-684,-8)
 for(let i=side;i<=8;i+=2){let {x,y}=team[i];c.quadraticCurveTo(x-112,y+34,x,y)}
 if(side)c.lineTo(team[8].x,team[8].y);c.stroke()
 }
 c.drawImage(santa,-994,-116+5*sin(step),400,200)
 for(let i=0;i<9;i++){
 let {x,y,p,far}=team[i],red=i===8
 c.save();c.translate(x,y);c.rotate(.052*sin(p));let z=red?.86:far?.81:.92;c.scale(z,z);c.translate(-183,-204)
 let edge=moon>.4?'#fff3ce':'#d39a59'
 if(far)c.globalAlpha=.89
 for(let back of [true,false])for(let front of [true,false])leg(front,back,p,edge)
 if(red)c.drawImage(body[1],-9,86,338,171)
 else c.drawImage(body[0],0,0)
 c.globalCompositeOperation='screen'
 glow(163,172,87,'255,219,149',.13+.46*moon)
 if(red){
 glow(320,137,94,'255,14,4',pulse*.88);glow(320,137,44,'255,20,0',.96)
 dot(321,137,12,'#ff1608');dot(321,136,5+pulse*2,'#fff3b7')
 glow(268,145,46,'255,42,8',pulse*.47)
 }
 c.restore()
 }
 c.restore()
 for(let [x,y,p,r] of flakes){
 let X=(x+t*(7+13*r)+13*sin(t*.7+p)+W)%W,Y=(y+t*(16+66*r))%H
 dot(X,Y,.55+2*r,'rgba(236,246,255,'+(.18+.46*r)+')')
 }
 }
}
