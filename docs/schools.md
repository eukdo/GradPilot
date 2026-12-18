# 여러 학교 지원 구조

졸업 기준은 **학교 → 입학년도 → 학과** 순서로 찾습니다. 학적의 `school` 이름으로 학교를 고르고, 그 학교가 입학년도·학과별 기준(`programs`)과 규칙 묶음(`rules`)을 만듭니다. 판정 엔진(lib/engine.ts)은 학교를 모릅니다.

## 폴더

| 위치 | 내용 |
| --- | --- |
| `lib/schools/types.ts` | `School` 타입: 이름, 전공 유형, 학과 기준, 규칙, 성적 정책, 공통 요건, 링크, 기능 |
| `lib/schools/index.ts` | 지원 학교 목록과 `schoolOf`·`programFor`·`rulesFor` |
| `lib/schools/meta.ts` | 소개 페이지용 가벼운 목록(이름·지원 학번). 목록과 같게 유지(테스트가 확인) |
| `lib/schools/common.ts` | 학교 설정의 공통 요건을 요건 한 줄로 만드는 함수 |
| `lib/schools/<id>/` | 학교별 설정(`config.ts`), 학과 기준, 규칙 코드, `data/` JSON |
| `scripts/schools/<id>/` | 요람 → JSON 스크립트와 `pipeline.json` |

## 학교 전용 공통 요건

채플, 종교 교양(기독교의 이해), 글쓰기, RC, 사회봉사는 `CommonRequirements` 설정값입니다. 연세대는 `lib/schools/yonsei/config.ts`에서 모두 켜 두었고, 다른 학교는 필요한 것만 넣습니다. 비워 두면 그 요건은 만들어지지 않습니다. 학과·학번 예외(의예과 채플 2회, UIC 과목명 등)는 학교의 규칙 코드가 `addCommon(id, { ...덮어쓸 값 })`으로 바꿉니다.

## 기능 켜기

`features`는 데이터가 있는 학교에서만 켭니다. 꺼져 있으면 화면에서 숨깁니다.

- `sections`: 분반·시간표(AI 수강 설계의 시간표 설정)
- `syllabus`: 강의계획서 버튼
- `noticeFeed`, `bulletinHistory`, `campuses`: 공지 개설 교양, 연도별 요람 과목, 캠퍼스 이름

`links.portal`이 없으면 포털 링크를 숨깁니다.

## 데이터 만들기

```
node scripts/school-data.mjs build yonsei tmp/pdfs        # 전체 단계 + 검증 + 바뀐 파일
node scripts/school-data.mjs build yonsei tmp/pdfs --skip history
node scripts/school-data.mjs check                        # PDF 없이 저장소 JSON만 검증
```

`build`는 `scripts/schools/<id>/pipeline.json`의 단계를 순서대로 돌리고 `tests/school-data.test.ts`로 검증합니다. 검증은 출력 파일이 JSON으로 읽히는지, 학번·학과가 겹치지 않는지, 전공 학점이 총학점 이하인지, 모든 학번·학과의 규칙이 만들어지고 총학점이 같은지, 지정 과목 칸이 학정번호 모양인지 확인합니다. `pnpm test`에도 들어 있어 CI에서 같이 돕니다.

## 새 학교 추가 순서

1. `lib/schools/<id>/data/`에 데이터를, `scripts/schools/<id>/`에 파서와 `pipeline.json`을 둡니다. 단계마다 `run`(명령)과 `output`(data 폴더 안 파일)을 적습니다.
2. `lib/schools/<id>/index.ts`에서 `School`을 채웁니다. `programs`의 각 항목은 `ProgramBase`(학과, 단과대학, 입학년도, 총학점, 전공 학점)를 가져야 합니다. `rules(profile)`는 `RuleSet`을 돌려줍니다. 공통 규칙(총학점·전공)은 연세대 `program-rules.ts`를 참고하고, 공통 요건은 `commonRequirement`로 넣습니다.
3. `lib/schools/index.ts`의 `schools`와 `lib/schools/meta.ts`에 추가합니다.
4. `node scripts/school-data.mjs check <id>`와 `pnpm test`를 돌립니다.

## 아직 연세대 전용인 부분

아래는 데이터나 형식이 연세대 기준이라, 두 번째 학교를 붙일 때 학교별로 나눠야 합니다. 지금은 연세대 학적에서만 의미가 있습니다.

- 과목 목록과 요람 색인: lib/catalog.ts, lib/history.ts, lib/program-courses.ts, lib/subject-search.ts(`data/catalog.json`, `history.json`, `program-index.json`)
- 교차인정: lib/major-scope.ts
- 성적표 가져오기: lib/import.ts(연세포탈 형식, 채플·RC 학정번호)
- AI 수강 설계·추천: lib/server/design.ts, lib/recommender.ts, lib/program-model.ts(연세대 과목 임베딩)
- 분반·시간표: lib/timetable.ts, server/yonsei.mjs(공지 크롤링), `data/sections.json`
