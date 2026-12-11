import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "TV Photo Frame — Xiaomi TV Edition",
  description:
    "A living-room photo frame for Xiaomi TV / Android TV: live web photos, PatchWall-dark gallery, D-pad navigation and a Ken Burns slideshow.",
  keywords: ["Xiaomi TV", "Android TV", "photo frame", "slideshow", "TV app", "PatchWall"],
  authors: [{ name: "TV Photo Frame" }],
  icons: {
    icon: "https://z-cdn.chatglm.cn/z-ai/static/logo.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-[#0b0b0e] text-white`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
