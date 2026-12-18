"""Build Underwood International College (UIC) requirements from the bulletin text cache.

Input:  tmp/pdfs/pages{2022..2026}.json (scripts/schools/yonsei/history.py cache of the 대학요람),
        lib/schools/yonsei/data/history.json (course credits per edition).
Output: lib/schools/yonsei/data/uic-requirements.json

UIC tables do not use the 전기/전필/전선 layout of the other colleges, so
scripts/schools/yonsei/program-requirements.py cannot read them. Each major instead states its
required courses in a "Major/Minor Requirements" paragraph, by title, with the
credit total. The course codes below were read from the same edition's curriculum
chart (MR/MB rows); the script checks for every edition that

  * the paragraph that contains the marker text exists, and every listed title
    appears in it (so a renamed or dropped course fails the build),
  * the credits of the slots add up to the total the paragraph states.

The Common Curriculum course groups (L-H-P series, UIC seminars, science literacy,
UIC language courses) are read from the CC curriculum chart of each edition.
"""
from pathlib import Path
import json, re, sys

root = Path(sys.argv[1] if len(sys.argv) > 1 else "tmp/pdfs")
read = lambda p: json.loads(Path(p).read_text(encoding="utf8"))
db = read("lib/schools/yonsei/data/history.json")
RANGE = {2022: (436, 606), 2023: (436, 612), 2024: (440, 627), 2025: (448, 645), 2026: (198, 263)}
# Credits the course index misreads ("MATHEMATICAL STATISTICS 1" parses as one credit).
CREDITS = {"QRM3005": 3, "STP1001": 3, "STP2003": 3, "SDC1001": 3, "ESE3005": 3}


def key(s):
    return re.sub(r"[^A-Z0-9]", "", s.upper())


# One entry per major and range of entry years. Each slot is a list of codes that
# replace one another; "titles" are the words the paragraph uses for the slots.
SPECS = {
    "ECO": [
        {
            "years": range(2022, 2027),
            "marker": "Economics or Statistics courses",
            "credits": 21,
            "required": [["ECO1001"], ["STA1001"], ["ECO1103"], ["ECO1104"], ["ECO2102"], ["ECO2101"], ["ECO1101"]],
            "titles": ["Introduction to Economics", "Introduction to Statistics", "Principles of Microeconomics",
                       "Principles of Macroeconomics", "Mathematics for Economics I"],
            "outside": ["ECO1001", "STA1001"],
            "note": "Introduction to Economics와 Introduction to Statistics는 필수지만 전공 학점에는 들어가지 않습니다.",
        }
    ],
    "ISM": [
        {
            "years": range(2022, 2027),
            "marker": "admitted in 2017 and thereafter",
            "credits": 6,
            "required": [["ISM1001"], ["ECO1001"]],
            "titles": ["Introduction to International Studies", "Introduction to Economics"],
            "outside": ["ECO1001"],
            "note": "Introduction to Economics는 필수지만 전공 학점에는 들어가지 않습니다.",
        }
    ],
    "BIO": [
        {
            "years": [2022],
            "marker": "admitted in 2019 and thereafter have to fulfill 57",
            "credits": 15,
            "required": [["UIC2004", "UIC2003"], ["LSB3101"], ["BTE3101"], ["LST3104"],
                         ["BTE2601", "BTE3601", "LST3103", "LST4001"]],
            "titles": ["UIC Organic Chemistry", "Biochemistry", "Cell Biotechnology", "Molecular Biology",
                       "Junior Independent Study", "Senior Independent Study"],
        },
        {
            "years": range(2023, 2027),
            "marker": "admitted in 2023 and thereafter have to fulfill 57",
            "credits": 15,
            "required": [["UIC2004"], ["LSB3101"], ["LSB3203"], ["LST3104"],
                         ["BTE2601", "BTE3601", "LST3103", "LST4001"]],
            "titles": ["UIC Organic Chemistry (1)", "Biochemistry", "Cell Biology", "Molecular Biology",
                       "Experiment in Biotechnology(1)", "Experiment in Biotechnology(2)",
                       "Junior Independent Study", "Senior Independent Study"],
        },
    ],
    "ASP": [
        {
            "years": range(2022, 2027),
            "marker": "fulfilled from Asian Studies major courses",
            "credits": 3,
            "required": [["ASP1011"]],
            "titles": ["Introduction to Asian Studies", "LHP Series (12 credits)"],
            "note": "AS LHP 과목 12학점과 UIC 언어 과목 2학기(6학점)도 필수입니다.",
        }
    ],
    "CDM": [
        {
            "years": [2022],
            "marker": "Culture and Design Management major course listings",
            "credits": 15,
            "required": [["CDM1001"], ["CDM1003"], ["CDM2001"], ["TAP4001"]],
            "titles": ["Introduction to Culture and Design Management", "Creative Thinking & Visualization",
                       "Culture and Design Trends", "Techno-Art Capstone Project"],
        },
        {
            "years": range(2023, 2027),
            "marker": "Culture and Design Management major course listings",
            "credits": 15,
            "required": [["CDM1001"], ["CDM1003"], ["CDM2001"], ["TAP4001", "CDM4004"]],
            "titles": ["Introduction to Culture and Design Management", "Creative Thinking",
                       "Culture and Design Trends", "Techno-Art Capstone Project", "Academic-Industry Project"],
        },
    ],
    "IID": [
        {
            "years": range(2022, 2027),
            "marker": "Information and Interaction Design major course listings",
            "credits": 21,
            "required": [["IID1001"], ["IID2001"], ["IID3004"], ["IID3008"], ["IID4002"], ["TAP4001"]],
            "titles": ["Introduction to Information and Interaction Design", "Communicating with Type",
                       "Interaction Design", "Visual System", "Senior Project", "Techno-Art Capstone Project"],
        }
    ],
    "CTM": [
        {
            "years": range(2022, 2027),
            "marker": "Creative Technology Management major course",
            "credits": 18,
            "required": [["CTM1001"], ["CTM1002"], ["CTM2002"], ["CTM3015"], ["TAP4001"]],
            "titles": ["Introduction to Management", "IT Foundation", "Information Systems Management",
                       "Technovation", "Techno-Art Capstone Project"],
        }
    ],
    "JCL": [
        {
            "years": [2022],
            "marker": "Justice and Civil Leadership (JCL) course listings",
            "credits": 12,
            "required": [["JCL1001"], ["JCL1002"], ["JCL1003"], ["JCL1004"]],
            "titles": ["Introduction to Justice and Civil Leadership", "Political Thought: Concepts and Case Studies",
                       "Introduction to Legal Studies", "Ethics and Policy"],
        },
        {
            "years": [2023, 2024],
            "marker": "Justice and Civil Leadership (JCL) course listings",
            "credits": 9,
            "required": [["JCL1001"], ["JCL1002"], ["JCL1003"]],
            "titles": ["Introduction to Justice and Civil Leadership", "Political Thought: Concepts and Case Studies",
                       "Introduction to Legal Studies"],
        },
        {
            "years": [2025, 2026],
            "marker": "Justice and Civil Leadership (JCL) course listings",
            "credits": 9,
            # 네 과목 중 세 과목
            "required": [["JCL1001", "JCL1002", "JCL1005", "JCL1003"]] * 3,
            "titles": ["out of four courses", "Introduction to Justice and Civil Leadership",
                       "Political Thought: Concepts and Case Studies", "The Concept of Justice",
                       "Introduction to Legal Studies"],
        },
    ],
    "QRM": [
        {
            "years": [2022, 2023],
            "marker": "course list of QRM major",
            "credits": 18,
            "required": [["QRM1001"], ["QRM2001"], ["ECO2101", "ECO2102"], ["ECO1101"], ["STA3126", "QRM3004"], ["QRM3003"]],
            "titles": ["Introduction to Quantitative Risk Management", "Macroeconomics or Microeconomics",
                       "Mathematics for Economics 1", "Mathematical Statistics 1 or Regression Analysis",
                       "Principles of Financial Engineering"],
        },
        {
            "years": [2024, 2025],
            "marker": "course list of QRM major",
            "credits": 18,
            "required": [["QRM1001"], ["QRM2001"], ["ECO2101", "ECO2102"], ["ECO1101"], ["QRM3005", "QRM3004"], ["QRM3003"]],
            "titles": ["Introduction to Quantitative Risk Management", "Fundamental Economic Analysis",
                       "Macroeconomics or Microeconomics", "Mathematics for Economics 1",
                       "Mathematical Statistics 1 or Regression Analysis", "Principles of Financial Engineering"],
        },
        {
            "years": [2026],
            "marker": "course list of QRM major",
            "credits": 18,
            "required": [["QRM1001"], ["ECO2102"], ["ECO2101"], ["ECO1101"], ["QRM3005", "QRM3004"], ["QRM3003"]],
            "titles": ["Introduction to Quantitative Risk Management", "Microeconomics", "Macroeconomics",
                       "Mathematics for Economics 1", "Mathematical Statistics or Regression Analysis",
                       "Principles of Financial Engineering"],
        },
    ],
    "STP": [
        {
            "years": range(2022, 2026),
            "marker": "(STP) course listings",
            "credits": 12,
            "required": [["STP1001"], ["STP2003"], ["STP2004"], ["STP2001"]],
            "titles": ["General Biology for Modern Life Science and Biotechnology", "The Rise of Modern Science",
                       "Policy Analysis"],
        },
        {
            "years": [2026],
            "marker": "(STP) course listings",
            "credits": 9,
            "required": [["STP1001"], ["STP2004"], ["STP2001"]],
            "titles": ["Introduction to Science, Technology, and Policy", "The Rise of Modern Science", "Policy Analysis"],
        },
    ],
    "SDC": [
        {
            "years": range(2022, 2026),
            "marker": "Sustainable Development and Cooperation course listings",
            "credits": 12,
            "required": [["SDC1001"], ["SDC1002"], ["SDC3007"], ["SDC2002"]],
            "titles": ["Introduction to Sustainable Development and Cooperation", "Introduction to Global Affairs",
                       "Actors, Actions, and Aid Financing", "Energy and Environmental Policy"],
        },
        {
            "years": [2026],
            "marker": "Sustainable Development and Cooperation course listings",
            "credits": 12,
            "required": [["SDC1001"], ["SDC1002"], ["SDC3007"], ["SDC2002"]],
            "titles": ["Introduction to Sustainable Development and Cooperation", "Introduction to Global Affairs",
                       "Monitoring and Evaluation", "Climate and Environmental Policy"],
        },
    ],
    "NSE": [
        {
            "years": range(2022, 2026),
            "marker": "NSE majors are required to take 57",
            "credits": 27,
            "core": [["SED1001"], ["SED2004"], ["SED2001"]],
            "required": [["NSE2002"], ["NSE2003"], ["NSE2001"], ["NSE3001"], ["SED3001"], ["NSE4001"]],
            "titles": ["Introduction to Integrated Science and Engineering", "Fundamentals of Quantum Physics",
                       "Physical Chemistry (1)", "Introduction to Nanotechnology and Laboratory",
                       "Solid State Chemistry", "Electromagnetic Theory", "Nano Characterization",
                       "Junior Independent Study", "NSE Senior Thesis"],
        },
        {
            "years": [2026],
            "marker": "NSE majors are required to take 57",
            "credits": 27,
            "core": [["SED2103", "SED2104", "SED2101", "UBC2002"]] * 3,
            "required": [["SED2001"], ["NSE3001"], ["SED2105"], ["NSE2003"], ["UBC3101"], ["SED2004"]],
            "titles": ["choose 3 out of 4 courses", "Linear Algebra", "Solid State Physics", "ISE Organic Chemistry (1)",
                       "Cell Biology (1)", "Physical Chemistry (1)", "Nano Characterization",
                       "Reaction Engineering and Kinetics", "Solid State Chemistry", "Biomaterials",
                       "Fundamentals of Quantum Physics"],
        },
    ],
    "ESE": [
        {
            "years": range(2022, 2026),
            "marker": "EESE majors are required to take 57",
            "credits": 27,
            "core": [["SED1001"], ["UIC2004"], ["NSE2003"]],
            "required": [["ESE3002"], ["NSE3006"], ["ESE3005"], ["ESE3006"], ["SED3001"], ["ESE4001"]],
            "titles": ["Introduction to Integrated Science and Engineering", "UIC Organic Chemistry (1)",
                       "Solid State Chemistry", "Fluid Dynamics", "Thermodynamics (1)",
                       "Introduction to Energy/Environmental Science and Engineering", "Transport Theory",
                       "Junior Independent Study", "EESE Senior Thesis"],
        },
        {
            "years": [2026],
            "marker": "EESE majors are required to take 57",
            "credits": 27,
            "core": [["SED2103", "SED2104", "SED2101", "UBC2002"]] * 3,
            "required": [["SED2001"], ["SED2105"], ["NSE2003"], ["ESE3006"], ["SED2106"], ["SED3010"]],
            "titles": ["choose 3 out of 4 courses", "Linear Algebra", "Solid State Physics", "ISE Organic Chemistry (1)",
                       "Cell Biology (1)", "Physical Chemistry (1)", "Reaction Engineering and Kinetics",
                       "Solid State Chemistry", "Transport Phenomena in Green Technology",
                       "Environmental Biotechnology", "Energy Storage Systems"],
        },
    ],
    "UBC": [
        {
            "years": range(2022, 2026),
            "marker": "BC majors are required to take 57",
            "credits": 27,
            "core": [["SED1001"], ["SED2001"], ["UBC2005"]],
            "required": [["UBC2002"], ["UIC2004"], ["UIC2003"], ["UBC3007"], ["SED3001"], ["UBC4001"]],
            "titles": ["Introduction to Integrated Science and Engineering", "Physical Chemistry (1)",
                       "ISE Biochemistry (1)", "Cell Biology (1)", "UIC Organic Chemistry (1)",
                       "UIC Organic Chemistry (2)", "ISE Molecular Biology", "Junior Independent Study",
                       "BC Senior Thesis"],
        },
        {
            "years": [2026],
            "marker": "BC majors are required to take 57",
            "credits": 27,
            "core": [["SED2103", "SED2104", "SED2101", "UBC2002"]] * 3,
            "required": [["SED2001"], ["SED2105"], ["UBC3101"], ["UBC3007"], ["SED2106"], ["UBC3003"]],
            "titles": ["choose 3 out of 4 courses", "Linear Algebra", "Solid State Physics", "ISE Organic Chemistry (1)",
                       "Cell Biology (1)", "Physical Chemistry (1)", "Reaction Engineering and Kinetics",
                       "Biomaterials", "ISE Molecular Biology", "Environmental Biotechnology", "Immunology"],
        },
    ],
}
CC_ROW = re.compile(r"^(?:[\d,]+\s+)?(CC|UICE|RC|AS LHP)\s+([A-Z]{3}\d{4})\s+(.+?)\s+\d", re.M)


def credit(code, year):
    if code in CREDITS:
        return CREDITS[code]
    for y in [year, 2026, 2025, 2024, 2023, 2022]:
        rec = db[str(y)]["records"].get(code)
        if rec and rec[1]:
            return rec[1]
    raise SystemExit(f"{year} {code}: no credits")


def build(year):
    pages = read(root / f"pages{year}.json")
    a, b = RANGE[year]
    flat = {n: pages.get(str(n), "") for n in range(a, b)}
    cc = {"lhp": set(), "seminar": set(), "literacy": set(), "language": set(), "page": None}
    for n, body in flat.items():
        for cls, code, title in CC_ROW.findall(body):
            t = title.upper()
            if cls == "CC" and cc["page"] is None:
                cc["page"] = n
            if cls == "AS LHP":
                continue
            if cls == "CC" and re.match(r"WORLD (LITERATURE|HISTORY|PHILOSOPHY)", t):
                cc["lhp"].add(code)
            if cls == "CC" and re.match(r"UIC3[56]\d\d", code):
                cc["seminar"].add(code)
            if re.match(r"UIC(18|23|32)\d\d", code) and re.search(r"KOREAN|CHINESE|JAPANESE", t):
                cc["language"].add(code)
    # "Courses fulfilling the Science Literacy and Research Design requirement" table
    text = "\n".join(flat.values())
    m = re.search(r"Science\s+Literacy\s+and\s+Research\s+Design\s+requirement[\s\S]{0,400}?COURSE CODE COURSE TITLE CR([\s\S]{0,1600})", text)
    if m:
        cc["literacy"] = set(re.findall(r"^([A-Z]{3}\d{4}) [^\n]+ 3\s*$", m.group(1), re.M))
        # The table runs onto the next page in some editions; the calculus/science pairs come as a set.
        if {"MAT1001", "PHY1001"} <= cc["literacy"]:
            cc["literacy"] |= {"MAT1001", "MAT1002", "PHY1001", "PHY1002", "CHE1001", "CHE1002", "BIO1001", "BIO1002"}
    for k in ("lhp", "seminar", "literacy", "language"):
        if len(cc[k]) < 2:
            raise SystemExit(f"{year} CC {k}: too few courses {sorted(cc[k])}")
        cc[k] = sorted(cc[k])
    majors = {}
    for prefix, specs in SPECS.items():
        for spec in specs:
            if year not in spec["years"]:
                continue
            hits = [n for n, body in flat.items() if key(spec["marker"]) in key(body + flat.get(n + 1, ""))]
            if not hits:
                raise SystemExit(f"{year} {prefix}: marker not found")
            page = hits[0] if key(spec["marker"]) in key(flat[hits[0]]) else hits[0] + 1
            window = key("".join(flat.get(n, "") for n in range(page - 1, page + 3)))
            missing = [t for t in spec["titles"] if key(t) not in window]
            if missing:
                raise SystemExit(f"{year} {prefix}: titles not in paragraph {missing}")
            slots = spec.get("core", []) + spec["required"]
            total = sum(max(credit(c, year) for c in slot) for slot in slots)
            if total != spec["credits"]:
                raise SystemExit(f"{year} {prefix}: slots add up to {total}, bulletin says {spec['credits']}")
            entry = {"core": spec.get("core", []), "required": spec["required"], "credits": spec["credits"], "page": page}
            for field in ("note", "outside"):
                if spec.get(field):
                    entry[field] = spec[field]
            majors[prefix] = entry
    if len(majors) != len(SPECS):
        raise SystemExit(f"{year}: {len(majors)} of {len(SPECS)} majors")
    asp = sorted({code for body in flat.values() for cls, code, _ in CC_ROW.findall(body) if cls == "AS LHP"})
    if len(asp) < 4:
        raise SystemExit(f"{year}: AS LHP list too short")
    majors["ASP"]["lhp"] = asp
    return {"cc": cc, "majors": majors}


result = {year: build(year) for year in RANGE}
Path("lib/schools/yonsei/data/uic-requirements.json").write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
for year, r in result.items():
    print(year, {k: len(v) for k, v in r["cc"].items() if isinstance(v, list)}, len(r["majors"]), "majors")
