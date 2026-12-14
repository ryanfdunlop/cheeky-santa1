#!/usr/bin/env python3
"""Turns the North Pole V4 "Christmas Eve and gifts" art pack into the small web files the call page loads.

  python3 tools/build-art.py /path/to/unzipped/pack

Needs Pillow, numpy and opencv-python-headless. Run it from the repository root. What it does:
  * fits each actor's new locked-head mouth and eye sheets onto the head the renderer already draws (once, here,
    by image registration) and keeps only the parts of the face that change, behind a soft mask
  * fits Rudolph's nine head turns onto his existing bust and finds his nose in every pose and flight frame
  * splits the toast sheets so the rows with alcohol are separate files under northpole/adult/
  * shrinks the prop cut-outs to one small file per id, adult ones under northpole/adult/props/
  * shrinks the Christmas Eve sky and sleigh team
The sample voice, the demo page and the full size sheets are never copied."""
import sys, os, json, numpy as np, cv2
from PIL import Image
PACK=sys.argv[1].rstrip('/')+'/'; P=PACK+'northpole/'; R='northpole/'
os.makedirs(R+'adult/props',exist_ok=True); os.makedirs(R+'props',exist_ok=True); os.makedirs(R+'eve',exist_ok=True)
consts={}
def rgba(path): return np.asarray(Image.open(path).convert('RGBA')).astype(np.float32)
def cells(n,d=512):
    im=rgba(P+n); return [im[(i//3)*d:(i//3)*d+d,(i%3)*d:(i%3)*d+d] for i in range(9)]
def oldtile(n,i,mrs=False):
    im=Image.open(R+n).convert('RGBA')
    if mrs:
        r=i//3; box=(416*(i%3)+3,[0,419,835][r],416*(i%3)+3+409,[0,419,835][r]+[411,407,409][r])
    else: box=(i%3*418+2,i//3*418+2,i%3*418+416,i//3*418+416)
    return np.asarray(im.crop(box).resize((418,418),Image.LANCZOS)).astype(np.float32)
def gray(a): return cv2.cvtColor(a[:,:,:3].astype(np.uint8),cv2.COLOR_RGB2GRAY).astype(np.float32)
def save(arr,path,q=86): Image.fromarray(np.clip(arr,0,255).astype(np.uint8)).save(path,'WEBP',quality=q,method=6)

# ---------- faces ----------
FACE={'santa':((215,190),(100,110)),'rusty':((225,185),(85,100)),'mrs':((232,205),(52,62))}
for who in ['santa','rusty','mrs']:
    m=cells(who+'-mouths.png'); e=cells(who+'-eyes.png'); old=oldtile(who+'.webp',0,who=='mrs')
    small=cv2.resize(m[0],(418,418),interpolation=cv2.INTER_AREA)
    mask=np.zeros((418,418),np.uint8); cv2.ellipse(mask,FACE[who][0],FACE[who][1],0,0,360,255,-1)
    W=np.eye(2,3,dtype=np.float32)
    cc,W=cv2.findTransformECC(gray(old),gray(small),W,cv2.MOTION_AFFINE,(cv2.TERM_CRITERIA_EPS|cv2.TERM_CRITERIA_COUNT,400,1e-7),mask,5)
    # W maps old-tile pixels to 418-scaled new pixels; go straight from the 512 px originals
    S=512/418.; W512=W.copy()*S
    def fit(c): return cv2.warpAffine(c,W512,(418,418),flags=cv2.INTER_AREA|cv2.WARP_INVERSE_MAP,borderMode=cv2.BORDER_REPLICATE)
    fm=[fit(c) for c in m]; fe=[fit(c) for c in e]
    def soft(group,src):
        d=np.zeros((418,418),np.float32)
        for k in group: d=np.maximum(d,np.abs(src[k][:,:,:3]-src[0][:,:,:3]).max(axis=2))
        b=(d>20).astype(np.uint8); b=cv2.morphologyEx(b,cv2.MORPH_OPEN,np.ones((3,3),np.uint8))
        n,lab,st,_=cv2.connectedComponentsWithStats(b)
        for j in range(1,n):
            if st[j,4]<40: b[lab==j]=0
        b=cv2.dilate(b,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(25,25)))
        b=cv2.morphologyEx(b,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(41,41)))
        return cv2.GaussianBlur(b.astype(np.float32),(0,0),6)
    am=soft(range(1,9),fm); al=soft(range(1,6),fe); ab=soft(range(6,9),fe)
    def box(a):
        ys,xs=np.nonzero(a>.004); return int(xs.min()),int(ys.min()),int(xs.max())+1,int(ys.max())+1
    bm=box(am); be=box(np.maximum(al,ab))
    cw=max(bm[2]-bm[0],be[2]-be[0]); ch=max(bm[3]-bm[1],be[3]-be[1])
    sheet=np.zeros((ch*2,cw*9,4),np.float32)
    for k in range(9):
        for row,(src,a,b) in enumerate([(fm[k],am,bm),(fe[k],al if k<6 else ab,be)]):
            t=src.copy(); t[:,:,3]=np.minimum(t[:,:,3],a*255)
            crop=t[b[1]:b[3],b[0]:b[2]]; sheet[row*ch:row*ch+crop.shape[0],k*cw:k*cw+crop.shape[1]]=crop
    save(sheet,R+who+'-face.webp',88)
    consts[who]={'mx':bm[0],'my':bm[1],'ex':be[0],'ey':be[1],'cw':cw,'ch':ch}
    print(who,'fit',round(cc,4),consts[who],os.path.getsize(R+who+'-face.webp'))

# ---------- Rudolph ----------
def nose(c):
    r,g,b,a=c[:,:,0],c[:,:,1],c[:,:,2],c[:,:,3]
    msk=((r>170)&(g<70)&(b<70)&(a>200)).astype(np.uint8)
    n,lab,st,cen=cv2.connectedComponentsWithStats(msk)
    j=1+int(np.argmax(st[1:,4])); return [round(float(cen[j][0]),1),round(float(cen[j][1]),1)]
oldr=rgba(R+'rudolph.webp')[0:512,0:512]
t=cells('rudolph-turns.png')
def gm(a): g=gray(a); g[a[:,:,3]<128]=90; return g
W=np.eye(2,3,dtype=np.float32)
mask=np.zeros((512,512),np.uint8); cv2.rectangle(mask,(40,300),(480,511),255,-1)   # the chest and shoulders hold still
cc,W=cv2.findTransformECC(gm(oldr),gm(t[0]),W,cv2.MOTION_AFFINE,(cv2.TERM_CRITERIA_EPS|cv2.TERM_CRITERIA_COUNT,500,1e-7),None,7)
out=np.zeros((512*3,512*3,4),np.float32); noses=[]
for k in range(9):
    f=cv2.warpAffine(t[k],W,(512,512),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP); f[:,:,:3][f[:,:,3]<1]=0
    noses.append(nose(f)); out[(k//3)*512:(k//3)*512+512,(k%3)*512:(k%3)*512+512]=f
save(cv2.resize(out,(1152,1152),interpolation=cv2.INTER_AREA),R+'rudolph-turns.webp',84)
fly=rgba(P+'rudolph-fly.webp'); fly=cv2.resize(fly,(1024,1024),interpolation=cv2.INTER_AREA)
save(fly,R+'rudolph-fly.webp',86)
consts['rudolph']={'fit':round(float(cc),4),'turnNose':noses,'oldNose':nose(oldr),'flyNose':[nose(fly[(i//2)*512:(i//2)*512+512,(i%2)*512:(i%2)*512+512]) for i in range(4)]}
print('rudolph',consts['rudolph'])

# ---------- toasts: kid-safe rows and adult rows are separate files ----------
ROWS={'santa':([0,1],[2]),'mrs':([0],[1,2]),'rusty':([0],[1,2])}
for who,(safe,adult) in ROWS.items():
    full=rgba(P+who+'-cheers.png')
    for rows,path in [(safe,R+'cheers-'+who+'.webp'),(adult,R+'adult/cheers-'+who+'.webp')]:
        save(np.concatenate([full[r*418:r*418+418] for r in rows],axis=0),path,84)

# ---------- props: one small file per id, adult ids kept apart ----------
MORE={'ps5':['playstation'],'switch-2':['nintendo switch','switch two'],'ps5-controller':['playstation controller'],'gta-vi':['grand theft auto','gta'],
 'brick-starship':['lego star wars','lego'],'brick-red-panda':['red panda'],'brick-sports-car':['lego car','sports car'],'yellow-plush':['pokemon plush','pikachu','pokemon'],
 'puppy-house':['bluey'],'giggling-monster':['elmo'],'kpop-doll':['kpop doll','k-pop'],'coal-squishy':['lump of coal squish'],'teddy':['teddy bear'],
 'bicycle':['bike'],'ice-skates':['skates'],'hockey':['hockey stick'],'cocoa':['hot chocolate','hot cocoa'],'candy-canes':['candy cane'],'cookies':['cookie'],
 'turkey':['roast turkey'],'sprouts':['brussels sprouts'],'pudding':['christmas pudding','figgy pudding'],'socks':['pair of socks'],'underwear':['underpants','undies'],
 'sweater':['ugly sweater','christmas sweater'],'baby-doll':['doll that poops','doll in a pink dress'],'coal':['lump of coal'],'trading-cards':['pokemon cards','lorcana'],
 'cards':['uno','deck of cards'],'vr-headset':['virtual reality'],'electric-scooter':['scooter'],'wireless-earbuds':['earbuds','airpods'],'smartwatch':['smart watch'],
 'robot-puppy':['robot dog'],'fart-blaster':['minions fart blaster'],'slime':['gui gui'],'snow-globe':['snowglobe'],'wooden-train':['train set','toy train'],
 'monster-truck':['monster jam truck'],'jack-in-box':['jack in the box'],'hatching-dinosaur':['dinosaur egg','dinosaur'],'tin-robot':['toy robot'],
 'instant-camera':['polaroid'],'drone':[],'skateboard':[],'basketball':[],'soccer':['soccer ball'],'football':[],'baseball':['baseball glove'],'toboggan':['sled'],
 'lip-oil':['lip oil'],'eyeshadow-palette':['eyeshadow'],'nail-art':['nail polish'],'tablet':['ipad'],'folding-phone':['new phone','iphone'],
 'tequila':['tequila shot'],'rum-eggnog':['spiked eggnog'],'wine':['glass of wine'],'beer':['cold beer']}
# everyday words: shown when the cast asks for them by tool, never popped up just because the word was said
QUIET={'gift','sack','bell','tools','letter','cards','speaker','milk','cookies','cocoa','pie','potatoes','handheld','headset','tablet','blush','makeup-bag',
 'homework','game-card','game-credit','console-controller','wine','beer','eggnog','sunset-game','recorder','checkout','football','soccer','hockey','baseball','basketball'}
safe,adult=[],[]
for x in json.load(open(P+'props.json')):
    cat=x['file'][6:-4]; im=Image.open(PACK+'individual/'+cat+'/'+x['id']+'.png').convert('RGBA')
    bb=im.getbbox(); im=im.crop(bb); im.thumbnail((300,300),Image.LANCZOS)
    rec={'id':x['id'],'cat':cat,'say':sorted(set(a.lower() for a in x['aliases']+MORE.get(x['id'],[])),key=lambda s:-len(s))}
    if x['id'] in QUIET: rec['quiet']=1
    if x['id']=='gta-vi': x['adultOnly']=False; rec['min']=1   # Ryan: Rusty's GTA VI gag is for teens and adults, never the little-kid tiers
    if x['adultOnly']: im.save(R+'adult/props/'+x['id']+'.webp','WEBP',quality=82,method=6); adult.append(rec)
    else: im.save(R+'props/'+x['id']+'.webp','WEBP',quality=82,method=6); safe.append(rec)
json.dump(safe,open(R+'props.json','w'),separators=(',',':')); json.dump(adult,open(R+'adult/props.json','w'),separators=(',',':'))
print('props',len(safe),'safe',len(adult),'adult')

# ---------- Christmas Eve ----------
for n,size in [('sky',(720,1280)),('santa',(800,400)),('pair',(1200,600)),('lead',(1200,600))]:
    Image.open(P+'eve/'+n+'.png').convert('RGBA').resize(size,Image.LANCZOS).save(R+'eve/'+n+'.webp','WEBP',quality=84,method=6)
json.dump(consts,open('tools/art-fit.json','w'),indent=1)
