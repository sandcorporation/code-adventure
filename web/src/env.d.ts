/// <reference types="vite/client" />
declare const __BRAND_NAME__: string;
declare module "virtual:levels" {
  import type { LevelJson } from "./app/levels.ts";
  const levels: LevelJson[];
  export default levels;
}
