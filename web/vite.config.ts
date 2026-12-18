import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

// 화면에 나오는 제품 이름은 루트 brand.json 하나에서만 읽는다.
const brand: { name: string } = JSON.parse(readFileSync(new URL("../brand.json", import.meta.url), "utf8"));

export default defineConfig({
  define: { __BRAND_NAME__: JSON.stringify(brand.name) },
  plugins: [
    {
      name: "brand-title",
      transformIndexHtml: (html) => html.replace("%BRAND_NAME%", brand.name),
    },
  ],
});
