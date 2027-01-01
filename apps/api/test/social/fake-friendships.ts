import { vi } from "vitest";

type Row = {
  id: string;
  requesterId: string;
  addresseeId: string;
  pairKey: string;
  status: string;
  source: string;
  createdAt: Date;
  respondedAt: Date | null;
};

const matches = (row: Row, where: Record<string, any>): boolean =>
  Object.entries(where).every(([key, want]) => {
    if (key === "OR") return (want as Record<string, any>[]).some((part) => matches(row, part));
    const value = row[key as keyof Row];
    if (want && typeof want === "object" && "in" in want) return want.in.includes(value);
    return value === want;
  });

export const fakeFriendships = () => {
  const rows: Row[] = [];
  const names = new Map<string, string>();
  const user = (id: string) => ({ id, personaName: names.get(id) ?? id, avatarUrl: null });
  const withUsers = (row: Row) => ({
    ...row,
    requester: user(row.requesterId),
    addressee: user(row.addresseeId),
  });
  const table = {
    findUnique: vi.fn(async ({ where }) => {
      const row = rows.find((r) => matches(r, where));
      return row ? { ...row } : null;
    }),
    findFirst: vi.fn(async ({ where }) => {
      const row = rows.find((r) => matches(r, where));
      return row ? { ...row } : null;
    }),
    findMany: vi.fn(async ({ where }) => rows.filter((r) => matches(r, where)).map(withUsers)),
    count: vi.fn(async ({ where }) => rows.filter((r) => matches(r, where)).length),
    create: vi.fn(async ({ data }) => {
      if (rows.some((r) => r.pairKey === data.pairKey)) {
        throw Object.assign(new Error("unique"), { code: "P2002" });
      }
      const row = { id: `f${rows.length + 1}`, respondedAt: null, ...data } as Row;
      rows.push(row);
      return { ...row };
    }),
    updateMany: vi.fn(async ({ where, data }) => {
      const found = rows.filter((r) => matches(r, where));
      for (const row of found) Object.assign(row, data);
      return { count: found.length };
    }),
    deleteMany: vi.fn(async ({ where }) => {
      const found = rows.filter((r) => matches(r, where));
      for (const row of found) rows.splice(rows.indexOf(row), 1);
      return { count: found.length };
    }),
  };
  return { rows, table, user };
};
