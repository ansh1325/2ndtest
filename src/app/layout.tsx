import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "ConsentPulse | Google Consent Mode v2 & Tracker Leak Guard",
    template: "%s | ConsentPulse",
  },
  description:
    "Audit Google Consent Mode v2 script order, catch pre-consent tracking pixel leaks, and replace per-subpage Cookiebot fees with flat multi-domain monitoring. 14-day free trial.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://consentpulse.app"),
  openGraph: {
    title: "ConsentPulse — Stop Losing Google Ads Conversions & Overpaying Cookiebot",
    description:
      "10-second live Google Consent Mode v2 script-order & pixel leak audit. 14-day free trial for up to 5 domains, then $29–$149/mo flat.",
    type: "website",
    images: [
      {
        url: "/showcase/banner-cost-comparison-16x9.jpg",
        width: 1376,
        height: 768,
        alt: "ConsentPulse vs Cookiebot agency pricing and Consent Mode v2 monitoring",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "ConsentPulse — Google Consent Mode v2 & Agency Signal Monitor",
    description: "Audit raw <head> script order & pre-consent leaks in 10 seconds. Start a 14-day free trial.",
    images: ["/showcase/banner-cost-comparison-16x9.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-[#F8FAFC] font-sans text-[#0F172A] antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-[#0F2942] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
        >
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
