// 앱 틀: 위 막대(이름·경로·테마) + 화면 하나. 주소(해시)가 바뀌면 화면을 갈아 끼운다.
import { ApiError, type Account } from "../admin/api.ts";
import { isSessionEnd, sessionEndText } from "../admin/session-end.ts";
import { applyTheme, currentTheme, nextTheme, themeKeys, themeName } from "../theme.ts";
import type { Runner } from "../runner/types.ts";
import { showsAdminLink } from "./admin-link.ts";
import { CLASS_SETTINGS_POLL_MS } from "./class-settings-poll.ts";
import { el, isTyping, paintToggle } from "./dom.ts";
import { offHintProvider, type HintProvider } from "./hints.ts";
import type { ClassPort } from "./class-progress.ts";
import { ClassScreen } from "./class-screen.ts";
import { LevelScreen } from "./level-screen.ts";
import { chapterOf, levelNumber, type Catalog, type LevelJson } from "./levels.ts";
import type { Trace as ViewTrace } from "../trace.ts";
import { MapScreen } from "./map-screen.ts";
import { emptyProgress, type Progress, type ProgressStore, type RunRecord } from "./progress.ts";
import { parseRoute, routeHref, sameRoute, type Route } from "./router.ts";
import type { AppContext, Screen } from "./screen.ts";
import { canEnter, canSeeScene, enterDeniedNote, sceneLockedNote } from "./rules.ts";
import { documentTitle } from "./titles.ts";
import { LoginScreen } from "./login-screen.ts";
import { StartScreen } from "./start-screen.ts";
import { StoryScreen } from "./story-screen.ts";
import { LookScreen } from "./look-screen.ts";
import { DexScreen } from "./dex-screen.ts";
import { BrowserDexStore, type DexStore } from "./dex-store.ts";
import { CARDS, type DexFound } from "../dex.ts";
import { BrowserLookStore, type LookStore } from "./look-store.ts";
import { allGearAssetIds, DEFAULT_LOOK, gearAssetIds, totalStars, type Look } from "../look.ts";
import { DesktopNotice } from "./desktop-notice.ts";
import { assetsReady, loadAssets } from "../assets.ts";
import { regionAssetIds, regionOf } from "../regions.ts";
import { currentNeedsDesktop, TOUCH_ONLY_QUERY } from "./viewport.ts";
import { SoundService, unlockOnKey } from "../sound.ts";
import { WebAudioBackend } from "../sound-web.ts";

/** 로그인할 수 있는 서버. 없으면(시험·정적 배포) 로그인 없이 이 브라우저에만 진도를 둔다. */
export interface AuthPort {
  me(): Promise<Account | null>;
  login(username: string, password: string): Promise<Account>;
  logout(): Promise<void>;
  /** 로그인한 사람의 서버 진도 저장소(로그인마다 새로) */
  store(): ProgressStore;
  /** 강사 화면이 반 진도를 읽는 통로(없으면 강사 화면이 없다) */
  classes?: ClassPort;
  /** 로그인한 사람의 모험가 꾸미기 서버 저장소(없으면 이 브라우저에 둔다) */
  lookStore?(): LookStore;
  /** 로그인한 사람의 도감 서버 저장소(없으면 이 브라우저의 진도로 센다) */
  dexStore?(): DexStore;
  /** 로그인한 사람에게 적용되는 반 설정(받지 못하면 null: 기본값을 쓴다) */
  settings?(): Promise<{ sound: boolean } | null>;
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
  /** 효과음(시험이 가짜로 바꿔 끼운다). 없으면 브라우저 소리 */
  sound?: SoundService;
}

export class App implements AppContext {
  readonly brand: string;
  readonly catalog: Catalog;
  readonly runner: Runner;
  store: ProgressStore;
  readonly hintProvider: HintProvider;
  readonly sound: SoundService;
  private readonly guest: ProgressStore;
  private readonly auth: AuthPort | undefined;
  private me: Account | null = null;
  private readonly guestLook: LookStore = new BrowserLookStore(() => totalStars(this.current));
  private lookStore: LookStore = this.guestLook;
  private lookNow: Look = { ...DEFAULT_LOOK };
  private readonly guestDex: DexStore = new BrowserDexStore(() => this.current);
  private readonly who = el("div", "who");
  private current: Progress = emptyProgress();
  private screen: Screen | null = null;
  /** 잠긴 단계 주소에서 지도로 돌려보낸 까닭(지도 화면이 한 번 말한다) */
  private mapNote: string | null = null;
  private route: Route | null = null;
  /** 지금 안내 화면을 보이는 중인가(좁은 창·터치 전용 기기) */
  private notice = false;
  private parked: { route: Route; screen: Screen } | null = null;
  /**
   * 로그인한 채로 세션이 끊긴 뒤(#175): 아직 서버에 못 낸 풀이와, 다시 로그인하면 돌아갈 화면.
   * 학생·강사 화면이 같은 한 곳(`sessionEnded`)으로 알리고, 이 상태가 풀리는 것은 다시 로그인했을 때뿐이다.
   */
  private ended: { userId: number; pending: RunRecord[]; back: Route | null } | null = null;
  /** 세션이 끊겼다는 알림 줄(위 막대 아래). 로그인 화면에서는 로그인 화면이 까닭을 말하니 숨는다 */
  private readonly endBar = el("div", "session-end");
  private readonly endText = el("span");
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
    this.sound = deps.sound ?? new SoundService(new WebAudioBackend());
  }

  private settingsTimer = 0;

  account = (): Account | null => this.me;

  canLogin = (): boolean => !!this.auth;

  /** 반 진도를 볼 수 있는 계정(강사·관리자)일 때만. */
  classes = (): ClassPort | undefined => (this.me && this.me.role !== "STUDENT" ? this.auth?.classes : undefined);

  login = async (username: string, password: string): Promise<void> => {
    if (!this.auth) return;
    this.me = await this.auth.login(username, password);
    await this.syncClassSettings();
    this.watchClassSettings();
    await this.useStore(this.auth.store());
    await this.resumeAfterEnd();
  };

  /** 끊겼던 그 계정으로 다시 들어왔으면 못 낸 풀이를 차례로 내고, 아니면 버린다. 돌아갈 화면은 `afterLogin` 이 한 번 말해 준다. */
  private async resumeAfterEnd(): Promise<void> {
    const ended = this.ended;
    if (!ended) return;
    const same = this.me?.id === ended.userId;
    this.ended = same ? { ...ended, pending: [] } : null;
    if (same) {
      for (const run of ended.pending) {
        try {
          this.current = (await this.store.record(run)).progress;
        } catch {
          /* 이 풀이는 서버가 받지 않았다: 화면은 다시 풀 수 있다 */
        }
      }
    }
    this.syncEndBar();
  }

  /** 세션이 끊겼던 화면으로 돌아갈 길(로그인 직후 한 번). 없으면 null */
  afterLogin = (): Route | null => {
    const back = this.ended?.back ?? null;
    this.ended = null;
    this.syncEndBar();
    return back;
  };

  endedNote = (): string | null => (this.ended ? this.endMessage() : null);

  private endMessage(): string {
    const pending = this.ended?.pending.length ?? 0;
    return pending > 0 ? `${sessionEndText(true)}. 방금 푼 풀이는 아직 저장되지 않았어요 — 다시 로그인하면 이어서 저장해요` : sessionEndText(true);
  }

  /**
   * 로그인한 채로 401 을 받았다 = 비밀번호가 바뀌었거나 계정이 꺼져 세션이 끊겼다. 화면마다 따로 말하지 않고 여기서 한 번 알린다.
   * 끊겼다는 요청이면 true — 호출한 화면은 하던 요청·되풀이를 멈춘다. `run` 은 서버에 못 낸 풀이(다시 로그인하면 이어서 낸다).
   */
  sessionEnded = (e: unknown, run?: RunRecord): boolean => {
    if (!isSessionEnd(e) || (!this.me && !this.ended)) return false;
    if (this.me) {
      this.ended = { userId: this.me.id, pending: [], back: this.route };
      this.me = null;
      this.store = this.guest;
      this.lookStore = this.guestLook;
      this.lookNow = { ...DEFAULT_LOOK };
      this.renderWho();
    }
    if (run && this.ended) this.ended.pending.push(run);
    this.syncEndBar();
    return true;
  };

  private syncEndBar(): void {
    const show = this.ended !== null && this.route?.name !== "login";
    this.endText.textContent = this.ended ? this.endMessage() : "";
    this.endBar.hidden = !show;
  }

  /** 세션이 끊긴 뒤 서버에 거는 요청은 보내지 않고 같은 까닭으로 막는다(풀이는 다시 로그인하면 낸다). */
  private endedError(): ApiError {
    return new ApiError(401, "로그인이 끝났어요");
  }

  private async guarded<T>(call: () => Promise<T>, run?: RunRecord): Promise<T> {
    if (this.ended) {
      this.sessionEnded(new ApiError(401, ""), run);
      throw this.endedError();
    }
    try {
      return await call();
    } catch (e) {
      if (this.sessionEnded(e, run)) throw this.endedError();
      throw e;
    }
  }

  logout = async (): Promise<void> => {
    if (!this.auth) return;
    await this.auth.logout();
    this.me = null;
    this.watchClassSettings();
    this.sound.setClassOn(true);
    await this.useStore(this.guest);
  };

  /** 저장소를 바꾸고(로그인·로그아웃) 새 진도를 읽어 위 막대를 갱신한다. */
  private async useStore(store: ProgressStore): Promise<void> {
    this.store = store;
    this.current = await store.load();
    await this.loadLook();
    this.renderWho();
  }

  /** 고른 모양(투구·망토·색)을 읽는다. 읽지 못하면 기본 모양 — 게임은 그대로 돈다. */
  private async loadLook(): Promise<void> {
    this.lookStore = this.me && this.auth?.lookStore ? this.auth.lookStore() : this.guestLook;
    try {
      this.lookNow = (await this.lookStore.load()).look;
    } catch {
      this.lookNow = { ...DEFAULT_LOOK };
    }
    void loadAssets(undefined, gearAssetIds(this.lookNow));
  }

  look = (): Look => this.lookNow;

  /** 열린 도감 카드. 서버가 학생별로 저장한 것을 읽고, 세션이 끊겼으면 끊긴 알림이 먼저 뜬다. */
  dex = (): Promise<DexFound> => this.guarded(() => (this.me && this.auth?.dexStore ? this.auth.dexStore() : this.guestDex).load());

  /** 고른 모양을 저장한다(서버가 별 문턱을 다시 세어 잠긴 것은 거절한다). 세션이 끊겼으면 끊긴 알림이 먼저 뜬다. */
  pickLook = async (look: Look): Promise<void> => {
    this.lookNow = (await this.guarded(() => this.lookStore.save(look))).look;
  };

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
          await this.syncClassSettings();
          this.watchClassSettings();
          await this.useStore(this.auth.store());
          return;
        } catch {
          this.me = null;
          this.store = this.guest;
        }
      }
    }
    this.current = await this.guest.load();
    await this.loadLook();
  }

  /** 반 설정이 소리를 허락하는가(학생 자신의 끄기와는 따로 곱해진다). 로그아웃은 기본(켬). 읽기 실패는 `keep` 이면 지금 값 그대로, 아니면 기본(켬). */
  private async syncClassSettings(keep = false): Promise<void> {
    const me = this.me;
    const s = me && this.auth?.settings ? await this.auth.settings().catch(() => null) : null;
    if (this.me !== me) return; // 읽는 동안 로그아웃·다른 계정 로그인
    if (s) this.sound.setClassOn(s.sound);
    else if (!keep) this.sound.setClassOn(true);
  }

  /**
   * 학생 화면은 열려 있는 동안 반 설정을 다시 읽는다(수업 중 선생님이 소리를 끄면 새로고침 없이 곧 꺼진다, #190).
   * 짧은 주기로 읽고, 다른 탭에 있다 돌아오면 바로 읽는다. 읽기가 실패하면 지금 값을 그대로 둔다.
   */
  private watchClassSettings(): void {
    window.clearInterval(this.settingsTimer);
    this.settingsTimer = 0;
    if (this.me?.role !== "STUDENT" || !this.auth?.settings) return;
    this.settingsTimer = window.setInterval(() => {
      if (!document.hidden) void this.syncClassSettings(true);
    }, CLASS_SETTINGS_POLL_MS);
  }

  private renderWho(): void {
    // 소리 끄기는 쓰는 사람마다 따로 저장된다(같은 PC 를 여럿이 쓴다)
    this.sound.setOwner(this.me ? String(this.me.id) : null);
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
    } else if (this.route?.name !== "login") {
      // 로그인 화면에는 맨 위 「로그인」 단추를 두지 않는다: 이미 그 화면이라 누를 일이 없는데, Tab 으로 아이디·비밀번호보다 먼저 닿아 로그인 단추가 칸들 뒤에 오지 않았다(#201 5)
      const inn = el("button", "btn", "로그인");
      inn.type = "button";
      inn.dataset.role = "login";
      inn.onclick = () => this.go({ name: "login" });
      this.who.append(inn);
    }
  }

  progress = (): Progress => this.current;

  record: ProgressStore["record"] = async (run) => {
    const recorded = await this.guarded(() => this.store.record(run), run);
    this.current = recorded.progress;
    return recorded;
  };

  revealHint: ProgressStore["revealHint"] = async (levelId) => {
    this.current = await this.guarded(() => this.store.revealHint(levelId));
    return this.current;
  };

  recallTeacher: ProgressStore["recallTeacher"] = (levelId) => this.guarded(() => this.store.recallTeacher(levelId));

  recordCompileError: ProgressStore["recordCompileError"] = async (levelId) => {
    this.current = await this.guarded(() => this.store.recordCompileError(levelId));
    return this.current;
  };

  takeMapNote = (): string | null => {
    const note = this.mapNote;
    this.mapNote = null;
    return note;
  };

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
    this.endBar.hidden = true;
    this.endBar.setAttribute("role", "alert");
    this.endBar.dataset.role = "session-end";
    const again = el("button", "btn small", "다시 로그인");
    again.type = "button";
    again.onclick = () => this.go({ name: "login" });
    this.endBar.append(this.endText, again);
    this.root.replaceChildren(this.topBar(), this.endBar, this.host);
    this.renderWho();
    unlockOnKey(document, this.sound);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && this.me?.role === "STUDENT") void this.syncClassSettings(true);
    });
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
    top.append(brand, el("div", "sep"), this.crumb, el("span", "tag", "Java"), el("div", "grow"), this.who, this.soundToggle(), select);
    return top;
  }

  /** 위 막대의 소리 켜고 끄기(학생 설정). 반이 소리를 꺼 두었으면 누를 것이 없어 단추는 사라지고, 그 자리에 「선생님이 껐어요」가 선다. */
  private soundToggle(): HTMLElement {
    const wrap = el("span", "sound-wrap");
    const b = el("button", "btn");
    b.type = "button";
    b.dataset.role = "sound-toggle";
    const note = el("span", "sound-note");
    note.dataset.role = "sound-class-off";
    note.setAttribute("role", "status");
    const sync = () => {
      const on = this.sound.studentOn();
      b.hidden = !this.sound.classOn();
      note.textContent = this.sound.classOn() ? "" : this.me?.role === "STUDENT" ? "소리: 선생님이 껐어요" : "소리: 반 설정으로 꺼짐";
      paintToggle(b, "소리", on);
      b.title = on ? "효과음 끄기" : "효과음 켜기";
    };
    b.onclick = () => this.sound.setStudentOn(!this.sound.studentOn());
    this.sound.onChange(sync);
    sync();
    wrap.append(b, note);
    return wrap;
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
    if ((prevRoute?.name === "login") !== (route.name === "login")) this.renderWho();
    this.syncEndBar();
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
      this.mapNote = enterDeniedNote(this.catalog, this.current, route.id);
      this.go({ name: "map", chapter: n === null ? undefined : (chapterOf(n) ?? undefined) });
      return;
    }
    // 아직 못 본 층 사이 장면·본편 끝은 주소를 쳐서 들어와도 지도로 돌려보낸다(#194 10)
    if (route.name === "story" && !canSeeScene(this.current, route.scene, this.me?.role)) {
      this.mapNote = sceneLockedNote(route.scene);
      this.go({ name: "map" });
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
      const ids = [...regionAssetIds(regionOf(level.id)), ...gearAssetIds(this.lookNow)];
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
    else if (route.name === "story") screen = new StoryScreen(this, route.scene);
    else if (route.name === "dex") {
      // 카드 모형을 다 받은 뒤에 연다(몬스터·상자·보스 장식)
      const ids = [...new Set(CARDS.map((c) => c.asset))];
      if (!assetsReady(ids)) {
        this.mount(waitingScreen());
        void loadAssets(undefined, ids).then(() => {
          if (this.route === route) this.show(route, true);
        });
        return;
      }
      screen = new DexScreen(this);
    }
    else if (route.name === "look") {
      // 꾸미기 화면은 모든 장비를 입혀 볼 수 있어야 해서 장비 모형을 다 받은 뒤에 연다
      const ids = allGearAssetIds();
      if (!assetsReady(ids)) {
        this.mount(waitingScreen());
        void loadAssets(undefined, ids).then(() => {
          if (this.route === route) this.show(route, true);
        });
        return;
      }
      screen = new LookScreen(this);
    }
    else screen = new StartScreen(this);
    this.mount(screen);
  }

  private dropParked(): void {
    this.parked?.screen.dispose();
    this.parked = null;
  }

  private mount(screen: Screen): void {
    this.screen = screen;
    if (this.route) document.title = documentTitle(this.route, this.brand, this.route.name === "level" ? this.catalog.get(this.route.id)?.title : undefined);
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
