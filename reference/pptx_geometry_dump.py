import sys
from pptx import Presentation
from pptx.util import Emu
p = Presentation(sys.argv[1])
pt = lambda e: round(Emu(e).pt, 1) if e is not None else None
print("size", pt(p.slide_width), pt(p.slide_height), "slides", len(p.slides))
for i, s in enumerate(p.slides, 1):
    print(f"--- {i} id={s.slide_id} layout={s.slide_layout.name}")
    for sh in s.shapes:
        t = sh.text_frame.text.replace("\n", " / ")[:70] if sh.has_text_frame else ""
        sizes = set()
        if sh.has_text_frame:
            for para in sh.text_frame.paragraphs:
                for r in para.runs:
                    if r.font.size: sizes.add(r.font.size.pt)
        print(f"  {sh.shape_type!s:22.22} {sh.name[:22]:22} [{pt(sh.left)},{pt(sh.top)},{pt(sh.width)},{pt(sh.height)}] {sorted(sizes)} {t}")
    
