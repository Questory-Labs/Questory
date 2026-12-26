import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Logger,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from "@nestjs/common";
import {
  ListenBrainzConnectSchema,
  ScrobblerAuthorizeSchema,
  ScrobblerConnectProviderSchema,
  ScrobblerModePatchSchema,
  SpotifyAuthorizeSchema,
  StreamingPatchSchema,
  type ScrobblerConnectProvider,
} from "@questorylabs/shared";
import type { Response } from "express";
import type { ZodType } from "zod";
import { CurrentMusicUser } from "../auth/current-music-user.decorator";
import { SessionUserGuard } from "../auth/session-user.guard";
import {
  AUTH_STATE_PATTERN,
  AudioscrobblerAuth,
} from "./audioscrobbler/audioscrobbler.auth";
import { LastFmAuth } from "./lastfm/lastfm.auth";
import { webOrigin } from "./lastfm/lastfm.controller";
import { ListenBrainzRemoteAuth } from "./listenbrainz-remote/listenbrainz-remote.auth";
import { SpotifyAuth } from "./spotify/spotify.auth";
import { ScrobblerStatusService } from "./scrobbler.status";

type SessionUser = { userId: string };

function parse<T>(schema: ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body ?? {});
  if (!result.success) {
    throw new BadRequestException(result.error.issues[0]?.message ?? "Invalid request");
  }
  return result.data;
}

function parseProvider(raw: string): ScrobblerConnectProvider {
  const result = ScrobblerConnectProviderSchema.safeParse(raw);
  if (!result.success) throw new NotFoundException("Unknown scrobbler provider");
  return result.data;
}

@Controller("music/scrobbler")
export class ScrobblerController {
  private readonly logger = new Logger(ScrobblerController.name);

  constructor(
    private readonly status: ScrobblerStatusService,
    private readonly lastfm: LastFmAuth,
    private readonly audioscrobbler: AudioscrobblerAuth,
    private readonly listenbrainz: ListenBrainzRemoteAuth,
    private readonly spotify: SpotifyAuth,
  ) {}

  @Get("status")
  @UseGuards(SessionUserGuard)
  getStatus(@CurrentMusicUser() user: SessionUser) {
    return this.status.status(user.userId);
  }

  @Patch("mode")
  @UseGuards(SessionUserGuard)
  async setMode(@CurrentMusicUser() user: SessionUser, @Body() body: unknown) {
    const { mode } = parse(ScrobblerModePatchSchema, body);
    return this.status.setMode(user.userId, mode);
  }

  @Delete()
  @UseGuards(SessionUserGuard)
  disconnect(@CurrentMusicUser() user: SessionUser) {
    return this.status.disconnect(user.userId);
  }

  @Patch("streaming")
  @UseGuards(SessionUserGuard)
  async setStreaming(@CurrentMusicUser() user: SessionUser, @Body() body: unknown) {
    const { forward } = parse(StreamingPatchSchema, body);
    return this.status.setStreamingForward(user.userId, forward);
  }

  @Delete("streaming")
  @UseGuards(SessionUserGuard)
  disconnectStreaming(@CurrentMusicUser() user: SessionUser) {
    return this.status.disconnectStreaming(user.userId);
  }

  @Post("streaming/spotify/authorize")
  @UseGuards(SessionUserGuard)
  async authorizeSpotify(@CurrentMusicUser() user: SessionUser, @Body() body: unknown) {
    const { clientId } = parse(SpotifyAuthorizeSchema, body);
    return { url: await this.spotify.authorizeUrl(user.userId, clientId) };
  }

  @Get("callback/spotify")
  async spotifyCallback(
    @Query("state") state: string | undefined,
    @Query("code") code: string | undefined,
    @Query("error") error: string | undefined,
    @Res() res: Response,
  ) {
    const web = webOrigin();
    const fail = (reason: string) =>
      res.redirect(
        `${web}/sources?tab=music&scrobbler=error&provider=spotify&reason=${reason}`,
      );
    if (error) return fail("denied");
    if (typeof state !== "string" || !AUTH_STATE_PATTERN.test(state)) return fail("invalid_state");
    if (typeof code !== "string" || !code) return fail("missing_token");
    try {
      await this.spotify.complete(state, code);
    } catch (err) {
      this.logger.warn(
        `spotify callback failed: ${err instanceof Error ? err.name : "unknown"}`,
      );
      return fail("callback_failed");
    }
    return res.redirect(`${web}/sources?tab=music&scrobbler=connected&provider=spotify`);
  }

  @Post(":provider/authorize")
  @UseGuards(SessionUserGuard)
  async authorize(
    @CurrentMusicUser() user: SessionUser,
    @Param("provider") rawProvider: string,
    @Body() body: unknown,
  ) {
    const provider = parseProvider(rawProvider);
    const input = parse(ScrobblerAuthorizeSchema, body);
    await this.status.assertAvailable(user.userId, provider);
    if (provider === "lastfm") {
      return { url: await this.lastfm.authorizeUrl(user.userId, input.mode) };
    }
    if (provider === "librefm" || provider === "lastfm_custom") {
      return { url: await this.audioscrobbler.authorizeUrl(user.userId, provider, input) };
    }
    throw new BadRequestException("Use the connect endpoint for this provider");
  }

  @Post(":provider/connect")
  @UseGuards(SessionUserGuard)
  async connect(
    @CurrentMusicUser() user: SessionUser,
    @Param("provider") rawProvider: string,
    @Body() body: unknown,
  ) {
    const provider = parseProvider(rawProvider);
    if (provider !== "listenbrainz" && provider !== "listenbrainz_custom") {
      throw new BadRequestException("Use the authorize endpoint for this provider");
    }
    const input = parse(ListenBrainzConnectSchema, body);
    await this.status.assertAvailable(user.userId, provider);
    return this.listenbrainz.connect(user.userId, provider, input);
  }

  @Get("callback/:provider/:state")
  async callback(
    @Param("provider") rawProvider: string,
    @Param("state") state: string,
    @Query("token") token: string | undefined,
    @Res() res: Response,
  ) {
    const web = webOrigin();
    const provider = ScrobblerConnectProviderSchema.safeParse(rawProvider);
    const name = provider.success ? provider.data : "unknown";
    const fail = (reason: string) =>
      res.redirect(
        `${web}/sources?tab=music&scrobbler=error&provider=${name}&reason=${encodeURIComponent(reason)}`,
      );
    if (!provider.success || (name !== "librefm" && name !== "lastfm_custom")) {
      return fail("unknown_provider");
    }
    if (!AUTH_STATE_PATTERN.test(state)) return fail("invalid_state");
    if (typeof token !== "string" || !token) return fail("missing_token");
    try {
      await this.audioscrobbler.complete(name, state, token);
    } catch (err) {
      this.logger.warn(
        `${name} callback failed: ${err instanceof Error ? err.name : "unknown"}`,
      );
      return fail("callback_failed");
    }
    return res.redirect(`${web}/sources?tab=music&scrobbler=connected&provider=${name}`);
  }
}
