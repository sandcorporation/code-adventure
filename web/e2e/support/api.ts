import { installFrameThrottle } from "./compile-cache";
import { type APIRequestContext, type Browser, type BrowserContext } from "@playwright/test";

/**
 * 시험 준비(반·계정 만들기, 로그인)를 화면 없이 서버 API 로 한다.
 * 페이지를 열어 `fetch` 하면 앱 전체(3D 모형 받기까지)가 한 번 더 부팅된다 — 준비는 그럴 까닭이 없다.
 * 같은 컨텍스트의 쿠키를 쓰므로, 여기서 로그인한 컨텍스트에서 연 페이지는 이미 로그인된 채로 뜬다.
 * 로그인 화면 자체를 보는 시험(admin·progress·login-lock …)은 이것을 쓰지 않고 화면으로 로그인한다.
 */
export class Api {
  private readonly request: APIRequestContext;

  constructor(request: APIRequestContext) {
    this.request = request;
  }

  /** XSRF 쿠키가 없으면 하나 받아 오고(`/api/me`), 머리글에 넣을 값을 돌려준다. */
  private async xsrf(): Promise<string> {
    const read = async () => (await this.request.storageState()).cookies.find((c) => c.name === "XSRF-TOKEN")?.value ?? "";
    let token = await read();
    if (!token) {
      await this.request.get("/api/me");
      token = await read();
    }
    return decodeURIComponent(token);
  }

  /** 서버 API 를 부른다. 실패하면 던진다. 본문이 없으면 null. */
  async call<T = unknown>(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown): Promise<T> {
    const res = await this.request.fetch(path, {
      method,
      headers: { "Content-Type": "application/json", "X-XSRF-TOKEN": await this.xsrf() },
      ...(body === undefined ? {} : { data: JSON.stringify(body) }),
    });
    if (!res.ok()) throw new Error(`${path} ${res.status()}`);
    return (res.status() === 204 ? null : await res.json()) as T;
  }

  login(username: string, password: string): Promise<unknown> {
    return this.call("POST", "/api/auth/login", { username, password });
  }
}

/** 이 컨텍스트의 API 길. 컨텍스트의 쿠키를 함께 쓴다. */
export const apiOf = (context: BrowserContext): Api => new Api(context.request);

/** 첫 관리자로 로그인한 일회용 컨텍스트로 준비를 하고 닫는다. `prepare` 안에서 만든 값을 돌려준다. */
export async function asOwner<T>(browser: Browser, baseURL: string | undefined, prepare: (api: Api) => Promise<T>): Promise<T> {
  const ctx = await browser.newContext({ baseURL });
  try {
    const api = apiOf(ctx);
    await api.login("owner", "owner-pass-1");
    return await prepare(api);
  } finally {
    await ctx.close();
  }
}

/** 새 컨텍스트를 `username` 으로 로그인한 채로 연다. 이 컨텍스트에서 연 페이지는 로그인 화면 없이 바로 학생·강사 화면이다. */
export async function newContextAs(browser: Browser, baseURL: string | undefined, username: string, password = "password1"): Promise<BrowserContext> {
  const ctx = await browser.newContext({ baseURL });
  await installFrameThrottle(ctx);
  await apiOf(ctx).login(username, password);
  return ctx;
}
