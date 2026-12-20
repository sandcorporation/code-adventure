// 강사 화면: 한 반의 진도·별·힌트·지금 단계와 손든 학생. 서버에 몇 초마다 다시 묻는다(새로고침 없이 갱신).
import type { ClassProgress, ClassSettings, ClassStudent, Classroom } from "../admin/api.ts";
import { CLASS_HEADS, callLevelLabel, chapterPercent, currentLabel, gaugeLabel, hintLabel, statusOf, summarize, type ClassPort } from "./class-progress.ts";
import { el, isTyping, keyHint } from "./dom.ts";
import type { AppContext, Screen } from "./screen.ts";

/** 서버에 다시 묻는 간격(밀리초). */
export const CLASS_POLL_MS = 3000;

export class ClassScreen implements Screen {
  readonly root = el("section", "screen classview");
  private readonly box = el("div", "tbox");
  private readonly head = el("div", "classhead");
  private readonly eyebrow = el("div", "eyebrow");
  /** 행마다 그릴 때의 모양(고른 표시·탭 자리를 붙이기 전). 같으면 그 행을 그대로 둔다 */
  private readonly shapes = new WeakMap<HTMLElement, string>();
  private readonly kpis = el("div", "kpis");
  private readonly body = el("tbody");
  private readonly error = el("div", "form-error");
  /** 낭독기용 알림 영역: 새 호출·끝낸 호출을 말한다(눈에는 안 보인다) */
  private readonly live = el("div", "sr-only");
  private readonly empty = el("div", "dim");
  private readonly picker = el("select", "btn");
  /** 이 반의 소리 켜고 끄기(반 설정). 설정을 읽은 뒤에야 보인다 */
  private readonly soundBtn = el("button", "btn");
  private soundOn = true;
  private readonly onKey = (e: KeyboardEvent) => this.key(e);
  private classrooms: Classroom[] = [];
  private classroom: Classroom | null = null;
  private students: ClassStudent[] = [];
  private selected: number | null = null;
  /** 처음 읽은 뒤인가(처음 읽은 호출은 새 소식이 아니다) */
  private loaded = false;
  /** 다시 그린 뒤 초점을 줄 학생(끝내기 단추가 사라져도 초점이 body 로 떨어지지 않게) */
  private focusAfter: number | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private disposed = false;
  /** 세션이 끊겨 읽기를 멈췄는가(#175): 알림·로그인 길은 앱이 한 곳에서 보인다 */
  private ended = false;

  constructor(
    private readonly ctx: AppContext,
    private readonly port: ClassPort,
    private readonly wanted?: number,
  ) {
    this.error.setAttribute("role", "alert");
    this.error.dataset.role = "class-error";
    this.live.setAttribute("role", "status");
    this.live.setAttribute("aria-live", "polite");
    this.live.setAttribute("aria-atomic", "true");
    this.live.dataset.role = "class-live";
    this.empty.dataset.role = "class-empty";
    this.picker.setAttribute("aria-label", "반");
    this.picker.hidden = true;
    this.picker.onchange = () => this.ctx.go({ name: "class", id: Number(this.picker.value) });
    this.soundBtn.type = "button";
    this.soundBtn.hidden = true;
    this.soundBtn.dataset.role = "class-sound";
        this.soundBtn.onclick = () => void this.toggleSound();

    const table = el("table");
    // 행을 고르면(aria-selected) 낭독기가 「선택됨」으로 읽도록 격자로 둔다
    table.setAttribute("role", "grid");
    table.setAttribute("aria-label", "반 학생 진도");
    const heads = el("tr");
    for (const h of CLASS_HEADS) heads.append(el("th", "", h));
    const thead = el("thead");
    thead.append(heads);
    table.append(thead, this.body);
    this.head.append(this.eyebrow, el("h1", "", "오늘 수업"), this.picker, this.soundBtn);
    this.box.append(this.head, this.kpis, this.error, this.live, table, this.empty, this.footer());
    this.root.append(this.box);
    ctx.setCrumb("반 진도");
    document.addEventListener("keydown", this.onKey);
    void this.start();
  }

  private footer(): HTMLElement {
    const foot = el("div", "foot");
    foot.append(keyHint(["↑", "↓"], "학생"), keyHint(["C"], "호출 끝내기"));
    return foot;
  }

  private async start(): Promise<void> {
    try {
      this.classrooms = await this.port.classrooms();
    } catch (e) {
      this.fail(e);
      return;
    }
    if (this.disposed || this.ended) return;
    this.classroom = this.classrooms.find((c) => c.id === this.wanted) ?? this.classrooms[0] ?? null;
    if (!this.classroom) {
      this.empty.textContent = "맡은 반이 없어요";
      return;
    }
    if (this.classrooms.length > 1) {
      this.picker.replaceChildren(...this.classrooms.map((c) => new Option(c.name, String(c.id))));
      this.picker.value = String(this.classroom.id);
      this.picker.hidden = false;
    }
    void this.loadSettings(this.classroom.id);
    await this.refresh();
  }

  private paintSound(): void {
    this.soundBtn.textContent = this.soundOn ? "반 소리 켬" : "반 소리 끔";
    this.soundBtn.setAttribute("aria-pressed", String(this.soundOn));
    this.soundBtn.hidden = false;
  }

  private async loadSettings(id: number): Promise<void> {
    try {
      const s = await this.port.settings(id);
      if (this.disposed || this.classroom?.id !== id) return;
      this.soundOn = s.sound;
      this.paintSound();
    } catch (e) {
      this.fail(e);
    }
  }

  /** 이 반의 소리를 켜거나 끈다. 서버가 받아야 단추가 바뀐다 */
  private async toggleSound(): Promise<void> {
    if (!this.classroom || this.ended) return;
    try {
      const s: ClassSettings = await this.port.setSettings(this.classroom.id, { sound: !this.soundOn });
      if (this.disposed) return;
      this.error.textContent = "";
      this.soundOn = s.sound;
      this.paintSound();
    } catch (e) {
      this.fail(e);
    }
  }

  /** 반 진도를 다시 읽어 그리고 다음 읽기를 건다. */
  private async refresh(): Promise<void> {
    if (this.disposed || !this.classroom) return;
    try {
      const data = await this.port.progress(this.classroom.id);
      if (this.disposed) return;
      this.error.textContent = "";
      this.render(data);
    } catch (e) {
      this.fail(e);
    }
    if (!this.disposed && !this.ended) this.timer = setTimeout(() => void this.refresh(), CLASS_POLL_MS);
  }

  private fail(e: unknown): void {
    if (this.disposed) return;
    if (this.ctx.sessionEnded(e)) {
      // 세션이 끊겼다: 다시 읽지 않는다. 마지막으로 읽은 표는 흐리게 남긴다
      this.ended = true;
      clearTimeout(this.timer);
      this.error.textContent = "";
      this.root.dataset.ended = "true";
      return;
    }
    this.error.textContent = e instanceof Error ? e.message : "서버에 닿지 않아요";
  }

  private render(data: ClassProgress): void {
    const before = this.students;
    const focus = this.focusedInBody();
    this.students = data.students;
    if (this.selected !== null && !data.students.some((s) => s.id === this.selected)) this.selected = null;
    const sum = summarize(data.students);

    this.ctx.setCrumb(data.classroom.name);
    this.eyebrow.textContent = `${data.classroom.name} · 학생 ${data.students.length}명`;

    this.kpis.replaceChildren(
      this.kpi(String(sum.calls), "선생님 호출", sum.calls > 0, "calls"),
      this.kpi(sum.middle ?? "—", "반 중간 진도", false, "middle"),
      this.kpi(`${sum.stuck}명`, "한 문제 3번 이상 실패", false, "stuck"),
      this.kpi(sum.fullStarPercent === null ? "—" : `${sum.fullStarPercent}%`, "★3 단계 비율", false, "full"),
    );

    this.reconcileRows(data.students);
    this.syncSelection();
    this.empty.textContent = data.students.length === 0 ? "이 반에 학생이 없어요" : "";
    if (this.loaded) this.announce(before, data.students);
    this.loaded = true;
    this.restoreFocus(focus);
  }

  /** 행을 다시 그리기 전에 초점이 어느 학생의 행·단추에 있었는가. */
  private focusedInBody(): { id: number; button: boolean; at: HTMLElement } | null {
    const a = document.activeElement;
    if (!(a instanceof HTMLElement) || !this.body.contains(a)) return null;
    const id = Number(a.closest<HTMLElement>("tr")?.dataset.student);
    return Number.isFinite(id) ? { id, button: a.matches("button"), at: a } : null;
  }

  /**
   * 행을 바뀐 것만 고친다. 같은 학생의 행이 그대로면 그 요소를 두고(초점도 낭독도 되풀이되지 않는다),
   * 달라졌으면 새 행으로 바꾸고, 없어진 학생의 행은 지운다. 순서가 바뀐 행만 옮긴다.
   */
  private reconcileRows(students: ClassStudent[]): void {
    const old = new Map<number, HTMLElement>();
    for (const tr of Array.from(this.body.rows)) old.set(Number(tr.dataset.student), tr);
    const next = students.map((s) => {
      const fresh = this.row(s);
      const shape = fresh.outerHTML;
      const prev = old.get(s.id);
      if (prev && this.shapes.get(prev) === shape) return prev;
      this.shapes.set(fresh, shape);
      return fresh;
    });
    next.forEach((tr, i) => {
      if (this.body.children[i] !== tr) this.body.insertBefore(tr, this.body.children[i] ?? null);
    });
    while (this.body.children.length > next.length) this.body.lastElementChild?.remove();
  }

  /** 고른 행 표시(aria-selected)와 탭 자리(고른 행, 없으면 첫 행)를 맞춘다. 값이 같으면 건드리지 않는다. */
  private syncSelection(): void {
    Array.from(this.body.rows).forEach((tr, i) => {
      const mine = tr.dataset.student === String(this.selected);
      if (mine !== (tr.getAttribute("aria-selected") === "true")) {
        if (mine) tr.setAttribute("aria-selected", "true");
        else tr.removeAttribute("aria-selected");
      }
      const tab = mine || (this.selected === null && i === 0) ? 0 : -1;
      if (tr.tabIndex !== tab) tr.tabIndex = tab;
    });
  }

  /** 다시 그린 행에 초점을 되돌린다(행이 새로 만들어져도, 호출이 끝나 위치가 바뀌어도 그 학생을 따라간다). */
  private restoreFocus(before: { id: number; button: boolean } | null): void {
    const id = this.focusAfter ?? before?.id ?? null;
    this.focusAfter = null;
    if (id === null) return;
    const tr = this.body.querySelector<HTMLElement>(`tr[data-student="${id}"]`);
    if (!tr) return;
    const button = before?.button && before.id === id ? tr.querySelector<HTMLElement>("button") : null;
    const target = button ?? tr;
    // 초점이 이미 거기 있으면 다시 걸지 않는다(걸면 낭독기가 같은 행을 또 읽는다)
    if (document.activeElement !== target) target.focus({ preventScroll: true });
  }

  /** 새 호출·끝난 호출을 알림 영역에 쓴다(낭독기가 읽는다). */
  private announce(before: ClassStudent[], now: ClassStudent[]): void {
    const was = new Map(before.map((s) => [s.id, s]));
    const lines: string[] = [];
    for (const s of now) {
      const prev = was.get(s.id);
      if (s.call && !prev?.call) lines.push(`${s.displayName} 학생이 선생님을 불렀어요 · ${callLevelLabel(s)?.text ?? currentLabel(s, this.ctx.catalog)}`);
      else if (!s.call && prev?.call) lines.push(`${s.displayName} 호출을 끝냈어요 · ${statusOf(s).text}`);
    }
    if (lines.length) this.live.replaceChildren(el("div", "", lines.join(". ")));
  }

  private kpi(value: string, label: string, alert: boolean, key: string): HTMLElement {
    const k = el("div", alert ? "kpi alert" : "kpi");
    k.dataset.kpi = key;
    k.append(el("b", "", value), el("span", "", label));
    return k;
  }

  private row(s: ClassStudent): HTMLElement {
    const status = statusOf(s);
    const tr = el("tr", s.call ? "raise" : "");
    tr.dataset.student = String(s.id);
    tr.dataset.status = status.kind;
    // 탭 자리·고른 표시는 syncSelection 이 붙인다(행을 비교할 때 섞이지 않게)
    tr.onclick = () => this.select(s.id);

    const bar = el("div", "bar");
    const fill = el("i");
    fill.style.width = `${chapterPercent(s)}%`;
    bar.append(fill);
    const chapter = el("td");
    const gauge = el("div", "gauge");
    const gaugeName = gaugeLabel(s);
    gauge.title = gaugeName.text;
    gauge.setAttribute("role", "img");
    gauge.setAttribute("aria-label", gaugeName.aria);
    gauge.append(bar, el("span", "dim", `★ ${s.stars}`));
    chapter.append(gauge);

    const state = el("td");
    if (s.call) {
      const pill = el("span", "pill", status.text);
      pill.dataset.role = "call-pill";
      const end = el("button", "btn small", "끝내기");
      end.type = "button";
      end.dataset.role = "end-call";
      end.setAttribute("aria-label", `${s.displayName} 호출 끝내기`);
      end.onclick = (e) => {
        e.stopPropagation();
        void this.endCall(s.id);
      };
      const where = callLevelLabel(s);
      if (where) {
        const at = el("span", where.moved ? "dim moved" : "dim", ` ${where.text}`);
        at.dataset.role = "call-level";
        if (where.moved) at.dataset.moved = "true";
        state.append(pill, at, end);
      } else state.append(pill, end);
    } else {
      state.textContent = status.text;
    }

    const name = el("td", "", s.displayName);
    const now = el("td", "", currentLabel(s, this.ctx.catalog));
    now.dataset.role = "current";
    tr.append(name, now, chapter, el("td", "", String(s.current?.fails ?? 0)), el("td", "", hintLabel(s)), state);
    return tr;
  }

  private select(id: number): void {
    this.selected = id;
    this.syncSelection();
    // 고른 행으로 초점을 옮긴다: 낭독기가 그 행(선택됨)을 읽는다
    const tr = this.body.querySelector<HTMLElement>(`tr[data-student="${id}"]`);
    if (tr && document.activeElement !== tr) tr.focus({ preventScroll: false });
  }

  /** 호출을 끝내고(손을 내리고) 바로 다시 읽는다. */
  private async endCall(userId: number): Promise<void> {
    if (!this.classroom || this.ended) return;
    this.selected = userId;
    this.focusAfter = userId;
    try {
      await this.port.endCall(this.classroom.id, userId);
      this.error.textContent = "";
    } catch (e) {
      this.fail(e);
    }
    if (this.ended) return;
    clearTimeout(this.timer);
    await this.refresh();
  }

  private key(e: KeyboardEvent): void {
    if (e.ctrlKey || e.altKey || e.metaKey || isTyping(e.target) || this.students.length === 0) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const at = this.students.findIndex((s) => s.id === this.selected);
      const next = e.key === "ArrowDown" ? Math.min(this.students.length - 1, at + 1) : Math.max(0, at < 0 ? 0 : at - 1);
      this.select(this.students[next].id);
    } else if (e.key === "c" || e.key === "C") {
      const s = this.students.find((x) => x.id === this.selected);
      if (s?.call) {
        e.preventDefault();
        void this.endCall(s.id);
      }
    }
  }

  focus(): void {}

  dispose(): void {
    this.disposed = true;
    clearTimeout(this.timer);
    document.removeEventListener("keydown", this.onKey);
  }
}
