const CURRENCY = /^[A-Z]{3}$/;

export function money(amount: number, currency: string): string {
  if (amount === 0) return "Free";
  if (!CURRENCY.test(currency)) return amount.toFixed(2);
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    ...(Number.isInteger(amount) ? { minimumFractionDigits: 0 } : {}),
  }).format(amount);
}

export const count = (value: number): string => value.toLocaleString("en-US");

export const plural = (value: number, unit: string): string =>
  `${count(value)} ${unit}${value === 1 ? "" : "s"}`;

export const dayOf = (iso: string): string =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

export const momentOf = (iso: string): string => {
  const date = new Date(iso);
  const time = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  });
  return `${dayOf(iso)}, ${time} UTC`;
};
