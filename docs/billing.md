# 결제 기능 중단 (무료·비영리 전환)

2026년 12월, 서비스를 무료·비영리로 운영하기로 하고 결제 기능을 모두 뺐습니다.

## 코드에서 뺀 것

- 토스페이먼츠 결제창, 학기·평생 이용권, 요금제 화면(`components/Pro.tsx`, `lib/entitlement.tsx`)
- 결제 Edge Function `supabase/functions/makhakgi-billing`과 공통 규칙 `supabase/functions/_shared/billing.ts`
- 강의평으로 받는 Pro 7일 체험 화면
- `NEXT_PUBLIC_BILLING`, `NEXT_PUBLIC_TOSS_CLIENT_KEY` 환경 변수 사용과 테스트 결제 설정 스크립트 `scripts/billing-test-setup.sh`

## 지금 기능 구분

모든 기능이 무료입니다. 계획 비교, 학업 상담, PDF 리포트, AI 수강 설계는 서버(`app/api/pro`, `lib/server/`)에서 계산하므로, Supabase가 설정된 빌드에서는 로그인한 회원만 쓸 수 있습니다(`lib/server/gate.ts`). 서버는 요청마다 사용자 토큰을 Supabase Auth로 확인하고, 토큰이 없거나 틀리면 401을 돌려줍니다. 게스트가 버튼을 누르면 로그인 창이 열립니다. Supabase가 설정되지 않은 로컬 빌드에서는 그대로 열려 있습니다.

## 운영 정리 (2026-12-18, 사용자 확인 후)

- 마이그레이션 `20261218000600_remove_billing.sql`: `subscriptions`, `billing_customers`, `review_rewards` 테이블과 `has_pro()`, `claim_review_trial()`, `review_trial_courses()`를 삭제하고, 회원이 앱에서 `billing_payments`를 읽던 권한을 없앱니다.
- 배포된 `makhakgi-billing` 함수와 `TOSS_SECRET_KEY` 비밀값, Vercel의 `NEXT_PUBLIC_BILLING`, `NEXT_PUBLIC_TOSS_CLIENT_KEY`, `NEXT_PUBLIC_PRO_PRICE_KRW`를 지웁니다.
- **남겨 두는 것**: `billing_payments` 결제 기록과 `purge_billing_records()`, `pg_cron` 작업 `makhakgi-billing-purge`. 기록은 결제일부터 5년(`retain_until`)이 지나면 매일 자동으로 파기됩니다.

## 환불이 필요할 때

예전에 실제 결제가 있었다면 토스페이먼츠 상점관리자에서 결제를 취소하고, `billing_payments`의 해당 주문을 `status = 'failed', failure = 'REFUNDED'`로 바꿉니다.
