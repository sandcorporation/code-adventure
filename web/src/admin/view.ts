import { classroomCountLabel } from "./counts";
import { api, ApiError, type Account, type Classroom, type Role } from "./api";
import { parsePaste } from "./paste";
import { isSessionEnd, sessionEndText } from "./session-end";

type Attrs = Record<string, string | boolean | ((e: Event) => void)>;

function h(tag: string, attrs: Attrs = {}, ...kids: (Node | string | null)[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (typeof v === "boolean") el.toggleAttribute(k, v);
    else el.setAttribute(k, v);
  }
  for (const kid of kids) if (kid !== null) el.append(kid);
  return el;
}

const ROLE_LABEL: Record<Role, string> = { ACADEMY_ADMIN: "관리자", INSTRUCTOR: "강사", STUDENT: "학생" };
const msg = (e: unknown) => (e instanceof ApiError ? e.message : "서버에 닿지 않는다");

type Tab = "classrooms" | "students" | "instructors";

/** 학원 관리자 화면. 로그인 → 반·학생·강사 탭. */
export class AdminView {
  readonly root = h("div", { class: "adm" });
  private me: Account | null = null;
  private academyName = "";
  private classrooms: Classroom[] = [];
  private accounts: Account[] = [];
  private membership = new Map<number, number[]>(); // 반 id → 구성원 id
  private tab: Tab = "classrooms";
  private selected: number | null = null;
  private notice = "";
  private pasteText = "";
  private pasteRoom = "";
  private pwFor: Account | null = null;
  private sessionEnded = false;
  private brand: string;

  constructor(brand: string) {
    this.brand = brand;
  }

  async start(): Promise<void> {
    try {
      this.me = await api.session();
    } catch {
      this.me = null;
    }
    await this.enter();
  }

  private async enter(): Promise<void> {
    if (this.me?.role === "ACADEMY_ADMIN") await this.reload();
    this.render();
  }

  private async reload(): Promise<void> {
    const [academy, classrooms, accounts] = await Promise.all([api.academy(), api.classrooms(), api.accounts()]);
    this.academyName = academy.name;
    this.classrooms = classrooms;
    this.accounts = accounts;
    const lists = await Promise.all(classrooms.map((c) => api.members(c.id)));
    this.membership = new Map(classrooms.map((c, i) => [c.id, lists[i].map((a) => a.id)]));
    if (this.selected !== null && !classrooms.some((c) => c.id === this.selected)) this.selected = null;
  }

  private render(): void {
    if (!this.me) this.root.replaceChildren(this.loginForm());
    else if (this.me.role !== "ACADEMY_ADMIN") this.root.replaceChildren(this.topbar(), h("main", { class: "adm-main" }, this.plain()));
    else this.root.replaceChildren(this.topbar(), this.body());
    if (this.me && this.pwFor) this.root.append(this.passwordDialog(this.pwFor));
  }

  private pwOpener(a: Account): HTMLElement | null {
    return Array.from(this.root.querySelectorAll<HTMLElement>("button")).find((b) => b.getAttribute("aria-label") === `비밀번호 다시 정하기 · ${a.displayName}`) ?? null;
  }

  private closePassword(): void {
    const a = this.pwFor;
    this.pwFor = null;
    this.render();
    if (a) this.pwOpener(a)?.focus();
  }

  /** 비밀번호 다시 정하기: 가려진 입력칸이 든 앱 안 대화창. Esc 로 닫고, Tab 은 창 안에서만 돈다. */
  private passwordDialog(a: Account): HTMLElement {
    const input = h("input", { type: "password", name: "newPassword", autocomplete: "new-password" }) as HTMLInputElement;
    const error = h("p", { class: "adm-error", role: "alert", hidden: true });
    const cancel = h("button", { type: "button", class: "adm-btn", onclick: () => this.closePassword() }, "취소");
    const submit = h("button", { type: "submit", class: "adm-btn primary" }, "다시 정하기");
    const form = h(
      "form",
      {
        class: "adm-card adm-dialog-card",
        novalidate: true,
        onsubmit: async (e) => {
          e.preventDefault();
          if (input.value.length < 8) {
            error.textContent = "비밀번호는 8자 이상이어야 한다";
            error.hidden = false;
            input.focus();
            return;
          }
          try {
            await api.setPassword(a.id, input.value);
          } catch (err) {
            if (this.endSession(err)) return;
            error.textContent = msg(err);
            error.hidden = false;
            input.focus();
            return;
          }
          this.notice = "비밀번호를 다시 정했다";
          this.pwFor = null;
          try {
            await this.reload();
          } catch {
            /* 목록은 다음 동작에서 다시 읽는다 */
          }
          this.render();
          this.pwOpener(a)?.focus();
        },
      },
      h("h2", { id: "adm-pw-title" }, `${a.displayName} 비밀번호 다시 정하기`),
      h("label", {}, "새 비밀번호(8자 이상)", input),
      error,
      h("div", { class: "adm-row" }, cancel, submit),
    );
    const dlg = h(
      "div",
      {
        class: "adm-dialog",
        role: "dialog",
        "aria-modal": "true",
        "aria-labelledby": "adm-pw-title",
        onkeydown: (e) => {
          const k = e as KeyboardEvent;
          if (k.key === "Escape") {
            k.preventDefault();
            this.closePassword();
          } else if (k.key === "Tab") {
            const items = Array.from(dlg.querySelectorAll<HTMLElement>("input, button:not([disabled])"));
            const at = items.indexOf(document.activeElement as HTMLElement);
            const next = at < 0 ? (k.shiftKey ? items.length - 1 : 0) : (at + (k.shiftKey ? items.length - 1 : 1)) % items.length;
            k.preventDefault();
            items[next].focus();
          }
        },
      },
      form,
    );
    queueMicrotask(() => input.focus());
    return dlg;
  }

  private async run(action: () => Promise<unknown>, done = ""): Promise<void> {
    try {
      await action();
      this.notice = done;
      await this.reload();
    } catch (e) {
      if (this.endSession(e)) return;
      this.notice = msg(e);
    }
    this.render();
  }

  /** 로그인한 채로 401 을 받았다 = 비밀번호가 바뀌었거나 계정이 꺼져 세션이 끊겼다. 로그인 화면으로 돌아간다. */
  private endSession(e: unknown): boolean {
    if (!this.me || !isSessionEnd(e)) return false;
    this.me = null;
    this.pwFor = null;
    this.sessionEnded = true;
    this.render();
    return true;
  }

  // ---- 로그인 ----

  private loginForm(): HTMLElement {
    const error = h("p", { class: "adm-error", role: "alert", hidden: true });
    if (this.sessionEnded) {
      this.sessionEnded = false;
      // 화면에 붙은 뒤에 채워야 낭독기가 알림으로 읽는다
      queueMicrotask(() => {
        error.textContent = sessionEndText(false);
        error.hidden = false;
      });
    }
    const username = h("input", { name: "username", autocomplete: "username", required: true }) as HTMLInputElement;
    const password = h("input", { name: "password", type: "password", autocomplete: "current-password", required: true }) as HTMLInputElement;
    const form = h(
      "form",
      {
        class: "adm-card adm-login",
        onsubmit: async (e) => {
          e.preventDefault();
          try {
            this.me = await api.login(username.value, password.value);
            await this.enter();
          } catch (err) {
            error.textContent = err instanceof ApiError && err.status === 401 ? "아이디나 비밀번호가 맞지 않는다" : msg(err);
            error.hidden = false;
          }
        },
      },
      h("h1", {}, this.brand),
      h("label", {}, "아이디", username),
      h("label", {}, "비밀번호", password),
      error,
      h("button", { type: "submit", class: "adm-btn primary" }, "로그인"),
    );
    return h("main", { class: "adm-center" }, form);
  }

  private plain(): HTMLElement {
    const me = this.me as Account;
    return h("section", { class: "adm-card adm-me" }, h("h1", {}, me.displayName), h("p", {}, `${ROLE_LABEL[me.role]} · ${me.username}`));
  }

  private topbar(): HTMLElement {
    const me = this.me as Account;
    return h(
      "header",
      { class: "adm-top" },
      h("strong", {}, this.brand),
      this.academyName ? h("span", { class: "adm-tag" }, this.academyName) : null,
      h("span", { class: "adm-grow" }),
      h("span", { class: "adm-dim", "data-testid": "me" }, `${me.displayName} · ${ROLE_LABEL[me.role]}`),
      h(
        "button",
        {
          class: "adm-btn",
          onclick: async () => {
            await api.logout().catch(() => undefined);
            this.me = null;
            this.render();
          },
        },
        "로그아웃",
      ),
    );
  }

  // ---- 관리자 ----

  private body(): HTMLElement {
    const tabs: [Tab, string][] = [
      ["classrooms", "반"],
      ["students", "학생"],
      ["instructors", "강사"],
    ];
    const nav = h(
      "nav",
      { class: "adm-tabs", role: "tablist" },
      ...tabs.map(([id, label]) =>
        h(
          "button",
          {
            role: "tab",
            class: "adm-tab",
            "aria-selected": String(this.tab === id),
            onclick: () => {
              this.tab = id;
              this.notice = "";
              this.render();
            },
          },
          label,
        ),
      ),
    );
    const content = this.tab === "classrooms" ? this.classroomsPane() : this.accountsPane(this.tab === "students" ? "STUDENT" : "INSTRUCTOR");
    return h("main", { class: "adm-main" }, nav, h("p", { class: "adm-notice", role: "status", "data-testid": "notice" }, this.notice), content);
  }

  private classroomName(id: number): string {
    return this.classrooms.find((c) => c.id === id)?.name ?? "";
  }

  private classesOf(userId: number): string {
    return this.classrooms
      .filter((c) => this.membership.get(c.id)?.includes(userId))
      .map((c) => c.name)
      .join(", ");
  }

  private classroomsPane(): HTMLElement {
    const name = h("input", { name: "classroom-name", required: true }) as HTMLInputElement;
    const create = h(
      "form",
      {
        class: "adm-row",
        onsubmit: (e) => {
          e.preventDefault();
          const value = name.value.trim();
          if (!value) return;
          void this.run(async () => {
            this.selected = (await api.createClassroom(value)).id;
          }, `반 「${value}」을 만들었다`);
        },
      },
      h("label", {}, "반 이름", name),
      h("button", { type: "submit", class: "adm-btn primary" }, "반 만들기"),
    );
    const list = h(
      "ul",
      { class: "adm-list", "aria-label": "반 목록" },
      ...this.classrooms.map((c) =>
        h(
          "li",
          {},
          h(
            "button",
            {
              class: "adm-item",
              "aria-current": String(this.selected === c.id),
              onclick: () => {
                this.selected = c.id;
                this.render();
              },
            },
            h("span", {}, c.name),
            h("span", { class: "adm-dim" }, classroomCountLabel(this.accounts, this.membership.get(c.id) ?? [])),
          ),
        ),
      ),
    );
    const left = h("div", {}, create, this.classrooms.length ? list : h("p", { class: "adm-dim" }, "반이 없다"));
    return h("div", { class: "adm-split" }, left, this.selected === null ? h("div", {}) : this.classroomDetail(this.selected));
  }

  private classroomDetail(id: number): HTMLElement {
    const ids = this.membership.get(id) ?? [];
    const members = this.accounts.filter((a) => ids.includes(a.id));
    const candidates = this.accounts.filter((a) => a.role !== "ACADEMY_ADMIN" && !ids.includes(a.id));
    const pick = h("select", { name: "member-pick", "aria-label": "반에 넣을 계정" }, ...candidates.map((a) => h("option", { value: String(a.id) }, `${a.displayName} (${a.username}) · ${ROLE_LABEL[a.role]}`))) as HTMLSelectElement;
    const add = h(
      "form",
      {
        class: "adm-row",
        onsubmit: (e) => {
          e.preventDefault();
          if (pick.value) void this.run(() => api.addMember(id, Number(pick.value)), "반에 넣었다");
        },
      },
      pick,
      h("button", { type: "submit", class: "adm-btn", disabled: candidates.length === 0 }, "반에 넣기"),
    );
    const table = h(
      "table",
      { class: "adm-table" },
      h("thead", {}, h("tr", {}, ...["이름", "아이디", "역할", ""].map((t) => h("th", {}, t)))),
      h(
        "tbody",
        {},
        ...members.map((a) =>
          h(
            "tr",
            {},
            h("td", {}, a.displayName),
            h("td", {}, a.username),
            h("td", {}, ROLE_LABEL[a.role]),
            h("td", {}, h("button", { class: "adm-btn", onclick: () => void this.run(() => api.removeMember(id, a.id), "반에서 뺐다") }, "빼기")),
          ),
        ),
      ),
    );
    return h("section", { class: "adm-card" }, h("h2", {}, this.classroomName(id)), add, members.length ? table : h("p", { class: "adm-dim" }, "구성원이 없다"));
  }

  private accountsPane(role: Role): HTMLElement {
    const label = ROLE_LABEL[role];
    const rows = this.accounts.filter((a) => a.role === role);
    const table = h(
      "table",
      { class: "adm-table", "aria-label": `${label} 목록` },
      h("thead", {}, h("tr", {}, ...["이름", "아이디", "반", "상태", ""].map((t) => h("th", {}, t)))),
      h(
        "tbody",
        {},
        ...rows.map((a) =>
          h(
            "tr",
            { "data-active": String(a.active) },
            h("td", {}, a.displayName),
            h("td", {}, a.username),
            h("td", {}, this.classesOf(a.id)),
            h("td", {}, a.active ? (a.locked ? (a.role === "STUDENT" ? "잠김" : "제한 중") : "사용 중") : "꺼짐"),
            h("td", { class: "adm-actions" }, ...this.rowActions(a)),
          ),
        ),
      ),
    );
    return h("div", {}, this.createForm(role), this.pasteForm(), rows.length ? table : h("p", { class: "adm-dim" }, `${label} 계정이 없다`));
  }

  private rowActions(a: Account): HTMLElement[] {
    return [
      h(
        "button",
        {
          class: "adm-btn",
          "aria-label": `이름 바꾸기 · ${a.displayName}`,
          onclick: () => {
            const next = window.prompt("새 이름", a.displayName)?.trim();
            if (next && next !== a.displayName) void this.run(() => api.updateAccount(a.id, { displayName: next }), "이름을 바꿨다");
          },
        },
        "이름 바꾸기",
      ),
      h(
        "button",
        {
          class: "adm-btn",
          "aria-label": `비밀번호 다시 정하기 · ${a.displayName}`,
          onclick: () => {
            this.pwFor = a;
            this.render();
          },
        },
        "비밀번호",
      ),
      a.locked
        ? h("button", { class: "adm-btn primary", "aria-label": `이 계정 제한 풀기 · ${a.displayName}`, onclick: () => void this.run(() => api.unlock(a.id), "제한을 풀었다") }, "이 계정 제한 풀기")
        : null,
      h(
        "button",
        { class: "adm-btn", "aria-label": `${a.active ? "끄기" : "켜기"} · ${a.displayName}`, onclick: () => void this.run(() => api.updateAccount(a.id, { active: !a.active }), a.active ? "계정을 껐다" : "계정을 켰다") },
        a.active ? "끄기" : "켜기",
      ),
    ].filter((b): b is HTMLElement => b !== null);
  }

  private classroomSelect(name: string, label: string, value = ""): HTMLSelectElement {
    const sel = h("select", { name, "aria-label": label }, h("option", { value: "" }, "반 없음"), ...this.classrooms.map((c) => h("option", { value: String(c.id) }, c.name))) as HTMLSelectElement;
    sel.value = value;
    return sel;
  }

  private createForm(role: Role): HTMLElement {
    const f = (name: string, label: string, type = "text") => h("input", { name, type, required: true, autocomplete: "off" }) as HTMLInputElement;
    const displayName = f("displayName", "이름");
    const username = f("username", "아이디");
    const password = f("password", "비밀번호", "password");
    const room = this.classroomSelect("classroom", "반");
    return h(
      "form",
      {
        class: "adm-row adm-card",
        "aria-label": `${ROLE_LABEL[role]} 한 명 만들기`,
        onsubmit: (e) => {
          e.preventDefault();
          void this.run(
            () =>
              api.createAccount({
                username: username.value.trim(),
                password: password.value,
                displayName: displayName.value.trim(),
                role,
                classroomIds: room.value ? [Number(room.value)] : [],
              }),
            `${ROLE_LABEL[role]} 계정을 만들었다`,
          );
        },
      },
      h("label", {}, "이름", displayName),
      h("label", {}, "아이디", username),
      h("label", {}, "비밀번호", password),
      h("label", {}, "반", room),
      h("button", { type: "submit", class: "adm-btn primary" }, `${ROLE_LABEL[role]} 만들기`),
    );
  }

  /** 학생 여럿: 「이름, 아이디, 비밀번호」 표를 붙여넣는다. */
  private pasteForm(): HTMLElement {
    if (this.tab !== "students") return h("span", {});
    const area = h("textarea", { name: "paste", rows: "6", spellcheck: "false", placeholder: "김하늘\tha-neul\tpassword1" }) as HTMLTextAreaElement;
    area.value = this.pasteText;
    area.addEventListener("input", () => (this.pasteText = area.value));
    const room = this.classroomSelect("paste-classroom", "붙여넣은 학생을 넣을 반", this.pasteRoom);
    room.addEventListener("change", () => (this.pasteRoom = room.value));
    const result = h("ul", { class: "adm-results", "aria-label": "만들기 결과" });
    const form = h(
      "form",
      {
        class: "adm-card",
        "aria-label": "표 붙여넣기로 학생 만들기",
        onsubmit: async (e) => {
          e.preventDefault();
          const { rows, errors } = parsePaste(area.value);
          const lines: [string, boolean][] = errors.map((er) => [`${er.line}줄: ${er.message}`, false]);
          // 실패한 줄(원문 그대로)만 칸에 남긴다. 표 오류가 있으면 아무도 만들지 않았으니 칸은 그대로다.
          const rawLines = area.value.split(/\r?\n/);
          const keepLines: string[] = [];
          if (errors.length === 0) {
            for (const r of rows) {
              try {
                await api.createAccount({ username: r.username, password: r.password, displayName: r.displayName, role: "STUDENT", classroomIds: room.value ? [Number(room.value)] : [] });
                lines.push([`${r.line}줄: ${r.displayName} (${r.username}) 만들었다`, true]);
              } catch (err) {
                lines.push([`${r.line}줄: ${r.displayName} (${r.username}) ${msg(err)}`, false]);
                keepLines.push(rawLines[r.line - 1]);
              }
            }
          } else {
            lines.push(["오류를 고친 뒤 다시 만든다 — 아무도 만들지 않았다", false]);
          }
          const okCount = lines.filter(([, ok]) => ok).length;
          try {
            await this.reload();
          } catch {
            /* 목록은 다음 동작에서 다시 읽는다 */
          }
          if (errors.length === 0) this.pasteText = keepLines.join("\n");
          this.notice = `${okCount}명 만들었다`;
          const keep = lines;
          this.render();
          const again = this.root.querySelector(".adm-results");
          again?.replaceChildren(...keep.map(([t, ok]) => h("li", { class: ok ? "ok" : "bad" }, t)));
        },
      },
      h("h2", {}, "표로 여러 명 만들기"),
      h("label", {}, "이름 · 아이디 · 비밀번호 (탭 또는 쉼표로 나눈 한 줄에 한 명)", area),
      h("div", { class: "adm-row" }, h("label", {}, "반", room), h("button", { type: "submit", class: "adm-btn primary" }, "한 번에 만들기")),
      result,
    );
    return form;
  }
}
