"""Extract per-department graduation designations from the Sinchon bulletin text cache.

Input:  tmp/pdfs/pages{2022..2026}.json (scripts/schools/yonsei/history.py cache of the 대학요람),
        lib/schools/yonsei/data/history.json (course names/credits per edition).
Output: lib/schools/yonsei/data/program-requirements.json

Each department curriculum table is located by the page runs that list
"전기/전필/전선 + 학정번호" rows. For every run the script records the
designated 전공기초/전공필수/전공선택 courses, any 택1/대체 alternatives stated in
the footnotes, and text requirements (설계, 실험, 어학, 논문·졸업시험) with their
page numbers so the app can show them next to the evaluation.
"""
from pathlib import Path
import collections, json, re, sys

root = Path(sys.argv[1] if len(sys.argv) > 1 else "tmp/pdfs")
read = lambda p: json.loads(Path(p).read_text(encoding="utf8"))
db = read("lib/schools/yonsei/data/history.json")
LAST = {2022: 675, 2023: 690, 2024: 706, 2025: 717, 2026: 290}
TAG = {"전기": 1, "전공기초": 1, "전필": 2, "전공필수": 2, "전선": 3, "전공선택": 3}
ROW = re.compile(
    r"(?<![A-Z가-힣])(전기|전필|전선|전공기초|전공필수|전공선택)\s+([A-Z]{3}\d{4})\s*([^\n]*?)\s+(\d{1,2}(?:\.\d)?)(?=[\s(]|$)"
)
CODE = re.compile(r"\b([A-Z]{3}\d{4})\b")
HEADER = re.compile(r"【\s*([^】]*?)\s*】[ \t]*([^\n]*)")


def nfkc(s):
    import unicodedata
    return unicodedata.normalize("NFKC", s)


def title_key(s):
    return re.sub(r"[\s()·․,.:'’‐\-ⓟ*○△□]", "", nfkc(s)).upper()


EXTRA = [
    ("design", re.compile(r"설계\s*\d+\s*학점|설계학점|캡스톤|종합설계")),
    ("lab", re.compile(r"실험[^\n]{0,40}(필수|이상)|(필수|이상)[^\n]{0,30}실험")),
    ("language", re.compile(r"TOEIC|TOEFL|TEPS|OPIc|HSK|JLPT|DELF|TORFL|토익|토플|어학\s*(인증|능력|성적|시험)|외국어\s*(인증|능력|시험|이수)|공인\s*영어|제2외국어\s*(의무|이수|대체|요건|\d)")),
    ("thesis", re.compile(r"졸업\s*논문|졸업\s*시험|종합\s*시험|졸업\s*작품|졸업\s*연주|졸업\s*발표|졸업\s*프로젝트|졸업\s*전시|졸업\s*공연|학위\s*논문|논문\s*(제출|심사|대체)")),
]
RULE = re.compile(r"필수|이수|해야|하여야|요건|졸업|통과|제출|면제|대체|학번|이상|인정")
DESCRIPTION = re.compile(r"[A-Z]{3}\d{4}(?:,\d{4})*\s*\S[^\n]*?\([A-Z][A-Za-z ,&'’():-]{3,}\)")
# Hand-checked table boundaries where the 2025–2026 text layer interleaves departments.
SPLIT = {
    2025: {279: "지능형반도체전공"},
    2026: {91: "건축학(5년제)전공", 135: "지능형반도체전공", 136: "모빌리티시스템전공"},
}
ALT = re.compile(r"대체|택\s*1|택일|중\s*(?:1|한)\s*과목|또는")


def rows_of(text):
    for tag, code, name, credit in ROW.findall(text):
        c = float(credit)
        if not 0 < c <= 15:
            continue
        yield TAG[tag], code, re.sub(r"[\sⓟ*○△□]+$", "", name).strip(), c


def build(year):
    pages = read(root / f"pages{year}.json")
    records = db[str(year)]["records"]
    by_title = collections.defaultdict(set)
    for code, rec in records.items():
        by_title[title_key(rec[0])].add(code)
    headers = []
    table = {}
    leading = set()  # pages whose department header precedes the first table row
    for k, body in pages.items():
        n = int(k)
        if not 12 <= n <= LAST[year]:
            continue
        first_row = ROW.search(body)
        for m in HEADER.finditer(body):
            name = (m.group(1) or m.group(2)).replace("\n", "").replace(" ", "")
            lead = bool(first_row) and m.start() < first_row.start() and "교과과정" in body[m.end():m.end() + 120]
            headers.append((n, 0 if lead or not first_row else 1, nfkc(name)))
            if lead:
                leading.add(n)
        rows = list(rows_of(body))
        if len(rows) >= 3:
            table[n] = rows
    # Group table pages by dominant prefix; a new header always starts a new group.
    groups = []
    header_pages = {}
    for n, _, h in headers:
        header_pages.setdefault(n, []).append(h)
    for n in sorted(table):
        prefix = collections.Counter(r[1][:3] for r in table[n]).most_common(1)[0][0]
        last = groups[-1] if groups else None
        # A header splits tables when it sits between them, or when it opens this page's table
        # (some editions print a description first, so "교과과정" must follow the header closely).
        fresh = bool(last) and any(last["pages"][-1] < p < n or (p == n and n in leading) for p in header_pages)
        forced = SPLIT.get(year, {}).get(n)
        if last and last["prefix"] == prefix and n - last["pages"][-1] <= 3 and not fresh and not forced:
            last["pages"].append(n)
        else:
            groups.append({"prefix": prefix, "pages": [n], "name": forced})
    out = []
    for gi, g in enumerate(groups):
        first, last_page = g["pages"][0], g["pages"][-1]
        floor = groups[gi - 1]["pages"][-1] if gi else 0
        # A header belongs to this table when it follows the previous table and precedes this one.
        near = [(p, h) for p, side, h in headers if (floor, 0) < (p, side) <= (first, 0) and p >= first - 8]
        header = g["name"] or (near[-1][1] if near else None)
        start = near[-1][0] if near else first - 1
        nxt = groups[gi + 1]["pages"][0] if gi + 1 < len(groups) else LAST[year] + 1
        stop = min(last_page + 2, nxt - 1)
        later = [p for p, _, _ in headers if last_page < p <= stop]
        if later:
            stop = min(later) - 1
        rows = {}
        for n in g["pages"]:
            for tag, code, name, credit in table[n]:
                rec = records.get(code)
                if code not in rows:
                    rows[code] = [tag, credit, name or (rec[0] if rec else ""), n]
                elif rows[code][0] != tag:
                    rows[code][0] = min(rows[code][0], tag)
        counts = collections.Counter(c[:3] for c in rows)
        text_pages = [n for n in range(start, stop + 1) if n in g["pages"] or n == start or n - 1 in g["pages"]]
        name_to_code = {}
        for code, (tag, credit, name, _) in rows.items():
            name_to_code[title_key(name)] = code

        def codes_in(line):
            found = [c for c in CODE.findall(line)]
            # Course titles without codes: match the department table first, then the edition.
            for piece in re.split(r"[,，、/]|또는|및|와|과\s|중|택", line):
                key = title_key(re.sub(r"\(\d+(?:\.\d)?\)$", "", piece.strip()))
                if len(key) < 3:
                    continue
                if key in name_to_code:
                    found.append(name_to_code[key])
                elif len(by_title.get(key, ())) == 1:
                    found.append(next(iter(by_title[key])))
            seen = []
            for c in found:
                if c not in seen:
                    seen.append(c)
            return seen

        extras, choice, alt = [], [], {}
        for n in text_pages:
            body = pages.get(str(n), "")
            lines = [l.strip() for l in body.splitlines()]
            for i, line in enumerate(lines):
                if not line or ROW.search(line) and not ALT.search(line):
                    continue
                foreign = [c for c in CODE.findall(line) if c not in rows and c[:3] not in counts]
                if foreign and len(foreign) == len(CODE.findall(line)):
                    continue
                for kind, rx in EXTRA:
                    if rx.search(line) and RULE.search(line) and not DESCRIPTION.search(line) and sum(e["kind"] == kind for e in extras) < 4:
                        snippet = line
                        if len(snippet) < 50 and i + 1 < len(lines) and not ROW.search(lines[i + 1]):
                            snippet += " " + lines[i + 1]
                        snippet = re.sub(r"\s+", " ", snippet)[:220]
                        if not any(e["text"] == snippet for e in extras):
                            extras.append({"kind": kind, "text": snippet, "page": n})
                if ALT.search(line) and not ROW.search(line):
                    codes = codes_in(line)
                    designated = [c for c in codes if rows.get(c, [9])[0] <= 2]
                    if "대체" in line and len(codes) >= 2 and designated:
                        slot = designated[-1] if len(designated) == 1 else designated[0]
                        for c in codes:
                            if c != slot:
                                alt.setdefault(slot, [])
                                if c not in alt[slot]:
                                    alt[slot].append(c)
                    elif re.search(r"택\s*1|택일|중\s*(?:1|한)\s*과목", line) and len(codes) >= 2:
                        if codes not in choice:
                            choice.append(codes)
        # A lab rule is structured only when a footnote states how many listed labs are needed.
        lab = None
        pool = [c for c, r in rows.items() if r[0] == 3 and "실험" in r[2] and c[:3] == g["prefix"]]
        for e in extras:
            m = re.search(r"실험[^\n]{0,80}?중\s*(\d+)\s*(과목|학점)\s*이상", e["text"])
            if e["kind"] != "lab" or not m:
                continue
            named = [c for c in codes_in(e["text"][: m.start(1)]) if c in pool]
            codes = named if len(named) >= 2 else pool if re.search(r"전선\s*실험\s*과목", e["text"]) else []
            need = int(m.group(1))
            unit = "courses" if m.group(2) == "과목" else "credits"
            if len(codes) >= 2 and (len(codes) if unit == "courses" else sum(rows[c][1] for c in codes)) > need:
                lab = {"codes": sorted(codes), unit: need, "page": e["page"]}
                break
        design = None
        for e in extras:
            m = re.search(r"설계\s*(\d+)\s*학점", e["text"])
            if e["kind"] == "design" and m:
                design = {"credits": int(m.group(1)), "abeek": bool(re.search(r"인증|ABEEK|Abeek", e["text"])), "page": e["page"]}
        out.append(
            {
                "header": header,
                "prefix": g["prefix"],
                "prefixes": [p for p, _ in counts.most_common() if counts[p] >= 3 or p == g["prefix"]],
                "pages": g["pages"],
                "core": sorted(c for c, r in rows.items() if r[0] == 1),
                "required": sorted(c for c, r in rows.items() if r[0] == 2),
                "credits": {c: r[1] for c, r in rows.items() if r[0] <= 2},
                "choice": choice,
                "alternatives": alt,
                "lab": lab,
                "design": design,
                "extras": extras[:24],
            }
        )
    return out


result = {year: build(year) for year in range(2022, 2027)}
Path("lib/schools/yonsei/data/program-requirements.json").write_text(
    json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf8"
)
for year, groups in result.items():
    print(year, len(groups), sum(len(g["core"]) + len(g["required"]) for g in groups), "designated",
          sum(len(g["extras"]) for g in groups), "notes")
