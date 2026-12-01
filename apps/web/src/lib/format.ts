import { theme } from "../theme.ts";

const { locale, currency } = theme.copy.format;

/** €46.46, or €60 for whole amounts. */
export function euro(value: number): string {
  const whole = Number.isInteger(value);
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
}

/** Whole number with grouped digits: 30,673. */
export function count(value: number): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Math.round(value));
}

/** ISO date to "1 December 2026", independent of the build machine's time zone. */
export function longDate(iso: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));
}
