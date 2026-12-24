import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { isAuthenticated } from "@/lib/auth";

/**
 * Second session check for full page loads, in case one ever gets past the
 * proxy. It does not cover client-side navigations, which can skip layouts: the
 * proxy handles those, and every admin API route checks the session itself, so
 * keep data out of these pages.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  if (!(await isAuthenticated())) redirect("/login?redirect=/admin");
  return children;
}
