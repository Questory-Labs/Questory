import { Module } from "@nestjs/common";
import { FriendsController } from "./friends.controller";
import { FriendsService } from "./friends.service";
import { AccountsModule } from "../accounts/accounts.module";
import { PrivacyModule } from "../privacy/privacy.module";

@Module({
  imports: [AccountsModule, PrivacyModule],
  controllers: [FriendsController],
  providers: [FriendsService],
  exports: [FriendsService],
})
export class FriendsModule {}
