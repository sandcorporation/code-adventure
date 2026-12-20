import type { HintProvider } from "./hints.ts";
import type { Catalog } from "./levels.ts";
import type { Account } from "../admin/api.ts";
import type { ClassPort } from "./class-progress.ts";
import type { Progress, ProgressStore, RunRecord } from "./progress.ts";
import type { Route } from "./router.ts";
import type { Runner } from "../runner/types.ts";
import type { SoundService } from "../sound.ts";
import type { Look } from "../look.ts";
import type { DexFound } from "../dex.ts";

/** 화면이 앱에서 받는 것. 진도·실행기·이동은 모두 여기로만 들어온다. */
export interface AppContext {
  brand: string;
  catalog: Catalog;
  runner: Runner;
  store: ProgressStore;
  /** 지금 진도(저장소에서 읽어 둔 것) */
  progress(): Progress;
  /** 실행 결과를 저장하고 새 진도를 받는다 */
  record: ProgressStore["record"];
  /** 로그인한 사람. 없으면 이 브라우저에만 진도를 둔다 */
  account(): Account | null;
  /**
   * 로그인한 채 받은 오류가 「세션이 끊겼다」(401)면 앱이 한 곳에서 알리고(위 막대 아래 알림·로그인 길) true 를 돌려준다.
   * 호출한 화면은 하던 요청·되풀이를 멈춘다. `run` 은 서버에 못 낸 풀이로, 다시 로그인하면 앱이 이어서 낸다.
   */
  sessionEnded(e: unknown, run?: RunRecord): boolean;
  /** 세션이 끊긴 뒤 로그인 화면이 말할 까닭. 끊기지 않았으면 null */
  endedNote(): string | null;
  /** 로그인한 뒤 돌아갈 화면(끊기기 전에 있던 곳). 한 번 부르면 비운다. 없으면 null */
  afterLogin(): Route | null;
  /** 로그인할 수 있는 서버가 있는가 */
  canLogin(): boolean;
  login(username: string, password: string): Promise<void>;
  logout(): Promise<void>;
  /** 힌트를 한 단계 더 열고 새 진도를 받는다 */
  revealHint: ProgressStore["revealHint"];
  /** 열어 둔 강사 호출 단계에서 강사를 다시 부른다 */
  recallTeacher: ProgressStore["recallTeacher"];
  /** 컴파일 오류로 끝난 실행을 서버에 남긴다(강사 화면의 실패·막힘 셈) */
  recordCompileError: ProgressStore["recordCompileError"];
  /** AI 힌트 제공자(기본은 끔) */
  hintProvider: HintProvider;
  /** 강사 화면이 반 진도를 읽는 통로. 로그인한 강사·관리자가 아니면 없다 */
  classes(): ClassPort | undefined;
  go(route: Route): void;
  /** 지도로 돌려보내진 까닭(잠긴 단계 주소). 한 번 부르면 비운다. 없으면 null */
  takeMapNote(): string | null;
  /** 효과음(학생 설정·반 설정·첫 키 입력 전 무음) */
  sound: SoundService;
  /** 고른 모양(투구·망토·색). 장면이 주인공을 만들 때 쓴다 */
  look(): Look;
  /** 고른 모양을 저장한다. 별이 모자라 잠긴 값이면 서버가 거절해 오류를 던진다 */
  pickLook(look: Look): Promise<void>;
  /** 열린 도감 카드(id → 열린 때). 로그인했으면 서버, 아니면 이 브라우저의 진도로 센다 */
  dex(): Promise<DexFound>;
  /** 위 막대의 경로 글 */
  setCrumb(text: string): void;
}

export interface Screen {
  readonly root: HTMLElement;
  /** 화면이 뜬 뒤 키 입력을 받을 곳에 포커스를 둔다 */
  focus(): void;
  /** 키 감시·그림판 같은 것을 정리한다 */
  dispose(): void;
  /** 창이 좁아져 안내로 바뀔 때: 상태(코드·결과)는 두고 키 감시·그림 갱신만 멈춘다. 없으면 dispose 한다 */
  park?(): void;
  /** 다시 넓어졌을 때: park 한 화면을 되살린다 */
  resume?(): void;
}
