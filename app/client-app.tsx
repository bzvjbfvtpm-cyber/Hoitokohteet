"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { App } from "../src/App";
import { captureWorkerLink } from "../src/domain/routing";

if (typeof window !== "undefined") captureWorkerLink();

export function ClientApp() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    captureWorkerLink();
    if (!searchParams.get("k")) return;
    const next = new URLSearchParams(searchParams.toString());
    next.delete("k");
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  }, [pathname, router, searchParams]);

  return <App />;
}
