// 단계 데이터: 저장소 levels/ 의 level-NNN.json. 개발 서버에서는 e2e 시험용 단계(e2e/fixtures)도 읽는다.
import { Catalog, type LevelJson } from "./levels.ts";

const modules: Record<string, { default: LevelJson }> = {
  ...import.meta.glob("../../../levels/level-*.json", { eager: true }),
  ...(import.meta.env.DEV ? import.meta.glob("../../e2e/fixtures/*.json", { eager: true }) : {}),
};

/** 숨은 던전(9xx)과 시험용 단계도 id 로 열 수 있다. 챕터 목록에는 챕터 1–10 의 단계만 든다. */
export function loadLevels(): LevelJson[] {
  return Object.values(modules).map((m) => m.default);
}

export function loadCatalog(): Catalog {
  return new Catalog(loadLevels());
}
