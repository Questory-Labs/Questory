import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  UseGuards,
} from "@nestjs/common";
import { CatchUpRefSchema, FriendRecommendationCreateSchema } from "@questorylabs/shared";
import { SteamAuthGuard } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { CatchUpService } from "./catch-up.service";
import { RecommendationService } from "./recommendation.service";

type SessionUser = { userId: string };

const parseRef = (body: unknown) => {
  const parsed = CatchUpRefSchema.safeParse(body);
  if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
  return parsed.data;
};

@Controller("social")
@UseGuards(SteamAuthGuard)
export class CatchUpController {
  constructor(
    private readonly catchUp: CatchUpService,
    private readonly recommendations: RecommendationService,
  ) {}

  @Get("catch-up")
  get(@CurrentUser() user: SessionUser) {
    return this.catchUp.get(user.userId);
  }

  @Post("catch-up/seen")
  seen(@CurrentUser() user: SessionUser) {
    return this.catchUp.seen(user.userId);
  }

  @Post("catch-up/hide")
  hide(@CurrentUser() user: SessionUser, @Body() body: unknown) {
    return this.catchUp.hide(user.userId, parseRef(body));
  }

  @Post("catch-up/unhide")
  unhide(@CurrentUser() user: SessionUser, @Body() body: unknown) {
    return this.catchUp.unhide(user.userId, parseRef(body));
  }

  @Post("recommendations")
  recommend(@CurrentUser() user: SessionUser, @Body() body: unknown) {
    const parsed = FriendRecommendationCreateSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.recommendations.send(user.userId, parsed.data);
  }

  @Post("recommendations/:id/dismiss")
  dismiss(@CurrentUser() user: SessionUser, @Param("id") id: string) {
    return this.recommendations.dismiss(user.userId, id);
  }
}
