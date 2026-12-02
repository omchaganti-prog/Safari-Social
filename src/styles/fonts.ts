import { Archivo, Nunito_Sans } from "next/font/google";

/**
 * Body / interface font: used for all text, forms, tables, buttons and numbers.
 * Nunito Sans is highly legible at small sizes, has tabular figures, and its
 * softened terminals echo the rounded "CAR WASH" lettering in the logo.
 */
export const bodyFont = Nunito_Sans({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
});

/**
 * Heading font: Archivo, used extra bold at an expanded width ("wdth" 118 is
 * set on the `font-display` token in globals.css). Its wide, heavy capitals
 * echo the "SAFARI" lettering in the logo while staying readable.
 *
 * Approved by Catilist on 2026-11-27 (Option A of three candidates; the
 * alternatives were Bowlby One and Fredoka).
 *
 * Use only for page titles, section headings and short display text, via the
 * `font-display` utility. Forms, tables, buttons and body text stay in Nunito Sans.
 */
export const headingFont = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-heading",
  display: "swap",
});
