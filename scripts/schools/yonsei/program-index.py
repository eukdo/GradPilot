"""Build the course classification index from the Sinchon bulletin text cache."""
from pathlib import Path
import re,json,sys
root=Path(sys.argv[1] if len(sys.argv) > 1 else "tmp/pdfs")
read=lambda p:json.loads(p.read_text(encoding="utf8"))
db=read(Path("lib/schools/yonsei/data/history.json"))
out={}
for i,year in enumerate(range(2022,2027)):
    pages=read(root/f"pages{year}.json")
    records=db[str(year)]["records"]
    tags={}
    extra={}
    for page,body in pages.items():
        if not 12<=int(page)<=[675,690,706,717,290][i]:continue
        for line in body.splitlines():
            for m in re.finditer(r'(전기|전필|전선|MR|ME)\s+(?:전공\s+)?([A-Z]{3}\d{4})\b',line):
                tag,code=m.groups()
                if code not in records:continue
                tag={"전기":1,"전필":2,"전선":3,"MR":2,"ME":3}[tag]
                # Avoid interpreting a different department's cross-listing as required.
                if records[code][2]==int(page) or code not in tags:
                    tags[code]=tag
            if year!=2026:continue
            m=re.fullmatch(r'(?:(\d) ([12]) )?(전필|전선|전기) ((?:MED|DEN|CRP)\d{4}) (.{2,52}?) (\d+(?:\.5)?)\s*(?:강의|실습|기타)?',line.strip())
            if m:
                grade,term,tag,code,title,credit=m.groups()
                if not 0<float(credit)<=15:continue
                tags[code]={"전기":1,"전필":2,"전선":3}[tag]
                if code not in extra:extra[code]=[title,float(credit),int(grade or 0),int(term or 0),int(page)]
                elif extra[code][3]!=int(term or 0):extra[code][3]=0
    out[year]={"tags":tags,"extra":extra}
    print(year,len(tags),len(extra))
Path("lib/schools/yonsei/data/program-index.json").write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')),encoding='utf8')

