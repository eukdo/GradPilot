import localFont from "next/font/local";
import "./globals.css";
import "./brand.css";
const pretendard = localFont({
  src: "../node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2",
  weight: "45 920",
  display: "swap",
});
export const metadata = {
  title: "막학기 | 졸업까지 학업 대시보드",
  description: "이수 내역부터 졸업까지, 한눈에 보는 나의 학업 계획",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <body className={pretendard.className}>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{document.documentElement.dataset.theme=localStorage.getItem('gp.theme')||'light'}catch{}",
          }}
        />
        {children}
      </body>
    </html>
  );
}
