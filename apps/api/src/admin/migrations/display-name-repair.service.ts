import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { defaultDisplayName, isEmailName } from "../../users/display-name";

const PAGE_SIZE = 500;

@Injectable()
export class DisplayNameRepairService {
  constructor(private readonly prisma: PrismaService) {}

  async replaceEmailNames(apply: boolean) {
    const counts = { scanned: 0, renamed: 0 };
    let lastId = "";
    for (;;) {
      const rows = await this.prisma.user.findMany({
        where: {
          id: { gt: lastId },
          email: { not: null },
          passwordHash: { not: null },
          accounts: { none: { provider: "steam" } },
        },
        select: { id: true, email: true, personaName: true },
        orderBy: { id: "asc" },
        take: PAGE_SIZE,
      });
      for (const { id, email, personaName } of rows) {
        counts.scanned += 1;
        if (!isEmailName(personaName, email)) continue;
        if (!apply) {
          counts.renamed += 1;
          continue;
        }
        const { count } = await this.prisma.user.updateMany({
          where: { id, personaName },
          data: { personaName: defaultDisplayName() },
        });
        counts.renamed += count;
      }
      if (rows.length < PAGE_SIZE) return { applied: apply, ...counts };
      lastId = rows[rows.length - 1]!.id;
    }
  }
}
