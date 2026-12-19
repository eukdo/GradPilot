import type { MetadataRoute } from "next";

// Lets the site be added to the iPhone (and Android) home screen as an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "막학기",
    short_name: "막학기",
    description: "연세 생활과 졸업까지, 한눈에 보는 나의 학교 앱",
    lang: "ko",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f7f9fc",
    theme_color: "#f7f9fc",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      { name: "공지·마감", url: "/#notices" },
      { name: "수강·시간표", url: "/#planner" },
    ],
  };
}
