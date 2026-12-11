"""Build the all-original competition cover as a 1440 by 960 lossless PNG."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
base=Path(__file__).resolve().parent
ink,cream,lime,purple,orange="#242137","#f5f2eb","#e3ed7f","#d9c9ed","#f3ad79"
im=Image.new("RGB",(1440,960),cream);d=ImageDraw.Draw(im)
def txt(x,y,label,px,kind="sans",color=ink):
    names={"sans":["segoeui.ttf","DejaVuSans.ttf"],"bold":["segoeuib.ttf","DejaVuSans-Bold.ttf"],"mono":["consola.ttf","DejaVuSansMono.ttf"],"serif":["georgiai.ttf","DejaVuSerif-Italic.ttf"]}
    for f in names[kind]:
        try: ft=ImageFont.truetype(f,px);break
        except OSError:continue
    else:raise RuntimeError("Font unavailable")
    d.text((x,y),label,font=ft,fill=color)
d.rectangle((0,0,1440,103),fill=ink)
txt(57,23,"Doorlist Relay",45,"bold",cream);txt(1023,36,"FRONTIER//26    SHIP",25,"mono",lime)
txt(60,146,"Two doors.",106,"bold");txt(60,266,"One guest list.",113,"serif","#55427d")
txt(66,454,"Merge the observations. Keep the doubt.",35)
def ticket(x,y,id,gate,when,color):
    d.rectangle((x+8,y+8,x+478,y+142),fill=ink)
    d.rectangle((x,y,x+470,y+134),fill=color,outline=ink,width=3)
    for yy in range(y+5,y+129,14):d.line((x+393,yy,x+393,yy+6),fill=ink,width=2)
    txt(x+20,y+10,gate+"  /  TRAINING PASS",18,"mono")
    txt(x+18,y+37,id,40,"bold");txt(x+20,y+96,when,20,"mono")
    v=x+408
    for w in [3,6,2,4,2,7,3]:d.rectangle((v,y+31,v+w,y+102),fill=ink);v+=w+3
ticket(870,151,"DL-1081","EAST","19:01:05 UTC  ± 5s",lime)
ticket(825,321,"DL-1081","WEST","19:00:59 UTC  ± 7s",purple)
d.rounded_rectangle((65,563,1375,832),radius=8,fill=ink)
txt(100,594,"RECONCILED FIXTURE NIGHT",23,"mono",purple)
for x,v,lab,c in [(102,"8","observations",cream),(435,"6","unique passes",lime),(760,"2","repeat scans",cream),(1050,"1","unresolved order",orange)]:
    txt(x,650,v,90,"serif",c);txt(x,761,lab,23,"mono",c)
d.line((64,869,1375,869),fill=ink,width=2)
txt(64,899,"Offline desk ledgers  /  Clock intervals  /  SHA-256 evidence chains",22,"mono")
im.save(base/"doorlist-cover.png",optimize=True)
