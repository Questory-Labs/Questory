import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import {
  FriendRequestCreateSchema,
  parsePageParam,
  parsePageSizeParam,
} from "@questorylabs/shared";
import { SteamAuthGuard } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { CompareService } from "./compare.service";
import { FriendCodeService } from "./friend-code.service";
import { FriendshipService } from "./friendship.service";
import { SocialFriendsService } from "./social-friends.service";
import { SocialProfileService } from "./social-profile.service";
import { SOCIAL_FRIENDS_PAGE_SIZE } from "./social.constants";

type SessionUser = { userId: string };

@Controller("social")
@UseGuards(SteamAuthGuard)
export class SocialController {
  constructor(
    private readonly codes: FriendCodeService,
    private readonly friendships: FriendshipService,
    private readonly friends: SocialFriendsService,
    private readonly profiles: SocialProfileService,
    private readonly comparison: CompareService,
  ) {}

  @Get("code")
  code(@CurrentUser() user: SessionUser) {
    return this.codes.get(user.userId);
  }

  @Post("code/regenerate")
  regenerate(@CurrentUser() user: SessionUser) {
    return this.codes.regenerate(user.userId);
  }

  @Get("friends")
  list(
    @CurrentUser() user: SessionUser,
    @Query("page") pageRaw?: string,
    @Query("pageSize") pageSizeRaw?: string,
  ) {
    const page = parsePageParam(pageRaw, 1);
    const pageSize = parsePageSizeParam(pageSizeRaw, SOCIAL_FRIENDS_PAGE_SIZE);
    if (page == null || pageSize == null) {
      throw new BadRequestException("Invalid page or pageSize");
    }
    return this.friends.list(user.userId, { page, pageSize });
  }

  @Get("suggestions")
  suggestions(@CurrentUser() user: SessionUser) {
    return this.friends.suggestions(user.userId);
  }

  @Get("requests")
  requests(@CurrentUser() user: SessionUser) {
    return this.friendships.requests(user.userId);
  }

  @Post("requests")
  request(@CurrentUser() user: SessionUser, @Body() body: unknown) {
    const parsed = FriendRequestCreateSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.friendships.request(user.userId, parsed.data);
  }

  @Post("requests/:id/accept")
  accept(@CurrentUser() user: SessionUser, @Param("id") id: string) {
    return this.friendships.accept(user.userId, id);
  }

  @Post("requests/:id/decline")
  decline(@CurrentUser() user: SessionUser, @Param("id") id: string) {
    return this.friendships.decline(user.userId, id);
  }

  @Delete("requests/:id")
  cancel(@CurrentUser() user: SessionUser, @Param("id") id: string) {
    return this.friendships.cancel(user.userId, id);
  }

  @Delete("friends/:friendId")
  remove(@CurrentUser() user: SessionUser, @Param("friendId") friendId: string) {
    return this.friendships.remove(user.userId, friendId);
  }

  @Get("friends/:friendId/profile")
  profile(@CurrentUser() user: SessionUser, @Param("friendId") friendId: string) {
    return this.profiles.friend(user.userId, friendId);
  }

  @Get("friends/:friendId/compare")
  compare(@CurrentUser() user: SessionUser, @Param("friendId") friendId: string) {
    return this.comparison.compare(user.userId, friendId);
  }

  @Get("preview/:viewer")
  preview(@CurrentUser() user: SessionUser, @Param("viewer") viewer: string) {
    if (viewer !== "friend" && viewer !== "link") {
      throw new BadRequestException("viewer must be friend or link");
    }
    return this.profiles.preview(user.userId, viewer);
  }

  @Get("relationship/:code")
  relationship(@CurrentUser() user: SessionUser, @Param("code") code: string) {
    return this.friendships.relationship(user.userId, code);
  }
}
