#!/usr/bin/env python3
"""技能圖示產生器：每個元素一種外框、一套顏色；一個技能一張圖，輸出 character/skills/icons/<元素>-<代號>.webp（192 px）
用法：python3 character/tools/skill_icons.py [預覽圖路徑]（需要 playwright）
新技能：在對應元素加一段 I["元素-代號"] = ...，再到 character/skills/skills.js 的技能填 ico: "代號"
設計規則：畫的就是技能效果、一張只講一件事、深色粗外線、縮到 44 px 還分得出來
"""
import math,random
R=random.Random(7); pi=math.pi
pt=lambda P:' '.join('%.1f,%.1f'%p for p in P)
def pol(P,f,s=None,w=0,x=''): return f'<polygon points="{pt(P)}" fill="{f}"'+(f' stroke="{s}" stroke-width="{w}" stroke-linejoin="round"' if s else '')+f' {x}/>'
def path(d,f='none',s=None,w=0,x=''): return f'<path d="{d}" fill="{f}"'+(f' stroke="{s}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"' if s else '')+f' {x}/>'
OUT='#1d1410'
def crystal(x,y,w,h,t=0,g=('#eafff0','#7df0a8','#2fc46e','#0f7f46')):
    """六角晶柱：底部中心 (x,y)、寬 w、高 h、傾斜 t 度"""
    a=w/2; tip=h; sh=h*.74
    P=dict(l=[(-a,0),(-a,-sh),(-a*.35,-sh*.9),(-a*.35,0)],m=[(-a*.35,0),(-a*.35,-sh*.9),(a*.45,-sh*.93),(a*.45,0)],r=[(a*.45,0),(a*.45,-sh*.93),(a,-sh),(a,0)],tl=[(-a,-sh),(0,-tip),(-a*.35,-sh*.9)],tm=[(-a*.35,-sh*.9),(0,-tip),(a*.45,-sh*.93)],tr=[(a*.45,-sh*.93),(0,-tip),(a,-sh)])
    return f'<g transform="translate({x} {y}) rotate({t})">'+pol([(-a,0),(-a,-sh),(0,-tip),(a,-sh),(a,0)],g[2],OUT,7)+pol(P['l'],g[1])+pol(P['m'],g[2])+pol(P['r'],g[3])+pol(P['tl'],g[0])+pol(P['tm'],g[1])+pol(P['tr'],g[2])+'</g>'
ST=('#e2c39a','#b98d5f','#8a6140','#5b3c27')
def rock(x,y,s,t=0,g=ST,moss=True):
    o=[(-50,8),(-38,-28),(-8,-46),(30,-38),(50,-6),(40,28),(6,42),(-34,34)]; c=(-6,-8); d=(16,6)
    b=f'<g transform="translate({x} {y}) rotate({t}) scale({s})">'+pol(o,g[2],OUT,7/s)
    b+=pol([o[0],o[1],c],g[1])+pol([o[1],o[2],c],g[0])+pol([o[2],o[3],d,c],g[1])+pol([o[3],o[4],d],g[2])+pol([o[4],o[5],d],g[3])+pol([o[5],o[6],d],g[3])+pol([o[6],o[7],c,d],g[2])+pol([o[7],o[0],c],g[2])
    if moss: b+=path('M-38 -28L-8 -46L30 -38L36 -30Q26 -20 16 -27Q8 -14 -4 -26Q-16 -14 -24 -24Q-32 -16 -40 -20Z','#5fce74')+path('M-34 -27L-8 -42L24 -36',s='#b9f7b0',w=4)
    return b+'</g>'
def glow(x,y,r,c='#5dffa0',o=.9): return f'<circle cx="{x}" cy="{y}" r="{r}" fill="url(#gl)" opacity="{o}"/>'
def el(x,y,a,b,s,w,x2=''): return f'<ellipse cx="{x}" cy="{y}" rx="{a}" ry="{b}" fill="none" stroke="{s}" stroke-width="{w}" {x2}/>'
DEF='''<defs><radialGradient id="bg" cx=".5" cy=".42" r=".65"><stop offset="0" stop-color="#2f8f5c"/><stop offset=".55" stop-color="#14523a"/><stop offset="1" stop-color="#08261d"/></radialGradient><radialGradient id="gl"><stop offset="0" stop-color="#f2fff2"/><stop offset=".3" stop-color="#8dffb6" stop-opacity=".85"/><stop offset="1" stop-color="#3dff9a" stop-opacity="0"/></radialGradient><linearGradient id="rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8b184"/><stop offset=".5" stop-color="#8f6642"/><stop offset="1" stop-color="#4b301e"/></linearGradient><radialGradient id="orb" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#f4fff0"/><stop offset=".28" stop-color="#9dffb9"/><stop offset=".62" stop-color="#27c46c"/><stop offset="1" stop-color="#07613a"/></radialGradient><linearGradient id="gr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a5784f"/><stop offset="1" stop-color="#4a2f1e"/></linearGradient><clipPath id="c"><circle cx="128" cy="128" r="106"/></clipPath></defs>'''

rays=lambda x,y,n,r0,r1,w,c,o=1,ph=0: ''.join(pol([(x+r0*math.cos(a-w),y+r0*math.sin(a-w)),(x+r1*math.cos(a),y+r1*math.sin(a)),(x+r0*math.cos(a+w),y+r0*math.sin(a+w))],c,None,0,f'opacity="{o}"') for a in [ph+k*2*pi/n for k in range(n)])
# ---------- 外框 ----------
FR=dict(
 earth=dict(rim=('#d8b184','#8f6642','#4b301e'),bg=('#2f8f5c','#14523a','#08261d'),gl=('#f2fff2','#8dffb6','#3dff9a')),
 water=dict(rim=('#9fe6f5','#2f86c9','#123f82'),bg=('#1f7fc0','#0d3f86','#061b45'),gl=('#f4ffff','#8fe9ff','#36b6ff')),
 fire=dict(rim=('#7a4a3a','#3f2420','#1c0f10'),bg=('#d8481c','#7d1712','#2c0709'),gl=('#fffbe0','#ffc24a','#ff5a1f')),
 wind=dict(rim=('#ffffff','#b5dbe6','#6b9fb8'),bg=('#5cc3cf','#2b7f9c','#123f5c'),gl=('#ffffff','#d5fbff','#8deaf2')),
 light=dict(rim=('#fff6c8','#f0bf4a','#a86a17'),bg=('#f7b83e','#b8661c','#4a230c'),gl=('#ffffff','#fff3b0','#ffd34d')))
FLAME='M0 0C-34 0 -46 -30 -28 -58C-22 -42 -12 -44 -13 -56C-15 -80 4 -96 12 -112C13 -88 42 -70 42 -34C42 -12 24 0 0 0Z'
DROP='M0 -40C18 -12 26 0 26 14A26 26 0 0 1 -26 14C-26 0 -18 -12 0 -40Z'
FEATHER='M0 34C-6 20 -20 6 -16 -14C-14 -28 -4 -38 6 -44C16 -30 20 -12 12 6C8 18 2 24 0 34Z'
def tr(x,y,s=1,t=0): return f'transform="translate({x:.1f} {y:.1f}) rotate({t:.1f}) scale({s})"'
def flame(x,y,s,t=0,c=('#ff5a1f','#ffb02e','#fff3b0'),o=OUT): return f'<g {tr(x,y,s,t)}>'+path(FLAME,c[0],o,7/s)+f'<g transform="translate(1 -4) scale(.68)">{path(FLAME,c[1])}</g><g transform="translate(2 -6) scale(.36)">{path(FLAME,c[2])}</g></g>'
def drop(x,y,s,t=0,c=('#3fb4f0','#d8f8ff')): return f'<g {tr(x,y,s,t)}>'+path(DROP,c[0],OUT,6/s)+path('M-13 12Q-13 0 -5 -14',s=c[1],w=8)+'</g>'
def feather(x,y,s,t=0,c=('#f4feff','#8fd6e4')): return f'<g {tr(x,y,s,t)}>'+path(FEATHER,c[0],OUT,6/s)+path('M0 32Q-4 0 6 -40',s=c[1],w=4)+path('M-2 8L-13 -4M-1 -6L-12 -20M0 10L11 0M1 -6L14 -16',s=c[1],w=3)+'</g>'
def starP(x,y,R,r,n=4,o=-pi/2): return [(x+(R if i%2==0 else r)*math.cos(o+i*pi/n),y+(R if i%2==0 else r)*math.sin(o+i*pi/n)) for i in range(n*2)]
def star(x,y,R,r=None,n=4,c='#fffbe0',s=OUT,w=5): return pol(starP(x,y,R,r or R*.36,n),c,s,w)
def ring(f,n=6,r=113): return ''.join(f(128+r*math.cos(-pi/2+i*2*pi/n),128+r*math.sin(-pi/2+i*2*pi/n),i*360/n) for i in range(n))
def frame(e,body):
    F=FR[e]; g=lambda id,c,o='': f'<radialGradient id="{id}" {o}>'+c+'</radialGradient>'
    d=DEF.replace('#2f8f5c',F['bg'][0]).replace('#14523a',F['bg'][1]).replace('#08261d',F['bg'][2]).replace('#f2fff2',F['gl'][0]).replace('#8dffb6',F['gl'][1]).replace('#3dff9a',F['gl'][2]).replace('#d8b184',F['rim'][0]).replace('#8f6642',F['rim'][1]).replace('#4b301e',F['rim'][2])
    A=lambda n,o=0:[o+k*2*pi/n for k in range(n)]; P=lambda r,a:(128+r*math.cos(a),128+r*math.sin(a)); cut=gem=''
    if e=='earth':
        cut=''.join(path('M%.1f %.1fL%.1f %.1f'%(*P(107,a),*P(120,a+.05)),s='#3b2415',w=3) for a in A(18,.12))
        def h(x,y,t):
            a=math.radians(t-90); H=[(x+11*math.cos(a+k*pi/3),y+11*math.sin(a+k*pi/3)) for k in range(6)]; return pol(H,'#2fc46e',OUT,4)+pol([H[1],H[2],H[3],(x,y)],'#b7ffcc')
        gem=ring(h)
    elif e=='water':
        cut=path('M'+' '.join('%.1f,%.1f'%P(113.5+3.6*math.sin(a*24),a) for a in A(360))+'Z',s='#e8fbff',w=3.2,x='opacity=".9"'); gem=ring(lambda x,y,t:drop(x,y,.36,t))
    elif e=='fire':
        z=lambda a:'M%.1f %.1fL%.1f %.1fL%.1f %.1fL%.1f %.1f'%(*P(108,a),*P(114,a+.05),*P(112,a+.1),*P(120,a+.15)); cut=''.join(path(z(a),s='#ff8a2a',w=4)+path(z(a),s='#ffe08a',w=1.6) for a in A(18,.1)); gem=ring(lambda x,y,t:flame(x+4*math.sin(math.radians(-t)),y+9*math.cos(math.radians(t)),.23,t))
    elif e=='wind':
        cut=''.join(path('M%.1f %.1fA114 114 0 0 1 %.1f %.1f'%(*P(r,a),*P(r,a+.62)),s=c,w=3.4) for a in A(6,.2) for r,c in ((116,'#4d8ba6'),(111,'#ffffff'))); gem=ring(lambda x,y,t:feather(x,y,.36,t+18))
    else:
        cut=''.join(pol([P(108,a-.07),P(121,a),P(108,a+.07)],'#fffbe0','#a86a17',1.5) for a in A(30)); gem=ring(lambda x,y,t:star(x,y,14,6,4,'#fffef0',OUT,4))
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">{d}<circle cx="128" cy="128" r="124" fill="{OUT}"/><circle cx="128" cy="128" r="120" fill="url(#rim)"/>{cut}<circle cx="128" cy="128" r="108" fill="{OUT}"/><g clip-path="url(#c)"><circle cx="128" cy="128" r="106" fill="url(#bg)"/>{body}</g>{gem}</svg>'
I={}
# ---------- 地 ----------
# 1 能量球
b=glow(136,120,112,o=.75)
for k,(r,w) in enumerate(((92,10),(78,6))): b+=path(f'M{128-r} {190-k*16}Q{128} {214-k*20} {128+r*.6:.0f} {150-k*10}',s=('#36d67e','#c9ffd8')[k],w=w,x='opacity=".8"')
b+=f'<circle cx="138" cy="114" r="56" fill="url(#orb)" stroke="{OUT}" stroke-width="7"/>'
b+=pol([(138,76),(170,95),(170,133),(138,152),(106,133),(106,95)],'none','#eafff0',5,'opacity=".75"')+path('M138 76V152M106 95L170 133M170 95L106 133',s='#eafff0',w=3.5,x='opacity=".5"')
b+=path('M106 86Q118 68 140 66',s='#fff',w=9,x='opacity=".9"')
for x,y,s,t in ((58,150,.42,20),(84,196,.36,70),(204,172,.34,-30),(70,74,.3,130),(208,62,.26,10)): b+=rock(x,y,s,t,moss=False)
I['earth-energy']=b
# 2 瞬移：披斗篷的身影往前衝，後面兩道殘影
def man(x,f,op,st=None): return f'<g transform="translate({x} 0)" opacity="{op}">'+path('M150 50a25 25 0 1 1 -1 0ZM138 98Q160 92 172 104L196 128Q202 138 192 142L166 126L160 148L186 176L188 214Q180 224 168 216L164 184L136 162L112 190L78 204Q66 202 70 190L98 174L120 132Q92 150 56 146Q96 128 138 98Z',f,st,7 if st else 0)+'</g>'
b=glow(168,130,100,o=.55)+man(-72,'#2fc46e',.35)+man(-38,'#6df0a0',.6)+man(8,'#f3fff0',1,OUT)
for y,x1,x2 in ((86,28,84),(166,20,62),(212,40,96)): b+=path(f'M{x1} {y}H{x2}',s='#a8ffc6',w=7,x='opacity=".85"')
for x,y,t in ((52,112,80),(40,196,100),(96,60,70)): b+=crystal(x,y,16,34,t)
I['earth-blink']=b
# 3 範圍魔法：地面裂開、岩刺沖出
b=glow(128,170,120,o=.8)+f'<ellipse cx="128" cy="196" rx="104" ry="36" fill="url(#gr)" stroke="{OUT}" stroke-width="7"/>'+f'<ellipse cx="128" cy="192" rx="70" ry="19" fill="#c8ffd6"/>'
BR=('#f0d4ab','#c79a69','#8f6542','#5a3a25')
b+=crystal(76,196,42,96,-24,BR)+crystal(182,196,42,92,24,BR)+crystal(128,200,62,166,0,BR)+crystal(100,206,32,84,-12)+crystal(158,206,32,80,13)
b+=path('M20 206L52 200L40 218M236 204L206 202L218 220M128 214L120 232L134 244',s='#7dffab',w=7)
for x,y,s,t in ((48,80,.26,20),(206,76,.28,60),(190,46,.18,0),(62,46,.17,90)): b+=rock(x,y,s,t,moss=False)
I['earth-area']=b
# 4 大地藍圖：等角格線＋升起的土塊
def iso(x,y,z=0): return (128+(x-y)*30,172+(x+y)*16-z*32)
b=glow(128,150,110,o=.5)
for k in range(-3,4): b+=pol([iso(k,-3),iso(k,3)],'none','#7dffb0',4,'opacity=".85"')+pol([iso(-3,k),iso(3,k)],'none','#7dffb0',4,'opacity=".85"')
q=1.15;z=2.5
b+=pol([iso(-q,q),iso(q,q),iso(q,q,z),iso(-q,q,z)],'#a5784f',OUT,7)+pol([iso(q,q),iso(q,-q),iso(q,-q,z),iso(q,q,z)],'#69452d',OUT,7)
b+=pol([iso(-q,q,z),iso(q,q,z),iso(q,q,z-.5),iso(-q,q,z-.5)],'#4fc566')+pol([iso(q,q,z),iso(q,-q,z),iso(q,-q,z-.5),iso(q,q,z-.5)],'#2d8f49')
b+=pol([iso(-q,-q,z),iso(q,-q,z),iso(q,q,z),iso(-q,q,z)],'#8bf08f',OUT,7)
b+=path('M106 168l12 6M112 184l8 4M148 176l12 -6M154 158l9 -5',s='#e2c39a',w=5,x='opacity=".6"')
b+=pol([(128,24),(156,56),(139,56),(139,84),(117,84),(117,56),(100,56)],'#f4fff0',OUT,7)
I['earth-blueprint']=b
# 5 巨岩搬運：浮起的巨石
b=glow(128,196,90,o=.95)+el(128,204,78,20,'#d8ffe2',8)+el(128,204,52,12,'#5cf59a',6)
for x in (74,102,154,182): b+=path(f'M{x} 196V{166 if x in(74,182) else 176}',s='#a8ffc6',w=8,x='opacity=".85"')
b+=rock(128,100,1.42,-6)+path('M96 112l18 16l-6 14M152 82l12 14',s='#4b301e',w=6)
b+=path('M44 176Q14 118 56 62M212 176Q242 118 200 62',s='#7dffb0',w=9)+pol([(62,48),(68,78),(42,66)],'#7dffb0')+pol([(194,48),(188,78),(214,66)],'#7dffb0')
for x,y,s in ((50,204,.2),(206,206,.2)): b+=rock(x,y,s,40,moss=False)
I['earth-boulder']=b
# 6 不動明王陣：六角法陣、蓮瓣、中央盾
def hexa(r,o=0,c=(128,128)): return [(c[0]+r*math.cos(o+k*pi/3),c[1]+r*math.sin(o+k*pi/3)) for k in range(6)]
b=glow(128,128,118,o=.6)+f'<circle cx="128" cy="128" r="94" fill="none" stroke="#ffe08a" stroke-width="6"/>'+f'<circle cx="128" cy="128" r="82" fill="none" stroke="#ffe08a" stroke-width="3" stroke-dasharray="10 8"/>'
for k in range(6): b+=f'<g transform="rotate({k*60} 128 128)">'+path('M128 40Q162 68 128 112Q94 68 128 40Z','#2fc46e',OUT,6)+path('M128 52Q146 70 128 96Q110 70 128 52Z','#b7ffcc')+'</g>'
b+=pol(hexa(52),'#8f6542',OUT,7)+pol(hexa(42),'#d8b184')+path('M128 92L158 102V128Q156 152 128 166Q100 152 98 128V102Z','#ffd76a',OUT,7)+path('M128 101V156Q149 144 150 126V108Z','#e09a2c')+path('M128 112L142 128L128 146L114 128Z','#f4fff0',OUT,4)
I['earth-array']=b
# 7 大地脈衝：震碎地面的環
b=glow(128,150,110,o=.6)
for a,c,w in ((104,'#2fc46e',9),(76,'#7dffab',10),(46,'#e6ffec',10)): b+=el(128,164,a,a*.42,OUT,w+7)+el(128,164,a,a*.42,c,w)
b+=path('M128 164L98 184L104 200L76 222M128 164L164 186L158 204L186 222M128 164L176 156L196 166L226 156M128 164L82 154L62 164L30 154',s=OUT,w=13)+path('M128 164L98 184L104 200L76 222M128 164L164 186L158 204L186 222M128 164L176 156L196 166L226 156M128 164L82 154L62 164L30 154',s='#f4ffe0',w=5)
b+=pol([(108,30),(148,30),(148,84),(174,84),(128,146),(82,84),(108,84)],'#e2c39a',OUT,7)+pol([(128,30),(148,30),(148,84),(174,84),(128,146)],'#a5784f')+pol([(108,30),(148,30),(148,44),(108,44)],'#7dffab')
for x,y,s,t in ((56,98,.3,20),(200,98,.32,60),(38,60,.2,0),(216,56,.18,30)): b+=rock(x,y,s,t,moss=False)
I['earth-pulse']=b
# 8 厚土庇護壁：一圈晶柱圍著中央的治療光
b=glow(128,150,110,o=.6)
for x,h,t in ((60,116,-9),(94,140,-4),(162,140,4),(196,116,9),(128,152,0)): b+=crystal(x,178,40,h,t)
b+=glow(128,150,64)+path('M112 112H144V136H168V168H144V192H112V168H88V136H112Z','#f7fff2',OUT,8)+path('M120 120H136V144H160V152H136',s='#8df0ad',w=0)
b+=crystal(44,222,46,74,-10,BR)+crystal(212,222,46,74,10,BR)+crystal(88,232,44,48,-4,BR)+crystal(168,232,44,48,4,BR)+crystal(128,238,44,40,0,BR)
I['earth-wall']=b

def orbC(a,b,c,d): return f'<radialGradient id="o2" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="{a}"/><stop offset=".3" stop-color="{b}"/><stop offset=".65" stop-color="{c}"/><stop offset="1" stop-color="{d}"/></radialGradient>'
def rush(c1,c2,c3,body): return glow(168,130,100,o=.6)+man(-72,c1,.4)+man(-38,c2,.65)+body+man(8,c3,1,OUT)
# ---------- 水 ----------
b=orbC('#ffffff','#9ff0ff','#2b9be6','#0b3f94')+glow(136,120,112,o=.7)
for r,w,c in ((98,11,'#36b6ff'),(82,6,'#dffaff')): b+=path(f'M{128-r} 172Q{120} {240-(98-r)} {136+r*.72:.0f} 158Q{150+r*.6:.0f} 130 {138+r*.62:.0f} 104',s=c,w=w,x='opacity=".9"')
b+=f'<circle cx="134" cy="114" r="56" fill="url(#o2)" stroke="{OUT}" stroke-width="7"/>'+path('M94 128Q112 104 134 122T176 114M100 144Q120 122 140 138T172 134',s='#e6fcff',w=6,x='opacity=".85"')+path('M102 86Q114 68 136 66',s='#fff',w=9,x='opacity=".95"')
for x,y,q,t in ((52,110,.46,-20),(76,58,.34,10),(204,64,.42,20),(214,196,.34,150),(62,206,.32,200)): b+=drop(x,y,q,t)
I['water-energy']=b
I['water-blink']=rush('#2b9be6','#7fe0ff','#f2feff',''.join(path(f'M{x} {y}q14 -14 28 0t28 0t28 0',s='#b9f2ff',w=7) for x,y in ((18,90),(10,156),(30,218)))+drop(58,118,.34,70)+drop(96,56,.3,60)+drop(104,216,.28,80))
b=glow(150,110,110,o=.55)+path('M6 236C16 128 74 48 156 50C206 52 232 88 220 124C208 102 180 98 164 116C146 140 168 178 250 186V256H6Z','#1f7fd0',OUT,7)
b+=path('M24 236C38 146 86 76 150 72C128 104 116 150 140 196',s='#6fd8ff',w=10)+path('M56 236C64 176 92 122 124 104C108 140 104 176 120 214',s='#bff3ff',w=7)+path('M90 240C90 214 96 186 102 172',s='#e6fcff',w=5)
for x,y,r in ((150,48,15),(176,52,15),(200,66,15),(217,88,14),(222,112,12),(204,110,9),(186,106,9)): b+=f'<circle cx="{x}" cy="{y}" r="{r}" fill="#f4feff" stroke="{OUT}" stroke-width="6"/>'
for x,y,r in ((150,48,13),(176,52,13),(200,66,13),(217,88,12),(222,112,10),(204,110,7),(186,106,7),(164,52,10),(188,58,10),(209,77,10)): b+=f'<circle cx="{x}" cy="{y}" r="{r}" fill="#f4feff"/>'
b+=path('M150 214q18 -16 36 0t36 0t36 0',s='#bff3ff',w=8)+drop(196,146,.36,20)+drop(214,168,.26,30)+drop(110,46,.26,-20)
I['water-area']=b
b=orbC('#eaffff','#6fe6f5','#1c86d8','#0a2f7a')+glow(128,120,112,o=.55)
for k,(r,o) in enumerate(((44,.95),(66,.75),(88,.5))): b+=path(f'M{128-r*.95:.0f} {168+r*.25:.0f}Q128 {168+r*.95:.0f} {128+r*.95:.0f} {168+r*.25:.0f}',s='#8fe9ff',w=8,x=f'opacity="{o}"')
b+=path('M22 116Q76 44 128 44T234 116Q180 178 128 178T22 116Z','#f0fdff',OUT,8)+path('M38 112Q82 62 128 60T218 112',s='#9ad9f0',w=7)+f'<circle cx="128" cy="113" r="45" fill="url(#o2)" stroke="{OUT}" stroke-width="7"/>'+path('M128 85C142 104 148 112 148 122A20 20 0 0 1 108 122C108 112 114 104 128 85Z','#07204f')+path('M98 100Q102 84 118 80',s='#fff',w=8)+'<circle cx="146" cy="130" r="6" fill="#fff"/>'
b+=path('M62 58L50 36M96 40L90 24M160 40L166 24M194 58L206 36',s='#9ff0ff',w=8)
I['water-eye']=b
b=glow(128,166,110,o=.7)
for a,c,w in ((104,'#1f7fd0',9),(76,'#56cdf5',10),(46,'#e6fcff',10)): b+=el(128,172,a,a*.42,OUT,w+7)+el(128,172,a,a*.42,c,w)
b+=drop(128,128,1.3)+path('M128 156V176',s='#e6fcff',w=8)
for x,y,c in ((52,82,'#ff7a6b'),(204,82,'#ffd45e'),(196,146,'#8dffb6')): b+=pol([(x-19,y-16),(x+19,y-16),(x,y+18)],c,OUT,7)
I['water-sonar']=b
b=orbC('#eaffff','#6fe6f5','#1c86d8','#0a2f7a')+glow(128,120,116,o=.6)
b+=f'<circle cx="128" cy="116" r="76" fill="#1a6fc4" stroke="{OUT}" stroke-width="9"/><circle cx="128" cy="116" r="68" fill="url(#o2)"/><circle cx="128" cy="116" r="72" fill="none" stroke="#c9f7ff" stroke-width="7"/>'
b+=path('M128 72A44 44 0 1 1 86 103',s=OUT,w=20)+path('M128 72A44 44 0 1 1 86 103',s='#ffffff',w=10)+pol([(66,112),(82,74),(110,104)],'#ffffff',OUT,6)+path('M128 92V118L146 130',s=OUT,w=17)+path('M128 92V118L146 130',s='#ffffff',w=8)
b+=el(128,214,70,15,OUT,14)+el(128,214,70,15,'#8fe9ff',7)+drop(40,150,.32,-20)+drop(216,150,.32,20)+drop(210,62,.24,30)
I['water-mirror']=b
b=glow(128,120,112,o=.7)+f'<ellipse cx="128" cy="206" rx="98" ry="26" fill="#1a6fc4" stroke="{OUT}" stroke-width="7"/>'+el(128,206,70,17,'#8fe9ff',6)+el(128,206,38,9,'#e6fcff',5)
b+=f'<circle cx="128" cy="118" r="82" fill="#2b9be6" fill-opacity=".45" stroke="{OUT}" stroke-width="9"/><circle cx="128" cy="118" r="77" fill="none" stroke="#c9f7ff" stroke-width="6"/>'+path('M66 96Q78 58 116 50',s='#ffffff',w=10)
b+=path('M98 72H158M98 166H158',s=OUT,w=22)+pol([(104,78),(152,78),(134,119),(152,160),(104,160),(122,119)],'#e6fcff',OUT,9)+path('M98 72H158M98 166H158',s='#ffffff',w=11)+pol([(114,92),(142,92),(128,116)],'#36b6ff')+pol([(110,156),(146,156),(128,136)],'#36b6ff')
for x,y,q in ((74,134,.3),(182,128,.34),(172,74,.22),(88,172,.2)): b+=drop(x,y,q)
I['water-still']=b
b=glow(128,128,116,o=.7)+f'<circle cx="128" cy="128" r="84" fill="#eafcff" stroke="{OUT}" stroke-width="9"/>'
b+=path('M128 44A42 42 0 0 1 128 128A42 42 0 0 0 128 212A84 84 0 0 1 128 44Z','#1f86d8',OUT,6)+path('M62 96Q80 60 114 58M54 132Q56 176 92 196',s='#8fe9ff',w=7)+path('M196 100Q206 146 176 180M178 74Q190 84 195 92',s='#9ad9f0',w=7)
b+=drop(128,84,.62,0,('#eafcff','#ffffff'))+drop(128,172,.62,180,('#1f86d8','#8fe9ff'))
b+=path('M22 170Q30 214 78 232M234 86Q226 42 178 24',s='#8dffe0',w=9)+drop(40,64,.34,-40)+drop(216,192,.34,140)
I['water-fluid']=b
# ---------- 火 ----------
b=orbC('#ffffff','#ffe88a','#ff9a24','#d8301a')+glow(108,150,116,o=.85)+flame(84,196,1.72,46)+f'<circle cx="104" cy="152" r="50" fill="url(#o2)" stroke="{OUT}" stroke-width="7"/>'+path('M74 140Q80 118 102 112',s='#fff',w=9)+path('M88 164Q104 146 122 158T146 150',s='#fff6c8',w=7,x='opacity=".9"')
for x,y,q,t in ((58,74,.22,-10),(204,176,.24,30),(176,214,.18,60)): b+=flame(x,y,q,t)
I['fire-energy']=b
I['fire-blink']=rush('#ff5a1f','#ffa52e','#fffbe6',flame(62,214,.72,-14)+flame(26,150,.5,-30)+flame(106,226,.5,-6)+''.join(path(f'M{a} {y}H{c}',s='#ffd98a',w=7) for y,a,c in ((74,30,88),(108,18,62))))
b=glow(128,150,122,o=.8)+f'<ellipse cx="128" cy="206" rx="104" ry="32" fill="#3a1a14" stroke="{OUT}" stroke-width="7"/><ellipse cx="128" cy="204" rx="84" ry="22" fill="#ffb02e"/><ellipse cx="128" cy="204" rx="56" ry="13" fill="#fff3b0"/>'
b+=flame(62,206,.86,-10)+flame(196,206,.86,10)+flame(126,214,1.62,-2)+flame(92,222,.5,-6)+flame(166,222,.5,6)
for x,y,t in ((44,70,0),(208,64,0),(178,34,0),(76,40,0)): b+=star(x,y,10,4,4,'#ffe08a',OUT,4)
I['fire-area']=b
b=glow(150,106,112,o=.85)+f'<g transform="translate(92 164) rotate(45)">'+el(0,0,66,24,OUT,21)+el(0,0,66,24,'#ff8a2a',12)+el(0,0,66,24,'#fff0b8',4)+'</g>'
D='M0 -98L56 -26L26 -32C30 0 44 20 40 66C30 50 24 42 17 34C18 62 8 86 -4 112C-8 84 -14 62 -17 36C-26 46 -32 56 -42 70C-44 24 -30 2 -26 -32L-56 -26Z'
b+=f'<g transform="translate(136 120) rotate(45) scale(1.02)">'+path(D,'#ff4a1a',OUT,8)+f'<g transform="translate(0 -14) scale(.68)">{path(D,"#ffa52e")}</g><g transform="translate(0 -26) scale(.38)">{path(D,"#fffbe6")}</g></g>'
b+=path('M196 150A64 23 45 0 1 60 120' if False else 'M139 211A66 24 45 0 1 45 117',s=OUT,w=21)+path('M139 211A66 24 45 0 1 45 117',s='#ff8a2a',w=12)+path('M139 211A66 24 45 0 1 45 117',s='#fff0b8',w=4)
b+=feather(56,66,.46,-46,('#ff8a2a','#fff0b8'))+feather(196,196,.46,64,('#ff8a2a','#fff0b8'))+star(104,36,11,4,4,'#ffe08a',OUT,4)+star(222,142,11,4,4,'#ffe08a',OUT,4)
I['fire-dash']=b
b=rays(128,128,12,58,108,.13,'#ff8a2a',.9)+glow(128,128,100,o=.9)
for rr,c,ww in ((78,'#ff6a1f',12),(48,'#ffd98a',9)): b+=el(128,128,rr,rr,OUT,ww+10)+el(128,128,rr,rr,c,ww)
for t in range(4): b+=f'<g transform="rotate({t*90} 128 128)">'+pol([(112,26),(144,26),(128,74)],'#fff0b8',OUT,7)+path('M128 84V104',s=OUT,w=17)+path('M128 84V104',s='#fff6d0',w=8)+'</g>'
b+=f'<circle cx="128" cy="128" r="19" fill="#ff5a1f" stroke="{OUT}" stroke-width="7"/><circle cx="128" cy="128" r="9" fill="#fff6d0"/>'
I['fire-brand']=b
b=glow(128,128,116,o=.9)+''.join(f'<g transform="rotate({t} 128 128)">'+flame(128,62,.42)+'</g>' for t in range(0,360,45))
b+=path('M128 44C152 58 176 64 198 64C200 128 184 178 128 214C72 178 56 128 58 64C80 64 104 58 128 44Z','#ff5a1f',OUT,9)+path('M128 60C148 72 166 77 183 78C183 128 170 168 128 196C86 168 73 128 73 78C90 77 108 72 128 60Z','#ffb02e')+path('M128 60C148 72 166 77 183 78C183 128 170 168 128 196Z','#ff8a2a')
b+=pol(starP(128,122,62,15,4),'#fffdf0',OUT,7)+pol(starP(128,122,34,12,4,-pi/4),'#fff0b8',OUT,5)+f'<circle cx="128" cy="122" r="11" fill="#ffffff"/>'
I['fire-parry']=b
b=glow(128,120,118,o=.95)+flame(128,226,1.25)
W='M124 150C96 150 60 128 34 60C52 74 60 76 66 74C58 58 58 48 58 36C74 58 86 66 96 68C92 56 94 46 98 38C108 66 122 92 126 118Z'
for m in ('','transform="matrix(-1 0 0 1 256 0)"'): b+=f'<g {m}>'+path(W,'#ffb02e',OUT,8)+path('M120 142C98 136 72 112 52 80M122 128C104 116 86 96 72 66M124 114C114 100 106 84 101 62',s='#fff6d0',w=7)+'</g>'
b+=path('M128 78C140 90 144 104 142 122C152 140 150 166 128 194C106 166 104 140 114 122C112 104 116 90 128 78Z','#ff5a1f',OUT,8)+path('M128 108C138 126 138 148 128 172C118 148 118 126 128 108Z','#ffe9a0')+f'<circle cx="128" cy="74" r="17" fill="#ffd34d" stroke="{OUT}" stroke-width="7"/>'+path('M118 58Q116 42 106 36M128 55Q128 38 128 30M138 58Q140 42 150 36',s=OUT,w=13)+path('M118 58Q116 42 106 36M128 55Q128 38 128 30M138 58Q140 42 150 36',s='#ffe08a',w=6)
I['fire-phoenix']=b
b=glow(128,150,122,o=.9)+f'<ellipse cx="128" cy="206" rx="104" ry="34" fill="#3a1a14" stroke="{OUT}" stroke-width="8"/>'
for x1,y1,x2,y2 in ((-92,-2,-46,-8),(92,-2,46,-8),(-72,20,-34,12),(72,20,34,12),(-24,30,-12,16),(28,30,12,16),(-60,-20,-30,-12),(60,-20,30,-12)): b+=path(f'M128 204L{128+x2} {206+y2}L{128+x1} {206+y1}',s='#ff5a1f',w=12)+path(f'M128 204L{128+x2} {206+y2}L{128+x1} {206+y1}',s='#ffe08a',w=5)
b+=flame(128,196,1.55,180,('#ff5a1f','#ffb02e','#ffe9a0')) if False else path('M84 150C58 108 70 58 98 22C100 46 108 54 116 58C116 36 124 22 134 12C136 38 148 48 156 58C160 48 162 40 162 30C188 62 198 112 172 150Z','#ff5a1f',OUT,8)+path('M98 146C82 112 90 80 106 58C110 74 118 78 124 82C126 66 130 56 136 48C140 70 150 78 154 88C168 108 170 128 158 146Z','#ffb02e')
b+=path('M82 134Q80 116 96 114Q98 104 112 106Q118 98 130 102Q138 96 148 102Q162 100 166 112Q180 114 178 132L176 164Q172 192 146 194H112Q88 192 84 166Z','#fff0c8',OUT,9)+path('M108 110V146M130 106V146M152 108V146M84 150H142Q152 150 152 160Q152 168 142 168H112',s='#b0561c',w=7)
for x,y in ((46,96),(212,88),(36,140),(222,138),(60,50),(202,48)): b+=star(x,y,10,4,4,'#ffe08a',OUT,4)
I['fire-meteor']=b
# ---------- 風 ----------
b=orbC('#ffffff','#e2fcff','#7fd6e4','#2b7f9c')+glow(128,126,112,o=.7)
for t in (0,180): b+=f'<g transform="rotate({t} 128 128)">'+path('M40 150C20 84 78 24 150 30C98 44 66 88 74 142C64 136 52 138 40 150Z','#f4feff',OUT,7)+path('M54 126C54 88 82 56 116 44',s='#9fdfea',w=6)+'</g>'
b+=f'<circle cx="128" cy="128" r="47" fill="url(#o2)" stroke="{OUT}" stroke-width="7"/>'+path('M128 128C136 120 146 130 138 141C126 154 104 142 107 122C111 98 142 92 156 112C162 122 162 134 156 146',s='#ffffff',w=8)+path('M128 128C136 120 146 130 138 141C126 154 104 142 107 122C111 98 142 92 156 112',s='#2b7f9c',w=2.5)
I['wind-energy']=b
I['wind-blink']=rush('#8fdce8','#d2f7fb','#ffffff',path('M16 92H76C96 92 94 66 78 70M10 146H60M22 200H92C116 200 112 228 94 222',s='#f0feff',w=8)+feather(44,116,.46,70)+feather(108,54,.42,50)+feather(118,216,.36,110))
b=glow(128,120,116,o=.55)
L=[(52,92,24,128),(84,76,22,120),(114,58,19,134),(142,42,16,122),(168,28,13,134),(190,17,10,126)]
b+=path('M36 52C46 110 88 150 106 214Q126 226 142 212C158 148 206 112 220 52Z','#7fcbdc',OUT,7)
for i,(y,a,h,x) in enumerate(L): b+=f'<ellipse cx="{x}" cy="{y}" rx="{a}" ry="{h*.62:.1f}" fill="{("#e9fcff","#bfeaf3")[i%2]}" stroke="{OUT}" stroke-width="6"/>'+path(f'M{x-a*.7:.0f} {y-2}Q{x} {y+h*.5:.0f} {x+a*.55:.0f} {y+1}',s=('#8fd6e4','#ffffff')[i%2],w=5)
b+=path('M52 218Q90 240 128 232T206 216',s='#e9fcff',w=8)+feather(44,150,.5,-40)+feather(210,140,.5,50)+feather(188,190,.38,100)+feather(74,196,.34,-80)
I['wind-area']=b
# 順風傳音：光柱＋風環＋光蝶
b=pol([(98,0),(158,0),(166,214),(90,214)],'#d5fff2',None,0,'opacity=".55"')+pol([(115,0),(141,0),(146,212),(110,212)],'#ffffff',None,0,'opacity=".75"')+glow(128,200,96,o=.9)
for a,c,w in ((92,'#3fe0b4',8),(58,'#f4fffb',7)): b+=el(128,204,a,a*.3,OUT,w+6)+el(128,204,a,a*.3,c,w)
b+=path('M34 176C70 196 190 190 224 158',s='#eafff8',w=7)
for m in ('','transform="matrix(-1 0 0 1 256 0)"'): b+=f'<g {m}>'+path('M124 120C100 124 62 130 60 156C60 172 74 176 80 190C92 186 118 158 126 128Z','#19b894',OUT,8)+path('M124 116C108 70 66 38 28 44C24 74 44 108 66 118C88 128 108 126 124 120Z','#4fe8c0',OUT,8)+path('M114 110C96 82 70 64 44 60M112 114C92 100 72 94 52 92M112 130C98 140 84 150 78 166',s='#eafff8',w=5)+'</g>'
b+=f'<ellipse cx="128" cy="122" rx="9" ry="34" fill="#f4fffb" stroke="{OUT}" stroke-width="7"/>'+path('M124 90Q118 70 104 64M132 90Q138 70 152 64',s=OUT,w=10)+path('M124 90Q118 70 104 64M132 90Q138 70 152 64',s='#f4fffb',w=4)
I['wind-beacon']=b
# 氣流鎖鏈：三個相扣的鏈環＋纏繞的風帶與光點
b=glow(128,128,116,o=.75)+path('M28 172C60 120 84 226 128 176S196 92 230 112',s=OUT,w=20)+path('M28 172C60 120 84 226 128 176S196 92 230 112',s='#e9fff8',w=10)
_L=lambda x,y,c,h: f'<g transform="translate({x} {y}) rotate(-45)"><rect x="-41" y="-23" width="82" height="46" rx="23" fill="none" stroke="{OUT}" stroke-width="27"/><rect x="-41" y="-23" width="82" height="46" rx="23" fill="none" stroke="{c}" stroke-width="15"/><path d="M-22 -23H20" stroke="{h}" stroke-width="5" stroke-linecap="round"/></g>'
b+=_L(78,178,'#19b894','#a8ffe4')+_L(178,78,'#19b894','#a8ffe4')+_L(128,128,'#5ff0ca','#ffffff')
b+=f'<g transform="translate(78 178) rotate(-45)">'+path('M18 -23A23 23 0 0 1 41 0',s=OUT,w=27)+path('M14 -23H18A23 23 0 0 1 41 0V3',s='#19b894',w=15)+'</g>'+f'<g transform="translate(178 78) rotate(-45)">'+path('M-18 23A23 23 0 0 1 -41 0',s=OUT,w=27)+path('M-14 23H-18A23 23 0 0 1 -41 0V-3',s='#19b894',w=15)+'</g>'
for x,y,r in ((58,104,13),(104,62,10),(198,152,13),(152,196,10)): b+=star(x,y,r,r*.4,4,'#ffffff',OUT,4)
I['wind-chain']=b
# 風脈傳送：螺旋風洞＋穿梭的樹葉與風箭
b=glow(150,108,110,o=.7)
for r,x,y,c in ((92,104,150,'#0f8f7c'),(74,118,136,'#19b894'),(57,131,123,'#3fdcb4'),(41,143,111,'#8ff5d6'),(26,153,101,'#e9fff8')): b+=f'<ellipse cx="{x}" cy="{y}" rx="{r}" ry="{r*.94:.0f}" fill="{c}" stroke="{OUT}" stroke-width="6" transform="rotate(-42 {x} {y})"/>'+path(f'M{x-r*.72:.0f} {y+r*.38:.0f}Q{x-r*.86:.0f} {y-r*.5:.0f} {x-r*.05:.0f} {y-r*.8:.0f}',s='#f4fffb',w=max(3,r*.07),x='opacity=".85"')
_leaf=lambda x,y,s,t,c: f'<g {tr(x,y,s,t)}>'+path('M0 40C-30 14 -22 -22 0 -42C22 -22 30 14 0 40Z',c,OUT,8/s*.7)+path('M0 34V-28',s='#f4ffe0',w=5)+'</g>'
b+=_leaf(60,196,.62,-60,'#8fdc6b')+_leaf(56,96,.5,20,'#c6ea7a')+_leaf(186,186,.52,-130,'#57c46a')
b+=path('M66 188L150 104',s=OUT,w=17)+path('M66 188L150 104',s='#ffffff',w=8)+pol([(178,76),(164,122),(132,90)],'#ffffff',OUT,7)
I['wind-tunnel']=b
# 領航風場：風紋陣上長出風翼的靴子
b=glow(128,150,112,o=.8)+f'<ellipse cx="128" cy="196" rx="102" ry="36" fill="#0c6e68" stroke="{OUT}" stroke-width="8"/>'+el(128,196,88,29,'#4fe8c0',6)+el(128,196,58,18,'#eafff8',5)
for k in range(8): a=k*pi/4+.2; b+=path(f'M{128+60*math.cos(a):.0f} {196+19*math.sin(a):.0f}Q{128+80*math.cos(a+.1):.0f} {196+25*math.sin(a+.1):.0f} {128+86*math.cos(a+.42):.0f} {196+28*math.sin(a+.42):.0f}',s='#a8ffe4',w=5)
b+=path('M92 62H142V128C142 140 184 142 190 164Q192 180 180 180H92Z','#2f9fb0',OUT,9)+path('M92 62H142V80H92Z','#e9fbff',OUT,7)+path('M92 166H189',s=OUT,w=6)+path('M106 96V150',s='#9fe8f2',w=7)
b+=path('M100 118C70 116 38 96 26 58C44 72 56 74 64 74C52 62 48 50 48 38C66 60 84 70 104 84Z','#ffffff',OUT,8)+path('M98 110C78 104 58 90 44 74M100 98C84 90 70 76 62 62',s='#8fe8d4',w=6)
b+=path('M178 60Q206 56 214 78M186 100Q222 92 230 118',s='#eafff8',w=8)+star(206,44,12,5,4,'#ffffff',OUT,4)+star(44,140,11,4.5,4,'#ffffff',OUT,4)
I['wind-gale']=b
# 托舉旋風：龍捲風柱托起蒲公英
b=glow(128,120,116,o=.6)+path('M70 34C84 96 104 150 112 220Q128 230 144 220C152 150 172 96 186 34Z','#5fdcc4',OUT,8)
for y,a,h in ((200,26,9),(172,33,11),(142,42,13),(110,51,15),(76,60,16),(42,68,17)): b+=f'<ellipse cx="{128+(y%4-1.5)*4:.0f}" cy="{y}" rx="{a}" ry="{h}" fill="none" stroke="{OUT}" stroke-width="13" stroke-dasharray="{a*3.6:.0f} {a*1.4:.0f}"/><ellipse cx="{128+(y%4-1.5)*4:.0f}" cy="{y}" rx="{a}" ry="{h}" fill="none" stroke="#f2fffb" stroke-width="6" stroke-dasharray="{a*3.6:.0f} {a*1.4:.0f}"/>'
b+=el(128,216,70,17,OUT,13)+el(128,216,70,17,'#4fe8c0',6)
def _dan(x,y,s):
    o=path(f'M{x} {y}Q{x+4*s:.0f} {y+34*s:.0f} {x-4*s:.0f} {y+62*s:.0f}',s=OUT,w=9*s+3)+path(f'M{x} {y}Q{x+4*s:.0f} {y+34*s:.0f} {x-4*s:.0f} {y+62*s:.0f}',s='#8fdc6b',w=5*s)+f'<circle cx="{x}" cy="{y}" r="{36*s:.0f}" fill="#eafff8" opacity=".55"/>'
    for k in range(13): t=k*2*pi/13; X,Y=x+34*s*math.cos(t),y+34*s*math.sin(t); o+=path(f'M{x} {y}L{X:.0f} {Y:.0f}',s='#ffffff',w=3.4*s)+f'<circle cx="{X:.0f}" cy="{Y:.0f}" r="{6.5*s:.1f}" fill="#ffffff" stroke="{OUT}" stroke-width="{3*s:.1f}"/>'
    return o+f'<circle cx="{x}" cy="{y}" r="{8*s:.0f}" fill="#8fdc6b" stroke="{OUT}" stroke-width="{4*s:.0f}"/>'
b+=_dan(128,92,1.15)+_dan(54,120,.5)+_dan(204,134,.55)
I['wind-updraft']=b
# ---------- 光 ----------
b=orbC('#ffffff','#fffbe0','#ffd95e','#e0901f')+rays(128,128,16,40,110,.12,'#fff3b0',.55)+glow(128,128,110,o=.8)+pol(starP(128,128,96,34,4),'#fff6c8',OUT,7)+pol(starP(128,128,62,26,4,-pi/4),'#ffd95e',OUT,6)+f'<circle cx="128" cy="128" r="36" fill="url(#o2)" stroke="{OUT}" stroke-width="6"/><ellipse cx="128" cy="128" rx="84" ry="24" fill="none" stroke="{OUT}" stroke-width="13" transform="rotate(-24 128 128)" stroke-dasharray="186 78" stroke-dashoffset="-6"/><ellipse cx="128" cy="128" rx="84" ry="24" fill="none" stroke="#fffef0" stroke-width="6" transform="rotate(-24 128 128)" stroke-dasharray="186 78" stroke-dashoffset="-6"/>'+path('M108 118Q112 104 126 101',s='#fff',w=7)
I['light-energy']=b
I['light-blink']=rush('#ffd34d','#ffeaa0','#ffffff',''.join(pol([(8,y-5),(x,y),(8,y+5)],'#fffbe0') for y,x in ((84,104),(122,74),(160,84),(204,112)))+star(74,58,20)+star(44,180,17)+star(108,222,14)+star(212,64,16))
b=rays(128,196,18,30,190,.07,'#fff3b0',.55)+pol([(94,0),(162,0),(178,212),(78,212)],'#fff8d8',None,0,'opacity=".7"')+glow(128,196,92,o=.95)
for a,c,w in ((88,'#ffd34d',8),(58,'#fffef0',7)): b+=el(128,202,a,a*.32,OUT,w+6)+el(128,202,a,a*.32,c,w)
b+=pol([(110,74),(146,74),(146,166),(128,200),(110,166)],'#ffffff',OUT,7)+pol([(128,74),(146,74),(146,166),(128,200)],'#ffe08a')+path('M128 84V176',s='#c98a1f',w=3)
b+=path('M76 60Q84 78 102 70H154Q172 78 180 60Q176 92 150 88H106Q80 92 76 60Z','#ffc93c',OUT,7)+path('M119 28H137V66H119Z','#a8641a',OUT,6)+star(128,24,17,8,4)+f'<circle cx="128" cy="78" r="9" fill="#ff8f5c" stroke="{OUT}" stroke-width="5"/>'
b+=star(52,120,17)+star(206,126,17)+star(48,62,11)+star(212,72,11)
I['light-area']=b

b=rays(128,128,14,30,112,.08,'#fff3b0',.4)+glow(104,128,96,o=.75)
for i,c in enumerate(('#ff4b46','#ff9a2e','#ffe13a','#4fd873','#3cc2ff','#a86cff')):
    y=54+i*30; b+=pol([(140,122+i*2),(140,127+i*2),(236,y+13),(236,y-13)],c,OUT,4)
b+=pol([(14,112),(14,144),(112,137),(112,119)],'#fffef2',OUT,7)+pol([(14,122),(14,134),(112,131),(112,125)],'#ffd95e')
b+=pol([(128,46),(168,96),(168,164),(128,212),(88,164),(88,96)],'#fff4c4',OUT,8)+pol([(128,46),(168,96),(122,104),(88,96)],'#ffffff')+pol([(168,96),(168,164),(128,212),(122,170),(122,104)],'#ffd257')+path('M88 96L122 104L168 96M122 104V170L128 212',s='#b87a14',w=4)
b+=star(128,132,26,9)+star(46,72,15)+star(60,190,12)
I['light-truth']=b

S8=((66,176),(116,66),(200,124)); b=rays(128,128,16,30,112,.08,'#fff3b0',.3)
for i,c in enumerate(('#ff4b46','#ff9a2e','#ffe13a','#4fd873','#3cc2ff','#a86cff')):
    o=(i-2.5)*6; b+=path(f'M{S8[0][0]+o*.8:.1f} {S8[0][1]+o*.45:.1f}L{S8[1][0]+o*.2:.1f} {S8[1][1]+o:.1f}L{S8[2][0]-o*.2:.1f} {S8[2][1]+o:.1f}',s=c,w=6.4,x='opacity=".95"')
b+=path(f'M{S8[0][0]} {S8[0][1]}L{S8[2][0]} {S8[2][1]}',s=OUT,w=9)+path(f'M{S8[0][0]} {S8[0][1]}L{S8[2][0]} {S8[2][1]}',s='#fff3b0',w=4,x='stroke-dasharray="2 9"')
def oct8(x,y,R): return pol([(x+math.cos(-pi/2+k*pi/8)*R*(1,.46,.78,.46)[k%4],y+math.sin(-pi/2+k*pi/8)*R*(1,.46,.78,.46)[k%4]) for k in range(16)],'#ffc22e',OUT,5.5)+star(x,y,R*.5,R*.16,4,'#fffef0','none',0)
for x,y,R in ((66,176,42),(200,124,42),(116,66,52)): b+=glow(x,y,R*1.2,o=.8)+oct8(x,y,R)
I['light-astral']=b

b=rays(128,128,40,24,114,.09,'#fff3b0',.5)+glow(128,128,100,o=.8)
def arcP(R,a0,a1,c,w):
    f=lambda a:(128+R*math.sin(math.radians(a)),128-R*math.cos(math.radians(a))); p,q=f(a0),f(a1); return path(f'M{p[0]:.1f} {p[1]:.1f}A{R} {R} 0 {1 if a1-a0>180 else 0} 1 {q[0]:.1f} {q[1]:.1f}',s=c,w=w)
b+=arcP(78,0,359.9,OUT,34)+arcP(78,0,359.9,'#8a5514',22)+arcP(78,0,180,'#fff6cf',22)+arcP(78,190,215,'#ff5a50',8)+arcP(78,218,243,'#ffb02e',8)+arcP(78,246,271,'#5fe07a',8)+arcP(78,274,299,'#4fb8ff',8)+arcP(78,302,327,'#b070ff',8)
b+=pol([(128,24),(128,76),(92,50)],'#ffc93c',OUT,7)
b+=pol([(128,78),(160,104),(160,152),(128,178),(96,152),(96,104)],'#ffd257',OUT,8)+pol([(128,78),(128,128),(96,104)],'#ffffff')+pol([(96,104),(128,128),(96,152)],'#fff1b8')+pol([(128,78),(160,104),(128,128)],'#ffe99a')+pol([(128,128),(160,152),(128,178)],'#e09a24')
I['light-renew']=b

b=rays(128,120,18,28,114,.08,'#fff3b0',.35)+path('M18 214L18 176L58 176L58 214Z','#a8641a',OUT,7)+path('M198 214L198 120L240 120L240 214Z','#a8641a',OUT,7)
for i in range(5):
    x,y=44+i*32,170-i*14; b+=pol([(x,y),(x+22,y-13),(x+56,y-13),(x+34,y)],'#fffdf0',OUT,5)+pol([(x,y),(x+34,y),(x+34,y+17),(x,y+17)],'#ffd257',OUT,5)+pol([(x+34,y),(x+56,y-13),(x+56,y+4),(x+34,y+17)],'#e09a24',OUT,5)
b+=path('M66 34Q120 40 196 88',s=OUT,w=15)+path('M66 34Q120 40 196 88',s='#ffc22e',w=9)+path('M66 34Q120 40 196 88',s='#fffef0',w=4)+star(200,90,26,8)+star(62,34,13)
I['light-bridge']=b

b=rays(128,120,60,24,116,.08,'#fff3b0',.45)+glow(128,120,92,o=.8)
for x in (58,196): b+=pol([(x-9,206),(x+9,206),(x+5,96),(x-5,96)],'#ffe27a',OUT,5)+pol([(x-3,204),(x+3,204),(x+1.5,100),(x-1.5,100)],'#fffef0')
b+=pol([(119,216),(137,216),(134,160),(122,160)],'#ffe27a',OUT,5)
b+=path('M26 116Q78 52 128 52Q178 52 230 116Q178 176 128 176Q78 176 26 116Z','#fffbe6',OUT,9)+f'<circle cx="128" cy="114" r="46" fill="#ffc22e" stroke="{OUT}" stroke-width="7"/><circle cx="128" cy="114" r="27" fill="#a8641a" stroke="{OUT}" stroke-width="5"/>'+star(128,114,22,7,4,'#fffef0','none',0)
for a in (-52,-26,0,26,52): x=128+math.sin(math.radians(a))*92; y=132-math.cos(math.radians(a))*92; X=128+math.sin(math.radians(a))*116; Y=132-math.cos(math.radians(a))*116; b+=path(f'M{x:.0f} {y:.0f}L{X:.0f} {Y:.0f}',s=OUT,w=14)+path(f'M{x:.0f} {y:.0f}L{X:.0f} {Y:.0f}',s='#ffd257',w=7)
I['light-sky']=b

NAMES=dict(earth=[('energy','能量球'),('blink','瞬移'),('area','範圍魔法'),('blueprint','大地藍圖'),('boulder','巨岩搬運'),('array','不動明王陣'),('pulse','大地脈衝'),('wall','厚土庇護壁')],
 water=[('energy','能量球'),('blink','瞬移'),('area','範圍魔法'),('eye','潮汐之眼'),('sonar','靈泉聲納'),('mirror','水鏡回溯'),('still','止水領域'),('fluid','柔水化勁')],**{e:[('energy','能量球'),('blink','瞬移'),('area','範圍魔法')] for e in ('fire','wind','light')})
NAMES['wind']+=[('beacon','順風傳音'),('chain','氣流鎖鏈'),('tunnel','風脈傳送'),('gale','領航風場'),('updraft','托舉旋風')]
NAMES['fire']+=[('dash','瞬燃衝刺'),('brand','炎陽鎖定'),('parry','烈焰反制'),('phoenix','浴火涅槃'),('meteor','破陣火隕')]
NAMES['light']+=[('truth','真理光束'),('astral','星盤投影'),('renew','萬象歸光'),('bridge','創世光橋'),('sky','天穹聖眼')]
if __name__=='__main__':
    import os,sys,io,base64
    from PIL import Image
    from playwright.sync_api import sync_playwright
    out=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','skills','icons'); os.makedirs(out,exist_ok=True); png={}
    with sync_playwright() as pw:
        br=pw.chromium.launch(); p=br.new_page(viewport={'width':384,'height':384})
        for k,v in I.items():
            p.set_content('<style>*{margin:0}svg{display:block;width:384px;height:384px}</style>'+frame(k.split('-')[0],v)); im=Image.open(io.BytesIO(p.screenshot(omit_background=True))).resize((192,192),Image.LANCZOS)
            f=os.path.join(out,k+'.webp'); im.save(f,quality=88,alpha_quality=95,method=6); png[k]='data:image/webp;base64,'+base64.b64encode(open(f,'rb').read()).decode()
        if len(sys.argv)>1:
            zh=dict(earth='地',water='水',fire='火',wind='風',light='光'); h='<meta charset=utf8><style>body{margin:0;background:#101c33;color:#fff;font:17px "Noto Sans CJK TC",sans-serif;padding:20px 26px;width:1300px;box-sizing:border-box}.w{display:flex;gap:10px;align-items:center;margin-bottom:12px}.w>b{width:38px;font-size:26px;color:#ffe08a}.c{text-align:center;width:142px}.c img{width:138px;display:block;margin:0 auto 3px}.s{display:flex;gap:7px;flex-wrap:wrap}.s img{width:44px}</style>'
            for e,L in NAMES.items(): h+=f'<div class=w><b>{zh[e]}</b>'+''.join(f'<div class=c><img src="{png[e+"-"+k]}">{n}</div>' for k,n in L)+('<div class=s style="margin-left:14px">'+''.join(f'<img src="{png[e+"-"+k]}">' for k,_ in L)+'</div>' if e!='earth' else '')+'</div>'
            p.set_viewport_size({'width':1300,'height':900}); p.set_content(h); p.wait_for_timeout(300); p.screenshot(path=sys.argv[1],full_page=True)
        br.close()
