// 기본 실행기 고르기: 설치 설정(`GET /api/config` 의 runner)을 한 번 읽어 실행기를 만든다.
// 게임 코드는 Runner 계약만 알고 종류를 모른다. 설정을 못 읽으면 브라우저(TeaVM)로 간다.
import type { Runner } from "./types.ts";

export type RunnerKind = "teavm" | "server";

export interface RunnerFactories {
  teavm: () => Runner;
  server: () => Runner;
}

export async function readRunnerKind(fetchConfig: () => Promise<unknown>): Promise<RunnerKind> {
  try {
    const cfg = (await fetchConfig()) as { runner?: unknown } | null;
    return cfg?.runner === "server" ? "server" : "teavm";
  } catch {
    return "teavm";
  }
}

export async function chooseRunner(fetchConfig: () => Promise<unknown>, make: RunnerFactories): Promise<Runner> {
  return make[await readRunnerKind(fetchConfig)]();
}
