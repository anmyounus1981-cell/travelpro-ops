import { isPracticeEnvironment } from "@/lib/environment.mjs";
import { travelLanguage, travelLanguageHeader } from "@/lib/travel-language";
import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";
import "./components.css";

export const metadata: Metadata = {
  title: "vibe-stack-supabase",
  description: "Next.js + Supabase starter",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const language = travelLanguage((await headers()).get(travelLanguageHeader));

  return (
    <html lang={language}>
      <body className="antialiased">
        {isPracticeEnvironment(process.env.NEXT_PUBLIC_OPS_ENV) && (
          <div role="status" style={{padding: "12px", background: "#fff0c7", color: "#633b00", fontWeight: 800, textAlign: "center"}}>
            SIMULATION — NOT A CONFIRMED BOOKING. No payments, ticketing or client messaging.
          </div>
        )}
        {children}
      </body>
    </html>
  );
}
