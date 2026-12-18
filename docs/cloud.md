# 계정과 저장소 설정

## 로컬 실행

환경 변수가 비어 있으면 로그인 요청을 보내지 않습니다. 게스트 기록은 브라우저의 localStorage에 보관합니다. 같은 기기와 브라우저 프로필을 공유하는 사람도 로컬 기록을 열 수 있습니다. 공용 기기에서는 개인 정보를 입력하지 마세요. 브라우저 데이터를 지우기 전에 계정 화면에서 JSON 백업을 다운로드하세요. 파일은 암호화되지 않으며 이전 데모 백업은 복원할 수 없습니다.

## 운영 사이트의 아이디 계정

[로그인](https://makhakgi.vercel.app/#login)에서 회원가입을 선택합니다. 아이디는 영문으로 시작하고 영문·숫자·밑줄로 4~24자를 사용합니다. 대소문자를 구분하지 않습니다. 비밀번호는 앞뒤 공백을 제외하고 12자 이상, 전체 72바이트 이하입니다. 가입 시 이메일은 받지 않습니다. 로그인 후 현재 비밀번호를 확인해 변경할 수 있고 분실한 비밀번호를 재설정하는 기능은 없습니다.

1. 새 Supabase 프로젝트에 `supabase/migrations`의 SQL을 파일명 순서대로 한 번씩 실행합니다. 공개 스키마의 Data API를 사용합니다. 학업 기록은 사용자별 RLS로 격리하며 가입 요청 제한 함수는 서버 전용입니다.
2. `supabase/functions/makhakgi-account/index.ts`를 Supabase Edge Functions에 배포합니다. 운영 도메인이 달라지면 허용 출처도 갱신하세요. 가입은 15분 단위로 접속지별 10회, 전체 150회로 제한합니다. 탈퇴는 사용자 토큰에 연결된 계정과 입력한 비밀번호를 모두 확인합니다. 관리자 키는 Supabase 서버 안에서만 사용합니다.
3. 프로젝트 루트의 `.env.local`에 `NEXT_PUBLIC_ACCOUNT_IDS=1`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`를 지정합니다. 후자는 sb_publishable_ 형식의 브라우저용 키입니다. 계정 식별에 쓰는 @accounts.gradpilot.invalid 주소는 외부 이메일 인증이나 연락에 사용할 수 없습니다.
4. `pnpm build:static`으로 생성된 결과물만 배포합니다. Vercel에서 별도 계정 API를 운영할 필요가 없습니다. 다른 Supabase 프로젝트를 사용한다면 계정과 기록은 자동 이전되지 않습니다.

## 별도 Next.js 배포의 Google 및 이메일 방식

아래 절차는 별도 프로젝트에서 `NEXT_PUBLIC_ACCOUNT_IDS=0`을 사용하는 경우에 해당합니다.

1. 준비한 프로젝트의 SQL Editor에서 [마이그레이션](../supabase/migrations/20261216000100_workspaces.sql)을 한 번 실행합니다. Data API에서 public 스키마가 활성화되어 있어야 합니다. 테이블은 소유자의 JWT에 해당하는 행만 읽거나 변경할 수 있습니다. [RLS 정책 안내](https://supabase.com/docs/guides/database/postgres/row-level-security)를 참고하세요.
2. Authentication에서 이메일 로그인 링크와 Google 공급자를 활성화하세요. Google 콘솔에는 Supabase에 표시되는 리디렉션 URI를 등록합니다. [URL Configuration](https://supabase.com/docs/guides/auth/redirect-urls)에서 Site URL을 지정하고 개발 주소 http://localhost:3000/ 및 실제 서비스의 HTTPS 루트 URL을 허용 목록에 추가합니다. 이메일 링크는 [PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow) 요청을 시작한 브라우저와 기기에서 여세요.
3. .env.example을 .env.local로 복사한 뒤 NEXT_PUBLIC_SUPABASE_URL과 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY에 프로젝트 URL과 공개 키를 넣습니다. SUPABASE_SECRET_KEY는 탈퇴용 서버 키로만 사용합니다. [Supabase 키 설명](https://supabase.com/docs/guides/getting-started/api-keys)에 따라 이 키를 클라이언트나 저장소에 공개하지 마세요. 서버 키가 없으면 탈퇴 API가 503을 반환합니다.
4. 개발 서버를 다시 시작합니다. Vercel에서는 같은 변수들을 해당 배포 환경에 등록한 뒤 빌드합니다. 개발, 미리보기, 운영 환경의 데이터베이스와 키는 분리하세요.

## 요금

서비스는 무료·비영리로 운영하며 결제 기능이 없습니다. 예전 결제 기능의 정리 항목은 [결제 기능 중단](billing.md)에 있습니다.

## 운영 확인

- 계정 로그인 후 **이 기기의 게스트 데이터 가져오기**를 누르면 추가할 내역과 중복 건수를 미리 볼 수 있습니다. 새 계정은 학적과 목표 평점도 복사합니다. 이미 기록이 있는 계정은 학적과 목표 평점을 유지하고 같은 학기·학정번호가 겹치면 계정의 기록을 유지합니다. 게스트 원본은 기기에 남습니다. 동기화를 확인한 다음 필요 시 로그아웃 후 별도로 삭제합니다.
- 계정 기록은 화면에서 수정할 때 저장합니다. 창에 다시 포커스를 주면 서버의 새 버전을 가져옵니다. 다른 기기가 먼저 저장한 경우 기존 변경을 자동으로 덮어쓰지 않습니다. 충돌하면 현재 기록을 백업한 뒤 서버 데이터를 불러와 필요한 변경만 다시 적용합니다. 오프라인 중 계정 편집은 메모리에만 남습니다. 동기화가 끝날 때까지 창을 닫지 마세요.
- 데이터 삭제는 해당 저장 공간을 초기화합니다. 회원 탈퇴는 서버가 [토큰의 실제 사용자](https://supabase.com/docs/reference/javascript/auth-getuser)를 검증한 뒤 [관리자 API](https://supabase.com/docs/reference/javascript/auth-admin-deleteuser)로 해당 계정을 삭제합니다. 외래 키에 의해 학업 데이터도 함께 삭제됩니다.
- `pnpm exec vitest run tests/storage.test.ts`로 백업, 복원, 동시 저장과 격리를 확인합니다. 테스트에는 PGlite의 PostgreSQL과 테스트용 auth.uid()가 사용됩니다. 실제 아이디 계정 검증은 전용 테스트 환경에서 GP_ACCOUNT_TEST=1로 `node --env-file=.env.local node_modules/@playwright/test/cli.js test tests/accounts.spec.ts --trace=off`를 실행합니다. 이 테스트는 무작위 계정을 생성하고 두 개의 독립된 브라우저 환경에서 확인 후 해당 시험 계정만 삭제합니다.
