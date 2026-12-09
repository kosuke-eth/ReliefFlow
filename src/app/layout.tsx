import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Noto_Sans_JP } from "next/font/google";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import "./globals.css";

const plex = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-plex" });
const plexMono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "600"], variable: "--font-plex-mono" });
const noto = Noto_Sans_JP({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-noto", preload: false });

export const metadata: Metadata = {
  title: "ReliefFlow — programmable disaster relief on XRPL Testnet",
  description: "Credential-gated, oracle-opened, self-expiring relief escrows on XRPL Testnet.",
};

export default async function RootLayout(props: { children: ReactNode }) {
  const lang = (await cookies()).get("rf-lang")?.value === "ja" ? "ja" : "en";
  return (
    <html lang={lang} className={`${plex.variable} ${plexMono.variable} ${noto.variable}`}>
      <body>{props.children}</body>
    </html>
  );
}
