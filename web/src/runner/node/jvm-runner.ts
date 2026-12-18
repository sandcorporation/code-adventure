// JVM 직접 실행기(Node 에서만 돈다): 같은 Runner 계약을 javac + java 로 채운다. 실행기 계약 시험의 기준이다.
// 엔진 클래스 폴더(`./gradlew :engine:testClasses` 결과)가 필요하다.
import { execFile, spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { CompileResult, Compiled, Diagnostic, LevelSource, RunLimits, Runner, Trace } from "../types.ts";
import { timeoutTrace } from "../types.ts";

const exec = promisify(execFile);

class JvmCompiled implements Compiled {
  readonly runner = "jvm";
  readonly levelId: string;
  readonly dir: string;
  readonly className: string;
  constructor(levelId: string, dir: string, className: string) {
    this.levelId = levelId;
    this.dir = dir;
    this.className = className;
  }
}

export interface JvmRunnerOptions {
  /** `-classpath` 에 넣을 엔진 main·test 클래스 폴더들 */
  classpath: string[];
  java?: string;
  javac?: string;
}

export class JvmRunner implements Runner {
  readonly name = "jvm";
  private readonly opts: JvmRunnerOptions;
  private readonly dirs: string[] = [];

  constructor(opts: JvmRunnerOptions) {
    this.opts = opts;
  }

  async compile(source: string, level: LevelSource): Promise<CompileResult> {
    const m = /public\s+class\s+(\w+)/.exec(source);
    if (!m) return { diagnostics: [{ severity: "error", line: -1, column: -1, message: "public class 선언이 없다" }] };
    const dir = await mkdtemp(join(tmpdir(), "student-"));
    this.dirs.push(dir);
    await writeFile(join(dir, `${m[1]}.java`), source);
    try {
      await exec(this.opts.javac ?? "javac", ["-g", "-encoding", "UTF-8", "-classpath", this.opts.classpath.join(":"), "-d", dir, join(dir, `${m[1]}.java`)]);
    } catch (e) {
      return { diagnostics: parseJavac((e as { stderr?: string }).stderr ?? String(e)) };
    }
    return { diagnostics: [], compiled: new JvmCompiled(level.id, dir, m[1]) };
  }

  async run(compiled: Compiled, level: LevelSource, limits: RunLimits): Promise<Trace> {
    if (!(compiled instanceof JvmCompiled)) throw new Error("다른 실행기가 만든 결과물이다");
    const dir = await mkdtemp(join(tmpdir(), "level-"));
    this.dirs.push(dir);
    const levelFile = join(dir, "level.json");
    await writeFile(levelFile, level.json);
    return new Promise<Trace>((resolve, reject) => {
      const p = spawn(this.opts.java ?? "java", ["-classpath", this.opts.classpath.join(":"), "kr.sandcorp.dungeon.TraceCli", levelFile, compiled.dir, compiled.className, join(compiled.dir, `${compiled.className}.java`)]);
      let out = "";
      let err = "";
      p.stdout.on("data", (d) => (out += d));
      p.stderr.on("data", (d) => (err += d));
      const timer = setTimeout(() => {
        p.kill("SIGKILL");
        resolve(timeoutTrace(level.id, limits.wallMs));
      }, limits.wallMs);
      p.on("close", (code) => {
        clearTimeout(timer);
        if (code === 0) resolve(JSON.parse(out.trim().split("\n").pop()!) as Trace);
        else if (code !== null) reject(new Error(`java 종료 코드 ${code}: ${err}`));
      });
    });
  }

  dispose(): void {
    for (const d of this.dirs.splice(0)) void rm(d, { recursive: true, force: true });
  }
}

function parseJavac(stderr: string): Diagnostic[] {
  const out: Diagnostic[] = [];
  for (const m of stderr.matchAll(/^[^:\n]+\.java:(\d+): (error|warning): (.*(?:\n {2,}(?:symbol|location|required|found|reason):.*)*)$/gm)) {
    out.push({ severity: m[2] as "error" | "warning", line: Number(m[1]), column: -1, message: m[3] });
  }
  return out.length ? out : [{ severity: "error", line: -1, column: -1, message: stderr.trim() }];
}
