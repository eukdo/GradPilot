"""Build offline transcript indexes from official Sinchon bulletins. Requires pdfplumber and pypdfium2."""
import json,re,pathlib,sys
import pypdfium2 as pdfium
import pdfplumber
root=pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "tmp/pdfs")
# Viewer page numbers, stopping at the last pharmacy page before Mirae.
years={2022:(982033,675,397,435),2023:(982035,690,398,436),2024:(982037,706,403,441),2025:(982039,717,412,449),2026:(1013218,290,196,198)}
def read(path):return json.loads(path.read_text(encoding="utf8"))
def key(s):return re.sub(r"[\s()·.,:’'‐-]","",s.upper())
def pages_for(year,stop,start):
    path=root/("yonsei"+str(year if year<2026 else 26)+".pdf")
    raw=root/f"pages{year}.json"
    tab=root/f"gen{year}.json"
    if raw.exists() and tab.exists():return read(raw),read(tab)
    with pdfplumber.open(path) as doc:tabs=[doc.pages[n-1].extract_tables() for n in (start,start+1)]
    pages={}
    doc=pdfium.PdfDocument(path)
    for i in range(stop):
        page=doc[i]; text=page.get_textpage()
        pages[str(i+1)]=text.get_text_bounded().replace("\r","")
        text.close();page.close()
    doc.close()
    return pages,tabs

def course_overview():
    raw=root/'overview2026.json'
    if raw.exists():return read(raw)
    doc=pdfium.PdfDocument(root/'yonsei26-courses.pdf')
    pages={}
    for i in range(2,546):
        page=doc[i]; t=page.get_textpage()
        pages[str(i+1)]=t.get_text_bounded().replace('\r','')
        t.close();page.close()
    doc.close()
    return pages

def liberal(tabs,start):
    groups=[]
    for i,tables in enumerate(tabs):
        for table in tables:
            if len(table[0])!=3 or table[0][0]!='구분': continue
            for first,second,text in table[1:]:
                if not text:continue
                group=(second or first or '').replace('\n','').strip()
                if not group:
                    groups[-1][1]+=' '+text
                    continue
                if group.replace(' ','') in ('RC자기주도활동','RC심화','SE','YONSEIRC101'): group='RC교육'
                groups.append([group,text,start+i])
    assert len({a for a,_,_ in groups})==14
    result=[]
    for area,text,page in groups:
        text=re.sub(r'(?<=[가-힣])\n(?=[가-힣])','',text).replace('\n',' ')
        for title in ('오래된미래,르네상스','정의,평화,창조의보존','SPEAK, LISTEN, CONNECT'):
            text=text.replace(title,title.replace(',', '，'))
        text=re.sub(r'(\(\d\))\s+(?=[가-힣])',r'\1, ',text)
        base=''
        for name in text.split(','):
            name=name.strip(' ·').replace('，',',')
            if not name:continue
            if re.match(r'^\(\d\)',name):
                assert base
                name=base+name
            base=re.sub(r'\(\d\)$','',name) if re.search(r'\(\d\)$',name) else ''
            if name.endswith('(2)(심화)'):
                result.append([area,name.replace('(2)','(1)'),page])
            if not any(r[:2]==[area,name] for r in result):result.append([area,name,page])
    return result
pattern=re.compile(r'(?<![A-Z0-9])([A-Z]{3}[1-5]\d{3})\s*([^,;=]{1,65}?)\s+([0-9](?:\.5)?)\s+(?:[0-9](?:\(\d+\))?(?=\s|$))')
db={}
for year,(file_id,stop,start,end) in years.items():
    pages,tabs=pages_for(year,stop,start)
    liberal_rows=liberal(tabs,start)
    areas={key(name):area for area,name,_ in liberal_rows}
    records={}
    liberal_codes=set()
    def add(code,name,credits,page):
        name=name.strip(' ,:·*ⓟⓅ○△□◎▲◆①②③④⑤⑥⑦⑧⑨⑩※')
        if not name or name.startswith('~') or re.search(r'[A-Z]{3}\d{4}|[=<>]|[가-힣]다\.|^\d+$|^전[선기필] |^학점|^미정|^예정',name) or name.count('(')!=name.count(')'):return
        if start<=page<=end and key(name) in areas:liberal_codes.add(code)
        prev=records.get(code)
        if prev:
            if prev[1]==None and credits!=None:prev[1]=credits
            if re.search('[가-힣]',prev[0]) and not (key(name) in areas and not key(prev[0]) in areas):return
            if not re.search('[가-힣]',name):return
        records[code]=[name,credits if credits!=None else prev[1] if prev else None,page]
    for page0,t in pages.items():
        page=int(page0)
        if page>stop or page<3:continue
        for line in t.splitlines():
            # Mixed-script titles in these PDFs sometimes emit Hangul after the hours.
            if year in (2024,2025):
                line=re.sub(r'([A-Z]{3}\d{4} )([0-9A-Za-z]{1,12}) *(\(\d\))? (\d \d\(\d\)) ([가-힣]{2,24})\s*$',r'\1\2\5\3 \4',line)
            for m in pattern.finditer(line):
                code,name,cr=m.groups()
                add(code,name,float(cr),page)
            for name,code,cr in re.findall(r'([가-힣]{3,20})\(([A-Z]{3}[1-4]\d{3}),\s*(\d)\)',line):
                if key(name) in areas:add(code,name,float(cr),page)
            if not re.match(r'^[A-Z]{3}[1-5]\d{3}\s',line.strip()):continue
            m=re.fullmatch(r'([A-Z]{3}[1-5]\d{3})\s+(.{1,130})',line.strip())
            if not m:continue
            code,name=m.groups()
            name=re.sub(r'\([A-Za-z][^()]*\s*(?:\(\d\))?\)','',name).strip()
            name=re.sub(r'^(\d)\s+([가-힣]+)$',r'\2(\1)',name)
            name=re.sub(r'^RC\s*\((\d)\)\s*자기주도활동$',r'RC자기주도활동(\1)',name)
            if key(name) in areas:name=next(n for a,n,_ in liberal_rows if key(n)==key(name))
            elif not re.fullmatch(r'[가-힣0-9()]{2,25}',name) or not re.search('[가-힣]',name):continue
            if key(name) in areas or '(' in line or code.startswith('EEE'):
                add(code,name,None,page)
    if year==2026:
        titles={key(name):name for _,name,_ in liberal_rows}
        # Course outlines are a separate 2026 volume. Keep its ID alongside the viewer page.
        for p,t in course_overview().items():
            page=int(p)
            for m in re.finditer(r'\b([A-Z]{3}[1-5]\d{3}) ([^\n]+)',t):
                code,raw=m.groups()
                intro=285<=page<=325
                name=raw.strip()
                if name.endswith((' IN THE',' AND',' OF',' FOR')):
                    tail=t[m.end():].lstrip().split('\n')[0].strip()
                    if re.fullmatch('[A-Z ]{2,50}',tail):name+=' '+tail
                if intro:
                    combined=name+' '+t[m.end():].lstrip().split('\n')[0]
                    if key(name) not in titles and key(combined) in titles:name=combined
                if re.search(r'[가-힣]',name):
                    name=re.sub(r'\s+General Physics and Laboratory.*','',name)
                    name=re.split(r'\s*\(+(?=[A-Za-z]|\d+th )(?=[^가-힣]*$)',name,1)[0].strip()
                if intro and key(name) in titles:
                    name=titles[key(name)]
                    liberal_codes.add(code)
                elif code in records or not re.fullmatch(r'[\w &(),.·:\-/]{2,95}',name) or re.search(r'[가-힣]다[.]|[A-Z]{3}\d{4}|[,.:\-]$|^(?:개설|교과목|과목명|학점)',name) or name.count('(')!=name.count(')'):
                    continue
                if not re.search('[가-힣]',name) and not intro and name.upper()!=name:continue
                prev=records.get(code)
                if not prev or key(prev[0])!=key(name):
                    records[code]=[name,prev[1] if prev else None,page,1012669]
    db[year]=dict(id=file_id,liberal=liberal_rows,records=records,liberalCodes=sorted(liberal_codes))
    if year==2026:
        programs={re.sub(r'\s+', '',n).replace('․','·') for p,t in pages.items() if 12<=int(p)<=stop for n in re.findall(r'【([^】\n]{1,40})】',t)}
        db[year]['programs']=sorted(programs|{'경영학과','신학과','의예과','의학과','치의예과','치의학과','간호학과','약학과','첨단컴퓨팅학부','첨단융합공학부','사회환경시스템공학부'})
    print(year,len(liberal_rows),len(records),len([c for c in records if c[:2] in ('YC','UC')]),len([c for c in records if c.startswith("EEE")]))
pathlib.Path('lib/schools/yonsei/data/history.json').write_text(json.dumps(db,ensure_ascii=False,separators=(',',':')),encoding='utf8')
