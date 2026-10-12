import sys, re
from pptx import Presentation
p = Presentation(sys.argv[1])
m = p.slide_masters[0]
th = [pt for pt in m.part.package.iter_parts() if 'theme' in str(pt.partname)][0].blob.decode('utf8','ignore')
print("fonts", re.findall(r'<a:(?:latin) typeface="([^"]+)"', th)[:4])
print("colors", re.findall(r'<a:(dk1|lt1|dk2|lt2|accent\d)>.*?(?:val|lastClr)="([0-9A-F]{6})"', th)[:10])
for L in m.slide_layouts:
    if L.name in ("Title Only","Title Slide","Title and Content"):
        for ph in L.placeholders:
            x = ph._element.xml
            print(L.name, ph.name, re.findall(r'sz="(\d+)"', x)[:3], re.findall(r'cap="(\w+)"', x)[:1], re.findall(r'b="(\d)"', x)[:1])
tx = m._element.xml
print("master title/body sz", re.findall(r'<p:(titleStyle|bodyStyle)>.*?sz="(\d+)"', tx, re.S))
print("layouts", [L.name for L in m.slide_layouts][:40])
