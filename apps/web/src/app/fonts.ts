import { Cairo, IBM_Plex_Mono, Instrument_Sans } from "next/font/google";

// next/font needs literal options. Keep these in step with `theme.type` in src/variants/generic.ts.
export const display = Cairo({
  subsets: ["latin"],
  weight: ["700", "800"],
  display: "swap",
  variable: "--font-display-face",
});

export const sans = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-sans-face",
});

export const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
  variable: "--font-mono-face",
});
