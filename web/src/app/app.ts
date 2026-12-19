// 앱 틀: 위 막대(이름·경로·테마) + 화면 하나. 주소(해시)가 바뀌면 화면을 갈아 끼운다.
import type { Account } from "../admin/api.ts";
import { applyTheme, currentTheme, nextTheme, themeKeys, themeName } from "../theme.ts";
import type { Runner } from "../runner/types.ts";
import { showsAdminLink } from "./admin-link.ts";
import { el, isTyping } from "./dom.ts";
import { offHintProvider, type HintProvider } from "./hints.ts";
import type { ClassPort } from "./class-progress.ts";
import { ClassScreen } from "./class-screen.ts";
import { LevelScreen } from "./level-screen.ts";
import { chapterOf, levelNumber, type Catalog, type LevelJson } from "./levels.ts";
import type { Trace as ViewTrace } from "../trace.ts";
import { MapScreen } from "./map-screen.ts";
import { emptyProgress, type Progress, type ProgressStore } from "./progress.ts";
import { parseRoute, routeHref, sameRoute, type Route } from "./router.ts";
import type { AppContext, Screen } from "./screen.ts";
import { canEnter } from "./rules.ts";
import { LoginScreen } from "./login-screen.ts";
import { StartScreen } from "./start-screen.ts";
import { DesktopNotice } from "./desktop-notice.ts";
import { assetsReady, loadAssets } from "../assets.ts";
import { regionAssetIds, regionOf } from "../regions.ts";
import { currentNeedsDesktop, TOUCH_ONLY_QUERY } from "./viewport.ts";

/** 로그인할 수 있는 서버. 없으면(시험·정적 배포) 로그인 없이 이 브라우저에만 진도를 둔다. */
export interface AuthPort {
  me(): Promise<Account | null>;
  login(username: string, password: string): Promise<Account>;
  logout(): Promise<void>;
  /** 로그인한 사람의 서버 진도 저장소(로그인마다 새로) */
  store(): ProgressStore;
  /** 강사 화면이 반 진도를 읽는 통로(없으면 강사 화면이 없다) */
  classes?: ClassPort;
}

export interface AppDeps {
  brand: string;
  catalog: Catalog;
  runner: Runner;
  store: ProgressStore;
  /** 없으면 AI 힌트를 끈다 */
  hintProvider?: HintProvider;
  /** 로그인할 수 있는 서버(없으면 로그인 없이 브라우저 저장소) */
  auth?: AuthPort;
}

export class App implements AppContext {
  readonly brand: string;
  readonly catalog: Catalog;
  readonly runner: Runner;
  store: ProgressStore;
  readonly hintProvider: HintProvider;
  private readonly guest: ProgressStore;
  private readonly auth: AuthPort | undefined;
  private me: Account | null = null;
  private readonly who = el("div", "who");
  private current: Progress = emptyProgress();
  private screen: Screen | null = null;
  private route: Route | null = null;
  /** 지금 안내 화면을 보이는 중인가(좁은 창·터치 전용 기기) */
  private notice = false;
  private parked: { route: Route; screen: Screen } | null = null;
  private readonly crumb = el("span", "crumb");
  private readonly host = el("main", "screens");

  constructor(private readonly root: HTMLElement, deps: AppDeps) {
    this.brand = deps.brand;
    this.catalog = deps.catalog;
    this.runner = deps.runner;
    this.store = deps.store;
    this.hintProvider = deps.hintProvider ?? offHintProvider;
    this.guest = deps.store;
    this.auth = deps.auth;
  }

  account = (): Account | null => this.me;

  canLogin = (): boolean => !!this.auth;

  /** 반 진도를 볼 수 있는 계정(강사·관리자)일 때만. */
  classes = (): ClassPort | undefined => (this.me && this.me.role !== "STUDENT" ? this.auth?.classes : undefined);

  login = async (username: string, password: string): Promise<void> => {
    if (!this.auth) return;
    this.me = await this.auth.login(username, password);
    await this.useStore(this.auth.store());
  };

  logout = async (): Promise<void> => {
    if (!this.auth) return;
    await this.auth.logout();
    this.me = null;
    await this.useStore(this.guest);
  };

  /** 저장소를 바꾸고(로그인·로그아웃) 새 진도를 읽어 위 막대를 갱신한다. */
  private async useStore(store: ProgressStore): Promise<void> {
    this.store = store;
    this.current = await store.load();
    this.renderWho();
  }

  /** 로그인해 있으면 서버 저장소를, 아니거나 서버에 닿지 않으면 이 브라우저 저장소를 쓴다. */
  private async startSession(): Promise<void> {
    if (this.auth) {
      try {
        this.me = await this.auth.me();
      } catch {
        this.me = null;
      }
      if (this.me) {
        try {
          await this.useStore(this.auth.store());
          return;
        } catch {
          this.me = null;
          this.store = this.guest;
        }
      }
    }
    this.current = await this.guest.load();
  }

  private renderWho(): void {
    this.who.replaceChildren();
    if (!this.auth) return;
    if (this.me) {
      const name = el("span", "who-name", this.me.displayName);
      name.dataset.role = "account-name";
      if (this.classes()) {
        const mine = el("button", "btn", "반 진도");
        mine.type = "button";
        mine.dataset.role = "class-link";
        mine.onclick = () => this.go({ name: "class" });
        this.who.append(mine);
      }
      if (showsAdminLink(this.me.role)) {
        const admin = el("a", "btn", "관리");
        admin.href = "/admin";
        admin.dataset.role = "admin-link";
        this.who.append(admin);
      }
      const out = el("button", "btn", "로그아웃");
      out.type = "button";
      out.dataset.role = "logout";
      out.onclick = () => void this.logout().then(() => this.go({ name: "start" }));
      this.who.append(name, out);
    } else {
      const inn = el("button", "btn", "로그인");
      inn.type = "button";
      inn.dataset.role = "login";
      inn.onclick = () => this.go({ name: "login" });
      this.who.append(inn);
    }
  }

  progress = (): Progress => this.current;

  record: ProgressStore["record"] = async (run) => {
    this.current = await this.store.record(run);
    return this.current;
  };

  revealHint: ProgressStore["revealHint"] = async (levelId) => {
    this.current = await this.store.revealHint(levelId);
    return this.current;
  };

  recallTeacher: ProgressStore["recallTeacher"] = (levelId) => this.store.recallTeacher(levelId);

  setCrumb = (text: string): void => {
    this.crumb.textContent = text;
  };

  go = (route: Route): void => {
    const href = routeHref(route);
    if (location.hash === href) this.show(route);
    else location.hash = href;
  };

  /** 위 막대를 세우고 T 로 테마를 바꾸게 한다. */
  private async boot(): Promise<void> {
    await this.startSession();
    this.root.replaceChildren(this.topBar(), this.host);
    this.renderWho();
    document.addEventListener("keydown", (e) => {
      // T 는 테마. 글을 치는 중에는 Alt+T 만.
      if (e.key.toLowerCase() !== "t" || e.ctrlKey || e.metaKey || e.repeat) return;
      if (isTyping(e.target) && !e.altKey) return;
      e.preventDefault();
      this.setTheme(nextTheme());
    });
  }

  async start(): Promise<void> {
    await this.boot();
    window.addEventListener("hashchange", () => this.show(parseRoute(location.hash, location.search)));
    // 창 폭·입력 장치가 바뀌면 안내 ↔ 게임을 다시 고른다
    const recheck = () => {
      if (this.route && currentNeedsDesktop() !== this.notice) this.show(this.route, true);
    };
    window.addEventListener("resize", recheck);
    window.matchMedia(TOUCH_ONLY_QUERY).addEventListener("change", recheck);
    this.show(parseRoute(location.hash, location.search));
  }

  /** 시험용: 실행 없이 만들어 둔 Trace 를 단계 화면에서 바로 재생한다. */
  async startReplay(level: LevelJson, trace: ViewTrace): Promise<void> {
    await this.boot();
    await loadAssets(undefined, regionAssetIds(regionOf(level.id)));
    this.mount(new LevelScreen(this, level, { trace }));
  }

  private topBar(): HTMLElement {
    const top = el("header", "top");
    const brand = el("div", "brand");
    brand.append(el("i"), el("span", "", this.brand));
    const select = el("select", "btn");
    select.id = "themeSel";
    select.title = "테마 (T)";
    select.setAttribute("aria-label", "테마");
    themeKeys.forEach((k) => select.add(new Option(themeName(k), k)));
    select.value = currentTheme();
    select.onchange = () => this.setTheme(select.value);
    top.append(brand, el("div", "sep"), this.crumb, el("span", "tag", "Java"), el("div", "grow"), this.who, select);
    return top;
  }

  private setTheme(key: string): void {
    applyTheme(key);
    (this.root.querySelector("#themeSel") as HTMLSelectElement).value = key;
  }

  private show(route: Route, force = false): void {
    const needsDesktop = currentNeedsDesktop();
    if (!force && this.route && this.screen && sameRoute(route, this.route) && route.name !== "map" && needsDesktop === this.notice) return;
    const prevRoute = this.route;
    const prev = this.screen;
    this.route = route;
    this.screen = null;
    // 좁아져 안내로 바뀌어도 같은 단계 화면이면 코드·결과를 잃지 않게 접어 둔다(#127). 다른 곳으로 가면 버린다.
    const keep = needsDesktop && !this.notice && prev?.park && prevRoute && route.name === "level" && sameRoute(prevRoute, route);
    if (keep && prev) {
      prev.park?.();
      this.parked = { route, screen: prev };
    } else {
      prev?.dispose();
      if (!(this.parked && !needsDesktop && sameRoute(this.parked.route, route))) this.dropParked();
    }
    this.notice = needsDesktop;
    if (needsDesktop) {
      this.mount(new DesktopNotice(this));
      return;
    }
    if (this.parked && sameRoute(this.parked.route, route)) {
      const back = this.parked.screen;
      this.parked = null;
      back.resume?.();
      this.mount(back);
      return;
    }
    const level = route.name === "level" ? this.catalog.get(route.id) : undefined;
    // 잠긴 단계(앞 단계를 풀기 전·보스방 별 관문·숨은 던전 열쇠)는 학생에게 주소를 쳐서 들어오는 길도 막고, 그 단계가 든 층의 지도로 돌려보낸다
    if (route.name === "level" && !canEnter(this.catalog, this.current, route.id, this.me?.role)) {
      const n = levelNumber(route.id);
      this.go({ name: "map", chapter: n === null ? undefined : (chapterOf(n) ?? undefined) });
      return;
    }
    let screen: Screen;
    const classes = this.classes();
    if (route.name === "class" && !classes) {
      this.go({ name: "start" });
      return;
    }
    if (route.name === "class" && classes) screen = new ClassScreen(this, classes, route.id);
    else if (route.name === "level" && level) {
      // 장소 모형이 아직 오는 중이면(첫 화면 뒤 배경 받기) 이 층 장소의 것이 올 때까지 빈 화면을 두고 기다린다
      const ids = regionAssetIds(regionOf(level.id));
      if (!assetsReady(ids)) {
        this.mount(waitingScreen());
        void loadAssets(undefined, ids).then(() => {
          if (this.route === route) this.show(route, true);
        });
        return;
      }
      screen = new LevelScreen(this, level);
    }
    else if (route.name === "map" || route.name === "level") screen = new MapScreen(this, route.name === "map" ? route.chapter : undefined, route.name === "level" ? route.id : undefined);
    else if (route.name === "login") screen = new LoginScreen(this);
    else screen = new StartScreen(this);
    this.mount(screen);
  }

  private dropParked(): void {
    this.parked?.screen.dispose();
    this.parked = null;
  }

  private mount(screen: Screen): void {
    this.screen = screen;
    this.host.replaceChildren(screen.root);
    screen.focus();
  }
}

/** 장소 모형을 기다리는 동안 두는 빈 화면. */
function waitingScreen(): Screen {
  const root = el("section", "screen waiting");
  root.dataset.role = "loading";
  return { root, focus() {}, dispose() {} };
}
