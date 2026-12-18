# 졸업요건 판정과 학교 추가

[신촌캠퍼스 전공별 적용 범위와 학번별 비교표](cohorts.md)를 참고하세요. 일반 학과는 lib/schools/yonsei/programs.ts와 program-rules.ts에서 학번별 기준을 구성합니다. 학교 단위 구조와 새 학교 추가 순서는 [여러 학교 지원 구조](schools.md)를 보세요.

## 전 학과 공통 판정

모든 학과·학번은 같은 경로로 판정합니다. 학적 설정에서 고른 학과는 `programFor(profile)`로 학번별 기준(lib/schools/yonsei/programs.ts)을 찾고, lib/schools/yonsei/program-rules.ts가 총학점·전공·교양·RC·채플·상위 단위 규칙과 학과 지정 과목을 한 규칙 묶음으로 만듭니다. 과거 전기전자공학부 2022학번 NON-ABEEK 전용 표는 없앴고, 같은 학적도 공과대학 공통 규칙과 요람 추출 결과로 판정한 뒤 lib/schools/yonsei/data/program-overrides.json의 확인된 규칙(공학수학(1)~(4)·공학정보처리, 공학물리, 화학·생물 두 칸, 전공선택 지정 목록 9과목)만 더합니다.

### 과별 졸업 기준 수집 파이프라인

1. `tmp/pdfs/pages{2022..2026}.json`(대학요람 텍스트 캐시)를 준비합니다. 캐시는 scripts/schools/yonsei/history.py와 같은 원본 PDF에서 만듭니다.
2. `python3 -I scripts/schools/yonsei/program-requirements.py tmp/pdfs`를 실행하면 lib/schools/yonsei/data/program-requirements.json이 갱신됩니다. 학번별로 "전기/전필/전선 + 학정번호" 행이 있는 학과 교과과정표를 찾아 다음을 기록합니다.
   - 표가 있는 PDF 쪽, 학과명(【…】 머리글), 주 학정번호 접두어
   - 전공기초·전공필수 지정 과목과 학점
   - 주석의 택1 묶음(`choice`)과 대체 인정(`alternatives`, 예: ENG4005 → EEE4610)
   - 주석에 "실험 과목 중 N과목/학점 이상"이 명시된 경우의 지정 실험 목록(`lab`)
   - 설계·실험·어학·졸업논문/시험/작품 관련 주석 원문과 쪽 번호(`extras`)
3. lib/schools/yonsei/program-designations.ts가 학과와 표를 연결합니다. 같은 접두어를 여러 학과가 쓰면 머리글 이름으로만 연결하고, 구분할 수 없으면 지정 과목을 추정하지 않습니다(교회음악 세부전공, 의예·의학, 사학 세부 분야 등).
4. 지정 과목은 학점 합계가 학과 기준(`parts`)의 전공기초·전공필수 학점과 정확히 일치할 때만 "전공 지정 과목" 슬롯이 됩니다. 합계가 크면 주석의 택1 묶음을 한 슬롯으로 합쳐 일치하는지 다시 확인합니다. 일치하지 않으면 학점 규칙만 남깁니다.
5. 표로 확정할 수 없는 값은 lib/schools/yonsei/data/program-overrides.json에 사람이 확인한 슬롯으로 넣습니다(2026 경제학부 R/파이썬 택1, 2025~2026 첨단컴퓨팅학부 계열 지정 과목). 학과별 추가 규칙은 `rules`에 RuleSet 요건 모양으로 넣습니다. 같은 id의 공통 규칙은 교체하고 새 id는 추가하며, `tracks`를 두면 그 학적 과정(예: 단일전공 (NON-ABEEK))에만 적용합니다. 옛 학정번호는 `equivalents`로 연결합니다.
6. 학과 기준(`parts`)이 없던 과정은 각 학과 "졸업요건" 표의 단일전공 행으로 채웠습니다(생명시스템대학 2022~2025, 체육교육·스포츠응용산업, 사회복지 2022~2025, 식품영양, 사학 2022, 간호, 약학, 글로벌인재대학). 간호학과 2024~2025 전공 학점은 요람대로 90학점입니다. 체육 계열의 전공기초 이론·실기 열은 전공기초 하나로 합쳤습니다.
7. 사회복지학과 2022~2025의 전선필수(사회복지현장실습)는 overrides의 `elective` 슬롯으로 지정 과목 판정에만 넣고 이수 구분은 전공선택으로 둡니다. 사학과는 입문 과목 택1과 문화유적답사 학점을 세부 분야별로 보정했습니다.
8. 설계·어학·논문 주석은 판정하지 않고 "확인 필요" 항목으로 원문과 요람 쪽 번호를 보여 줍니다. reg{year}.json(규정편)에는 학과별 논문·어학 요건이 없어 3000·4000단위 기준 확인에만 썼습니다.

### 언더우드국제대학(UIC)

UIC 표는 전기/전필/전선 형식이 아니어서 `python3 -I scripts/schools/yonsei/uic-requirements.py tmp/pdfs`로 lib/schools/yonsei/data/uic-requirements.json을 따로 만듭니다.

- 전공별 필수 과목은 각 전공 "Major/Minor Requirements" 문단을 기준으로 스크립트에 학정번호를 적어 두었습니다. 스크립트는 학번마다 그 문단이 있는지, 과목명이 문단에 실렸는지, 슬롯 학점 합계가 문단에 적힌 학점과 같은지 확인하고 하나라도 어긋나면 실패합니다. CLC와 PSIR은 필수 과목이 없습니다.
- Common Curriculum은 소속별로 판정합니다. 인문사회(CLC·ECON·IS·PSIR, HASS)는 채플 4회, 기독교 과목, Freshman Writing Intensive Seminar, Western·Eastern Civilization, L-H-P 6학점, Critical Reasoning, Science Literacy·RDQM, UIC Seminar(UD 인문사회 4과목, 그 외 2과목)입니다. 이공(LSBT·ISED)은 Civilization 1과목, L-H-P 3학점, Critical Reasoning 또는 RDQM, Basic Science 6과목입니다. L-H-P·UIC Seminar·언어 과목 목록은 해당 학번 CC 교과과정표에서 읽습니다.
- Asian Studies는 AS LHP 12학점과 UIC 언어 과목 6학점을 함께 판정하고, 다른 인문사회 전공의 외국어 요건(UIC 외 과목·성적 면제 포함)은 확인 필요로 둡니다.

### 의·치·약·간호

- 의예과 2024학번부터 고급 화학·생물 및 실험과 통계학입문을 필수로 판정합니다. 약학과는 졸업이수요건의 대학교양 필수이수 5과목을 판정합니다.
- 의학과 진학·치의학과 진급(평점, 영어 성적, 포트폴리오, 수학 기간)과 의학과 졸업(160학점, 개설 과목 Pass), 간호 종합시험은 성적표로 판정할 수 없어 요람 원문을 요약한 확인 필요 항목으로 보여 줍니다.
- 의예·치의예 표에는 본과 과목이 함께 실려 지정 과목을 추정하지 않습니다. 음악대학 세부전공처럼 표 하나를 여러 과정이 나눠 쓰는 경우도 마찬가지입니다.

### 공통 정책

- 학정번호에서 표준 분반 접미사를 제거하고 lib/schools/yonsei/data/policy.json의 equivalents에 따라 정규화합니다. 반복 이수 가능 과목은 학기별로 계산하고 나머지는 최근 이수만 반영합니다. 이전 성적이 F인 경우 재수강 기회 미사용 시 평점에 이전 F도 남습니다. 재수강 상한 4.0, 기본 기회 6회를 사용합니다.
- P, 인정은 학점에만 반영합니다. NP와 F는 취득 학점에서 제외하고 F는 평점에 포함합니다. 전공 평점은 전공기초·필수·선택 분류 기준입니다. 4.5는 비교 계산용입니다.
- 편입, 부전공, 근거가 없는 복수전공과 타 학번에는 취득 학점만 참고로 보여 주고 확인 필요를 반환합니다.

## 새 교육과정 등록

1. 같은 학교의 학과·학번은 위 파이프라인과 lib/schools/yonsei/programs.ts를 갱신합니다. 다른 학교는 lib/schools/yonsei/data/policy.json처럼 학교별 gradePolicy·equivalents를 두고, RuleSet(profile, revision, source, sources, requirements)을 만들어 `evaluate(profile, courses, planned, [ruleSet])`로 검증합니다.
2. requirements의 id는 고유해야 합니다. total, core, required, elective, liberal, common, upper는 홈 요약에도 사용합니다. unit은 학점, 과목, 회, 영역으로 지정합니다. minimum은 required로 설정하고 검증되지 않은 규칙은 verified를 false로 둡니다.
3. codes, categories, names, grades, levels, areas는 동시에 적용됩니다. any에는 하나라도 맞아야 할 필터 목록을 넣습니다. slots의 각 그룹에서는 대체 가능한 코드 중 한 과목만 인정합니다. minCourses는 최소 과목 수, minAreas와 onePerArea는 영역 중복 제한입니다. all은 하위 규칙 id를 모두 만족해야 합니다. 순환 참조를 만들지 마세요. transfer에서 편입 학년별 기준을 지정하며 0은 면제입니다.
4. 학교 목록은 lib/engine.ts의 schools에서 가져옵니다. 같은 학교 내 학번별 규칙은 UI에서 선택한 프로필로 programRules가 자동 조회합니다. 과목 목록은 lib/catalog.ts로 가져옵니다. 다른 학교를 도입할 때 학교별 목록과 성적 정책을 분리하여 해당 프로필에 연결하고 기존 학정번호와의 충돌을 검사합니다. 새로운 성적 기호나 학기는 lib/types.ts, 백업 검증, 입력 및 변환기에도 반영합니다.
5. 공식 자료의 필수 조건 경계, 대체 과목, 중복, 이수 중, 계획 반영, 면제, 재수강, 잘못된 학번을 tests/engine.test.ts와 단과대학별 샘플 학생 테스트(tests/colleges.test.ts)에 추가합니다. 규칙과 출처를 함께 검토한 뒤 verified를 활성화하세요.
