import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// 화면에 나오는 제품 이름은 루트 brand.json 하나에서만 읽는다.
const brand: { name: string } = JSON.parse(readFileSync(new URL("../brand.json", import.meta.url), "utf8"));

// 단계 JSON(levels/level-*.json 200여 개)을 한 모듈로 묶는다. import.meta.glob 은 개발 서버에서 파일마다 요청 한 번이라
// 화면을 열 때마다(시험마다 새 브라우저 맥락) 200여 번을 받아 CI 에서 칸마다 1초 넘게 걸렸다. 묶은 결과는 배포 묶음에도 같다.
const LEVELS_DIR = new URL("../levels/", import.meta.url);
const LEVELS_ID = "virtual:levels";
const levelsModule = {
  name: "levels-module",
  resolveId: (id: string) => (id === LEVELS_ID ? `\0${LEVELS_ID}` : null),
  load(this: { addWatchFile(f: string): void }, id: string) {
    if (id !== `\0${LEVELS_ID}`) return null;
    const files = readdirSync(LEVELS_DIR).filter((f) => /^level-.*\.json$/.test(f)).sort();
    const levels = files.map((f) => {
      this.addWatchFile(fileURLToPath(new URL(f, LEVELS_DIR)));
      return JSON.parse(readFileSync(new URL(f, LEVELS_DIR), "utf8"));
    });
    return `export default ${JSON.stringify(levels)};`;
  },
};

export default defineConfig({
  // 화면과 API 는 같은 출처다: 개발 서버는 /api 를 백엔드로 넘긴다.
  server: { proxy: { "/api": process.env.DUNGEON_API ?? "http://localhost:8080" } },
  define: { __BRAND_NAME__: JSON.stringify(brand.name) },
  plugins: [
    levelsModule,
    {
      name: "brand-title",
      transformIndexHtml: (html) => html.replace("%BRAND_NAME%", brand.name),
    },
  ],
});
