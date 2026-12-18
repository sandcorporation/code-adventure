import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// 화면에 나오는 제품 이름은 루트 brand.json 하나에서만 읽는다.
const brand: { name: string } = JSON.parse(readFileSync(new URL("../brand.json", import.meta.url), "utf8"));

export default defineConfig({
  // 화면과 API 는 같은 출처다: 개발 서버는 /api 를 백엔드로 넘긴다.
  server: { proxy: { "/api": process.env.DUNGEON_API ?? "http://localhost:8080" } },
  build: { rollupOptions: { input: { main: fileURLToPath(new URL("index.html", import.meta.url)), player: fileURLToPath(new URL("player.html", import.meta.url)) } } },
  define: { __BRAND_NAME__: JSON.stringify(brand.name) },
  plugins: [
    {
      name: "brand-title",
      transformIndexHtml: (html) => html.replace("%BRAND_NAME%", brand.name),
    },
  ],
});
