# Free/Pro 요금제와 토스페이먼츠 결제

`NEXT_PUBLIC_BILLING=1`로 빌드할 때만 요금제가 적용됩니다. 값이 없거나 0이면 지금처럼 모든 기능이 열려 있습니다.

## 기능 구분

`lib/access.ts`의 `features`가 기준입니다.

- Free: 과목 관리, 수강 계획, 졸업요건 분석, 성적 관리, 학점 시뮬레이션
- Pro: 계획 비교, 학업 상담, PDF 리포트, AI 수강 설계

잠긴 기능은 버튼에 Pro 표시가 붙고, 누르면 계정 창의 요금제 영역이 열립니다.

## 이용권

자동 결제 없이 한 번 결제하는 이용권 두 가지입니다. 가격은 `supabase/functions/_shared/billing.ts`의 `passes`가 기준이고, 화면·결제 함수·약관(`lib/legal.ts`)이 모두 이 값을 씁니다.

| 이용권 | 가격(부가세 포함) | 기간 |
| --- | --- | --- |
| 학기 이용권 | 3,900원 | 결제일부터 6개월. Pro 기간 중에 사면 남은 기간 뒤에 6개월을 이어 붙입니다. |
| 평생 이용권 | 14,900원 | 기간 제한 없음(`current_period_end`가 null). 학기권 기간 중에 사도 전액 결제합니다. |

예전 월 구독(`plan = 'pro'`) 회원은 결제한 기간이 끝날 때까지 Pro를 쓰고, 다시 결제되지 않습니다.

## 구성

| 구성 | 위치 | 역할 |
| --- | --- | --- |
| 이용권 테이블 | `supabase/migrations/20261218000100_subscriptions.sql`, `..._000300_one_time_passes.sql` | `subscriptions`는 본인 행만 읽기 가능하고 쓰기는 서버 전용입니다. 결제 내역(`billing_payments`)은 본인 행의 주문번호·이용권·금액·상태만 읽을 수 있습니다. 탈퇴해도 결제 기록은 남고 사용자 연결만 지워집니다. |
| 서버 권한 검사 | `public.has_pro()` | 호출한 사용자가 현재 Pro인지 반환합니다. Pro 전용 데이터를 서버에 둘 때 RLS 정책에서 `using (public.has_pro())`로 사용합니다. |
| 결제 함수 | `supabase/functions/makhakgi-billing` | 주문 생성(`checkout`)과 결제 승인(`confirm`)만 합니다. |
| 공통 규칙 | `supabase/functions/_shared/billing.ts` | 이용권 가격·기간, Pro 판정, 주문번호 규칙. 앱과 함수가 같은 코드를 씁니다. |
| Pro 계산 서버 | `app/api/pro/route.ts`, `lib/server/` | AI 수강 설계, 학업 상담, PDF 리포트, 계획 비교를 서버에서 계산합니다. 요청마다 사용자 토큰으로 `has_pro()`를 호출해 Pro일 때만 답합니다(아니면 402). 학업 기록은 요청을 처리하는 동안만 쓰고 저장하지 않습니다. |
| 화면 | `lib/entitlement.tsx`, `components/Pro.tsx` | 이용권 상태 조회, 결제창 호출, 기능 잠금 표시, `/api/pro` 호출 |

## 결제 전 안내와 결제 기록 보관

- 결제 전에 "N원 한 번 결제, 자동 결제 없음, 7일 안에 Pro 기능을 쓰지 않았다면 전액 환불, 쓰기 시작하면 청약철회 제한, 이용약관·개인정보처리방침 동의" 체크를 받아야 결제 버튼이 켜집니다. 함수는 동의나 금액이 맞지 않는 `checkout`을 412로 거절하고, 동의 일시를 주문의 `agreed_at`에 남깁니다.
- 결제 기록(`billing_payments`)은 결제일로부터 5년(`retain_until`) 보관합니다. 탈퇴하면 `user_id`는 비워지지만 `account_id`(아이디)가 남아 누구의 결제인지 확인할 수 있습니다. 이 열은 서버 전용입니다. `pg_cron` 작업 `makhakgi-billing-purge`가 매일 오전 3시(KST)에 `purge_billing_records()`로 기간이 지난 기록을 파기합니다.

## 결제 흐름

1. 계정 창에서 이용권을 고르고 안내에 동의한 뒤 결제 버튼을 누르면, 함수가 서버 가격으로 주문(`pending`)을 만들고 주문번호를 돌려줍니다.
2. 앱이 토스 결제창(`requestPayment`, 카드)을 엽니다.
3. 결제 후 `/?billing=success&paymentKey=…&orderId=…&amount=…`로 돌아오면 앱이 함수에 `confirm`을 보냅니다.
4. 함수는 주문이 로그인한 사용자의 것이고 아직 처리되지 않았는지(`pending`→`processing`으로 한 번만 바뀜), 금액이 주문 금액과 같은지 확인한 뒤 토스 `/v1/payments/confirm`을 `Idempotency-Key`와 함께 호출합니다. 승인되면 이용권 기간을 저장합니다.

## 환불

7일 안에 Pro 기능을 쓰지 않은 환불 요청은 토스페이먼츠 상점관리자에서 결제를 취소한 뒤, Supabase SQL Editor에서 이용권을 되돌립니다.

```sql
update public.billing_payments set status = 'failed', failure = 'REFUNDED' where order_id = '<주문번호>';
-- 그 결제로 생긴 이용권만 있었다면
update public.subscriptions set status = 'canceled', updated_at = now() where user_id = '<user_id>';
```

학기권을 이어 산 경우에는 `current_period_end`를 6개월 앞당깁니다.

## 설정 (테스트 환경부터)

1. 운영이 아닌 Supabase 프로젝트에 마이그레이션을 순서대로 적용합니다. `pg_cron` 확장이 켜져 있으면 파기 작업이 자동으로 예약됩니다.
2. [토스페이먼츠 개발자센터](https://developers.tosspayments.com/)에서 **API 개별 연동 키**의 테스트 키를 확인합니다.
3. 함수 비밀값을 등록하고 배포합니다.
   ```sh
   supabase secrets set TOSS_SECRET_KEY=test_sk_...
   supabase functions deploy makhakgi-billing
   ```
   `supabase/config.toml`에서 이 함수는 `verify_jwt = false`이고, 함수가 직접 사용자 토큰을 확인합니다. 운영 도메인이 바뀌면 함수 안의 허용 출처 목록도 바꿉니다.
4. 앱 환경 변수: `NEXT_PUBLIC_BILLING=1`, `NEXT_PUBLIC_TOSS_CLIENT_KEY=test_ck_...` 후 다시 빌드합니다.
5. 테스트 카드로 학기권 결제, 학기권 연장, 평생권 결제를 확인합니다.

## Vercel Preview에서 테스트하기

운영 DB와 운영 환경은 건드리지 않고 미리보기 사이트에서만 켭니다.

1. Supabase에서 테스트 전용 프로젝트를 새로 만듭니다(무료 플랜 가능).
2. [토스페이먼츠 개발자센터](https://developers.tosspayments.com/)에 로그인해 **API 개별 연동 키**의 테스트 클라이언트 키(test_ck_)와 시크릿 키(test_sk_)를 확인합니다. 결제위젯 키로는 결제창이 열리지 않습니다.
3. 미리보기 주소를 정합니다. 브랜치마다 바뀌지 않는 `https://<프로젝트>-git-<브랜치>-<팀>.vercel.app` 형태를 권장합니다.
4. `npx supabase login` 후 실행합니다.
   ```sh
   TOSS_SECRET_KEY=test_sk_... scripts/billing-test-setup.sh <테스트 project-ref> https://<미리보기 주소>
   ```
   마이그레이션 적용, 함수 비밀값(`ALLOWED_ORIGINS` 포함), 두 함수 배포를 한 번에 합니다. 시크릿 키가 test_sk_가 아니면 중단합니다.
5. 스크립트가 출력한 변수를 Vercel 환경 변수의 **Preview**에만 추가하고 미리보기를 다시 배포합니다. Preview에 운영 Supabase 값이 이미 있다면 테스트 프로젝트 값으로 덮어써야 합니다.
6. 미리보기 사이트에서 회원가입 → 계정 창에서 이용권을 골라 결제합니다. 테스트 모드라 실제 결제는 일어나지 않습니다. 실제 카드 앞 6자리를 넣어야 하며, 아무 번호는 NOT_SUPPORTED_CARD_TYPE으로 실패합니다.

## 한계

Pro 계산 코드는 `lib/server/`에만 있고 브라우저 번들에는 들어가지 않습니다. `tests/pro-boundary.test.ts`가 화면 코드에서 `lib/server/`를 가져오면 실패합니다. 화면 잠금을 풀어도 서버가 402로 거절합니다.

남는 한계는 두 가지입니다. 첫째, 무료 기능이 쓰는 데이터(과목 임베딩, 분반, 졸업 기준)는 여전히 브라우저로 내려가므로 누군가 같은 알고리즘을 직접 짜면 비슷한 결과를 낼 수 있습니다. 둘째, 계획 비교의 숫자는 무료인 현재 계획 요약과 같은 계산이라 계획을 하나씩 바꿔 보면 볼 수 있습니다. 나란히 보는 화면만 Pro입니다.

`pnpm build:static` 정적 빌드에는 서버 경로가 없어서 Pro 기능을 쓸 수 없습니다. 운영 사이트는 Next.js 서버 빌드(`pnpm build`)라 해당하지 않습니다.

환불 화면과 토스 웹훅 처리는 아직 없습니다. 카드 결제는 승인 응답으로 바로 확정하므로 웹훅 없이 동작합니다. 결제 직후 창을 닫아 승인 호출이 빠지면 주문이 `pending`으로 남고 토스에서도 승인되지 않은 상태라 청구되지 않습니다.
