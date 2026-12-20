// 도감 저장소. 화면은 DexStore 만 안다: 로그인했으면 서버(학생별 표 — 다른 PC 에서도 같은 도감), 아니면 이 브라우저의 진도로 센다.
import { openedBy, readFound, type DexFound } from "../dex.ts";
import type { Progress } from "./progress.ts";

export interface DexStore {
  load(): Promise<DexFound>;
}

export type DexTransport = (method: "GET", path: string) => Promise<unknown>;

/** 서버 `/api/dex`. 카드는 서버가 제출을 재판정해 열었다 — 화면이 열었다고 알리는 길은 없다. */
export class ServerDexStore implements DexStore {
  private readonly send: DexTransport;

  constructor(send: DexTransport) {
    this.send = send;
  }

  async load(): Promise<DexFound> {
    return readFound(await this.send("GET", "/api/dex"));
  }
}

/** 로그인하지 않았을 때: 이 브라우저에 있는 진도에서 센다. */
export class BrowserDexStore implements DexStore {
  private readonly progress: () => Progress;

  constructor(progress: () => Progress) {
    this.progress = progress;
  }

  async load(): Promise<DexFound> {
    return openedBy(this.progress());
  }
}
