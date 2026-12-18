import { businessInfo, businessReady } from "@/lib/legal";

// 이용약관·개인정보처리방침 링크와 (정해졌을 때) 사업자 정보.
export function LegalFooter({ className = "" }: { className?: string }) {
  return (
    <div className={"legal-footer " + className}>
      <p>
        <a href="/terms">이용약관</a>
        <span aria-hidden> · </span>
        <a href="/privacy">
          <strong>개인정보처리방침</strong>
        </a>
      </p>
      {businessReady && (
        <p>
          {businessInfo.map(([k, v]) => (
            <span key={k}>
              {k} {v}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
