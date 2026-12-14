import type { Metadata } from "next";
import "./globals.css";
import Providers from "./providers";

export const metadata: Metadata = {
  title: "SyndiNERD — Artificial God",
  description: "SyndiNERD — a flat isometric world governed by the Artificial God: a Fetch.ai agent backed by Nebius models.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
