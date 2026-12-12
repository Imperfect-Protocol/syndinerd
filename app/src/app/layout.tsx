import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SyndiNERD — Artificial God",
  description: "SyndiNERD — a flat isometric world governed by the Artificial God: a Fetch.ai agent backed by Nebius models.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
