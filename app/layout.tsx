import type { Metadata, Viewport } from "next";
import { Darker_Grotesque, Instrument_Sans } from "next/font/google";
import "./tokens.css";
import "./base.css";

const display = Darker_Grotesque({ weight: ["700", "900"], subsets: ["latin"], variable: "--font-display" });
const body = Instrument_Sans({ weight: ["400", "500", "600", "700"], subsets: ["latin"], variable: "--font-body" });

export const metadata: Metadata = { title: "Castaway World", appleWebApp: { capable: true, title: "World", statusBarStyle: "default" } };
// viewportFit "cover": without it iOS reports a zero safe-area inset and the tab bar sits on the home line.
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#F2EBDD" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
