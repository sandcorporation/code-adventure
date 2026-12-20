// 단계 화면은 장면이 바뀔 때만 그린다(#192). 소프트웨어 GL(GPU 없는 러너·학원 PC)에서는 그리기 한 번이 CPU 를 통째로 먹는다.

/**
 * 바뀐 뒤에도 이만큼은 더 그린다(ms): 문·함정이 열리고 닫히는 보간(속도 7/초 → 0.001 안으로 들어오는 데 1초)과
 * 동작 전환 교차 페이드(0.15초)가 끝나 자세가 자리 잡을 때까지.
 */
export const SETTLE_MS = 1200;

export class RenderGate {
  private sig = "";
  private until = Number.NEGATIVE_INFINITY;
  private dirty = true;

  /** 입력 서명으론 알 수 없는 바뀜(창 크기·테마·재생기 교체·컨텍스트 복구 …)을 알린다. 다음 프레임은 반드시 그린다. */
  invalidate(): void {
    this.dirty = true;
  }

  /**
   * 이번 프레임을 그려야 하나.
   * @param sig 그림을 정하는 입력의 서명(재생 위치 …): 지난번과 다르면 바뀐 것이다
   * @param busy 서명과 무관하게 계속 움직이는 중인가(터진 점들·카메라 옮기기)
   */
  need(now: number, sig: string, busy: boolean): boolean {
    if (this.dirty || sig !== this.sig) {
      this.dirty = false;
      this.sig = sig;
      this.until = now + SETTLE_MS;
    }
    return busy || now < this.until;
  }
}
