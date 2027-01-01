import { BadRequestException, Body, Controller, Get, Patch, Post, UseGuards } from "@nestjs/common";
import { PrivacyUpdateSchema } from "@questorylabs/shared";
import { SteamAuthGuard } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { PrivacyService } from "./privacy.service";

@Controller("privacy")
@UseGuards(SteamAuthGuard)
export class PrivacyController {
  constructor(private readonly privacy: PrivacyService) {}

  @Get()
  settings(@CurrentUser() user: { userId: string }) {
    return this.privacy.settings(user.userId);
  }

  @Patch()
  update(@CurrentUser() user: { userId: string }, @Body() body: unknown) {
    const parsed = PrivacyUpdateSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.privacy.update(user.userId, parsed.data);
  }

  @Post("email/resend")
  resend(@CurrentUser() user: { userId: string }) {
    return this.privacy.resendEmail(user.userId);
  }
}
