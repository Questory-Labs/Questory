import { Controller, Get, Header, Param } from "@nestjs/common";
import type { SharedProfile } from "@questorylabs/shared";
import { SocialProfileService } from "./social-profile.service";

@Controller("share")
export class SocialPublicController {
  constructor(private readonly profiles: SocialProfileService) {}

  @Get("profile/:code")
  @Header("Cache-Control", "no-store")
  profile(@Param("code") code: string): Promise<SharedProfile> {
    return this.profiles.byCode(code);
  }
}
