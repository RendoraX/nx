/**
 * Money helpers. All arithmetic is done in integer paise to avoid floating point errors;
 * values are converted back to rupee strings only when written to Decimal(10,2) columns.
 */

export type Paise = number;

/** Converts a Prisma Decimal / string / number rupee amount to integer paise exactly. */
export function toPaise(value: unknown): Paise {
  if (value === null || value === undefined) return 0;
  const str = typeof value === "string" ? value : (value as any).toString();
  const match = /^(-)?(\d+)(?:\.(\d{1,}))?$/.exec(str.trim());
  if (!match) {
    const n = Number(str);
    if (!Number.isFinite(n)) throw new Error(`Invalid money value: ${str}`);
    return Math.round(n * 100);
  }
  const [, neg, rupees, frac = ""] = match;
  const fraction = (frac + "00").slice(0, 2);
  const roundUp = frac.length > 2 && Number(frac[2]) >= 5 ? 1 : 0;
  const paise = Number(rupees) * 100 + Number(fraction) + roundUp;
  return neg ? -paise : paise;
}

/** Integer paise → "123.45" string for Decimal columns. */
export function toRupeeString(paise: Paise): string {
  const neg = paise < 0;
  const abs = Math.abs(Math.round(paise));
  return `${neg ? "-" : ""}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** Integer paise → number of rupees (for JSON responses / display only). */
export function toRupees(paise: Paise): number {
  return Math.round(paise) / 100;
}

/** percentage of an amount, rounded half-up to the paisa. */
export function percentOf(paise: Paise, percent: number): Paise {
  return Math.round((paise * percent) / 100);
}
