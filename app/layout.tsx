import type { ReactNode } from "react";
import "@fontsource/source-sans-3/400.css";
import "@fontsource/source-sans-3/600.css";
import "@fontsource/source-sans-3/700.css";
import "@fontsource/source-sans-3/800.css";
import "leaflet/dist/leaflet.css";
import "../src/styles.css";

export const metadata = {
  title: "Hoitokohteet — Tampereen Viherrakennus",
  description:
    "Tampereen Viherrakennus Oy:n hoitokohteet kartalla: jäljellä olevat sopimustunnit, käyntien ajankohta ja kuorikesäkkien toimitus.",
  // OSM tiles require a Referer. strict-origin sends only the site origin, not the ?k= token.
  referrer: "strict-origin" as const,
  icons: { icon: "/logo.svg" },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover" as const,
  themeColor: "#365e27",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fi">
      <body>
        <div id="root">{children}</div>
        <noscript>Hoitokohteet tarvitsee JavaScriptin.</noscript>
      </body>
    </html>
  );
}
