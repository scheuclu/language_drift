"use client";

import { MotionConfig } from "framer-motion";

// Makes every framer-motion animation honour the OS "reduce motion" setting:
// transforms and layout motion are dropped, opacity changes are kept.
export function Motion({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
