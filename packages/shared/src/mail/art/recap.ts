import { AUTUMN_SCENES } from "./autumn-scenes";
import { sceneChoices, type FestivalView, type SceneId } from "./calendar";
import { Pen } from "./pen";
import { pickFrom, seededRandom } from "./random";
import { SPRING_SCENES } from "./spring-scenes";
import { WEATHER_SCENES } from "./weather-scenes";

const SCENES: Record<SceneId, (p: Pen) => void> = {
  ...SPRING_SCENES,
  ...WEATHER_SCENES,
  ...AUTUMN_SCENES,
};
const FESTIVAL_WEIGHT = 0.8;

export const SCENE_IDS = Object.keys(SCENES) as SceneId[];

export function sceneArt(id: SceneId, seed: string): string {
  const p = new Pen(`${id}|${seed}`);
  SCENES[id](p);
  return p.svg();
}

export function recapScene(period: string, person: string, view: FestivalView): SceneId {
  const next = seededRandom(`pick|${period}|${person}`);
  const [festivals, usual] = sceneChoices(period, view);
  return pickFrom(next, festivals.length > 0 && next() < FESTIVAL_WEIGHT ? festivals : usual);
}
