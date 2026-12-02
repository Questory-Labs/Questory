import { Module } from "@nestjs/common";
import { LetterboxdModule } from "../letterboxd/letterboxd.module";
import { WatchSyncModule } from "../sync/watch-sync.module";
import { InternalController } from "./internal.controller";

@Module({
  imports: [WatchSyncModule, LetterboxdModule],
  controllers: [InternalController],
})
export class InternalModule {}
