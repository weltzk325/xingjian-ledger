# 抠绿底，生成网页与安卓各尺寸图标
import sys, random
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
src,pub,res=sys.argv[1:4]
im=np.asarray(Image.open(src).convert('RGB')).astype(float)/255
r,g,b=im[...,0],im[...,1],im[...,2]
a=np.clip(1-np.clip(g-np.maximum(r,b),0,1)/.9,0,1); a=np.clip((a-.3)/.62,0,1)
edge=np.asarray(Image.fromarray((a*255).astype(np.uint8)).filter(ImageFilter.MinFilter(7)))/255.<.99
out=im.copy(); out[...,1]=np.where(edge,np.minimum(g,np.maximum((r+b)/2*1.03+.01,r*.86*(r>.45))),g)
art=Image.fromarray((np.dstack([out,a])*255+.5).astype(np.uint8)); art=art.crop(art.getchannel('A').point(lambda v:255*(v>20)).getbbox()); print('art',art.size)
def fit(n,k):
    s=n*k/max(art.size); x=art.convert('RGBa').resize((round(art.width*s),round(art.height*s)),Image.LANCZOS).convert('RGBA')
    c=Image.new('RGBA',(n,n)); c.paste(x,((n-x.width)//2,(n-x.height)//2)); return c
def back(n):
    y=np.linspace(0,1,n)[:,None]; x=np.linspace(0,1,n)[None,:]; t=np.clip((y*.8+x*.2),0,1)[...,None]
    A,B,C=[np.array(c,float) for c in((0x3a,0x33,0x66),(0x8d,0x7c,0xc9),(0xf0,0xb9,0xcf))]
    m=np.where(t<.62,A+(B-A)*(t/.62),B+(C-B)*((t-.62)/.38)); im=Image.fromarray(np.broadcast_to(m,(n,n,3)).astype(np.uint8)).convert('RGBA')
    big=Image.new('RGBA',(n*4,n*4)); d=ImageDraw.Draw(big); random.seed(5)
    for _ in range(46):
        u,v,q=random.random(),random.random()*.8,random.choice([.0022,.003,.0042]); p=n*4
        d.ellipse([(u-q)*p,(v-q)*p,(u+q)*p,(v+q)*p],fill=random.choice(['#fff6dcb0','#e5dbffb0','#ffd9ebb0']))
    im.alpha_composite(big.resize((n,n),Image.LANCZOS)); return im
def shadow(front,n):
    s=Image.new('RGBA',(n,n),(35,24,70,0)); s.putalpha(front.getchannel('A').filter(ImageFilter.GaussianBlur(n*.018)).point(lambda v:int(v*.42))); c=Image.new('RGBA',(n,n)); c.paste(s,(0,round(n*.016)),s); c.alpha_composite(front); return c
# 安卓自适应图标：108dp 画布，主体放在中间 66dp 的安全圆内
shadow(fit(432,.49),432).save(res+'/mipmap-xxxhdpi/icon_front.png',optimize=True); back(432).convert('RGB').save(res+'/mipmap-xxxhdpi/icon_back.png',optimize=True)
for n in(180,192,512):
    c=back(n*2); c.alpha_composite(shadow(fit(n*2,.76),n*2)); c.convert('RGB').resize((n,n),Image.LANCZOS).save(f'{pub}/icon-{n}.png',optimize=True)
fit(128,.98).save(pub+'/mark.webp',quality=92,method=6)
p=Image.new('RGB',(1000,300),(240,238,245)); x=10
f=back(432); f.alpha_composite(Image.open(res+'/mipmap-xxxhdpi/icon_front.png')); f=f.crop((72,72,360,360))
for shape in('circle','round'):
    m=Image.new('L',(288*4,)*2); d=ImageDraw.Draw(m); d.ellipse([0,0,1151,1151],fill=255) if shape=='circle' else d.rounded_rectangle([0,0,1151,1151],300,fill=255); p.paste(f.convert('RGB'),(x,6),m.resize((288,288),Image.LANCZOS)); x+=300
for n in(96,48): i=Image.open(pub+'/icon-192.png').resize((n,n),Image.LANCZOS); p.paste(i,(x,20)); x+=n+14
w=Image.open(pub+'/mark.webp');
for q,bg in enumerate(((33,29,49),(250,246,239))): p.paste(bg,(x,20+q*130,x+130,140+q*130)); t=w.resize((60,60),Image.LANCZOS); p.paste(t,(x+30,50+q*130),t)
p.save(sys.argv[4])
