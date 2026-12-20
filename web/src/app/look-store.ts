// 꾸미기 저장소. 화면은 LookStore 만 안다: 로그인했으면 서버(학생별 표 — 다른 PC 에서도 같은 모양), 아니면 이 브라우저.
import { cleanLook, DEFAULT_LOOK, type Look } from "../look.ts";

/** 저장된 모양과, 그 값을 읽은 때 서버가 센 모은 별 수(브라우저 저장소는 화면이 센 값을 쓴다). */
export interface LookState {
  look: Look;
  stars: number;
}

export interface LookStore {
  load(): Promise<LookState>;
  /** 고른 모양을 저장한다. 문턱 미만이거나 모르는 값이면 서버가 거절한다(오류). */
  save(look: Look): Promise<LookState>;
}

export type LookTransport = (method: "GET" | "PUT", path: string, body?: unknown) => Promise<unknown>;

/** 서버 `/api/look`. 서버가 모은 별로 문턱을 다시 센다 — 화면의 판단은 믿지 않는다. */
export class ServerLookStore implements LookStore {
  private readonly send: LookTransport;

  constructor(send: LookTransport) {
    this.send = send;
  }

  async load(): Promise<LookState> {
    return this.state(await this.send("GET", "/api/look"));
  }

  async save(look: Look): Promise<LookState> {
    return this.state(await this.send("PUT", "/api/look", look));
  }

  private state(raw: unknown): LookState {
    const r = (raw ?? {}) as { stars?: unknown };
    const stars = typeof r.stars === "number" ? r.stars : 0;
    return { look: cleanLook(raw, stars), stars };
  }
}

/** 로그인하지 않았을 때: 이 브라우저(localStorage)에만 둔다. 문턱은 화면이 센 별로 본다. */
export class BrowserLookStore implements LookStore {
  private readonly stars: () => number;
  private readonly key: string;

  constructor(stars: () => number, key = "dungeon.look") {
    this.stars = stars;
    this.key = key;
  }

  async load(): Promise<LookState> {
    let raw: unknown = null;
    try {
      raw = JSON.parse(localStorage.getItem(this.key) ?? "null");
    } catch {
      /* 저장소가 막혔거나 글이 깨졌다: 기본 모양 */
    }
    const stars = this.stars();
    return { look: raw ? cleanLook(raw, stars) : { ...DEFAULT_LOOK }, stars };
  }

  async save(look: Look): Promise<LookState> {
    const stars = this.stars();
    const clean = cleanLook(look, stars);
    if (JSON.stringify(clean) !== JSON.stringify(look)) throw new Error("아직 잠긴 모양이다");
    try {
      localStorage.setItem(this.key, JSON.stringify(look));
    } catch {
      /* 저장하지 못해도 화면은 계속된다 */
    }
    return { look, stars };
  }
}
