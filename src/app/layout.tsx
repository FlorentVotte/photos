import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import {
  Noto_Serif,
  Noto_Sans,
  EB_Garamond,
  Hanken_Grotesk,
  Anton,
  Inter,
  Newsreader,
  DM_Sans,
  Bodoni_Moda,
} from "next/font/google";
import { LocaleProvider } from "@/lib/LocaleContext";
import { resolveLocale } from "@/lib/locale";
import { ThemeProvider } from "@/lib/ThemeContext";
import ServiceWorkerRegistration from "@/components/ServiceWorkerRegistration";
import { getActiveTheme } from "@/lib/active-theme";
import { THEME_PRESETS } from "@/lib/themes";
import { generateThemeCSSVars, getThemeMetaColor } from "@/lib/theme-utils";
import "./globals.css";

// Each theme picks two of these. We load them all so the user can
// switch in /admin/settings without a code change.
// Only the Noto pair is preloaded (the live theme and most presets use it); the
// rest stay preload:false so they are fetched only when a theme actually uses them.
const notoSerif = Noto_Serif({
  variable: "--font-noto-serif",
  subsets: ["latin"],
  display: "swap",
});
const notoSans = Noto_Sans({
  variable: "--font-noto-sans",
  subsets: ["latin"],
  display: "swap",
});
const ebGaramond = EB_Garamond({
  variable: "--font-eb-garamond",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});
const hankenGrotesk = Hanken_Grotesk({
  variable: "--font-hanken-grotesk",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});
const anton = Anton({
  variable: "--font-anton",
  subsets: ["latin"],
  weight: "400",
  display: "swap",
  preload: false,
});
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});
const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});
const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});
const bodoniModa = Bodoni_Moda({
  variable: "--font-bodoni-moda",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

// Applied to <html>, not <body>: the theme block on :root resolves
// --font-display against these variables, so they must be defined there.
const fontVariableClasses = [
  notoSerif.variable,
  notoSans.variable,
  ebGaramond.variable,
  hankenGrotesk.variable,
  anton.variable,
  inter.variable,
  newsreader.variable,
  dmSans.variable,
  bodoniModa.variable,
].join(" ");

export async function generateViewport(): Promise<Viewport> {
  const theme = await getActiveTheme();
  return {
    width: "device-width",
    initialScale: 1,
    maximumScale: 5,
    viewportFit: "cover",
    themeColor: getThemeMetaColor(theme),
  };
}

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://photos.votte.eu"),
  title: "Regards Perdus - Travel Photography",
  description: "Capturing the fleeting moments between departures and arrivals. A visual journey through the world.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Regards Perdus",
  },
  openGraph: {
    title: "Regards Perdus - Travel Photography",
    description: "Capturing the fleeting moments between departures and arrivals.",
    type: "website",
    siteName: "Regards Perdus",
    images: [{
      url: "/api/og",
      width: 1200,
      height: 630,
      alt: "Regards Perdus - Travel Photography",
    }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Regards Perdus - Travel Photography",
    description: "Capturing the fleeting moments between departures and arrivals.",
    images: ["/api/og"],
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const requestHeaders = await headers();
  const cookieStore = await cookies();
  const nonce = requestHeaders.get("x-nonce") ?? undefined;
  const locale = resolveLocale(
    cookieStore.get("locale")?.value,
    requestHeaders.get("accept-language")
  );
  const theme = await getActiveTheme();
  const mode = THEME_PRESETS[theme].mode;
  const initialCSSVars = generateThemeCSSVars(theme);

  return (
    <html lang={locale} className={fontVariableClasses} data-scroll-behavior="smooth" data-theme-mode={mode} style={{ colorScheme: mode }}>
      <head>
        {/* Inject theme CSS variables inline for SSR - prevents flash */}
        <style nonce={nonce} dangerouslySetInnerHTML={{
          __html: `:root { ${initialCSSVars} }`
        }} />
        <link rel="icon" href="/favicon.ico?v=revue" type="image/x-icon" sizes="16x16 32x32" />
        <link rel="icon" type="image/png" sizes="16x16" href="/icons/icon-16.png?v=revue" />
        <link rel="icon" type="image/png" sizes="32x32" href="/icons/icon-32.png?v=revue" />
        <link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png?v=revue" />
        <link rel="icon" type="image/svg+xml" sizes="any" href="/icons/icon.svg?v=revue" />
        <link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon.png?v=revue" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
      </head>
      <body
        className="bg-background-dark text-foreground font-display antialiased overflow-x-hidden"
      >
        <ThemeProvider initialTheme={theme}>
          <LocaleProvider initialLocale={locale}>{children}</LocaleProvider>
        </ThemeProvider>
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
