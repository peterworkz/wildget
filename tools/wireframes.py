"""Draws the low-fi wireframes once and emits both SVG and an editable .excalidraw file."""
import json, html, random
random.seed(7)
DASH,BOLD='stroke-dasharray="7 5"','font-weight="700"'
W,H=200,360; els=[]; svg=[]; n=0
def ex(t,x,y,w,h,**k):
    global n; n+=1
    d=dict(id=f"e{n}",type=t,x=x,y=y,width=w,height=h,angle=0,strokeColor="#1e1e1e",backgroundColor="transparent",fillStyle="hachure",strokeWidth=1,strokeStyle="solid",roughness=1,opacity=100,groupIds=[],frameId=None,roundness=None,seed=n*97,version=1,versionNonce=n,isDeleted=False,boundElements=[],updated=1,link=None,locked=False)
    d.update(k); els.append(d)
def rect(x,y,w,h,r=8,dash=False,fill=None,sw=1.6):
    svg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill or "none"}" stroke="#1e1e1e" stroke-width="{sw}" {DASH if dash else ""}/>')
    ex("rectangle",x,y,w,h,roundness={"type":3} if r else None,strokeStyle="dashed" if dash else "solid",backgroundColor=fill or "transparent",fillStyle="solid")
def circ(cx,cy,r,fill=None):
    svg.append(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{fill or "none"}" stroke="#1e1e1e" stroke-width="1.6"/>')
    ex("ellipse",cx-r,cy-r,2*r,2*r,backgroundColor=fill or "transparent",fillStyle="solid")
def text(x,y,s,size=14,anchor="start",bold=False):
    for i,l in enumerate(s.split("\n")):
        yy=y+i*size*1.3; w=len(l)*size*.5
        svg.append(f'<text x="{x}" y="{yy+size}" font-size="{size}" text-anchor="{anchor}" {BOLD if bold else ""}>{html.escape(l)}</text>')
        ex("text",x-(w/2 if anchor=="middle" else 0),yy,w,size*1.25,text=l,originalText=l,fontSize=size,fontFamily=5,textAlign="center" if anchor=="middle" else "left",verticalAlign="top",containerId=None,lineHeight=1.25,autoResize=True)
def arrow(pts,dash=False):
    p=" ".join(f"{a},{b}" for a,b in pts)
    svg.append(f'<polyline points="{p}" fill="none" stroke="#1e1e1e" stroke-width="1.6" marker-end="url(#a)" {DASH if dash else ""}/>')
    x0,y0=pts[0]; q=[[a-x0,b-y0] for a,b in pts]
    ex("arrow",x0,y0,max(a for a,_ in q)-min(a for a,_ in q),max(b for _,b in q)-min(b for _,b in q),points=q,strokeStyle="dashed" if dash else "solid",startArrowhead=None,endArrowhead="arrow",startBinding=None,endBinding=None,lastCommittedPoint=None)
def photo(x,y,w,h):
    rect(x,y,w,h,4)
    for a,b in (((x,y),(x+w,y+h)),((x+w,y),(x,y+h))):
        svg.append(f'<path d="M{a[0]} {a[1]}L{b[0]} {b[1]}" stroke="#aaa"/>')
        ex("line",*a,abs(b[0]-a[0]),h,points=[[0,0],[b[0]-a[0],b[1]-a[1]]],strokeColor="#aaaaaa",startArrowhead=None,endArrowhead=None,startBinding=None,endBinding=None,lastCommittedPoint=None)
def btn(x,y,w,s,solid=False): rect(x,y,w,32,16,fill="#d9d9d9" if solid else None); text(x+w/2,y+7,s,14,"middle",solid)
def screen(x,y,k,title,dash=False):
    text(x,y-28,f"{k}. {title}",16,bold=True); rect(x,y,W,H,22,dash,"#ffffff",2)
Y=150; X=[50+i*270 for i in range(6)]; Y2=640
text(50,30,"WildGet: snap an animal",30,bold=True); text(50,72,"Low-fi wireframes. Solid = main flow. Dashed = what happens when the photo is not a new, clear animal.",15)
x=X[0]; screen(x,Y,"A","Home"); text(x+18,Y+20,"0 species collected",14); rect(x+18,Y+46,164,10,5); text(x+18,Y+66,"0 XP",13); circ(x+100,Y+200,54,"#d9d9d9"); text(x+100,Y+189,"SCAN",20,"middle",True); text(x+100,Y+268,"Tap the big button",13,"middle"); btn(x+30,Y+312,140,"My library")
x=X[1]; screen(x,Y,"B","Camera"); photo(x+14,Y+16,172,200); text(x+100,Y+222,"Point at the animal",13,"middle"); circ(x+100,Y+272,24); circ(x+100,Y+272,17,"#d9d9d9"); btn(x+14,Y+314,82,"Upload"); btn(x+104,Y+314,82,"Practice")
x=X[2]; screen(x,Y,"C","Identifying"); photo(x+40,Y+30,120,120); circ(x+100,Y+90,76); text(x+26,Y+190,"1. Is there an animal?\n2. Which species?\n3. Already in library?\n4. Rare near you?",14)
x=X[3]; screen(x,Y,"D","New species!"); text(x+100,Y+18,"NEW SPECIES!",19,"middle",True); circ(x+100,Y+118,62); text(x+100,Y+108,"your photo",13,"middle"); rect(x+52,Y+192,96,30,15,fill="#d9d9d9"); text(x+100,Y+198,"+25 XP",16,"middle",True); text(x+100,Y+234,"European robin",15,"middle",True); text(x+100,Y+256,"Common +25 / Rare +100",12,"middle"); btn(x+12,Y+312,82,"Share"); btn(x+104,Y+312,84,"Continue",True)
x=X[4]; screen(x,Y,"E","Fun facts"); photo(x+14,Y+16,172,84); text(x+18,Y+112,"European robin",16,bold=True); text(x+18,Y+142,"- Fact one, short\n- Fact two, short\n- Where to see it",14); btn(x+20,Y+312,160,"Add to library",True)
x=X[5]; screen(x,Y,"F","Library"); text(x+18,Y+16,"1 species collected",14)
for r in range(3):
    for c in range(3):
        if r+c==0: rect(x+16,Y+46,52,60,8,fill="#d9d9d9"); text(x+42,Y+68,"#001",13,"middle",True)
        else: rect(x+16+c*58,Y+46+r*70,52,60,8)
text(x+18,Y+266,"Photo, date and place\nsaved for each one",13); btn(x+30,Y+314,140,"Scan again",True)
for i in range(5): arrow([(X[i]+W+6,Y+180),(X[i+1]-6,Y+180)])
x=X[1]; screen(x,Y2,"G","No animal found",True); circ(x+100,Y2+110,40); text(x+100,Y2+92,"?",32,"middle",True); text(x+100,Y2+180,"Blurry, empty or not\nan animal. Get closer\nand try again.",14,"middle"); btn(x+20,Y2+312,160,"Retake",True)
x=X[2]; screen(x,Y2,"H","Which one is it?",True); photo(x+14,Y2+16,172,110)
for i,s in enumerate(("Great tit    54%","Blue tit     31%","Coal tit     15%")): btn(x+14,Y2+144+i*42,172,s)
btn(x+20,Y2+312,160,"Retake")
x=X[3]; screen(x,Y2,"I","Already caught!",True); text(x+18,Y2+18,"Robin is #001.\nNo XP this time.",14); photo(x+14,Y2+76,82,100); photo(x+104,Y2+76,82,100); text(x+55,Y2+182,"Old",13,"middle"); text(x+145,Y2+182,"New",13,"middle"); text(x+100,Y2+222,"Pick the better photo",14,"middle"); btn(x+14,Y2+312,172,"Keep this photo",True)
x=X[4]; screen(x,Y2,"J","Share your catch",True); rect(x+35,Y2+20,130,170,8); text(x+100,Y2+90,"Card: photo,\nspecies, XP",13,"middle"); btn(x+20,Y2+212,160,"Share"); btn(x+20,Y2+254,160,"Save image"); btn(x+20,Y2+312,160,"Back to fun facts",True)
arrow([(X[2]+60,Y+H+6),(X[2]+60,Y+H+50),(X[1]+150,Y+H+50),(X[1]+150,Y2-36)],True)
arrow([(X[2]+110,Y+H+6),(X[2]+110,Y2-36)],True)
arrow([(X[2]+160,Y+H+6),(X[2]+160,Y+H+50),(X[3]+60,Y+H+50),(X[3]+60,Y2-36)],True)
text(X[1]+152,Y+H+28,"no animal",12); text(X[2]+30,Y+H+60,"not sure",12); text(X[2]+176,Y+H+28,"have it already",12)
arrow([(X[3]+150,Y+H+6),(X[3]+150,Y+H+75),(X[4]+60,Y+H+75),(X[4]+60,Y2-36)],True); text(X[3]+160,Y+H+53,"Share",12)
arrow([(X[4]+150,Y2-6),(X[4]+150,Y+H+6)],True)
arrow([(X[1]-6,Y2+180),(X[1]-35,Y2+180),(X[1]-35,Y+260),(X[1]-6,Y+260)],True); text(X[1]-118,Y2+80,"Retake",12)
arrow([(X[3]+100,Y2+H+6),(X[3]+100,Y2+H+36),(X[5]+100,Y2+H+36),(X[5]+100,Y+H+6)],True); text(X[4]+40,Y2+H+14,"Saves the photo you keep",12)
open("wireframes/wireframes.svg","w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1650 1060" font-family="\'Comic Neue\',\'Bradley Hand\',\'Comic Sans MS\',cursive" fill="#1e1e1e"><defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1L9 5L1 9" fill="none" stroke="#1e1e1e" stroke-width="1.6"/></marker></defs><rect width="1650" height="1060" fill="#fff"/>'+"".join(svg)+"</svg>")
json.dump(dict(type="excalidraw",version=2,source="https://excalidraw.com",elements=els,appState=dict(viewBackgroundColor="#ffffff"),files={}),open("wireframes/wireframes.excalidraw","w"))
