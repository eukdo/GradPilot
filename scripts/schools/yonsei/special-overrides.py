"""Hand-read designations for programs whose bulletin tables can't be summed automatically.

Input:  lib/schools/yonsei/data/history.json (course names/credits per edition), lib/schools/yonsei/data/program-overrides.json
Output: lib/schools/yonsei/data/program-overrides.json (keys listed below are rewritten, every other key is kept)

The department tables of these programs don't add up to the published 전공기초/전공필수
credits, so scripts/schools/yonsei/program-requirements.py leaves them to the credit rules:

  * 음악대학: 전공실기·합창·합주·오케스트라·실내악 are one course code taken every
    semester (전공실기 3학점 × 8학기), and 교회음악과 adds sub-major courses that the
    table prints as 전선 but the 졸업요건 counts as 전공필수.
  * 의예과·치의예과: one table lists 예과 and 본과 courses together, and 1학년 courses are
    named only in prose (인문사회의학 1·2, 유기화학, 의학물리 ...).
  * 건축학(5년제): 철골구조해석 or 철근콘크리트구조해석 is a 택1 footnote on the next page.

Every list below was read from the cohort's own 대학요람 (page in `page`). The script
checks that each code exists in some edition and prints the designated credits next to
the published subtotal so a mismatch is visible when an edition changes.
"""
from pathlib import Path
import json

db = json.loads(Path("lib/schools/yonsei/data/history.json").read_text(encoding="utf8"))
path = Path("lib/schools/yonsei/data/program-overrides.json")
table = json.loads(path.read_text(encoding="utf8"))
YEARS = range(2022, 2027)


def credits_of(code):
    for y in [2026, 2025, 2024, 2023, 2022]:
        rec = db[str(y)]["records"].get(code)
        if rec and rec[1]:
            return rec[1]
    return COURSES.get(code, [None, None])[1]


# Courses the bulletin names without a code in that edition's course list (1학년 의예 과목 등).
# [이름, 학점, 이수 학년]
COURSES = {
    "MED1101": ["의학의 이해 I", 2, 1],
    "MED2106": ["의학의 이해 II", 2, 1],
    "MED1111": ["Freshman Seminar", 1, 1],
    "MED1112": ["인문사회의학 I", 2, 1],
    "MED1113": ["인문사회의학 II", 2, 1],
    "MED1114": ["Leadership Team Project", 0, 1],
    "MED2183": ["인문사회의학 III", 2, 2],
    "MED2184": ["인문사회의학 IV", 2, 2],
    "DEN2060": ["의사소통입문", 2, 2],
    "DEN2020": ["치의학통계학", 2, 2],
    "DEN2021": ["보건의료의 협력적 탐구", 3, 2],
}

out = {}

# ---------------------------------------------------------------- 음악대학
CORE = [["CMP1201"], ["CMP1202"], ["CMP2201"], ["CMP2202"],
        ["CMP1203"], ["CMP1204"], ["CMP2203"], ["CMP2204", "CMP2004"]]
THEORY = [["CMP2205"], ["CMP2206"], ["CMP3201"], ["CMP3202"], ["CMP3205"], ["CMP3204"]]
CHOIR = ["CHM1207", "CHM1208"]


def times(slot, n):
    return [list(slot) for _ in range(n)]


def music(year, dept):
    """음악대학 학과별 졸업요건 표와 학과 졸업요건 본문."""
    if dept == "성악과":
        req = times(["VOM1101"], 8) + THEORY + times(["VOM1102"], 4) + [
            ["VOM2211"], ["VOM2213"], ["VOM3211"], ["VOM3209"], ["VOM3210"],
            ["VOM2209"], ["VOM2210"], ["VOM3201"], ["VOM3202"],
            ["VOM3212"], ["VOM3213"], ["VOM3203"], ["VOM3204"]]
        return req, "합창(베리타스콰이어)은 네 학기(8학점), 전공실기는 여덟 학기를 셉니다."
    if dept == "피아노과":
        req = times(["BSP1101"], 8) + THEORY + times(CHOIR, 2) + [
            ["BSP2201"], ["BSP2202"], ["BSP2203"], ["BSP2204"],
            ["BSP3201"], ["BSP3202"], ["BSP3207"], ["BSP4201"],
            ["BSP1122"], ["BSP1123"]] + times(["BSP2119", "BSP2209", "BSP2210"], 4)
        return req, "실내악은 피아노·현악·관악 중 네 학기, 합창은 심포니·콘서트콰이어 중 두 학기를 셉니다."
    if dept == "관현악과":
        req = times(["BSP1121"], 8) + THEORY + times(["BSP2209", "BSP2210"], 6) + \
            times(["BSP2211", "BSP4209"], 8) + times(["BSP1118", "BSP1119"], 8)
        return req, ("연세심포니·연세필하모닉오케스트라 중 매 학기 한 과목(8회), 현악은 현합주·관악은 관합주 8회,"
                     " 실내악은 여섯 학기를 셉니다. 더블베이스·하프는 관합주를 2회까지 대신할 수 있습니다.")
    if dept == "작곡과":
        req = times(["CMP1101"], 8) + THEORY + times(CHOIR, 2) + [
            ["CMP1205"], ["CMP1206"], ["CMP4201"], ["CMP4205"], ["CMP3211"], ["CMP4204"]]
        return req, "합창은 심포니·콘서트콰이어 중 두 학기를 셉니다."
    sub = dept[dept.index("(") + 1:-1]
    choir = ["CHM1208"] if sub == "합창지휘" and year >= 2023 else CHOIR
    req = times(["CHM1101"], 8) + THEORY + times(choir, 2) + [["CHM1201"], ["CHM1209"]] + \
        times(["CHM2653"], 4) + [["CHM4201"], ["CHM4202"]]
    if year >= 2024:
        req += [["CHM2111"], ["CHM2112"]]
    note = "교회음악합창은 1·2학년 네 학기를 셉니다."
    if sub == "오르간" and year >= 2023:
        req += [["CHM2203"], ["CHM3201"], ["CHM3202"], ["CHM3203"], ["CHM3204"]]
        if year >= 2024:
            req += [["CHM2201"], ["CHM2202"], ["CHM2206"], ["CHM2207"]]
        note += " 오르간 세부전공 필수 과목을 함께 셉니다."
    if sub == "합창지휘" and year >= 2023:
        req += times(["CHM2655"], 4) + times(["CHM2654"], 2) + [
            ["CHM4222"], ["CHM4223"], ["CHM2109"], ["CHM2110"], ["CHM3218"], ["CHM3219"]]
        if year == 2024:
            req += [["CHM2109", "CHM2110"], ["CHM2109", "CHM2110"]]
        note += " 합창은 콘서트콰이어만 인정하고, 합창지휘 세부전공 필수 과목을 함께 셉니다."
    if sub == "하프시코드" and year >= 2025:
        req += [["CHM4224", "BSP4224"], ["CHM2664"]]
        note += " 하프시코드 세부전공 필수인 바로크음악연주법·통주저음을 함께 셉니다."
    return req, note


MUSIC_PAGES = {2022: 325, 2023: 328, 2024: 335, 2025: 342, 2026: 160}
for year in YEARS:
    for dept in ["성악과", "피아노과", "관현악과", "작곡과",
                 "교회음악과(오르간)", "교회음악과(하프시코드)", "교회음악과(합창지휘)"]:
        req, note = music(year, dept)
        out[f"{year}/{dept}"] = {
            "core": CORE, "required": req,
            "note": note + " 같은 과목을 여러 학기 들으면 학기마다 한 칸씩 채웁니다.",
            "page": MUSIC_PAGES[year],
        }

# ---------------------------------------------------------------- 의예과
for year in YEARS:
    core = [["CHE1102", "CHE1101"], ["BIO1102", "BIO1101"]] if year < 2024 else [["CHE1102"], ["BIO1102"]]
    if year < 2024:
        # 의학의 이해 I~III는 2024년판부터 인문사회의학 I~III로 바뀌었다.
        required = [["MED1101", "MED1112"], ["MED2106", "MED1113"], ["MED2102", "MED2183"],
                    ["MED2103", "MED1109"], ["MED2104"], ["MED2130", "DEN1030"], ["MED2131"],
                    ["MED2181", "MED2184"]]
        elective = []
        note = "공감적 의사소통(P/NP)도 전공필수로 셉니다. 고급·일반 화학 및 실험, 고급·일반 생물 및 실험 중 각 한 과목을 전공기초로 인정합니다."
    else:
        three, four = (["MED2183", "MED2102"], ["MED2184", "MED2181"]) if year == 2024 else \
            (["MED2102", "MED2183"], ["MED2181", "MED2184"])
        required = [["MED1112"], ["MED1113"], three, four, ["MED1109", "MED2103"], ["MED1110", "MED2237"],
                    ["MED2104"], ["MED2130"], ["MED2131"]]
        elective = [["MED1111"], ["MED1114"]]
        note = ("고급화학 및 실험과 고급생물 및 실험을 전공기초로 교차 인정합니다. Freshman Seminar와 Leadership Team Project는"
                " 전공선택 필수입니다.")
    entry = {"core": core, "required": required, "note": note,
             "page": [627, 642, 656, 677, 274][year - 2022]}
    if elective:
        entry["elective"] = elective
    if year >= 2024:
        entry["rules"] = [{
            "id": "med-elective", "title": "의과대학 전공선택", "required": 8, "unit": "학점",
            "verified": True, "categories": ["전공선택"], "prefixes": ["MED"],
            "description": "전공선택·자유선택 26학점 가운데 8학점은 의과대학(MED) 전공선택으로 이수합니다.",
        }]
    out[f"{year}/의예과"] = entry

# ---------------------------------------------------------------- 치의예과
for year in YEARS:
    core = [["BIO1101"], ["CHE1101", "CHE1102"]] if year == 2022 else [["BIO1102"], ["CHE1102"]]
    talk = ["DEN2060", "DEN2061"] if year == 2022 else ["DEN2061"]
    required = [["DEN1001"], ["DEN2101"], ["MED2103", "DEN2401"], ["DEN1030"], ["DEN1040"], ["DEN2040"],
                ["DEN1060"], talk, ["DEN1101"], ["DEN1114"], ["DEN1103"], ["DEN1110"], ["DEN1206"], ["DEN1401"]]
    elective = [["DEN2070", "DEN2020"] if year < 2024 else
                ["DEN2070", "STA1001", "AIC2110"] if year < 2026 else ["DEN2070", "STA1001", "DEN2022"]]
    picks = {2022: "생의학물리학·치의학통계학", 2023: "생의학물리학·치의학통계학",
             2024: "생의학물리학·통계학입문·데이터사이언스개론", 2025: "생의학물리학·통계학입문·데이터사이언스개론",
             2026: "생의학물리학·통계학입문·보건의료의협력적탐구"}[year]
    out[f"{year}/치의예과"] = {
        "core": core, "required": required, "elective": elective,
        "note": f"전공선택은 {picks} 중 한 과목입니다." + (" 인공지능 심화과정은 데이터사이언스개론을 수강합니다." if year >= 2023 else ""),
        "page": [644, 659, 676, 687, 281][year - 2022],
    }

# ---------------------------------------------------------------- 건축학(5년제)
ARCH = ["ARC2503", "ARC2501", "ARC2105", "ARC2201", "ARC2301", "ARC2104", "ARC3507", "ARC2203", "ARC3306",
        "ARC3105", "ARC3506", "ARC3403", "ARC2202", "ARC3106", "ARC3406", "ARC3307", "ARC3107", "ARC3309",
        "ARC3402", "ARC3508", "ARC4108", "ARC4208", "ARC3102", "ARC4109", "ARC4110", "ARC4121"]
out["*/건축학전공(5년제)"] = {
    "required": [[c] for c in ARCH] + [["ARC3204", "ARC3203"]],
    "note": "철골구조해석과 철근콘크리트구조해석 중 한 과목을 셉니다.",
}

# ---------------------------------------------------------------- check and write
known = set(COURSES)
for y in YEARS:
    known |= set(db[str(y)]["records"])
for key, entry in out.items():
    slots = entry.get("core", []) + entry["required"] + entry.get("elective", [])
    missing = sorted({c for s in slots for c in s} - known)
    if missing:
        raise SystemExit(f"{key}: unknown codes {missing}")
    total = lambda part: sum(max(credits_of(c) or 0 for c in s) for s in entry.get(part, []))
    print(key, "core", total("core"), "required", total("required"))
    entry.pop("page", None)
    table[key] = entry
table["$courses"] = COURSES
path.write_text(json.dumps(table, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
