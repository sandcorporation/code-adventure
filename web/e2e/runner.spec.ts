import { expect, test } from "./support/compile-cache";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// 컴파일러 자체를 시험하니 컴파일 캐시를 쓰지 않는다.
test.use({ compileCache: false });

const level = { id: "level-001", json: readFileSync(fileURLToPath(new URL("../../levels/level-001.json", import.meta.url)), "utf8") };

const student = (body: string) =>
  `import kr.sandcorp.dungeon.Adventure;\npublic class Student extends Adventure {\n    public void run() {\n${body}\n    }\n}\n`;

type RunnerBox = {
  __runner: {
    compile(s: string, l: typeof level): Promise<{ diagnostics: unknown[]; compiled?: unknown }>;
    run(c: unknown, l: typeof level, lim: { wallMs: number }): Promise<{ end: { reason: string; message: string | null }; turns: unknown[] }>;
  };
};

// 세 가지(시간 초과·정상 실행·컴파일 오류)를 한 페이지에서 차례로 본다 — 차갑게 시작하는 컴파일 Worker 를 세 번 치르지 않는다(CI 에서 첫 컴파일 4~6초).
test("실행기: while(true) 는 화면을 멈추지 않고 「시간 초과」, 정상 코드는 Trace 를 돌려주고 같은 결과를 다시 실행할 수 있으며, 컴파일 오류는 줄 번호와 함께 돌아온다", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/");
  await page.waitForFunction(() => (window as unknown as Partial<RunnerBox>).__runner !== undefined);

  // 1) 컴파일 오류: 줄 번호와 함께 진단으로 돌아오고 결과물은 없다
  const bad = await page.evaluate(
    async ({ src, lvl }) => {
      const c = await (window as unknown as RunnerBox).__runner.compile(src, lvl);
      return { diagnostics: c.diagnostics, compiled: c.compiled ?? null };
    },
    { src: student("        hero.step()"), lvl: level },
  );
  expect(bad.compiled).toBeNull();
  expect(bad.diagnostics).toMatchObject([{ severity: "error", line: 4 }]);

  // 2) 정상 코드: 한도 안에 Trace, 같은 컴파일 결과를 다시 실행할 수 있다
  const solution = readFileSync(fileURLToPath(new URL("../../levels/level-001.solution.java", import.meta.url)), "utf8");
  const ok = await page.evaluate(
    async ({ src, lvl }) => {
      const w = window as unknown as RunnerBox;
      const c = await w.__runner.compile(src, lvl);
      const a = await w.__runner.run(c.compiled, lvl, { wallMs: 10_000 });
      const b = await w.__runner.run(c.compiled, lvl, { wallMs: 10_000 });
      return { a: a.end.reason, b: b.end.reason, same: JSON.stringify(a) === JSON.stringify(b) };
    },
    { src: solution, lvl: level },
  );
  expect(ok).toEqual({ a: "escaped", b: "escaped", same: true });

  // 3) while(true): 주 스레드가 살아 있는 채로 한도 안에 「시간 초과」
  const r = await page.evaluate(
    async ({ src, lvl }) => {
      const w = window as unknown as RunnerBox;
      // 주 스레드가 살아 있는지: 50ms 마다 찍는 박동이 실행 내내 이어지는지 본다.
      let last = performance.now();
      let maxGap = 0;
      const beat = setInterval(() => {
        const now = performance.now();
        maxGap = Math.max(maxGap, now - last);
        last = now;
      }, 50);
      const c = await w.__runner.compile(src, lvl);
      last = performance.now();
      const t0 = performance.now();
      const trace = await w.__runner.run(c.compiled, lvl, { wallMs: 2000 });
      const elapsed = performance.now() - t0;
      clearInterval(beat);
      return { diagnostics: c.diagnostics, reason: trace.end.reason, message: trace.end.message, elapsed, maxGap };
    },
    { src: student("        while (true) { }"), lvl: level },
  );
  expect(r.diagnostics).toEqual([]);
  expect(r.reason).toBe("timeout");
  expect(r.elapsed).toBeGreaterThanOrEqual(1900);
  expect(r.elapsed).toBeLessThan(4000);
  expect(r.maxGap).toBeLessThan(500);
});
