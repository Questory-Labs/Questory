import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { PrivacyModule } from "../privacy/privacy.module";
import { ActivityService } from "./activity.service";
import { CatchUpController } from "./catch-up.controller";
import { CatchUpService } from "./catch-up.service";
import { CompareService } from "./compare.service";
import { FriendCodeService } from "./friend-code.service";
import { FriendshipService } from "./friendship.service";
import { RecommendationService } from "./recommendation.service";
import { SocialFriendsService } from "./social-friends.service";
import { SocialProfileService } from "./social-profile.service";
import { SocialPublicController } from "./social-public.controller";
import { SocialStatsService } from "./social-stats.service";
import { SocialController } from "./social.controller";

@Module({
  imports: [AuthModule, NotificationsModule, PrivacyModule],
  controllers: [SocialController, CatchUpController, SocialPublicController],
  providers: [
    FriendCodeService,
    FriendshipService,
    SocialFriendsService,
    ActivityService,
    SocialStatsService,
    SocialProfileService,
    CompareService,
    CatchUpService,
    RecommendationService,
  ],
})
export class SocialModule {}
