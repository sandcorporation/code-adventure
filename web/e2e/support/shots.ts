import { join } from "node:path";

/** e2e 사진을 남기는 폴더: 환경 변수 `SHOTS_DIR` 하나, 기본은 `web/test-results/shots`. */
export const SHOTS = process.env.SHOTS_DIR ?? join("test-results", "shots");
