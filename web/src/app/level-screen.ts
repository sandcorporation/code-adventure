// 단계 화면: 3D 장면 + 편집기. Ctrl+Enter 로 실행하면 컴파일 → 실행 → 재생 → 결과 화면.
//
// 뒤 티켓이 붙는 자리:
//  - 한 턴 실행·되감기(#14): 재생은 `player`(Player)가 한다. 키는 onKey 의 `phase` 에 맞는 갈래에 더한다.
//  - 진행 규칙(#15): 열림·힌트 판정은 rules.ts, 이 화면은 힌트 화면(hint)과 결과 화면의 열림 소식·숨은 던전 들어가기만 붙인다.
//  - 진도 저장(#17): ctx.record 한 곳. 이 화면은 저장소가 무엇인지 모른다.
import { turnNote } from "./turn-note.ts";
import { mapStateText } from "./map-state.ts";
import { Editor, LEAVE_EVENT, RUN_EVENT, type RunDetail } from "../editor.ts";
import { HINT_KEY_LABEL, isHintNextKey, isHintOpenKey } from "./keys.ts";
import { prefersReducedMotion } from "../camera-glide.ts";
import { FxDirector, treasureCellOf } from "../effects.ts";
import { Player } from "../player.ts";
import { Stage } from "../stage.ts";
import { DECOR_CELL } from "../props.ts";
import { explainDiagnostics, toEditorLine, type FriendlyDiagnostic } from "../diagnostics-ko.ts";
import { buildSource } from "../layout.ts";
import { forbiddenClassesOf } from "../runner/forbidden.ts";
import { startPose, type Trace as ViewTrace } from "../trace.ts";
import type { Trace } from "../runner/types.ts";
import { el, keyHint } from "./dom.ts";
import { chapterOf, CHAPTERS, levelCardTitle, levelHeading, levelLabel, levelNumber, levelNumberId, type LevelJson, type StarKind } from "./levels.ts";
import { playOnce } from "./play.ts";
import { previewTrace, toLevelData } from "./preview.ts";
import { judgedTrace } from "./verdict.ts";
import { cellColumnNotes, easyNotes, failNotes, isFirstFloor, runErrorSentence } from "./fail-note.ts";
import { missedWorldClues, missedWorldNames, worldLevel, worldNotes, worldRunOf } from "./world-notes.ts";
import { apiItems } from "./api-list.ts";
import { buildResult, goalLines, type ResultModel } from "./result.ts";
import { ResultView, type ResultAction } from "./result-view.ts";
import { callTeacher, hintCards, pointLine, type PointedLine } from "./hints.ts";
import { HintView } from "./hint-view.ts";
import { chapterComplete, hiddenChapterOf, hiddenLevelId, HINT_STEPS, hintAfterFails, hintLockedText, hintState, unlockNews } from "./rules.ts";
import { starsOf, type Progress } from "./progress.ts";
import { editorFolded, type Phase } from "./fold.ts";
import { statusText, transition, type PlayEffect, type PlayEvent } from "./playback.ts";
import { nextAfter } from "./unlock.ts";
import { sceneAfterClear, sceneAfterRun } from "./story.ts";
import type { AppContext, Screen } from "./screen.ts";
import { isSessionEnd } from "../admin/session-end.ts";

/** 재생 속도(초당 턴 수): 처음은 첫째, 「빠르게」를 누르면 다음으로(끝에서 처음으로). */
const PLAYBACK_SPEEDS = [4, 8, 16];

/** idle 글 쓰는 중 · busy 컴파일·실행 중 · playing 재생 중 · stepping 한 턴씩(F10 앞으로, F9 되감기) · result 결과 화면 · hint 힌트 화면 */

export interface ReplayOptions {
  /** 시험용: 실행 없이 이 Trace 를 바로 재생한다(진도·결과 화면 없음) */
  trace: ViewTrace;
}

/** 컴파일 오류가 떠 있을 때 Alt+H 가 안 열리는 까닭에 붙는 말: 오류는 틀린 횟수에 안 세어져 힌트가 영영 안 열린 채로 보였다(#194 7). */
const COMPILE_NOT_COUNTED = " · 컴파일 오류는 틀린 횟수에 안 세요. 코드를 실행되게 고쳐서 돌려 보세요";

/** 카드를 판 아래에 눕히려면 단계 화면 왼쪽(판) 폭이 이만큼은 있어야 한다(px). */
const DOCK_MIN_WIDTH = 640;

export class LevelScreen implements Screen {
  readonly root = el("section", "screen game");
  readonly editor: Editor;
  private readonly view = el("div", "view");
  private readonly status = el("span", "status");
  /** 낭독기용 알림 영역: 힌트가 잠긴 까닭처럼 눌렀는데 아무 일도 안 일어난 때 그 까닭을 말한다(눈에는 안 보인다) */
  private readonly notice = el("div", "sr-only");
  /** 지도(캔버스)의 지금 상태 글(#203 4): 캔버스 이름(aria-label)과 같은 글. 멈춰 있을 때(한 턴·되감기·끝) 바뀌면 낭독기가 한 번 말한다 — 연속 재생 중에는 턴마다 읽지 않는다 */
  private readonly mapState = el("div", "sr-only");
  private mapSaid = "";
  private readonly turnChip = el("div", "chip turnchip");
  private readonly noteChip = el("div", "chip notechip");
  /** 세 번째 힌트(선생님 부르기)를 열기 전 확인이 떠 있나. */
  private confirmingTeacher = false;
  private readonly scrub = el("div", "chip scrub");
  private readonly seek = el("input");
  /** 재생 조종줄(스테이지 아래): 편집기가 접힌 연속 재생 중에도 눈·낭독기·키보드가 닿는다(#190). */
  private readonly playText = el("div", "playtext");
  private readonly playNote = el("div", "playnote");
  private playNoteTimer = 0;
  private readonly toggleBtn = el("button", "btn small");
  private readonly stepBtn = el("button", "btn small");
  private readonly skipBtn = el("button", "btn small");
  private readonly speedBtn = el("button", "btn small");
  private speedIndex = 0;
  private readonly diag = el("ul", "diag");
  private readonly runButton = el("button", "btn primary");
  private stage: Stage | null = null;
  /** 지금 장면이 그리는 판: 기본은 이 단계, 놓친 판을 볼 때는 그 변형 판 */
  private sceneLevel: LevelJson;
  /** 마지막 실행의 Trace(놓친 판을 보고 돌아올 결과) */
  private lastTrace: Trace | null = null;
  /** 놓친 판을 보는 중이면 그 판 이름 */
  private viewing: string | null = null;
  private readonly worldScenes = new Map<string, LevelJson>();
  private player: Player;
  private phase: Phase = "idle";
  private result: ResultView | null = null;
  private hint: HintView | null = null;
  private readonly hintButton = el("button", "btn");
  private readonly mapButton = el("button", "btn", "단계 지도");
  /** 편집기를 처음 코드(초안)로 돌리는 길. 다시 열면 늘 마지막으로 실행한 코드가 나오므로 초안은 여기로만 돌아온다. */
  private readonly resetButton = el("button", "btn small", "처음 코드로");
  /** 「Esc …」 안내: 코드 칸 안에서는 칸에서 나가기, 밖에서는 단계 지도 */
  private readonly escHint = el("span", "esc-hint");
  /** 마지막 실행: 실행 전 진도 · 학생 파일 글 · 막힌 줄 */
  private before: Progress;
  private lastSource = "";
  /** 진도를 저장하지 못했다는 안내(재생 상태 글 뒤에 붙는다) */
  private saveError = "";
  /** 컴파일·실행 중에 F10 이 눌렸다: 끝나면 연속 재생 대신 한 턴씩 보기로 선다(눌림이 사라지지 않게). */
  private stepAfter = false;
  private pointed: PointedLine | null = null;
  /** 마지막 실행의 실마리 글(실행한 적이 없으면 null) */
  private runNotes: string[] | null = null;
  /** 이번 실행 전에 잠긴 줄 때문에 버려진 입력이 있었다는 결과 알림 글(없으면 "") */
  private droppedText = "";
  private aiText: string | null = null;
  private raf = 0;
  /** 편집기를 접은 채인가: 연속 재생 중일 때만 true. */
  private folded = false;
  private last = performance.now();
  private disposed = false;
  /** 걷기·줍기·부딪힘의 효과와 소리: 재생기마다 새로 건다 */
  private readonly fx = new FxDirector({ sound: (id) => this.ctx.sound.play(id), burst: (kind, x, y) => this.stage?.burst(kind, x, y) });
  private fxOff: (() => void) | null = null;
  private readonly onKeyBound = (e: KeyboardEvent) => this.onKey(e);

  constructor(private readonly ctx: AppContext, private readonly level: LevelJson, private readonly replay?: ReplayOptions) {
    const hasMap = !!level.map && level.map.length > 0;
    this.sceneLevel = level;
    this.player = new Player(previewTrace(level) as ViewTrace, hasMap ? startPose(toLevelData(level)) : { x: 0, y: 0, dir: "E" });
    this.player.setSpeed(this.speed());
    this.editor = new Editor(level, ctx.progress().levels[level.id]?.lastCode);
    this.before = ctx.progress();
    this.hintButton.hidden = true;

    // 3D 장면
    if (hasMap) this.stage = new Stage(this.view, toLevelData(level), this.player, ctx.look());
    this.turnChip.setAttribute("role", "group");
    this.turnChip.setAttribute("aria-label", "턴");
    this.mapState.setAttribute("role", "status");
    this.mapState.setAttribute("aria-live", "polite");
    this.mapState.setAttribute("aria-atomic", "true");
    this.mapState.dataset.role = "map-state";
    this.view.append(this.goalsChip(), this.turnChip, this.noteChip, this.scrubChip(), this.mapState);

    // 오른쪽: 과제 · 파일 · 편집기 · 오류 · 열린 명령 · 실행 줄
    const side = el("div", "side");
    side.append(this.taskBlock(), this.fileBar(), this.editor.root, this.diag, this.apisBlock(), this.runBar());
    this.diag.setAttribute("role", "alert");
    this.diag.hidden = true;
    this.notice.setAttribute("role", "status");
    this.notice.setAttribute("aria-live", "polite");
    this.notice.setAttribute("aria-atomic", "true");
    this.notice.dataset.role = "level-notice";
    this.root.append(this.view, side);
    this.syncHintKey();

    const n = levelNumber(level.id);
    const c = n === null ? null : chapterOf(n);
    const hc = n === null ? null : hiddenChapterOf(n);
    ctx.setCrumb(hc ? `숨은 던전 · ${CHAPTERS[hc - 1].name}` : `단계 ${levelLabel(level.id)}${c ? ` · ${CHAPTERS[c - 1].name}` : ""}`);

    this.editor.root.addEventListener(RUN_EVENT, (e) => {
      const detail = (e as CustomEvent<RunDetail>).detail;
      (window as unknown as { __lastRun?: RunDetail }).__lastRun = detail;
      void this.run(detail.source);
    });
    document.addEventListener("keydown", this.onKeyBound);

    this.syncTurn();
    this.wirePlayer(level);
    if (import.meta.env.DEV) {
      // 시험·되감기·한 턴 실행이 쓰는 문
      const self = this;
      (window as unknown as { dungeon: unknown }).dungeon = {
        get player() { return self.player; },
        get stage() { return self.stage; },
      };
    }
    this.raf = requestAnimationFrame((t) => this.frame(t));
    if (replay) this.startPlayback(replay.trace as ViewTrace);
  }

  // ── 조립 ──────────────────────────────────────────────

  private goalsChip(): HTMLElement {
    const chip = el("ul", "chip goals");
    chip.setAttribute("aria-label", "별 목표");
    for (const g of goalLines(this.level)) {
      const line = el("li", "goal");
      line.dataset.star = g.star;
      line.append(el("span", "s", "★"), g.text);
      chip.append(line);
    }
    return chip;
  }

  private scrubChip(): HTMLElement {
    this.seek.type = "range";
    this.seek.min = "0";
    this.seek.max = "0";
    this.seek.value = "0";
    this.seek.setAttribute("aria-label", "턴");
    this.seek.oninput = () => {
      // 끌어서 고르면 연속 재생은 멈춘다(편집기가 펴져 그 턴의 줄이 보인다). 멈추면 슬라이더가 지금 턴으로 되돌려지니 값은 먼저 읽는다.
      const turn = Number(this.seek.value);
      if (this.phase === "playing" || this.phase === "stepping") this.dispatch({ type: "seek", turn });
      else this.player.goTo(turn);
    };
    this.scrub.setAttribute("role", "group");
    this.scrub.setAttribute("aria-label", "재생 조종");
    const keyed = (btn: HTMLButtonElement, role: string, label: string, key: string, event: PlayEvent | null) => {
      btn.type = "button";
      btn.dataset.role = role;
      btn.append(label, " ", el("kbd", "", key));
      if (event) btn.onclick = () => this.dispatch(event);
    };
    keyed(this.toggleBtn, "play-toggle", "멈춤", "Space", { type: "toggle" });
    keyed(this.stepBtn, "play-step", "한 턴", "F10", { type: "forward" });
    keyed(this.skipBtn, "play-skip", "건너뛰기", "Enter", { type: "skip" });
    this.speedBtn.type = "button";
    this.speedBtn.dataset.role = "play-speed";
    this.speedBtn.onclick = () => {
      this.speedIndex = (this.speedIndex + 1) % PLAYBACK_SPEEDS.length;
      this.player.setSpeed(this.speed());
      this.syncPlayBar();
    };
    // 단추가 눌리는 키(Space·Enter)는 재생 키가 이미 받았다: 키를 뗄 때 단추가 한 번 더 눌리지 않게 한다
    this.scrub.addEventListener("keyup", (e) => {
      if (e.key === " " && (e.target as HTMLElement).tagName === "BUTTON") e.preventDefault();
    });
    this.playText.dataset.role = "play-status";
    const row = el("div", "playrow");
    row.append(this.toggleBtn, this.stepBtn, this.skipBtn, this.speedBtn, this.seek);
    this.scrub.append(this.playText, this.playNote, row);
    this.scrub.hidden = true;
    this.syncPlayBar();
    return this.scrub;
  }

  private speed(): number {
    return PLAYBACK_SPEEDS[this.speedIndex];
  }

  /** 재생 조종줄의 단추 글·꺼짐을 지금 상태에 맞춘다. */
  private syncPlayBar(): void {
    const s = this.player.state();
    const flying = this.phase === "playing" && s.playing;
    const atEnd = s.finished && !s.playing;
    const label = flying ? "멈춤" : atEnd ? "처음부터" : "이어 보기";
    const t = this.toggleBtn.firstChild;
    if (t && t.nodeValue !== label) t.nodeValue = label;
    this.skipBtn.disabled = this.phase !== "playing";
    const speed = `빠르게 ×${this.speed()}`;
    if (this.speedBtn.textContent !== speed) {
      this.speedBtn.textContent = speed;
      this.speedBtn.setAttribute("aria-label", `재생 속도 ×${this.speed()}, 누르면 ×${PLAYBACK_SPEEDS[(this.speedIndex + 1) % PLAYBACK_SPEEDS.length]}`);
    }
  }

  /** 재생 중 키를 눌렀는데 할 수 없는 때 까닭을 눈과 낭독기에 알린다. */
  private tellPlay(text: string): void {
    this.notice.replaceChildren(el("div", "", text));
    this.playNote.textContent = text;
    window.clearTimeout(this.playNoteTimer);
    this.playNoteTimer = window.setTimeout(() => (this.playNote.textContent = ""), 5000);
  }

  private taskBlock(): HTMLElement {
    const n = levelNumber(this.level.id);
    const c = n === null ? null : chapterOf(n);
    const task = el("div", "task");
    const hc = n === null ? null : hiddenChapterOf(n);
    task.append(el("div", "eyebrow", c ? `${CHAPTERS[c - 1].name} · ${CHAPTERS[c - 1].concept}` : hc ? `${CHAPTERS[hc - 1].name} · ${CHAPTERS[hc - 1].concept}` : "시험용 단계"));
    const h = el("h2", "", levelHeading(this.level.id, this.level.title));
    h.dataset.role = "level-title";
    task.append(h);
    if (this.level.guide) {
      const g = el("p", "guide", this.level.guide);
      g.dataset.role = "level-guide";
      task.append(g);
    }
    return task;
  }

  private fileBar(): HTMLElement {
    const bar = el("div", "filebar");
    const cls = /public\s+class\s+(\w+)/.exec(this.editor.source())?.[1] ?? "Solution";
    this.resetButton.type = "button";
    this.resetButton.dataset.role = "reset-code";
    this.resetButton.onclick = () => {
      if (this.phase !== "idle") return;
      this.editor.resetToStart();
      this.editor.focus();
    };
    bar.append(el("span", "", `${cls}.java`), this.status, this.notice, this.resetButton);
    return bar;
  }

  /** 이 단계에서 열린 명령(목록). 새로 열린 것은 표시한다. 뼈대(`hero.rest(▮)`)와 같은 모양(매개변수까지)으로 보인다. */
  private apisBlock(): HTMLElement {
    const box = el("div", "apis");
    const title = el("span", "apis-title", "쓸 수 있는 명령");
    title.id = "apis-title";
    const list = el("ul", "apis-list");
    list.setAttribute("aria-labelledby", "apis-title");
    // 설명(#203 3): 마우스 올림 툴팁만으로는 키보드·터치 학생이 못 읽는다. 명령이 초점을 받으면(키보드: 목록에 Tab 한 번 뒤 ←→↑↓, 터치: 누르기) 설명 줄이 목록 바로 위에 뜬다(자리를 밀지 않고 겹쳐 뜬다).
    const detail = el("div", "apis-detail");
    detail.id = "apis-detail";
    detail.dataset.role = "api-detail";
    detail.hidden = true;
    const items: HTMLElement[] = [];
    let hovered: HTMLElement | null = null;
    const show = () => {
      const at = hovered ?? (items.find((c) => c === document.activeElement) ?? null);
      detail.hidden = at === null;
      if (at) detail.textContent = `${at.textContent} — ${at.dataset.detail ?? ""}`;
    };
    for (const it of apiItems(this.level.api, this.level.newApi ?? [])) {
      const code = el("code", it.fresh ? "new" : "", it.text);
      code.dataset.api = it.id;
      code.dataset.detail = it.detail;
      code.tabIndex = items.length === 0 ? 0 : -1;
      code.setAttribute("aria-describedby", "apis-detail");
      code.onfocus = show;
      code.onblur = () => queueMicrotask(show);
      code.onmouseenter = () => { hovered = code; show(); };
      code.onmouseleave = () => { hovered = null; show(); };
      items.push(code);
      const li = el("li", "");
      li.append(code);
      list.append(li);
    }
    // 목록은 Tab 한 번에 들어가고(명령이 마흔 개여도 걸음 하나) ←→↑↓ · Home · End 로 옮긴다
    list.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const at = items.findIndex((c) => c === document.activeElement);
      if (at < 0) return;
      const to = e.key === "ArrowRight" || e.key === "ArrowDown" ? Math.min(items.length - 1, at + 1) : e.key === "ArrowLeft" || e.key === "ArrowUp" ? Math.max(0, at - 1) : e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : -1;
      if (to < 0) return;
      e.preventDefault();
      e.stopPropagation();
      items[at].tabIndex = -1;
      items[to].tabIndex = 0;
      items[to].focus();
    });
    list.addEventListener("focusin", (e) => {
      const at = items.indexOf(e.target as HTMLElement);
      if (at < 0) return;
      for (const c of items) c.tabIndex = c === e.target ? 0 : -1;
    });
    // 목록이 상자 높이를 넘으면 「전체 N개 보기」 단추가 나온다(넘지 않으면 단추도 없다)
    const toggle = el("button", "apis-toggle");
    toggle.type = "button";
    toggle.dataset.role = "apis-toggle";
    toggle.setAttribute("aria-expanded", "false");
    toggle.hidden = true;
    const count = list.children.length;
    let open = false;
    const sync = () => {
      box.dataset.open = String(open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.textContent = open ? "접기" : `전체 ${count}개 보기`;
      if (open) box.tabIndex = 0;
      else box.removeAttribute("tabindex");
      toggle.hidden = !open && box.scrollHeight <= box.clientHeight + 1;
    };
    toggle.onclick = () => {
      open = !open;
      sync();
      if (!open) box.scrollTop = 0;
    };
    toggle.setAttribute("aria-controls", "apis-list");
    list.id = "apis-list";
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(sync).observe(box);
    sync();
    box.append(title, toggle, list);
    const wrap = el("div", "apis-wrap");
    wrap.append(box, detail);
    return wrap;
  }

  private runBar(): HTMLElement {
    const bar = el("div", "runbar");
    const keys = el("div", "keys");
    keys.append(keyHint(["Tab"], "자동완성"), keyHint(["F10"], "한 턴"), keyHint(["F9"], "되감기"), ...(this.editor.cellCount() > 1 ? [keyHint(["Alt+↑↓"], "고칠 칸 옮기기")] : []), this.escHint);
    bar.append(keys);
    this.hintButton.type = "button";
    this.hintButton.dataset.role = "open-hint";
    this.hintButton.append("힌트 ", el("kbd", "", HINT_KEY_LABEL));
    this.hintButton.onclick = () => this.openHint();
    this.mapButton.type = "button";
    this.mapButton.dataset.role = "to-map";
    this.mapButton.onclick = () => this.leaveToMap();
    bar.append(this.hintButton, this.mapButton);
    this.syncEscHint(false);
    // 코드 칸에서 Esc 로 나오면 칸 밖 첫 버튼으로 간다. 키보드만으로도 힌트·단계 지도·실행에 닿는다.
    this.editor.root.addEventListener(LEAVE_EVENT, () => this.focusBar());
    this.root.addEventListener("focusin", (e) => {
      this.syncEscHint(this.editor.root.contains(e.target as Node));
      // 결과 창이 떠 있는 동안에는 초점이 창 밖(코드 칸 등)으로 나가지 않는다
      if (this.phase === "result" && this.result && !this.result.root.contains(e.target as Node)) this.result.focus();
      if (this.phase === "hint" && this.hint && !this.hint.root.contains(e.target as Node)) this.hint.focus();
    });
    // 창 밖 빈 곳을 눌러 초점이 BODY 로 떨어져도 결과·힌트 창이 떠 있으면 창으로 되돌린다
    this.root.addEventListener("focusout", (e) => {
      if (e.relatedTarget) return;
      setTimeout(() => {
        if (this.disposed || (document.activeElement && document.activeElement !== document.body)) return;
        if (this.phase === "result") this.result?.focus();
        else if (this.phase === "hint") this.hint?.focus();
      });
    });
    this.runButton.type = "button";
    this.runButton.append("실행 ", el("kbd", "", "Ctrl"), "+", el("kbd", "", "Enter"));
    this.runButton.onclick = () => void this.run(this.editor.source());
    bar.append(this.runButton);
    return bar;
  }

  focus(): void {
    // 좁은 창에서 돌아왔을 때처럼 결과·힌트가 떠 있으면 키는 그쪽이 받는다(편집기가 Esc 를 먼저 가로채지 않게)
    if (this.phase === "result" && this.result) this.result.focus();
    else if (this.phase === "hint" && this.hint) this.hint.focus?.();
    else this.editor.focus();
  }

  private syncEscHint(inCode: boolean): void {
    this.escHint.replaceChildren(el("kbd", "", "Esc"), ` ${inCode ? "코드 칸에서 나가기" : "단계 지도"}`);
    this.escHint.dataset.in = inCode ? "code" : "bar";
  }

  /** 코드 칸 밖의 첫 버튼(힌트가 열렸으면 힌트, 아니면 단계 지도)으로 초점을 옮긴다. */
  private focusBar(): void {
    (this.hintButton.hidden ? this.mapButton : this.hintButton).focus();
  }

  private leaveToMap(): void {
    const n = levelNumber(this.level.id);
    this.ctx.go({ name: "map", chapter: n === null ? undefined : (chapterOf(n) ?? undefined) });
  }

  // ── 실행 ──────────────────────────────────────────────

  private setStatus(text: string): void {
    this.status.textContent = text;
  }

  /** 상태 줄에 쓰면서 낭독기에도 말한다. 같은 글을 또 눌러도 새로 쓰여 다시 읽힌다. */
  private tell(text: string): void {
    this.setStatus(text);
    this.notice.replaceChildren(el("div", "", text));
  }

  /** 재생·한 턴·멈춤 중이면 그 상태 글(이어 보는 법 포함)을, 아니면 비운다. 저장 실패 안내는 뒤에 붙는다. */
  private syncStatus(): void {
    if (this.phase === "playing" || this.phase === "stepping") {
      const s = this.player.state();
      // 끝에 닿아 멈췄으면 Space 는 처음부터 다시 보여 준다(Player.play) — 글이 그대로 말한다
      const text = [statusText(this.phase, s.playing, s.finished && !s.playing), this.saveError].filter(Boolean).join(" · ");
      this.setStatus(text);
      this.playText.textContent = text;
      this.syncPlayBar();
    } else {
      this.playText.textContent = "";
    }
  }

  private showDiag(lines: { text: string; raw?: string }[]): void {
    this.diag.replaceChildren(
      ...lines.map((l) => {
        const li = el("li", "", l.text);
        if (l.raw) li.dataset.raw = l.raw;
        return li;
      }),
    );
    this.diag.hidden = lines.length === 0;
  }

  private async run(source: string, step = false): Promise<void> {
    if (this.disposed || this.phase === "result") return;
    if (this.phase === "busy") {
      // 준비 중에 누른 실행은 사라지지 않는다: 먼저 눌러 둔 F10(한 턴씩)을 거두고 끝나면 이어서 재생한다
      if (this.stepAfter) {
        this.stepAfter = false;
        this.setStatus(this.status.textContent?.replace(/ 끝나면 한 턴씩 봐요$/, "") ?? "");
        this.notice.replaceChildren(el("div", "", "준비 중이에요 — 끝나면 이어서 재생해요"));
      }
      return;
    }
    if (!this.level.map) return;
    this.cancelPlayback();
    this.phase = "busy";
    // F10 으로 시작했으면 처음부터 「한 턴씩 볼 거예요」 — 컴파일하는 몇 초 동안에도 눌린 것이 보이고, 겹쳐 누른 F10 은 더할 것이 없다
    this.stepAfter = step;
    this.showDiag([]);
    this.editor.setLocked(true);
    this.runButton.disabled = true;
    try {
      const out = await playOnce(this.ctx.runner, this.level, source, this.editor.shownRange(), (p) => this.setStatus(this.busyText(p)), (n) => this.editor.isLockedLine(n));
      if (this.disposed) return;
      if (out.kind === "compile-error") {
        this.showCompileError(out.diagnostics);
        return;
      }
      await this.finishRun(out.trace);
    } catch (err) {
      if (this.disposed) return;
      const raw = err instanceof Error ? err.message : String(err);
      this.showDiag([{ text: `실행하지 못했어요: ${runErrorSentence(raw, (err as { status?: number } | null)?.status)}`, raw }]);
      this.setStatus("");
      this.backToEditing();
    }
  }

  /** 컴파일 오류 문장을 보이고 편집으로 돌아간다. 컴파일 오류·쓸 수 없는 클래스·입구 거절은 모두 이 길로 와서 같이 센다. */
  private showCompileError(diagnostics: FriendlyDiagnostic[]): void {
    this.showDiag(diagnostics.map((d) => ({ text: d.text, raw: d.raw })));
    this.setStatus("");
    this.backToEditing();
    // 컴파일 오류도 시도·실패다(#211 2): 입문반에서 가장 흔한 막힘이 강사 화면에 「시작 전」으로 남지 않게 서버에 센다. 코드는 싣지 않는다. 힌트 셈에는 넣지 않는다(#212 1)
    void this.ctx.recordCompileError(this.level.id).catch(() => {});
    const at = diagnostics.find((d) => d.line > 0);
    if (at) this.editor.revealLine(at.line);
  }

  private busyText(p: "compile" | "run"): string {
    return `${p === "compile" ? "컴파일 중…" : "실행 중…"}${this.stepAfter ? " 끝나면 한 턴씩 봐요" : ""}`;
  }

  private async finishRun(trace: Trace): Promise<void> {
    const stars: Partial<Record<StarKind, "earned" | "missed" | "pending">> = {};
    for (const k of ["escape", "treasure", "code"] as const) stars[k] = trace.stars[k];
    this.before = this.ctx.progress();
    this.droppedText = this.editor.takeDroppedNote();
    const shown = this.editor.shownRange();
    this.lastSource = this.editor.source();
    this.pointed = pointLine(trace.turns, this.lastSource, shown.start, shown.end, this.level);
    this.runNotes = easyNotes([...failNotes({ ...trace.end, turnList: trace.turns }, (line) => toEditorLine(line, this.lastSource, shown), this.level, this.lastSource), ...cellColumnNotes(this.level, trace.end.reason)], this.level.id);
    this.aiText = null;
    let saveError = "";
    this.saveError = "";
    try {
      // 로그인한 학생은 서버가 코드를 다시 돌려 낸 별이 카드·층 깨기·「다음」을 정한다(브라우저는 보스방 개념을 호출 사슬로 못 읽는다)
      const recorded = await this.ctx.record({ levelId: this.level.id, stars, code: this.lastSource });
      trace = judgedTrace(trace, recorded.verdict);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      // 브라우저 검사(class-allowlist)를 빠져나간 쓸 수 없는 클래스를 서버가 거절했다: 서버 고장이 아니라 학생이 고칠 코드다. 컴파일 오류처럼 세고 재생하지 않는다(#214)
      if (forbiddenClassesOf(message)) {
        if (this.disposed) return;
        const shownNow = this.editor.shownRange();
        this.showCompileError(explainDiagnostics([{ severity: "error", line: -1, column: -1, message }], this.lastSource, shownNow, (n) => this.editor.isLockedLine(n), { easy: isFirstFloor(this.level.id), original: buildSource(this.level.startCode) }));
        return;
      }
      // 서버에 못 남겨도 재생은 계속한다
      saveError = `진도를 저장하지 못했어요: ${message}`;
    }
    if (this.disposed) return;
    this.syncHintKey();
    this.runButton.disabled = false;
    this.saveError = saveError;
    // 한 턴씩 볼지는 저장이 끝난 뒤에 읽는다: 저장하는 동안(busy) 누른 F10 도 한 턴씩 가는 것으로 이어진다
    if (this.stepAfter) this.startStepping(trace as unknown as ViewTrace);
    else this.startPlayback(trace as unknown as ViewTrace);
  }

  /** 한 턴씩 보기: 처음(0턴)에 서서 첫 턴을 간다. 실행기를 다시 부르지 않는다. */
  private startStepping(trace: ViewTrace): void {
    this.installPlayer(trace);
    this.phase = "stepping";
    this.editor.blur();
    this.toggleBtn.focus();
    this.syncStatus();
    this.dispatch({ type: "forward" });
  }

  private installPlayer(trace: ViewTrace, scene: LevelJson = this.level): void {
    const hasMap = !!scene.map && scene.map.length > 0;
    this.player = new Player(trace, hasMap ? startPose(toLevelData(scene)) : { x: 0, y: 0, dir: "E" });
    this.player.setSpeed(this.speed());
    this.wirePlayer(scene);
    this.useScene(scene);
    this.stage?.setPlayer(this.player);
    this.seek.max = String(this.player.total);
    this.scrub.hidden = false;
    this.syncTurn();
  }

  /** 재생 전이: 입력 하나를 전이표(playback.ts)로 풀어 Player 에 적용한다. */
  private dispatch(e: PlayEvent): void {
    if (this.phase !== "playing" && this.phase !== "stepping") return;
    const s = this.player.state();
    const t = transition({ phase: this.phase, flying: s.playing, position: s.position, total: s.total }, e);
    this.phase = t.phase;
    for (const effect of t.effects) {
      if (this.apply(effect) === "stop") break;
    }
    this.syncStatus();
  }

  private apply(effect: PlayEffect): "stop" | void {
    switch (effect.do) {
      case "pause": this.player.pause(); break;
      case "play": this.player.play(); break;
      case "goTo": this.player.goTo(effect.turn); break;
      case "stepOnce": this.player.stepOnce(); break;
      case "stepBack": this.player.stepBack(); break;
      case "result": this.showResult(this.player.trace as unknown as Trace); return "stop";
      case "cancel":
        if (this.viewing !== null) {
          // 놓친 판을 보다가 그만: 결과로 돌아간다
          this.backToResult();
          return "stop";
        }
        this.cancelPlayback();
        this.backToEditing();
        this.setStatus("");
        return "stop";
    }
  }

  private startPlayback(trace: ViewTrace, scene: LevelJson = this.level): void {
    this.installPlayer(trace, scene);
    this.phase = this.replay ? "idle" : "playing";
    this.editor.blur();
    this.toggleBtn.focus();
    this.player.play();
    this.syncStatus();
    this.syncTurn();
  }

  /** 재생을 멈추고 처음 모습으로 돌린다. */
  private cancelPlayback(): void {
    this.player.pause();
    this.resetScene();
  }

  /** 새 재생기를 화면에 건다: 턴 글 갱신과 효과·소리(그 판의 보물 칸 기준). 앞 재생기에 건 것은 뗀다. */
  private wirePlayer(scene: LevelJson): void {
    this.player.subscribe(() => this.syncTurn());
    this.fxOff?.();
    this.fxOff = this.fx.attach(this.player, treasureCellOf(scene.map));
  }

  /** 장면을 `scene` 판으로 바꾼다(놓친 판 보기·돌아오기). 판이 같으면 그대로 둔다. */
  private useScene(scene: LevelJson): void {
    if (scene === this.sceneLevel) return;
    this.stage?.dispose();
    this.sceneLevel = scene;
    this.stage = scene.map && scene.map.length > 0 ? new Stage(this.view, toLevelData(scene), this.player, this.ctx.look()) : null;
    this.stage?.setOverview(this.folded);
  }

  private resetScene(): void {
    this.viewing = null;
    delete this.root.dataset.world;
    this.player = new Player(previewTrace(this.level) as ViewTrace, this.level.map ? startPose(toLevelData(this.level)) : { x: 0, y: 0, dir: "E" });
    this.player.setSpeed(this.speed());
    this.wirePlayer(this.level);
    this.useScene(this.level);
    this.stage?.setPlayer(this.player);
    this.scrub.hidden = true;
    this.syncTurn();
  }

  private backToEditing(): void {
    this.phase = "idle";
    this.saveError = "";
    this.dropResult();
    this.runButton.disabled = false;
    this.editor.setLocked(false);
    this.editor.focus();
  }

  /** 결과 카드를 걷고 판을 원래 폭으로 되돌린다. */
  private dropResult(): void {
    this.result?.root.remove();
    this.result = null;
    this.stage?.setInsets(0, 0);
    this.view.style.removeProperty("--room");
  }

  /**
   * 결과 카드는 판 오른쪽 위에 선다. 카드가 길(걸을 수 있는 칸)을 덮을 판은 판을 비켜 놓는다(보스방은 늘, #194 3 · 1-20 처럼 길이 가로로 긴 판 #213).
   * 길이 카드 밖에 드는 작은 판은 그대로 둔다. 카드가 걷히면 {@link dropResult} 가 되돌린다.
   * 비키는 길은 둘이다: 카드가 선 만큼 판을 왼쪽으로 줄이거나, 판이 옆에서 너무 작아지면 카드를 판 아래에 눕혀 판을 위쪽에 크게 남긴다({@link dockCardBelow}).
   */
  private makeRoomForCard(): void {
    const card = this.result?.root.querySelector<HTMLElement>(".card");
    // 지금 그리는 판(놓친 판을 보는 중이면 그 판)의 지도로 잰다: 변형 판은 지도가 기본과 다를 수 있다(#215 1)
    const map = this.sceneLevel.map;
    if (!this.stage || !card || !map) return;
    if (!this.level.boss && !this.cardCoversRoad(card, map, this.stage)) return;
    if (this.dockCardBelow(card)) return;
    // 옆으로 비운 자리는 판 오른쪽이다: 모서리를 옮겨 둔 카드도 그 자리(오른쪽 위)로 돌린다
    delete this.result?.root.dataset.pos;
    const room = card.getBoundingClientRect().width + 14 + 10;
    this.stage.setInsets(room, 0);
    // 턴·알림 칩도 카드 왼쪽 판 위에 선다
    this.view.style.setProperty("--room", `${room}px`);
  }

  /**
   * 카드를 판 아래에 가로로 눕히면 옆에 세워 판을 줄일 때보다 판이 눈에 띄게 크게(1.2배 이상) 남으면 그렇게 하고 참을 낸다.
   * 1366×768 에서 1-20 은 옆에 세우면 판이 0.64배로 줄지만 아래에 눕히면 줄지 않는다(#215 1). 카드가 판의 절반 높이를 넘게 길거나 화면이 좁으면 하지 않는다.
   */
  private dockCardBelow(card: HTMLElement): boolean {
    const root = this.result?.root;
    const stage = this.stage;
    const area = this.view.getBoundingClientRect();
    if (!root || !stage || area.width < DOCK_MIN_WIDTH) return false;
    const full = stage.fitDistanceFor(0, 0);
    const side = full / stage.fitDistanceFor(card.getBoundingClientRect().width + 24, 0);
    root.dataset.pos = "bd";
    const box = card.getBoundingClientRect();
    const dock = full / stage.fitDistanceFor(0, area.bottom - box.top + 8);
    if (box.height <= area.height * 0.45 && dock >= side * 1.2) {
      stage.setInsets(0, area.bottom - box.top + 8);
      return true;
    }
    delete root.dataset.pos;
    return false;
  }

  /** 카드 자리(칸 반 개쯤의 여유 포함)에 길 칸의 중심이 하나라도 드는가. 카메라가 자리를 잡은 뒤의 그림을 본다. */
  private cardCoversRoad(card: HTMLElement, map: readonly string[], stage: Stage): boolean {
    const area = this.view.getBoundingClientRect();
    const box = card.getBoundingClientRect();
    if (area.width === 0) return false;
    const m = Math.max(10, area.width / Math.max(12, map[0]?.length ?? 12) / 2);
    for (let y = 0; y < map.length; y++) {
      for (let x = 0; x < map[y].length; x++) {
        const ch = map[y][x];
        if (ch === "#" || ch === DECOR_CELL) continue;
        const p = stage.cellScreenAtRest({ x, y });
        const px = area.left + p.x * area.width;
        const py = area.top + p.y * area.height;
        if (px > box.left - m && px < box.right + m && py > box.top - m && py < box.bottom + m) return true;
      }
    }
    return false;
  }

  /** 못 푼 판의 결과 카드가 모험가가 선 칸(막히거나 부딪힌 자리)을 덮으면 카드를 다른 모서리로 옮긴다. */
  private keepFailSpotVisible(trace: Trace): void {
    const last = trace.turns[trace.turns.length - 1];
    const result = this.result;
    if (!this.stage || !last || !result || result.root.dataset.pos === "bd") return;
    const area = this.view.getBoundingClientRect();
    const card = result.root.querySelector<HTMLElement>(".card");
    if (!card || area.width === 0) return;
    const p = this.stage.cellScreen(last.hero);
    const spot = { x: area.left + p.x * area.width, y: area.top + p.y * area.height };
    const cardBox = card.getBoundingClientRect();
    // 카드가 놓일 네 모서리(오른쪽 위가 기본). 칸 하나만큼의 여유를 두고 겹치지 않는 첫 자리를 쓴다.
    const pad = 14;
    const margin = Math.max(24, area.width / Math.max(8, this.sceneLevel.map?.[0]?.length ?? 8));
    const corners = [["tr", area.right - pad - cardBox.width, area.top + pad], ["tl", area.left + pad, area.top + pad], ["br", area.right - pad - cardBox.width, area.bottom - pad - cardBox.height], ["bl", area.left + pad, area.bottom - pad - cardBox.height]] as const;
    const covers = (left: number, top: number) => spot.x > left - margin && spot.x < left + cardBox.width + margin && spot.y > top - margin && spot.y < top + cardBox.height + margin;
    const pick = corners.find(([, left, top]) => !covers(left, top));
    result.root.dataset.pos = pick ? pick[0] : "tr";
  }

  /** 놓친 판 `name` 을 그 판의 지도·장치 위에서 그 판의 기록대로 재생한다. 끝나면 그 판의 틀린 줄 카드가 선다. */
  private viewWorld(name: string): void {
    const base = this.lastTrace;
    const run = base ? worldRunOf(base, name) : null;
    const world = this.worldScene(name);
    if (!base || !run || !world) return;
    this.dropResult();
    this.viewing = name;
    this.root.dataset.world = name;
    const view: ViewTrace = { schema: 1, level: this.level.id, initial: (run.initial ?? previewTrace(world).initial) as ViewTrace["initial"], turns: run.turns as ViewTrace["turns"], end: run.end, stars: {} };
    this.setStatus("");
    this.startPlayback(view, world);
  }

  /** 놓친 판의 단계 모양(같은 판을 다시 볼 때 장면을 새로 짓지 않게 이름마다 하나만 만든다). */
  private worldScene(name: string): LevelJson | null {
    let scene = this.worldScenes.get(name);
    if (!scene) {
      scene = worldLevel(this.level, name) ?? undefined;
      if (scene) this.worldScenes.set(name, scene);
    }
    return scene ?? null;
  }

  /** 놓친 판 보기를 마치고 기본 판의 결과 카드로 돌아온다. */
  private backToResult(): void {
    const base = this.lastTrace;
    this.player.pause();
    this.dropResult();
    this.viewing = null;
    delete this.root.dataset.world;
    if (!base) return;
    this.installPlayer(base as unknown as ViewTrace);
    this.player.goTo(this.player.total);
    this.showResult(base);
  }

  /** 놓친 판 하나의 재생이 끝났다: 그 판에서 틀린 줄 카드(별 없이)를 세운다. */
  private showWorld(trace: Trace): void {
    const name = this.viewing;
    const base = this.lastTrace;
    const run = name && base ? worldRunOf(base, name) : null;
    const world = name ? this.worldScene(name) : null;
    if (!name || !base || !run || !world) return;
    const src = this.editor.source();
    const lines = worldNotes(run, (line) => toEditorLine(line, src, this.editor.shownRange()), world, src, base.turns);
    const others = missedWorldNames(base).filter((w) => w !== name && worldRunOf(base, w));
    const rows: ResultModel["rows"] = [...lines.map((text) => ({ kind: "miss" as const, text }))];
    if (others.length) rows.push({ kind: "note", text: "다른 놓친 판", worlds: others });
    const model: ResultModel = { stars: { escape: false, treasure: false, code: false }, earned: 0, escaped: run.end.reason === "escaped", turns: run.end.turns, rows };
    const back = () => this.backToResult();
    const again = () => {
      this.dropResult();
      this.viewWorld(name);
    };
    const actions: ResultAction[] = [
      { keys: ["r"], kbd: "R", label: "다시 보기", run: again },
      { keys: ["Escape", "Enter"], kbd: "Esc", label: "결과로", primary: true, run: back },
    ];
    this.phase = "result";
    this.result = new ResultView({ title: levelCardTitle(this.level.id, name), model, actions, world: true, onWorld: (w) => this.viewWorld(w) });
    this.view.append(this.result.root);
    // 모서리를 먼저 정하고(모험가 자리를 피해) 그 자리의 카드가 길을 덮는지로 판을 비킨다: 반대로 하면 오른쪽 위에서 잰 뒤 카드가 왼쪽 위로 옮겨 길을 덮어도 다시 재지 않는다
    if (!model.escaped) this.keepFailSpotVisible(trace);
    this.makeRoomForCard();
    this.result.focus();
    this.setStatus("");
  }

  private showResult(trace: Trace): void {
    if (this.viewing !== null) {
      this.showWorld(trace);
      return;
    }
    this.lastTrace = trace;
    const progress = this.ctx.progress();
    const src = this.editor.source();
    const failLines = this.runNotes ?? easyNotes([...failNotes({ ...trace.end, turnList: trace.turns }, (line) => toEditorLine(line, src, this.editor.shownRange()), this.level, src), ...cellColumnNotes(this.level, trace.end.reason)], this.level.id);
    const worldClues = trace.end.reason === "escaped" ? missedWorldClues(trace, this.level, (line) => toEditorLine(line, src, this.editor.shownRange()), src) : [];
    const model = buildResult(this.level, trace, failLines, worldClues);
    const n = levelNumber(this.level.id);
    // 깼는지는 출구 별로 본다: 보스방은 기본 판만 탈출하고 다른 판을 놓치면 escaped 이지만 별이 없고 다음 층은 잠겨 있다
    const cleared = model.stars.escape;
    const next = cleared ? nextAfter(this.ctx.catalog, progress, this.level.id, n) : null;
    const retry = () => {
      this.resetScene();
      this.backToEditing();
      this.setStatus("");
    };
    const chapter = n === null ? null : (chapterOf(n) ?? hiddenChapterOf(n));
    const toMap = () => this.ctx.go({ name: "map", chapter: chapter ?? undefined });
    // Esc 는 힌트 창처럼 창만 닫고 이 단계에 머문다(장면은 끝난 그대로 둔다). 지도로는 단추·Enter, 또는 코드 칸에서 Esc 두 번
    const actions: ResultAction[] = [{ keys: ["Escape"], kbd: "Esc", label: "닫기", run: () => this.backToEditing() }];
    // 잠긴 줄 때문에 친 글이 버려졌으면 그 사실과 고칠 수 있는 줄(지나가는 알림은 이 결과와 이어지지 않는다)
    const notes: string[] = this.droppedText ? [this.droppedText] : [];
    // 열림 소식: 이번 실행으로 새로 열린 보스방·완주 배지·숨은 던전
    const news = unlockNews(this.ctx.catalog, this.before, progress);
    for (const b of news.boss) notes.push(`보스방이 열렸어요 · ${levelLabelOf(b)}`);
    const dungeon = chapter !== null && hiddenChapterOf(n ?? 0) === null && chapterComplete(this.ctx.catalog, progress, chapter) ? this.ctx.catalog.get(hiddenLevelId(chapter)) : undefined;
    for (const c of news.badges) notes.push(`${CHAPTERS[c - 1].name} 완주 배지를 받았어요${c === chapter && dungeon ? " · 숨은 던전이 열렸어요" : ""}`);
    if (dungeon) actions.push({ keys: ["d"], kbd: "D", label: "숨은 던전", run: () => this.ctx.go({ name: "level", id: dungeon.id }) });
    if (!cleared) {
      const hs = hintState(progress, this.level.id);
      if (hs.available) actions.push({ keys: ["h"], kbd: HINT_KEY_LABEL, label: "힌트", run: () => { retry(); this.openHint(); } });
      else notes.push(hintLockedText(hs.fails, hintAfterFails(this.level.id)));
    }
    // 층의 보스방을 처음 깼으면 다음 단계로 가기 전에 층 사이 장면(10층은 본편 끝)을 본다
    const scene = sceneAfterRun(n, cleared, !starsOf(this.before, this.level.id).escape);
    if (scene !== null) {
      actions.push({ keys: ["r"], kbd: "R", label: "다시", run: retry });
      actions.push({ keys: ["Enter"], kbd: "Enter", label: "다음", primary: true, run: () => this.ctx.go({ name: "story", scene }) });
    } else if (next) {
      actions.push({ keys: ["r"], kbd: "R", label: "다시", run: retry });
      actions.push({ keys: ["Enter"], kbd: "Enter", label: "다음", primary: true, run: () => this.ctx.go({ name: "level", id: next.id }) });
    } else if (cleared) {
      // 10-20 을 또 깬 학생(처음이 아니라 「다음」이 없다)도 본편 끝 글을 다시 읽는다
      if (sceneAfterClear(n ?? 0, true) === "end") actions.push({ keys: ["e"], kbd: "E", label: "끝 글", run: () => this.ctx.go({ name: "story", scene: "end" }) });
      actions.push({ keys: ["r"], kbd: "R", label: "다시", run: retry });
      actions.push({ keys: ["Enter"], kbd: "Enter", label: "단계 지도", primary: true, run: toMap });
    } else {
      actions.push({ keys: ["r", "Enter"], kbd: "R", label: "다시", primary: true, run: retry });
    }
    this.phase = "result";
    this.result = new ResultView({ title: levelCardTitle(this.level.id, this.level.title), model, best: starsOf(progress, this.level.id), notes, actions, onWorld: (w) => this.viewWorld(w), sound: this.ctx.sound, floorClear: scene !== null, instant: prefersReducedMotion() });
    this.view.append(this.result.root);
    this.result.start();
    // 모서리를 먼저 정하고(모험가 자리를 피해) 그 자리의 카드가 길을 덮는지로 판을 비킨다: 반대로 하면 오른쪽 위에서 잰 뒤 카드가 왼쪽 위로 옮겨 길을 덮어도 다시 재지 않는다
    if (!model.escaped) this.keepFailSpotVisible(trace);
    this.makeRoomForCard();
    this.result.focus();
    this.setStatus("");
    this.root.dataset.result = String(model.earned);
  }

  // ── 재생 ──────────────────────────────────────────────

  private frame(now: number): void {
    if (this.disposed) return;
    this.player.tick((now - this.last) / 1000);
    this.last = now;
    this.stage?.render();
    if (this.phase === "playing") {
      const s = this.player.state();
      if (s.finished && !s.playing) this.showResult(this.player.trace as unknown as Trace);
    }
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  private syncTurn(): void {
    const s = this.player.state();
    const ran = this.player.trace.end.reason !== "pending";
    this.turnChip.textContent = ran ? `턴 ${s.turn} / ${s.total}` : this.level.turnLimit ? `턴 한도 ${this.level.turnLimit}` : "";
    const note = ran ? turnNote(this.player.trace, s.turn) : null;
    this.noteChip.textContent = note?.text ?? "";
    if (note) this.noteChip.dataset.kind = note.kind;
    else delete this.noteChip.dataset.kind;
    const text = this.stage ? mapStateText({ trace: this.player.trace, turn: s.turn, total: s.total, ran, hero: s.hero, turnLimit: this.level.turnLimit }) : "";
    const canvas = this.view.querySelector("[data-role=stage]");
    canvas?.setAttribute("role", "img");
    canvas?.setAttribute("aria-label", text);
    // 연속 재생 중에는 턴마다 읽지 않는다. 멈춰 있을 때 바뀐 상태만 말한다(처음 열 때는 말하지 않는다).
    if (s.playing) this.mapState.textContent = "";
    else if (text !== this.mapSaid && (ran || this.mapSaid !== "")) this.mapState.textContent = text;
    if (!s.playing) this.mapSaid = text;
    this.seek.value = String(s.turn);
    this.root.dataset.turn = String(s.turn);
    this.root.dataset.total = String(s.total);
    this.root.dataset.finished = String(ran && s.finished);
    this.root.dataset.playing = String(s.playing);
    this.syncMark(s.turn);
    this.syncFold(s.playing);
    this.syncStatus();
  }

  /** 편집기는 연속 재생 중에만 접는다. 한 턴·되감기·일시정지·재생 끝·오류·결과에서는 펴서 지금 실행 줄을 보인다. */
  private syncFold(playing: boolean): void {
    const folded = editorFolded(this.phase, playing, !!this.replay);
    if (folded === this.folded) return;
    this.folded = folded;
    this.root.dataset.folded = String(folded);
    this.stage?.setOverview(folded);
  }

  /** 지금 턴을 일으킨 소스 줄을 편집기에서 강조한다(보이는 범위 밖·모르는 줄·0턴은 끈다). */
  private syncMark(turn: number): void {
    const t = turn >= 1 && this.phase !== "idle" && this.phase !== "busy" ? this.player.trace.turns[turn - 1] : undefined;
    const line = t ? toEditorLine(t.line, this.editor.source(), this.editor.shownRange()) : -1;
    this.editor.highlightLine(line > 0 ? line : null);
  }

  // ── 키 ────────────────────────────────────────────────

  private onKey(e: KeyboardEvent): void {
    if (e.defaultPrevented || this.disposed) return;
    if (this.phase === "result") {
      if (this.result?.handleKey(e)) e.preventDefault();
      return;
    }
    if (this.phase === "playing" || this.phase === "stepping") {
      if (e.key === "Enter" && e.ctrlKey && !e.altKey && !e.metaKey) {
        // 재생·한 턴 중의 Ctrl+Enter 는 지금 코드를 처음부터 다시 실행한다(코드 칸에 초점이 없어도)
        e.preventDefault();
        void this.run(this.editor.source());
        return;
      }
      if (isHintOpenKey(e)) {
        // 재생 중에도 힌트 키가 말없이 사라지지 않는다: 아직 잠겼으면 까닭, 열 수 있으면 끝난 뒤에 열 수 있다고
        e.preventDefault();
        const hs = hintState(this.ctx.progress(), this.level.id);
        this.tellPlay(hs.available ? "힌트는 재생이 끝난 뒤에 열 수 있어요" : hintLockedText(hs.fails, hintAfterFails(this.level.id)));
        return;
      }
      const event = playEventOf(e);
      if (event) {
        e.preventDefault();
        this.dispatch(event);
      }
      return;
    }
    if (this.phase === "hint") {
      if (e.key === "Tab" && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        this.hint?.trapTab(e);
      } else if (e.key === "Enter" && document.activeElement instanceof HTMLButtonElement && this.hint?.root.contains(document.activeElement)) {
        // 단추에 초점이 있으면 Enter 는 그 단추가 받는다(다시 부르기·부르기·아직 아니에요·닫기)
      } else if (this.confirmingTeacher && (e.key === "Escape" || e.key === "Enter")) {
        e.preventDefault();
        if (e.key === "Enter") void this.revealNext();
        else this.cancelTeacher();
      } else if (e.key === "Escape" || e.key === "Enter") {
        e.preventDefault();
        this.closeHint();
      } else if (isHintNextKey(e)) {
        e.preventDefault();
        // 확인이 떠 있으면 H 로 건너뛰지 않는다(Enter 로 부르거나 Esc 로 그만둔다)
        if (!this.confirmingTeacher) void this.revealNext();
      }
      return;
    }
    if (this.phase === "busy") {
      // 컴파일·실행이 끝나기 전에 누른 F10 은 끝난 뒤 한 턴 가는 것으로 이어 간다
      if (e.key === "F10" && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        if (!this.stepAfter) {
          this.stepAfter = true;
          this.setStatus(`${this.status.textContent ?? ""} 끝나면 한 턴씩 봐요`.trim());
        } else if (!e.repeat) {
          // 이미 한 턴씩 보기로 정해 둔 채 또 눌렀다: 조용히 버리지 않고 아직 준비 중이라고 알린다
          this.notice.replaceChildren(el("div", "", "준비 중이에요 — 끝나면 한 턴씩 봐요"));
        }
      }
      return;
    }
    if (e.key === "F10") {
      e.preventDefault();
      if (this.replay) this.startStepping(this.replay.trace as ViewTrace);
      else void this.run(this.editor.source(), true);
      return;
    }
    if (isHintOpenKey(e) && this.phase === "idle") {
      e.preventDefault();
      const hs = hintState(this.ctx.progress(), this.level.id);
      if (hs.available) this.openHint();
      else {
        const text = hintLockedText(hs.fails, hintAfterFails(this.level.id)) + (this.diag.hidden ? "" : COMPILE_NOT_COUNTED);
        this.tell(text);
        // 상태 줄 글은 작아서 눌렀는데 아무 일도 없는 것처럼 보인다(#197 5) — 코드 칸 아래에 눈에 띄게도 띄운다
        this.editor.say(text, true);
      }
      return;
    }
    if (e.key === "Escape" && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault();
      this.leaveToMap();
    }
  }

  // ── 힌트 ──────────────────────────────────────────────

  private syncHintKey(): void {
    this.hintButton.hidden = !hintState(this.ctx.progress(), this.level.id).available;
  }

  /** 힌트 화면을 연다. 처음 열 때는 1단계(줄 짚기)가 열린다. */
  private openHint(): void {
    if (this.phase !== "idle" || !hintState(this.ctx.progress(), this.level.id).available) return;
    this.phase = "hint";
    this.editor.blur();
    void this.revealNext(true);
  }

  private async revealNext(first = false): Promise<void> {
    const before = hintState(this.ctx.progress(), this.level.id);
    // 세 번째 힌트는 선생님을 부르는 일이라 한 번 확인을 받는다
    if (before.next === "teacher" && !this.confirmingTeacher) {
      this.confirmingTeacher = true;
      this.renderHint();
      return;
    }
    this.confirmingTeacher = false;
    if (before.next !== null && (!first || before.opened === 0)) {
      try {
        await this.ctx.revealHint(this.level.id);
      } catch (err) {
        // 세션이 끊겼다: 위 알림이 말한다. 힌트는 다시 로그인한 뒤에 연다
        if (!isSessionEnd(err)) throw err;
        if (!this.disposed) this.renderHint();
        return;
      }
      if (before.next === "teacher") callTeacher({ levelId: this.level.id, fails: before.fails });
      if (before.next === "line") void this.askAi();
    } else if (!first && before.opened >= HINT_STEPS.length) {
      await this.recall();
      return;
    } else if (first && before.opened >= 1 && this.aiText === null) {
      void this.askAi();
    }
    if (this.disposed) return;
    this.renderHint();
  }

  /** 강사가 끝낸 호출을 같은 단계에서 다시 올린다. */
  private async recall(): Promise<void> {
    try {
      await this.ctx.recallTeacher(this.level.id);
    } catch (err) {
      if (isSessionEnd(err)) return;
      throw err;
    }
    if (!this.disposed) callTeacher({ levelId: this.level.id, fails: hintState(this.ctx.progress(), this.level.id).fails });
  }

  private async askAi(): Promise<void> {
    const text = await this.ctx.hintProvider.hint({ levelId: this.level.id, source: this.lastSource || this.editor.source(), line: this.pointed?.line ?? null });
    if (this.disposed || text === null || this.phase !== "hint") return;
    this.aiText = text;
    this.renderHint();
  }

  private renderHint(): void {
    const s = hintState(this.ctx.progress(), this.level.id);
    this.hint?.root.remove();
    this.hint = new HintView(hintCards(this.level, s.opened, this.pointed, this.aiText, this.runNotes ? { notes: this.runNotes } : null), s.next !== null, this.confirmingTeacher);
    this.hint.closeButton.onclick = () => this.closeHint();
    if (this.hint.confirmYes) this.hint.confirmYes.onclick = () => void this.revealNext();
    if (this.hint.confirmNo) this.hint.confirmNo.onclick = () => this.cancelTeacher();
    if (this.hint.recallButton) this.hint.recallButton.onclick = () => void this.recall();
    this.view.append(this.hint.root);
    this.hint.focus();
  }

  private cancelTeacher(): void {
    this.confirmingTeacher = false;
    this.renderHint();
  }

  private closeHint(): void {
    this.confirmingTeacher = false;
    this.hint?.root.remove();
    this.hint = null;
    this.phase = "idle";
    this.editor.focus();
  }

  /** 창이 좁아져 안내가 뜨는 동안: 키 감시와 그림 갱신을 멈추고 코드·결과는 그대로 둔다. */
  park(): void {
    cancelAnimationFrame(this.raf);
    document.removeEventListener("keydown", this.onKeyBound);
  }

  resume(): void {
    if (this.disposed) return;
    document.addEventListener("keydown", this.onKeyBound);
    this.last = performance.now();
    this.stage?.invalidate();
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    document.removeEventListener("keydown", this.onKeyBound);
    this.stage?.dispose();
  }
}

/** 재생·멈춤·한 턴 단계에서 이 키가 일으키는 입력. */
function playEventOf(e: KeyboardEvent): PlayEvent | null {
  if (e.ctrlKey || e.altKey || e.metaKey) return null;
  switch (e.key) {
    case " ": return { type: "toggle" };
    case "Enter": return { type: "skip" };
    case "F10": return { type: "forward" };
    case "F9": return { type: "back" };
    case "Escape": return { type: "cancel" };
    default: return null;
  }
}

function levelLabelOf(n: number): string {
  return levelLabel(levelNumberId(n));
}
