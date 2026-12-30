import type { Metadata, Viewport } from "next";
import { Epilogue, Inter_Tight } from "next/font/google";
import "./globals.css";
import "./design.css";
import "./motion.css";
import "./auth.css";
import "./look.css";
import { PwaSetup } from "@/components/pwa";
import { NativeSetup } from "@/components/NativeSetup";

const epilogue = Epilogue({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-epilogue", display: "swap" });
const interTight = Inter_Tight({ subsets: ["latin"], weight: ["600", "700", "800", "900"], variable: "--font-inter-tight", display: "swap" });

export const metadata: Metadata = {
  title: "Dblshot Friendlies",
  description: "Dblshot's time-off, work-from-home and attendance desk.",
  robots: { index: false, follow: false },
  applicationName: "Friendlies",
  appleWebApp: { capable: true, title: "Friendlies", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/app-icon/192", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/app-icon/180", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F7F2" },
    { media: "(prefers-color-scheme: dark)", color: "#0F1424" },
  ],
  colorScheme: "light",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${epilogue.variable} ${interTight.variable}`} suppressHydrationWarning>
      <body>
        {children}
        <PwaSetup />
        <NativeSetup />
      </body>
    </html>
  );
}
