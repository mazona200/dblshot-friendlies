import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import "./globals.css";
import "./design.css";
import "./motion.css";
import "./auth.css";
import "./look.css";
import { PwaSetup } from "@/components/pwa";
import { NativeSetup } from "@/components/NativeSetup";

const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });

export const metadata: Metadata = {
  title: "Dblshot Friendlies",
  description: "Dblshot's time-off, work-from-home and attendance desk.",
  robots: { index: false, follow: false },
  applicationName: "Friendlies",
  appleWebApp: { capable: true, title: "Friendlies", statusBarStyle: "black" },
  icons: {
    icon: [{ url: "/app-icon/192", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/app-icon/180", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#121215",
  colorScheme: "light dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={manrope.variable} suppressHydrationWarning>
      <body>
        {children}
        <PwaSetup />
        <NativeSetup />
      </body>
    </html>
  );
}
