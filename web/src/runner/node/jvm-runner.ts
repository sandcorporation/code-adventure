// JVM 직접 실행기(Node 에서만 돈다): 같은 Runner 계약을 javac + java 로 채운다. 실행기 계약 시험의 기준이다.
// 엔진 클래스 폴더(`./gradlew :engine:testClasses` 결과)가 필요하다.
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CompileResult, Compiled, Diagnostic, LevelSource, RunLimits, Runner, Trace } from "../types.ts";
import { timeoutTrace } from "../types.ts";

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
}

type Reply = { ok: boolean; body: string };

/** 상주 JVM(TraceServer) 하나: 요청마다 javac·java 프로세스를 띄우지 않고 한 JVM 이 컴파일하고 실행한다(JVM 기동·JIT 를 한 번만 치른다). */
class Server {
  private readonly p: ChildProcessWithoutNullStreams;
  private readonly waiting = new Map<number, (r: Reply) => void>();
  private buf = "";
  private seq = 0;
  private exited = false;

  constructor(java: string, classpath: string) {
    this.p = spawn(java, ["-XX:+UseSerialGC", "-XX:TieredStopAtLevel=1", "-Xshare:auto", "-classpath", classpath, "kr.sandcorp.dungeon.TraceServer"]);
    this.p.stdout.setEncoding("utf8");
    this.p.stdout.on("data", (d: string) => {
      this.buf += d;
      for (let i; (i = this.buf.indexOf("\n")) >= 0; ) {
        const [id, rc, b64 = ""] = this.buf.slice(0, i).split("\t");
        this.buf = this.buf.slice(i + 1);
        const done = this.waiting.get(Number(id));
        this.waiting.delete(Number(id));
        done?.({ ok: rc === "0", body: Buffer.from(b64, "base64").toString("utf8") });
      }
    });
    this.p.stderr.on("data", () => {});
    this.p.on("close", () => {
      this.exited = true;
      for (const done of this.waiting.values()) done({ ok: false, body: "JVM 서버가 끝났다" });
      this.waiting.clear();
    });
  }

  get alive(): boolean {
    return !this.exited;
  }

  /** 응답이 wallMs 안에 안 오면 null(서버는 죽인다 — 다음 요청이 새로 띄운다). */
  request(op: string, args: string[], wallMs?: number): Promise<Reply | null> {
    const id = ++this.seq;
    return new Promise((resolve) => {
      const timer =
        wallMs === undefined
          ? undefined
          : setTimeout(() => {
              this.waiting.delete(id);
              this.p.kill("SIGKILL");
              resolve(null);
            }, wallMs);
      this.waiting.set(id, (r) => {
        clearTimeout(timer);
        resolve(r);
      });
      this.p.stdin.write([op, id, ...args].join("\t") + "\n");
    });
  }

  stop(): void {
    this.p.kill("SIGKILL");
  }
}

export class JvmRunner implements Runner {
  readonly name = "jvm";
  private readonly opts: JvmRunnerOptions;
  private readonly dirs: string[] = [];
  private server: Server | null = null;

  constructor(opts: JvmRunnerOptions) {
    this.opts = opts;
  }

  private srv(): Server {
    if (!this.server?.alive) this.server = new Server(this.opts.java ?? "java", this.opts.classpath.join(":"));
    return this.server;
  }

  async compile(source: string, level: LevelSource): Promise<CompileResult> {
    const m = /public\s+class\s+(\w+)/.exec(source);
    if (!m) return { diagnostics: [{ severity: "error", line: -1, column: -1, message: "public class 선언이 없다" }] };
    const dir = await mkdtemp(join(tmpdir(), "student-"));
    this.dirs.push(dir);
    await writeFile(join(dir, `${m[1]}.java`), source);
    const r = await this.srv().request("compile", [dir, m[1], this.opts.classpath.join(":")]);
    if (r && !r.ok) return { diagnostics: parseJavac(r.body) };
    return { diagnostics: [], compiled: new JvmCompiled(level.id, dir, m[1]) };
  }

  async run(compiled: Compiled, level: LevelSource, limits: RunLimits): Promise<Trace> {
    if (!(compiled instanceof JvmCompiled)) throw new Error("다른 실행기가 만든 결과물이다");
    const dir = await mkdtemp(join(tmpdir(), "level-"));
    this.dirs.push(dir);
    const levelFile = join(dir, "level.json");
    await writeFile(levelFile, level.json);
    const r = await this.srv().request("run", [levelFile, compiled.dir, compiled.className, join(compiled.dir, `${compiled.className}.java`)], limits.wallMs);
    if (r === null) return timeoutTrace(level.id, limits.wallMs);
    if (!r.ok) throw new Error(`java 실행 실패: ${r.body}`);
    return JSON.parse(r.body) as Trace;
  }

  dispose(): void {
    this.server?.stop();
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
