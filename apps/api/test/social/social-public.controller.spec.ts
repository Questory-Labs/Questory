import { NotFoundException, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SocialProfileService } from "../../src/social/social-profile.service";
import { SocialPublicController } from "../../src/social/social-public.controller";

describe("public profile lookup", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [SocialPublicController],
      providers: [
        {
          provide: SocialProfileService,
          useValue: {
            byCode: async (code: string) => {
              if (code !== "good") throw new NotFoundException("Profile not found");
              return { name: "Bea" };
            },
          },
        },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.listen(0, "127.0.0.1");
  });

  afterAll(() => app.close());

  it("keeps good links working after many dead ones from the same address", async () => {
    for (let i = 0; i < 40; i += 1) {
      await request(app.getHttpServer()).get("/share/profile/dead").expect(404);
    }
    const res = await request(app.getHttpServer()).get("/share/profile/good").expect(200);
    expect(res.body).toEqual({ name: "Bea" });
    expect(res.headers["cache-control"]).toBe("no-store");
  });
});
