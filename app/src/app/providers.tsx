"use client";

import { ConvexProvider, ConvexReactClient } from "convex/react";
import { ReactNode, useMemo } from "react";

/** The Convex client wraps the app when a deployment is configured
 *  (NEXT_PUBLIC_CONVEX_URL — `npx convex dev` writes it to .env.local).
 *  Without it the game falls back to the local in-browser God. */
export default function Providers({ children }: { children: ReactNode }) {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  const client = useMemo(() => (url ? new ConvexReactClient(url) : null), [url]);
  if (!client) return <>{children}</>;
  return <ConvexProvider client={client}>{children}</ConvexProvider>;
}
