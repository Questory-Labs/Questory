import { z } from "zod";

export const FESTIVALS = [
  "newyear",
  "kites",
  "lunarnewyear",
  "valentine",
  "holi",
  "eid",
  "easter",
  "moonfest",
  "halloween",
  "diwali",
  "christmas",
] as const;
export const FestivalSchema = z.enum(FESTIVALS);
export type Festival = z.infer<typeof FestivalSchema>;

export const FESTIVAL_LABELS: Record<Festival, string> = {
  newyear: "New Year",
  kites: "Kite festival",
  lunarnewyear: "Lunar New Year",
  valentine: "Valentine's Day",
  holi: "Holi",
  eid: "Eid",
  easter: "Easter",
  moonfest: "Mid-Autumn",
  halloween: "Halloween",
  diwali: "Diwali",
  christmas: "Christmas",
};

const DEFAULT_COUNTRY: Festival[] = ["newyear", "valentine", "easter", "halloween", "christmas"];

const GROUPS: { countries: string; festivals: Festival[] }[] = [
  { countries: "IN", festivals: ["newyear", "kites", "valentine", "holi", "eid", "diwali", "christmas"] },
  { countries: "NP", festivals: ["newyear", "kites", "holi", "diwali"] },
  { countries: "BD", festivals: ["newyear", "kites", "eid"] },
  { countries: "LK", festivals: ["newyear", "eid", "diwali", "christmas"] },
  { countries: "FJ GY MU SR TT", festivals: [...DEFAULT_COUNTRY, "holi", "eid", "diwali"] },
  { countries: "CN", festivals: ["newyear", "lunarnewyear", "moonfest"] },
  { countries: "HK MO TW VN", festivals: ["newyear", "lunarnewyear", "valentine", "moonfest", "christmas"] },
  { countries: "KR", festivals: ["newyear", "lunarnewyear", "valentine", "moonfest", "halloween", "christmas"] },
  { countries: "MY SG", festivals: ["newyear", "lunarnewyear", "valentine", "eid", "moonfest", "diwali", "christmas"] },
  { countries: "JP", festivals: ["newyear", "valentine", "moonfest", "halloween", "christmas"] },
  { countries: "ID", festivals: ["newyear", "lunarnewyear", "eid", "christmas"] },
  { countries: "PH", festivals: [...DEFAULT_COUNTRY, "lunarnewyear"] },
  { countries: "TH", festivals: ["newyear", "lunarnewyear", "valentine"] },
  {
    countries: "AE AF BH BN DJ DZ EG IQ IR JO KM KW LY MA MR MV OM PK PS QA SA SD SN SO SY TN YE",
    festivals: ["newyear", "eid"],
  },
  { countries: "AL AZ BA KG KZ LB ML NE TD TJ TM TR UZ XK", festivals: ["newyear", "valentine", "eid"] },
  { countries: "NG TZ", festivals: ["newyear", "valentine", "eid", "easter", "christmas"] },
  { countries: "BG CY GR MD RO UA", festivals: ["newyear", "valentine", "christmas"] },
  { countries: "AM BY ET GE ME MK RS RU", festivals: ["newyear", "valentine"] },
  { countries: "IL", festivals: ["newyear"] },
];

const BY_COUNTRY = new Map(
  GROUPS.flatMap(({ countries, festivals }) =>
    countries.split(" ").map((code) => [code, festivals] as const),
  ),
);

export function festivalsForCountry(country: string | null | undefined): Festival[] {
  const code = country?.trim().toUpperCase();
  if (!code) return [...FESTIVALS];
  const list = BY_COUNTRY.get(code) ?? DEFAULT_COUNTRY;
  return FESTIVALS.filter((id) => list.includes(id));
}

export const RecapSettingsSchema = z.object({
  monthly: z.boolean(),
  global: z.boolean(),
  festivals: z.array(FestivalSchema),
  festivalsFromCountry: z.boolean(),
  country: z.string().nullable(),
});
export type RecapSettings = z.infer<typeof RecapSettingsSchema>;

export const RecapSettingsUpdateSchema = z
  .object({
    monthly: z.boolean().optional(),
    festivals: z.array(FestivalSchema).max(FESTIVALS.length).nullable().optional(),
  })
  .refine((v) => v.monthly !== undefined || v.festivals !== undefined, {
    message: "Nothing to update",
  });
export type RecapSettingsUpdate = z.infer<typeof RecapSettingsUpdateSchema>;
