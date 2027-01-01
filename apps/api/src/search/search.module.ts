import { Module } from "@nestjs/common";
import { UsersModule } from "../watch/users/users.module";
import { PrivacyModule } from "../privacy/privacy.module";
import { SearchController } from "./search.controller";
import { SearchService } from "./search.service";

@Module({
  imports: [UsersModule, PrivacyModule],
  controllers: [SearchController],
  providers: [SearchService],
})
export class SearchModule {}
