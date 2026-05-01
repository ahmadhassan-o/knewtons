// Root layout. Mounts the client-side Providers tree (TanStack Query + tRPC)
// so every nested route — marketing, auth, app — can use the same hooks.
// Poppins is the global sans (400/500/600/700); Geist Mono is kept for
// `<code>` blocks and any font-mono surface.
import type { Metadata } from "next";
import { Poppins, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";

const poppins = Poppins({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Knewtons — School & College OS for Pakistan",
  description:
    "Multi-tenant SaaS for Pakistani schools and colleges: admissions, fees, exams, and academic operations.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${poppins.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
