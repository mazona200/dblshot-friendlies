import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Dblshot Friendlies",
    short_name: "Friendlies",
    description: "Punch in, request time off and work from home at Dblshot.",
    start_url: "/",
    display: "standalone",
    background_color: "#0B0D14",
    theme_color: "#08090D",
    // Long-press the app icon (Android, Chrome, Edge): jump straight to the common actions.
    shortcuts: [
      { name: "Punch in", short_name: "Punch in", url: "/?do=punch", icons: [{ src: "/app-icon/192", sizes: "192x192" }] },
      { name: "Request time off", short_name: "Time off", url: "/?new=request", icons: [{ src: "/app-icon/192", sizes: "192x192" }] },
      { name: "Team directory", short_name: "Directory", url: "/directory", icons: [{ src: "/app-icon/192", sizes: "192x192" }] },
    ],
    icons: [
      { src: "/app-icon/192", sizes: "192x192", type: "image/png" },
      { src: "/app-icon/512", sizes: "512x512", type: "image/png" },
      { src: "/app-icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
