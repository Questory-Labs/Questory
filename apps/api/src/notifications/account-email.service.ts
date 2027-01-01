import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import {
  AccountEmailTypeSchema,
  type AccountEmailSettings,
  type AccountEmailType,
} from "@questorylabs/shared";
import { encryptSecret } from "../lib/secret-crypto";
import { parseStringArray, stringifyStringArray } from "../lib/json-arrays";
import { PrismaService } from "../prisma/prisma.service";
import { smtpConfigured } from "./delivery/notification-delivery.constants";
import {
  ACCOUNT_CHANNEL_SOURCE,
  channelEmail,
  NotificationDeliveryService,
} from "./delivery/notification-delivery.service";
import { newVerifyToken, NotificationChannelsService } from "./notification-channels.service";

export const accountChannelId = (userId: string): string => `acct_${userId}`;

const UNAVAILABLE_MESSAGES = {
  "no-smtp": "Email isn't set up on this server",
  "no-address": "Your account has no email address",
  disabled: "Notification delivery is disabled by your admin",
} as const;

@Injectable()
export class AccountEmailService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly delivery: NotificationDeliveryService,
    private readonly channels: NotificationChannelsService,
  ) {}

  async settings(userId: string): Promise<AccountEmailSettings> {
    const { address, row, unavailable } = await this.load(userId);
    const current = row && channelEmail(row) === address ? row : null;
    return {
      address,
      unavailable,
      confirmed: current?.verifiedAt != null,
      error: current?.lastError ?? null,
      types: row?.enabled
        ? parseStringArray(row.types).filter(
            (type): type is AccountEmailType => AccountEmailTypeSchema.safeParse(type).success,
          )
        : [],
    };
  }

  async setTypes(userId: string, input: AccountEmailType[]): Promise<void> {
    const types = stringifyStringArray([...new Set(input)]);
    const id = accountChannelId(userId);
    if (input.length === 0) {
      await this.prisma.notificationChannel.updateMany({
        where: { id, userId },
        data: { types, enabled: false },
      });
      return;
    }
    const { address, row, unavailable } = await this.load(userId);
    if (unavailable) throw new BadRequestException(UNAVAILABLE_MESSAGES[unavailable]);
    if (row && channelEmail(row) === address) {
      await this.prisma.notificationChannel.update({
        where: { id },
        data: { types, enabled: true },
      });
      return;
    }
    const verify = newVerifyToken();
    const data = {
      config: encryptSecret(JSON.stringify({ address })),
      types,
      enabled: true,
      lastError: null,
      ...verify.data,
    };
    const saved = await this.prisma.notificationChannel.upsert({
      where: { id },
      create: { id, userId, kind: "email", source: ACCOUNT_CHANNEL_SOURCE, ...data },
      update: data,
    });
    await this.channels.trySendVerification(saved, verify.token);
  }

  async resend(userId: string): Promise<void> {
    const { address, unavailable, row } = await this.load(userId);
    if (unavailable) throw new BadRequestException(UNAVAILABLE_MESSAGES[unavailable]);
    if (!row?.enabled) throw new NotFoundException("Turn on an email first");
    if (channelEmail(row) !== address) {
      await this.prisma.notificationChannel.update({
        where: { id: row.id },
        data: {
          config: encryptSecret(JSON.stringify({ address })),
          lastError: null,
          ...newVerifyToken().data,
        },
      });
    }
    await this.channels.resendVerification(userId, row.id);
  }

  private async load(userId: string) {
    const [user, row, enabled] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } }),
      this.prisma.notificationChannel.findUnique({ where: { id: accountChannelId(userId) } }),
      this.delivery.isEnabled(),
    ]);
    const unavailable: AccountEmailSettings["unavailable"] = !smtpConfigured()
      ? "no-smtp"
      : !user.email
        ? "no-address"
        : enabled
          ? null
          : "disabled";
    return { address: user.email, row, unavailable };
  }
}
