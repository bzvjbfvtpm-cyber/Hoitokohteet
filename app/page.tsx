import { Suspense } from "react";
import { ClientApp } from "./client-app";

export default function Page() {
  return (
    <Suspense fallback={<p>Ladataan hoitokohteita…</p>}>
      <ClientApp />
    </Suspense>
  );
}
