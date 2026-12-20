// 결과 화면: 별 셋, 빠진 이유 한 줄, 다음 동작(키). 단계 화면 위에 덮인다.
// 동작(ResultAction)은 목록이다 — 숨은 던전 열림 알림·들어가기(#15)는 notes 와 actions 에 줄을 더해 붙인다.
import { el, kbd, starGlyph, starNames, starRow } from "./dom.ts";
import { isHintNextKey } from "./keys.ts";
import type { SoundSink } from "../sound.ts";
import { endSentence, revealPlan, type ResultModel } from "./result.ts";

export interface ResultAction {
  /** 이 동작을 부르는 `KeyboardEvent.key` 들(글자는 소문자) */
  keys: string[];
  /** 버튼에 보이는 키 이름 */
  kbd: string;
  label: string;
  primary?: boolean;
  run(): void;
}

export interface ResultViewOptions {
  /** `1-1 · 첫 걸음` */
  title: string;
  model: ResultModel;
  /** 이 단계의 최고 기록(이번 실행을 합친 것). 이번 결과와 갈라 보인다 */
  best?: Record<"escape" | "treasure" | "code", boolean>;
  /** 결과 아래에 덧붙는 알림 줄(열림 소식 등) */
  notes?: string[];
  actions: ResultAction[];
  /** 놓친 판 이름을 눌렀을 때(없으면 이름은 글자일 뿐이다) */
  onWorld?: (name: string) => void;
  /** 놓친 판 하나를 보는 카드: 별·최고 기록 줄 없이 `data-screen="world"` */
  world?: boolean;
  /** 별이 채워질 때 소리를 낼 곳(없으면 소리 없이 채워진다) */
  sound?: SoundSink;
  /** 이 결과로 층을 깼다: 별을 다 채운 뒤 층 깨는 소리 */
  floorClear?: boolean;
  /** 움직임 줄이기: 별을 한꺼번에 채운다(소리는 차례대로) */
  instant?: boolean;
  /** 시험이 시계를 바꿔 끼운다 */
  schedule?: (fn: () => void, ms: number) => unknown;
  cancel?: (handle: unknown) => void;
}

export class ResultView {
  readonly root = el("div", "overlay on");
  private readonly actions: ResultAction[];
  private readonly opts: ResultViewOptions;
  private timers: unknown[] = [];

  constructor(opts: ResultViewOptions) {
    this.actions = opts.actions;
    this.opts = opts;
    this.root.dataset.screen = opts.world ? "world" : "result";
    this.root.setAttribute("role", "dialog");
    this.root.setAttribute("aria-modal", "true");
    this.root.setAttribute("aria-label", opts.world ? "놓친 판" : "결과");
    this.root.tabIndex = -1;

    const card = el("div", "card");
    card.append(el("h3", "", opts.title));
    if (!opts.world) {
      const big = starRow(opts.model.stars, "bigstars");
      // 깬 것과 0점이 같은 「★★★」 글로 읽히지 않게: 개수와 받은 별 이름을 말한다
      // 받은 별은 차례가 올 때까지 `pending`(빈 별 모양) — start() 가 하나씩 `filled` 로 채운다. 글자·접근성 이름은 처음부터 최종 결과다
      big.querySelectorAll<HTMLElement>(".on").forEach((s) => {
        s.dataset.fill = "pending";
        s.textContent = starGlyph(false);
      });
      big.setAttribute("aria-label", opts.model.earned > 0 ? `이번 결과 별 ${opts.model.earned}개 · ${starNames(opts.model.stars)}` : "이번 결과 별 0개");
      const now = el("div", "this-run");
      now.dataset.role = "this-run";
      now.append(el("span", "tag", "이번"), big);
      card.append(now);
    }
    if (opts.best && !opts.world) {
      const rec = el("div", "best-run");
      rec.dataset.role = "best-run";
      const stars = starRow(opts.best, "beststars");
      stars.setAttribute("aria-label", `최고 기록 ${stars.getAttribute("aria-label")}`);
      rec.append(el("span", "tag", "최고 기록"), stars);
      card.append(rec);
    }

    const rows = el("div", "rows");
    const clued = new Set(opts.model.rows.flatMap((r) => r.clue?.names ?? []));
    for (const r of opts.model.rows) {
      const row = el("div", `row ${r.kind}`);
      row.dataset.kind = r.kind;
      if (r.star) row.dataset.star = r.star;
      if (r.kind === "ok") {
        // 받은 별의 ✓ 는 그 별이 채워질 때 켜진다(#203 2): 별이 채워지는 동안 ✓ 줄이 먼저 다 켜져 있으면 「이번 ★☆☆」 아래 ✓ 세 줄이 되어 최고 기록과 헷갈린다
        row.append(el("span", "mark", opts.world ? "✓" : "○"));
        if (!opts.world) row.dataset.fill = "pending";
      }
      if (r.clue) {
        // 판 이름은 칩 하나로만: 이름을 칩으로 쓰고 설명은 이름 없이 그 뒤에 붙인다(칩 뒤에 같은 이름이 글로 되풀이되지 않게)
        row.append(this.worldChips(r.clue.names), endSentence(` · ${r.clue.text}`));
        rows.append(row);
        continue;
      }
      // 탈출 줄: 설명 줄에 이름이 이미 칩으로 선 판은 여기서 뺀다. 보물 줄은 어느 판에서 놓쳤는지를 그대로 보인다
      const shown = r.star === "escape" ? r.worlds?.filter((w) => !clued.has(w)) : r.worlds;
      // 칩이 그려지는 줄은 칩이 문장 끝이다(칩 뒤에 낭독용 마침표). 칩이 하나도 안 그려지면 글이 문장 끝이다(#207 2: 마침표 조건이 칩 목록과 다른 값을 보고 있었다)
      if (shown?.length) row.append(r.text, this.worldChips(shown), el("span", "sr-only", "."));
      else row.append(endSentence(r.text));
      rows.append(row);
    }
    for (const n of opts.notes ?? []) rows.append(el("div", "row note", endSentence(n)));
    card.append(rows);

    const act = el("div", "act");
    for (const a of opts.actions) {
      const b = el("button", `btn${a.primary ? " primary" : ""}`);
      b.type = "button";
      b.append(`${a.label} `, kbd(a.kbd));
      b.onclick = () => a.run();
      act.append(b);
    }
    card.append(act);
    this.root.append(card);
  }

  private worldChips(names: string[]): HTMLElement {
    const worlds = el("span", "worlds");
    for (const w of names) {
      const chip = this.opts.onWorld ? el("button", "world") : el("span", "world");
      chip.append(w);
      chip.dataset.world = w;
      if (chip instanceof HTMLButtonElement) {
        chip.type = "button";
        chip.onclick = () => this.opts.onWorld?.(w);
      }
      worlds.append(chip);
    }
    return worlds;
  }

  /**
   * 결과 카드가 화면에 오른 뒤 부른다: 별을 하나씩 채우고 소리를 낸다. 카드가 화면에서 빠지면 멈춘다.
   * 별 셋을 받는 결과도 카드가 선 뒤 1.1초(REVEAL_FIRST_MS + 2 × REVEAL_STEP_MS)쯤 지나야 ★★★ 가 된다: 그 사이에 읽으면 ★★☆ 와 「○ 11줄 이하」 로 보인다.
   * 판정이 늦거나 옛 코드로 센 것이 아니다 — 실행은 Ctrl+Enter 를 누른 때의 칸 글(Editor.source())로 컴파일·판정하고, 접근성 이름(aria-label)은 처음부터 최종 결과다(#207 4).
   */
  start(): void {
    this.stop();
    if (this.opts.world) return;
    const schedule = this.opts.schedule ?? ((fn, ms) => setTimeout(fn, ms));
    for (const step of revealPlan(this.opts.model, this.opts.floorClear === true)) {
      this.timers.push(
        schedule(() => {
          if (!this.root.isConnected) return;
          if (step.fill) this.fillStar(step.fill);
          if (step.sound) this.opts.sound?.play(step.sound);
        }, step.atMs),
      );
    }
    // 움직임 줄이기: 별은 바로 다 채운다
    if (this.opts.instant) for (const k of ["escape", "treasure", "code"] as const) this.fillStar(k);
  }

  /** 아직 안 채운 일정을 거둔다. */
  stop(): void {
    const cancel = this.opts.cancel ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>));
    for (const h of this.timers) cancel(h);
    this.timers = [];
  }

  private fillStar(kind: string): void {
    const star = this.root.querySelector<HTMLElement>(`.this-run [data-star="${kind}"][data-fill]`);
    if (!star) return;
    star.setAttribute("data-fill", "filled");
    star.textContent = starGlyph(true);
    const row = this.root.querySelector<HTMLElement>(`.row.ok[data-star="${kind}"][data-fill]`);
    if (row) {
      row.dataset.fill = "filled";
      const mark = row.querySelector(".mark");
      if (mark) mark.textContent = "✓";
    }
  }

  /** 초점을 창 안으로: 으뜸 동작 단추(Enter 가 누르는 것)에, 없으면 첫 단추에, 단추가 없으면 창에. 이미 창 안에 있으면 그대로 둔다. */
  focus(): void {
    if (this.root.contains(document.activeElement)) return;
    const target = this.root.querySelector<HTMLElement>("button.primary:not([disabled])") ?? this.root.querySelector<HTMLElement>("button:not([disabled])") ?? this.root;
    target.focus({ preventScroll: true });
  }

  /** Tab · Shift+Tab 은 창 안(단추들)에서만 돈다. 창 자체(초점 -1)에서 시작하면 첫/끝 단추로 간다. */
  private trapTab(e: KeyboardEvent): boolean {
    const items = Array.from(this.root.querySelectorAll<HTMLElement>("button:not([disabled])"));
    if (!items.length) {
      this.root.focus({ preventScroll: true });
      return true;
    }
    const at = items.indexOf(document.activeElement as HTMLElement);
    const next = at < 0 ? (e.shiftKey ? items.length - 1 : 0) : (at + (e.shiftKey ? items.length - 1 : 1)) % items.length;
    items[next].focus();
    return true;
  }

  /** 맞는 동작이 있으면 실행하고 true. */
  handleKey(e: KeyboardEvent): boolean {
    if (e.key === "Tab" && !e.ctrlKey && !e.altKey && !e.metaKey) return this.trapTab(e);
    // 힌트는 어디서나 Alt+H 로 적혀 있다(여기서는 H 만 눌러도 된다)
    if (isHintNextKey(e)) {
      const hint = this.actions.find((a) => a.keys.includes("h"));
      if (!hint) return false;
      if (!e.repeat) hint.run();
      return true;
    }
    if (e.ctrlKey || e.altKey || e.metaKey) return false;
    // 단추(놓친 판 이름 포함)에 초점이 있으면 Enter·Space 는 그 단추가 받는다(브라우저가 누른 것으로 친다). 꾹 누름은 삼킨다
    if ((e.key === "Enter" || e.key === " ") && document.activeElement instanceof HTMLButtonElement && this.root.contains(document.activeElement)) return e.repeat;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const hit = this.actions.find((a) => a.keys.includes(key));
    if (!hit) return false;
    if (!e.repeat) hit.run();
    return true;
  }
}
