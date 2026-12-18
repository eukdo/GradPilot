/** Marks a free feature that needs a signed-in account. */
export function LoginTag() {
  return (
    <span className="login-tag" aria-label="로그인 필요">
      로그인
    </span>
  );
}
