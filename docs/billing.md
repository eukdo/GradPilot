# Free/Pro 요금제와 토스페이먼츠 결제

`NEXT_PUBLIC_BILLING=1`로 빌드할 때만 요금제가 적용됩니다. 값이 없거나 0이면 지금처럼 모든 기능이 열려 있습니다.

## 기능 구분

`lib/access.ts`의 `features`가 기준입니다.

- Free: 과목 관리, 수강 계획, 졸업요건 분석, 성적 관리
- Pro: 계획 비교, 학업 상담, PDF 리포트, 학점 시뮬레이션, AI 수강 설계

잠긴 기능은 버튼에 Pro 표시가 붙고, 누르면 계정 창의 요금제 영역이 열립니다.

## 구성

| 구성 | 위치 | 역할 |
| --- | --- | --- |
| 구독 테이블 | `supabase/migrations/20261218000100_subscriptions.sql` | `subscriptions`는 본인 행만 읽기 가능하고 쓰기는 서버 전용입니다. 빌링키(`billing_customers`)는 서버 전용, 결제 내역(`billing_payments`)은 본인 행의 금액·상태만 읽을 수 있습니다. 탈퇴해도 결제 기록은 남고 사용자 연결만 지워집니다. |
| 서버 권한 검사 | `public.has_pro()` | 호출한 사용자가 현재 Pro인지 반환합니다. Pro 전용 데이터를 서버에 둘 때 RLS 정책에서 `using (public.has_pro())`로 사용합니다. |
| 결제 함수 | `supabase/functions/gradpilot-billing` | 카드 등록(빌링키 발급), 첫 결제, 해지·재개, 매일 갱신 결제를 처리합니다. |
| 공통 규칙 | `supabase/functions/_shared/billing.ts` | Pro 판정, 갱신 시점, 주문번호 규칙. 앱과 함수가 같은 코드를 씁니다. |
| 화면 | `lib/entitlement.tsx`, `components/Pro.tsx` | 구독 상태 조회, 결제창 호출, 기능 잠금 표시 |

## 정기결제 동의와 결제 기록 보관

- 구독 전에 "매월 N원(부가세 포함) 자동 결제, 언제든 해지, 이용약관·개인정보처리방침 동의" 체크를 받아야 구독 버튼이 켜집니다. 함수는 동의 없이 온 `checkout`을 412로 거절하고, 동의 일시와 금액을 `billing_customers.consented_at/consented_amount`에 남깁니다.
- 해지 후 다시 켜거나 새 카드로 다시 켤 때도 금액·날짜·카드를 보여 준 뒤 동의 버튼으로만 진행합니다.
- 가격(`PRO_PRICE_KRW`)이 동의한 금액과 다르면 갱신 결제를 하지 않고 기간 말 종료로 바꿉니다. 새 가격으로 계속하려면 다시 동의해야 합니다.
- 결제 기록(`billing_payments`)은 결제일로부터 5년(`retain_until`) 보관합니다. 탈퇴하면 `user_id`는 비워지지만 `account_id`(아이디)가 남아 누구의 결제인지 확인할 수 있습니다. 이 열은 서버 전용입니다. 매일 갱신 호출이 기간이 지난 기록을 `purge_billing_records()`로 파기합니다.

## 결제 흐름

1. 계정 창에서 **Pro 구독하기** → 함수가 사용자별 `customerKey`를 만들고 앱이 토스 결제창(`requestBillingAuth`)을 엽니다.
2. 카드 등록 후 `/?billing=success&authKey=…&customerKey=…`로 돌아오면 앱이 함수에 `confirm`을 보냅니다.
3. 함수는 `customerKey`가 로그인한 사용자의 것인지 확인하고, 빌링키를 발급받아 서버에만 저장한 뒤 첫 달을 결제합니다. 결제 성공 시 한 달 뒤까지 Pro가 됩니다.
4. 매일 갱신 호출이 종료 하루 전부터 다음 달을 결제합니다. 실패하면 `past_due`가 되고 3일 유예 동안 매일 재시도한 뒤 Free로 전환합니다. 해지하면 남은 기간까지 이용 후 Free가 됩니다.

같은 결제 시도는 주문번호를 기본 키로 먼저 기록하고 토스에 `Idempotency-Key`로 보내 중복 결제를 막습니다.

## 설정 (테스트 환경부터)

1. 운영이 아닌 Supabase 프로젝트에 마이그레이션을 순서대로 적용합니다.
2. [토스페이먼츠 개발자센터](https://developers.tosspayments.com/)에서 테스트 키를 확인합니다. 자동결제는 라이브 전환 시 별도 계약이 필요합니다.
3. 함수 비밀값을 등록하고 배포합니다.
   ```sh
   supabase secrets set TOSS_SECRET_KEY=test_sk_... PRO_PRICE_KRW=4900 BILLING_CRON_SECRET=$(openssl rand -hex 32)
   supabase functions deploy gradpilot-billing
   ```
   `supabase/config.toml`에서 이 함수는 `verify_jwt = false`입니다. 갱신 예약 호출에는 사용자 토큰이 없으므로 함수가 직접 `x-cron-secret` 또는 사용자 토큰을 확인합니다.
   운영 도메인이 바뀌면 함수 안의 허용 출처 목록도 바꿉니다.
4. 앱 환경 변수: `NEXT_PUBLIC_BILLING=1`, `NEXT_PUBLIC_TOSS_CLIENT_KEY=test_ck_...`, `NEXT_PUBLIC_PRO_PRICE_KRW=4900` 후 다시 빌드합니다.
5. 매일 갱신 호출을 예약합니다. Supabase SQL Editor에서 `pg_cron`, `pg_net` 확장을 켠 뒤 실행합니다(비밀값은 Vault에 저장).
   ```sql
   select vault.create_secret('<BILLING_CRON_SECRET>', 'billing_cron_secret');
   select cron.schedule('gradpilot-billing-renew', '0 1 * * *', $$
     select net.http_post(
       url := 'https://<project-ref>.supabase.co/functions/v1/gradpilot-billing',
       headers := jsonb_build_object(
         'Content-Type', 'application/json',
         'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'billing_cron_secret')
       ),
       body := '{}'::jsonb
     );
   $$);
   ```
6. 테스트 카드로 구독 → 해지 → 재개, 그리고 `subscriptions.current_period_end`를 과거로 바꾼 뒤 갱신 호출을 확인합니다.

## Vercel Preview에서 테스트하기

운영 DB와 운영 환경은 건드리지 않고 미리보기 사이트에서만 켭니다.

1. Supabase에서 테스트 전용 프로젝트를 새로 만듭니다(무료 플랜 가능).
2. [토스페이먼츠 개발자센터](https://developers.tosspayments.com/)에 로그인해 **API 개별 연동 키**의 테스트 클라이언트 키(test_ck_)와 시크릿 키(test_sk_)를 확인합니다. 결제위젯 키로는 자동결제 카드 등록창이 열리지 않습니다.
3. 미리보기 주소를 정합니다. 브랜치마다 바뀌지 않는 `https://<프로젝트>-git-<브랜치>-<팀>.vercel.app` 형태를 권장합니다.
4. `npx supabase login` 후 실행합니다.
   ```sh
   TOSS_SECRET_KEY=test_sk_... scripts/billing-test-setup.sh <테스트 project-ref> https://<미리보기 주소>
   ```
   마이그레이션 적용, 함수 비밀값(`ALLOWED_ORIGINS` 포함), 두 함수 배포를 한 번에 합니다. 시크릿 키가 test_sk_가 아니면 중단합니다.
5. 스크립트가 출력한 변수를 Vercel 환경 변수의 **Preview**에만 추가하고 미리보기를 다시 배포합니다. Preview에 운영 Supabase 값이 이미 있다면 테스트 프로젝트 값으로 덮어써야 합니다.
6. 미리보기 사이트에서 회원가입 → 계정 창 **Pro 구독하기** → 아무 카드 번호로 등록합니다. 테스트 모드라 실제 결제는 일어나지 않습니다. Pro 표시가 사라지는지, 해지·재개가 되는지 확인합니다.
7. 갱신을 시험하려면 테스트 프로젝트 SQL Editor에서 `update subscriptions set current_period_end = now()`로 바꾼 뒤 `curl -X POST -H "x-cron-secret: <값>" https://<ref>.supabase.co/functions/v1/gradpilot-billing`를 호출합니다.

## 한계

Pro 기능은 지금 브라우저에서 계산하므로 화면 잠금은 우회할 수 있습니다. 서버가 보장하는 것은 구독 상태를 사용자가 바꿀 수 없다는 점과 `has_pro()` 검사입니다. 기능 자체를 막아야 한다면 해당 계산이나 데이터를 서버로 옮기고 `has_pro()`로 보호해야 합니다.

환불·영수증 화면과 토스 웹훅 처리는 아직 없습니다. 카드 정기결제는 결제 응답으로 바로 확정하므로 웹훅 없이 동작합니다.
