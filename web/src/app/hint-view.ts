// 힌트 화면: 단계 카드 셋. 연 단계는 내용이, 잠긴 단계는 `H` 한 번 더가 보인다.
import { el, kbd } from "./dom.ts";
import type { HintCard } from "./hints.ts";
import { HINT_KEY_LABEL } from "./keys.ts";

export class HintView {
  readonly root = el("div", "overlay on");

  constructor(cards: HintCard[], canOpenNext: boolean, confirmTeacher = false) {
    this.root.dataset.screen = "hint";
    this.root.setAttribute("role", "dialog");
    this.root.setAttribute("aria-modal", "true");
    this.root.setAttribute("aria-label", "힌트");
    this.root.tabIndex = -1;
    const card = el("div", "card hintcard");
    card.append(el("h3", "", "힌트"));
    let nextShown = false;
    for (const c of cards) {
      const step = el("div", `step${c.locked ? " lock" : ""}`);
      step.dataset.hint = c.step;
      step.append(el("b", "", c.title));
      if (!c.locked) {
        if (c.body) step.append(el("div", "hintbody", c.body));
        if (c.code) step.append(el("pre", "", c.code));
        if (c.step === "teacher") {
          const b = el("button", "btn");
          b.type = "button";
          b.dataset.role = "recall-teacher";
          b.append("다시 부르기 ", kbd(HINT_KEY_LABEL));
          step.append(b);
          this.recallButton = b;
        }
      } else if (canOpenNext && !nextShown) {
        nextShown = true;
        if (c.step === "teacher" && confirmTeacher) {
          const box = el("div", "confirm");
          box.dataset.role = "confirm-teacher";
          box.setAttribute("role", "alertdialog");
          box.setAttribute("aria-label", "선생님을 부를까요");
          box.append(el("div", "", "선생님을 부를까요? 선생님 화면에 손든 표시가 떠요."));
          const act = el("div", "act");
          const yes = el("button", "btn primary");
          yes.type = "button";
          yes.dataset.role = "confirm-yes";
          yes.append("부르기 ", kbd("Enter"));
          const no = el("button", "btn");
          no.type = "button";
          no.dataset.role = "confirm-no";
          no.append("아직 아니에요 ", kbd("Esc"));
          act.append(yes, no);
          box.append(act);
          step.append(box);
          this.confirmYes = yes;
          this.confirmNo = no;
        } else step.append(kbd(HINT_KEY_LABEL), " 한 번 더");
      }
      card.append(step);
    }
    card.append(el("div", "act"));
    const act = card.lastElementChild as HTMLElement;
    const close = el("button", "btn primary");
    close.type = "button";
    close.dataset.role = "close-hint";
    close.append("닫기 ", kbd("Esc"));
    act.append(close);
    this.root.append(card);
    this.closeButton = close;
  }

  readonly closeButton: HTMLButtonElement;
  /** 선생님 부르기 확인이 떠 있을 때만 있다 */
  confirmYes?: HTMLButtonElement;
  confirmNo?: HTMLButtonElement;
  /** 강사 호출 카드가 열려 있을 때만 있다 */
  recallButton?: HTMLButtonElement;

  /** Tab · Shift+Tab 은 창 안(단추들)에서만 돈다. 창 자체(초점 -1)에서 시작하면 첫/끝 단추로 간다. */
  trapTab(e: KeyboardEvent): void {
    const items = Array.from(this.root.querySelectorAll<HTMLElement>("button:not([disabled])"));
    if (!items.length) return this.root.focus({ preventScroll: true });
    const at = items.indexOf(document.activeElement as HTMLElement);
    const next = at < 0 ? (e.shiftKey ? items.length - 1 : 0) : (at + (e.shiftKey ? items.length - 1 : 1)) % items.length;
    items[next].focus();
  }

  focus(): void {
    (this.confirmYes ?? this.root).focus({ preventScroll: true });
  }
}
