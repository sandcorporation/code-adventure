// 로그인: 학원이 만들어 준 아이디·비밀번호. 로그인하면 진도가 서버에 남아 다른 기기에서도 이어진다.
import { ApiError } from "../admin/api.ts";
import { el } from "./dom.ts";
import { lockedMessage } from "./lock-message.ts";
import type { AppContext, Screen } from "./screen.ts";

export class LoginScreen implements Screen {
  readonly root = el("section", "screen start");
  private readonly user = el("input", "field");
  private readonly pass = el("input", "field");
  private readonly submit = el("button", "btn primary", "로그인");
  private readonly error = el("div", "form-error");
  private busy = false;

  constructor(private readonly ctx: AppContext) {
    const box = el("form", "startbox");
    box.noValidate = true;
    box.append(el("h1", "", "로그인"));
    this.user.name = "username";
    this.user.autocomplete = "username";
    this.user.setAttribute("aria-label", "아이디");
    this.user.placeholder = "아이디";
    this.pass.name = "password";
    this.pass.type = "password";
    this.pass.autocomplete = "current-password";
    this.pass.setAttribute("aria-label", "비밀번호");
    this.pass.placeholder = "비밀번호";
    this.error.setAttribute("role", "alert");
    this.error.dataset.role = "login-error";
    this.submit.type = "submit";
    const back = el("button", "btn", "돌아가기");
    back.type = "button";
    back.onclick = () => ctx.go({ name: "start" });
    const act = el("div", "act");
    act.append(this.submit, back);
    box.append(this.user, this.pass, this.error, act);
    box.onsubmit = (e) => {
      e.preventDefault();
      void this.send();
    };
    this.root.append(box);
    ctx.setCrumb("");
    // 세션이 끊겨 온 길이면 까닭을 먼저 말한다. 화면에 붙은 뒤에 채워야 낭독기가 알림으로 읽는다
    const note = ctx.endedNote();
    if (note) queueMicrotask(() => (this.error.textContent = note));
  }

  private async send(): Promise<void> {
    if (this.busy) return;
    const username = this.user.value.trim();
    if (!username || !this.pass.value) {
      this.error.textContent = "아이디와 비밀번호를 입력하세요";
      return;
    }
    this.busy = true;
    this.submit.disabled = true;
    this.error.textContent = "";
    try {
      await this.ctx.login(username, this.pass.value);
      // 강사는 풀이가 아니라 자기 반을 보러 온다
      // 세션이 끊겨서 온 길이면 끊기기 전에 있던 화면으로 돌아간다
      this.ctx.go(this.ctx.afterLogin() ?? (this.ctx.account()?.role === "INSTRUCTOR" && this.ctx.classes() ? { name: "class" } : { name: "start" }));
    } catch (e) {
      this.error.textContent = e instanceof ApiError ? (e.status === 429 ? lockedMessage(e.retryAfter) : e.message) : "서버에 닿지 않아요";
      this.pass.value = "";
      this.pass.focus();
    } finally {
      this.busy = false;
      this.submit.disabled = false;
    }
  }

  focus(): void {
    this.user.focus();
  }

  dispose(): void {}
}
