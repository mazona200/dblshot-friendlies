import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Dblshot Friendlies",
    short_name: "Friendlies",
    description: "Punch in, request time off and work from home at Dblshot.",
    start_url: "/",
    display: "standalone",
    background_color: "#E9EBDE",
    theme_color: "#1F3465",
    icons: [
      { src: "/app-icon/192", sizes: "192x192", type: "image/png" },
      { src: "/app-icon/512", sizes: "512x512", type: "image/png" },
      { src: "/app-icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
