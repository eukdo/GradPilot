"""Build other-department courses that count toward a major (전공 간 교차인정).

Input:  tmp/pdfs/pages{2022..2026}.json (scripts/schools/yonsei/history.py cache of the 대학요람),
        lib/schools/yonsei/data/program-requirements.json (department curriculum table pages).
Output: lib/schools/yonsei/data/cross-listing.json

Two kinds of data:

  * tables: courses printed in a department's own curriculum table (전기/전필/전선
    rows) whose code belongs to another department, e.g. MAT2016 공학수학(3) in the
    전기전자공학부 table. They are part of that major as printed.
  * rules: 전공 간 교차인정 clauses in each department's 졸업요건 text. The clauses are
    written as prose, so the rules below were read by hand from the 2026 edition.
    For every edition the script looks for the clause's marker text (spaces ignored)
    and keeps the rule for that cohort only when the marker is there; codes listed
    with `find` are kept only when that edition names them near the marker.

Rule text is read from the edition PDF with poppler's pdftotext when the PDF sits in the
cache (tmp/pdfs/yonsei{year}.pdf, yonsei26.pdf): the 2024·2025 page cache moves numbers
and course codes around, which dropped code lists such as 시스템생물학's. Without the
PDF the page cache is used as before.
"""
from pathlib import Path
import json, re, shutil, subprocess, sys

root = Path(sys.argv[1] if len(sys.argv) > 1 else "tmp/pdfs")
read = lambda p: json.loads(Path(p).read_text(encoding="utf8"))
sections = read("lib/schools/yonsei/data/program-requirements.json")
db = read("lib/schools/yonsei/data/history.json")
KIND = {"전기": "전공기초", "전필": "전공필수", "전선": "전공선택"}
ROW = re.compile(r"(전기|전필|전선)\s+([A-Z]{3}\d{4})\s+(\S+)")
squash = lambda s: re.sub(r"\s+", "", s)

# The rules below were read from the 2026 대학요람 (and the older editions where the wording differs).
# `marker` lists text that must all appear within 500 characters of the first one (spaces
# ignored; the 2024·2025 text layer moves numbers and parentheses, so markers avoid them).
# `find` keeps only the codes that edition names within `window` characters of the marker;
# `names` resolves course titles to that edition's codes, restricted to the given prefix.
RULES = [
    dict(id="ell-clc", department="영어영문학과", marker=["교차인정과목중", "영어영문학전공으로인정"],
         find=["CLC2107", "CLC2402", "CLC3703", "CLC3704", "CLC4702", "CLC4707"],
         window=2500, maxCourses=2, maxCredits=6,
         text="UIC 비교문학과문화 지정 과목 중 2과목(6학점)까지 영어영문학 전공으로 인정"),
    dict(id="ell-ttp", department="영어영문학과", marker=["TTP3803", "영어영문학과전공선택"], codes=["TTP3803"],
         text="영어교재연구및지도법은 영어영문학과 전공선택으로 인정"),
    dict(id="psy-cog", department="심리학과", marker=["UIC1701", "심리학과전공선택으로인정"],
         find=["COG3101", "COG3104", "COG3105", "COG4101", "UIC1701"], window=-400,
         text="인지과학 연계전공 4과목과 Psychology Of Happiness는 심리학과 전공선택으로 인정"),
    dict(id="eco-sta", department="경제학부", marker=["해당하는수준이므로학번", "경제학전공으로인정"],
         find=["STA3126", "STA2103"], window=-200, tracks=["단일전공"],
         text="응용통계학과 수리통계학(1)은 경제학 전공으로 인정(응용통계학 이중전공·부전공 제외)"),
    dict(id="eco-biz", department="경제학부", marker=["과목에대하여최대", "전공간교차인정", "BIZ1101"],
         find=["BIZ1101", "BIZ3108", "BIZ2119"], window=300, maxCredits=6,
         text="경영대학 회계원리(1)·(2)·재무관리는 최대 6학점까지 전공선택으로 인정(우리 대학 경영대학 이수분만)"),
    dict(id="biz-eco", department="경영학과", marker=["ECO1104", "경영학과전공선택"], find=["ECO1103", "ECO1104"],
         window=-200, text="상경대학 미시경제원론·거시경제원론은 경영학과 전공선택으로 인정"),
    dict(id="che-list", department="화학과", marker=["최대3과목", "으로제한함"],
         find=["BIO1001", "BIO1002", "MAT2001", "MAT2002", "LSB3101", "LSB3102"], window=-500,
         maxCourses=3, maxCredits=9,
         text="일반생물학및실험1·2, 고등미적분학1·2, 생화학1·2는 최대 3과목(9학점)까지 화학과 전공선택으로 인정"),
    dict(id="che-mat", department="화학과", marker=["MAT2002", "화학과전공선택과목으로인정하기로함"],
         codes=["MAT2001", "MAT2002"], since=2023,
         text="고등미적분학1·2는 화학과 전공선택으로 인정(2023학번부터)"),
    dict(id="che-any", department="화학과", marker=["생명시스템대학의모든학과에서개설되는", "화학과전공선택과목으로인정함"],
         colleges=["이과대학", "공과대학", "생명시스템대학"], levels=[2000, 3000, 4000], maxCredits=6,
         exclude=["BTE2101", "BTE2201", "DAA3210", "DAA3220", "DAA3240", "DAA2240", "MST2220", "MST3590",
                  "MST3610", "MST3670"],
         text="이과·공과·생명시스템대학 2~4학년 전공과목 중 최대 6학점(내용 중복 과목·교양 성격·P/NP 과목 제외)"),
    dict(id="ess-any", department="지구시스템과학과", marker=["본학과의전공선택과목의학점으로인정", "생명시스템대학최대"],
         colleges=["이과대학", "공과대학", "생명시스템대학"], levels=[3000, 4000], maxCredits=6,
         limits={"생명시스템대학": 3, "공과대학": 3}, tracks=["단일전공"],
         text="단일전공자는 이과·공과·생명시스템대학 3·4학년 전공과목 중 최대 6학점(생명시스템·공과대학은 각 3학점)"),
    dict(id="ast-phy", department="천문우주학과", marker=["타전공과목교차인정", "일반역학", "현대물리학", "학점을전공선택으로인정"],
         codes=["PHY3110", "PHY3111", "PHY2103", "PHY2104"], maxCredits=6,
         text="물리학과 일반역학(1)·(2), 현대물리학(1)·(2) 중 6학점을 전공선택으로 인정"),
    dict(id="atm", department="대기과학과", marker=["타과전공과목전선교차인정"], tracks=["단일전공"],
         names={"MAT": ["선형대수(1)", "선형대수(2)", "수치해석", "편미분방정식", "통계학"],
                "PHY": ["일반역학(1)", "일반역학(2)", "현대물리학(1)", "현대물리학(2)", "전자기학(1)", "전자기학(2)",
                        "수리물리학(1)", "수리물리학(2)"],
                "CHE": ["분석화학(1)", "분석화학(2)", "환경화학"], "BIO": ["환경생물학"],
                "ESS": ["위성지구과학및실습"]}, maxCredits=6,
         text="수학·물리학·화학·시스템생물학·지구시스템과학과 지정 과목 중 최대 6학점을 전공선택으로 인정"),
    dict(id="meu-eng", department="기계공학부", marker=["ENG2010", "창의", "전공선택으로인정"], codes=["ENG2010", "ENG4005"],
         text="AIM어드벤쳐디자인·AIM캡스톤디자인은 전공선택(캡스톤은 4학년 종합설계 대체)으로 인정, 전기전자공학·컴퓨터과학 전공과 중복 인정 불가"),
    dict(id="eee-eng", department="전기전자공학부", marker=["어드벤처디자인(ENG2010)과목은전공선택으로인정"],
         codes=["ENG2010"], text="AIM어드벤처디자인은 전공선택으로 인정"),
    dict(id="csi-eng", department="컴퓨터과학과", marker=["ENG2010", "컴퓨터과학과전공으로인정"],
         codes=["ENG2010", "ENG4005"], text="AIM캡스톤디자인·AIM어드벤쳐디자인은 컴퓨터과학과 전공으로 인정"),
    dict(id="sys-eee", department="시스템반도체공학과", marker=["EEE3240", "전공선택으로인정"], codes=["EEE3240"],
         text="전기전자공학과 전기전자재료는 전공선택으로 인정"),
    dict(id="soc-biz", department="사회학과", marker=["BIZ4182", "창업교과목은최대"], codes=["BIZ4182"],
         maxCourses=2, maxCredits=6, text="경영대학 창업303:창업하기는 창업 교과목 최대 2과목(6학점) 안에서 인정"),
    dict(id="cnt-dsn", department="의류환경학과", marker=["DSN2110", "의류환경학과전공선택"], codes=["DSN2110"],
         text="통합디자인학과 패션일러스트레이션은 의류환경학과 전공선택으로 인정"),
    dict(id="dsn-cnt", department=["통합디자인학과", "생활디자인학과"], marker=["CNT2115", "DSN2110", "교차인정"], codes=["CNT2115"],
         text="의류환경학과 의류드로잉및도식화는 통합디자인학과 전공(패션일러스트레이션 대체)으로 인정"),
    dict(id="fns", department="식품영양학과", marker=["CHE2103", "식품영양학과전공선택"],
         find=["CHE2103", "BTE2201"], window=-200,
         text="화학과 유기화학1과 생명공학과 생물유기화학은 식품영양학과 전공선택으로 인정"),
    dict(id="cfs", department="아동·가족학과", marker=["PSY4114", "SOW3117"],
         find=["PSY4114", "PSY3103", "SOW3103", "SOW4111", "SOW3117"], window=300, maxCourses=2, maxCredits=6,
         text="심리학과·사회복지학과 지정 과목 중 최대 2과목(6학점)을 전공선택으로 인정"),
    dict(id="bio", department="시스템생물학과", marker=["시스템생물학전공선택과목으로인정"],
         find=["CHE2103", "CHE3110", "BCH3108", "BCH4112", "BCH3123", "BTE2201", "BTE4402"], window=700,
         text="화학·생화학·생명공학 전공의 지정 과목은 시스템생물학 전공선택으로 인정(서로 중복 수강 불가 과목은 학과 확인)"),
]
# 사회과학대학 공통과목(SOS): 2025학번부터 학과별 최대 인정 범위 안에서 졸업 심사 시 자동으로 전공선택 인정.
for dept, courses in [("정치외교학과", 3), ("행정학과", 5), ("언론홍보영상학부", 4), ("사회복지학과", 3),
                      ("사회학과", 3), ("문화인류학과", 3)]:
    RULES.append(dict(id="sos-" + dept, department=dept, marker=["학과별전공선택과목인정은별도신청없이"],
                      prefixes=["SOS"], since=2025, maxCourses=courses, maxCredits=courses * 3,
                      text="사회과학대학 공통과목은 최대 " + str(courses) + "과목(" + str(courses * 3)
                      + "학점)까지 전공선택으로 인정(2025학번부터, 세부 영역별 한도는 학과 확인)"))


PDF = {2022: "yonsei2022.pdf", 2023: "yonsei2023.pdf", 2024: "yonsei2024.pdf", 2025: "yonsei2025.pdf",
       2026: "yonsei26.pdf"}


def prose(year, pages):
    """Page texts for rule markers: pdftotext reading order when possible."""
    pdf = root / PDF[year]
    if not pdf.exists() or not shutil.which("pdftotext"):
        return pages
    text = subprocess.run(["pdftotext", str(pdf), "-"], capture_output=True, check=True).stdout.decode("utf8")
    return {str(i + 1): t for i, t in enumerate(text.split("\f")) if t.strip()}


def edition(year):
    pages = read(root / f"pages{year}.json")
    tables = {}
    for s in sections[str(year)]:
        found = {}
        for pg in s["pages"]:
            for kind, code, name in ROW.findall(pages.get(str(pg), "")):
                # '*'는 AI융합심화 등 별도 과정 과목 표시다.
                if code[:3] not in s["prefixes"] and not name.startswith("*"):
                    found.setdefault(code, KIND[kind])
        if found:
            key = "|".join([s["header"] or "", " ".join(s["prefixes"]), str(s["pages"][0])])
            tables[key] = found
    text, starts = "", []
    for pg, t in sorted(prose(year, pages).items(), key=lambda x: int(x[0])):
        starts.append((len(text), int(pg)))
        text += squash(t)
    page_at = lambda i: max(p for at, p in starts if at <= i)
    titles = {}
    for code, rec in db[str(year)]["records"].items():
        titles.setdefault((code[:3], squash(rec[0])), []).append(code)
    rules = []
    for r in RULES:
        if year < r.get("since", 0):
            continue
        first, *rest = [squash(m) for m in r["marker"]]
        at = text.find(first)
        while at >= 0 and not all(m in text[max(0, at - 500):at + 500] for m in rest):
            at = text.find(first, at + 1)
        if at < 0:
            print(year, "no marker", r["id"], file=sys.stderr)
            continue
        rule = {k: v for k, v in r.items() if k not in ("marker", "find", "window", "names")}
        if "find" in r:
            w = r["window"]
            near = text[max(0, at + w):at + 300] if w < 0 else text[at:at + w]
            rule["codes"] = [c for c in r["find"] if c in near]
        if "names" in r:
            rule["codes"] = sorted({c for prefix, names in r["names"].items() for n in names
                                    for c in titles.get((prefix, squash(n)), [])})
        if "codes" in rule and not rule["codes"]:
            print(year, "no codes", r["id"], file=sys.stderr)
            continue
        rule["page"] = page_at(at)
        rules.append(rule)
    return {"tables": tables, "rules": rules}


out = {str(y): edition(y) for y in range(2022, 2027)}
Path("lib/schools/yonsei/data/cross-listing.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf8")
for y, e in out.items():
    print(y, len(e["tables"]), "tables,", len(e["rules"]), "rules")
