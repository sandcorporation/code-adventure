// 힌트 화면: 단계 카드 셋. 연 단계는 내용이, 잠긴 단계는 `H` 한 번 더가 보인다.
import { el, kbd } from "./dom.ts";
import type { HintCard } from "./hints.ts";

export class HintView {
  readonly root = el("div", "overlay on");

  constructor(cards: HintCard[], canOpenNext: boolean) {
    this.root.dataset.screen = "hint";
    this.root.setAttribute("role", "dialog");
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
          b.append("다시 부르기 ", kbd("H"));
          step.append(b);
          this.recallButton = b;
        }
      } else if (canOpenNext && !nextShown) {
        nextShown = true;
        step.append(kbd("H"), " 한 번 더");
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
  /** 강사 호출 카드가 열려 있을 때만 있다 */
  recallButton?: HTMLButtonElement;

  focus(): void {
    this.root.focus({ preventScroll: true });
  }
}
