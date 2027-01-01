const SOUTHERN = new Set(["AR", "AU", "BO", "BR", "BW", "CL", "FJ", "LS", "MG", "MU", "MZ", "NA", "NZ", "PE", "PY", "SZ", "UY", "ZA", "ZW"]);

export const isSouthern = (country: string | null): boolean =>
  country !== null && SOUTHERN.has(country.toUpperCase());
