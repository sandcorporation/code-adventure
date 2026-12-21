// TeaVM 위의 javac: 학생 소스 + 엔진 소스 → javac 진단 → wasm. 주 스레드·Worker·Node 어디서나 같은 코드가 돈다.
import { instrumentLines } from "./instrument.ts";
import { violations } from "./class-allowlist.ts";
import { forbiddenMessage } from "./forbidden.ts";
import { entranceRefusal } from "./student-code.ts";
import type { Diagnostic } from "./types.ts";

/** 이름으로 자산 바이트를 가져오는 함수(브라우저는 fetch, Node 는 파일). */
export type AssetLoader = (name: string) => Promise<Uint8Array>;

interface TeaVmCompiler {
  setSdk(b: Int8Array): void;
  setTeaVMClasslib(b: Int8Array): void;
  addSourceFile(name: string, text: string): void;
  clearSourceFiles(): void;
  clearOutputFiles(): void;
  compile(): boolean;
  generateWebAssembly(o: { outputName: string; mainClass: string }): Promise<boolean>;
  getWebAssemblyOutputFile(name: string): Int8Array | null;
  listOutputFiles(): string[];
  getOutputFile(name: string): Int8Array | null;
  onDiagnostic(cb: (d: RawDiagnostic) => void): void;
}
interface RawDiagnostic {
  type: string; // "javac" | "teavm"
  severity: string; // "error" | "warning" | ...
  fileName: string | null;
  lineNumber: number;
  startPosition: number;
  endPosition: number;
  message: string;
}

export type TeaVmRuntime = { load(code: Uint8Array | string, options?: Record<string, unknown>): Promise<{ exports: Record<string, (...a: unknown[]) => unknown> }> };

const STUDENT_CLASS = /public\s+class\s+(\w+)/;

export interface BuildResult {
  diagnostics: Diagnostic[];
  wasm?: Uint8Array;
}

export class Toolchain {
  private compiler!: TeaVmCompiler;
  private pending: RawDiagnostic[] = [];
  private teavmClasslib = false;
  private engine: Record<string, string> = {};

  private readonly assets: AssetLoader;

  private constructor(assets: AssetLoader) {
    this.assets = assets;
  }

  static async create(assets: AssetLoader, runtime: TeaVmRuntime): Promise<Toolchain> {
    const t = new Toolchain(assets);
    const lib = await runtime.load(await assets("compiler.wasm"));
    t.compiler = (lib.exports as unknown as { createCompiler(): TeaVmCompiler }).createCompiler();
    t.compiler.onDiagnostic((d) => t.pending.push(d));
    t.compiler.setSdk(asInt8(await assets("compile-classlib-teavm.bin")));
    t.engine = JSON.parse(new TextDecoder().decode(await assets("engine-sources.json")));
    return t;
  }

  /** 소스 → javac 진단(+ 오류 없으면 wasm). levelJson 은 엔진에 넘길 단계 원문. `diagnosticsOnly` 면 진단만 받고 wasm 은 만들지 않는다(컴파일이 되는지만 볼 때). */
  async build(source: string, levelJson: string, diagnosticsOnly = false): Promise<BuildResult> {
    const m = STUDENT_CLASS.exec(source);
    if (!m) {
      return { diagnostics: [{ severity: "error", line: -1, column: -1, message: "public class 선언이 없다" }] };
    }
    const name = m[1];
    const refused = entranceRefusal(source);
    if (refused) {
      return { diagnostics: [{ severity: "error", line: refused.line, column: -1, message: refused.message }] };
    }
    const c = this.compiler;
    this.pending = [];
    c.clearSourceFiles();
    c.clearOutputFiles();
    for (const [path, text] of Object.entries(this.engine)) c.addSourceFile(path, text);
    c.addSourceFile(`${name}.java`, instrumentLines(source));
    // 코드 별은 학생이 쓴 원문으로 판정한다(줄 번호를 넣은 사본이 아니라).
    c.addSourceFile("RunnerMain.java", mainSource(name, levelJson, source));
    const ok = c.compile();
    const diagnostics = this.pending.filter((d) => d.fileName?.endsWith(`${name}.java`) || d.fileName == null).map(toDiagnostic);
    if (!ok || diagnostics.some((d) => d.severity === "error")) {
      if (!diagnostics.some((d) => d.severity === "error")) {
        // 학생 파일 밖(엔진 소스·실행기 진입점)의 오류: 학생이 고칠 수 없으니 원문 그대로 남겨 개발자가 읽게 한다.
        const other = this.pending.filter((d) => d.severity === "error").map((d) => `${d.fileName}:${d.lineNumber} ${d.message}`);
        diagnostics.push({ severity: "error", line: -1, column: -1, message: "컴파일에 실패했다 " + other.join(" | ") });
      }
      return { diagnostics };
    }
    const forbidden = this.forbiddenClasses(name);
    if (forbidden.length > 0) {
      // 서버 재판정과 같은 울타리(class-allowlist.json): TeaVM 은 System·Runtime 도 컴파일해 주므로 실행하기 전에 여기서 막는다(#214)
      return { diagnostics: [...diagnostics, { severity: "error", line: -1, column: -1, message: forbiddenMessage(forbidden) }] };
    }
    if (diagnosticsOnly) return { diagnostics };
    if (!this.teavmClasslib) {
      c.setTeaVMClasslib(asInt8(await this.assets("runtime-classlib-teavm.bin")));
      this.teavmClasslib = true;
    }
    const gen = await c.generateWebAssembly({ outputName: "app", mainClass: "RunnerMain" });
    const out = gen ? c.getWebAssemblyOutputFile("app.wasm") : null;
    if (!out) {
      return { diagnostics: [...diagnostics, { severity: "error", line: -1, column: -1, message: "wasm 만들기에 실패했다" }] };
    }
    return { diagnostics, wasm: new Uint8Array(out.buffer, out.byteOffset, out.byteLength) };
  }

  /** javac 가 만든 학생의 클래스 파일(패키지 없는 것, 진입점 RunnerMain 은 뺀다)이 허용 목록 밖 클래스를 쓰면 그 이름들. */
  private forbiddenClasses(name: string): string[] {
    const c = this.compiler;
    const files = c.listOutputFiles().filter((f) => f.endsWith(".class") && !f.includes("/") && f !== "RunnerMain.class");
    const own = new Set(files.map((f) => f.slice(0, -".class".length)));
    own.add(name);
    const bad = new Set<string>();
    for (const f of files) {
      const bytes = c.getOutputFile(f);
      if (bytes) for (const v of violations(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength), own)) bad.add(v);
    }
    return [...bad].sort();
  }

  /** 빈 코드를 한 번 끝까지(wasm 까지) 컴파일해 둔다. */
  async warmUp(): Promise<void> {
    await this.build("public class Warm extends kr.sandcorp.dungeon.Adventure { public void run() {} }", EMPTY_LEVEL);
  }
}

const EMPTY_LEVEL = JSON.stringify({ schema: 1, id: "warm", map: ["#####", "#S.E#", "#####"], turnLimit: 5 });

function asInt8(b: Uint8Array): Int8Array {
  return new Int8Array(b.buffer, b.byteOffset, b.byteLength);
}

function toDiagnostic(d: RawDiagnostic): Diagnostic {
  return {
    severity: d.severity === "error" ? "error" : "warning",
    line: d.lineNumber > 0 ? d.lineNumber : -1,
    column: -1,
    message: d.message,
  };
}

/**
 * JSON 원문을 Java 문자열 리터럴로. Java 는 소스 안의 유니코드 이스케이프를 따옴표·줄바꿈 처리보다 먼저 풀어서,
 * 비 ASCII 글자는 JSON 의 \\uXXXX(= 엔진 Json 이 읽는 형태)로 바꿔 쓰고 역슬래시만 Java 식으로 이스케이프한다.
 */
function javaString(json: string): string {
  let out = '"';
  for (let i = 0; i < json.length; i++) {
    const ch = json[i];
    const c = json.charCodeAt(i);
    if (ch === '"') out += '\\"';
    else if (ch === "\\") out += "\\\\";
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (ch === "\t") out += "\\t";
    else if (c < 0x20) out += " ";
    else if (c > 0x7e) out += "\\\\u" + c.toString(16).padStart(4, "0");
    else out += ch;
  }
  return out + '"';
}

/**
 * 학생 소스를 Java 문자열 리터럴로(코드 별 판정이 줄·낱말을 읽는다). 비 ASCII 는 \\uXXXX 한 번 이스케이프라
 * javac 가 소스를 읽을 때 원래 글자로 풀린다. 따옴표·줄바꿈 글자는 ASCII 라 먼저 이스케이프한다.
 */
function javaSourceString(src: string): string {
  let out = '"';
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    const c = src.charCodeAt(i);
    if (ch === '"') out += '\\"';
    else if (ch === "\\") out += "\\\\";
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (ch === "\t") out += "\\t";
    else if (c < 0x20) out += "\\" + c.toString(8).padStart(3, "0");
    else if (c > 0x7e) out += "\\u" + c.toString(16).padStart(4, "0");
    else out += ch;
  }
  return out + '"';
}

function mainSource(studentClass: string, levelJson: string, source: string): string {
  return `import kr.sandcorp.dungeon.Level;
import kr.sandcorp.dungeon.Simulation;
import kr.sandcorp.dungeon.Trace;

public class RunnerMain {
    public static void main(String[] args) {
        Level level = Level.parse(${javaString(levelJson)});
        Trace trace = Simulation.runInline(level, () -> new ${studentClass}(), ${javaSourceString(source)});
        System.out.println(trace.toJson());
    }
}
`;
}

/** 컴파일된 wasm 을 실행해 한 줄 stdout(Trace JSON)을 돌려준다. 끝나지 않으면 돌아오지 않는다 — 끊는 건 부른 쪽 몫이다. */
export async function runWasm(runtime: TeaVmRuntime, wasm: Uint8Array): Promise<string> {
  let line = "";
  const lines: string[] = [];
  const mod = await runtime.load(wasm, {
    installImports(o: { teavmConsole: { putcharStdout(c: number): void; putcharStderr(c: number): void } }) {
      o.teavmConsole.putcharStdout = (ch) => {
        if (ch === 10) {
          lines.push(line);
          line = "";
        } else line += String.fromCharCode(ch);
      };
      o.teavmConsole.putcharStderr = () => {};
    },
  });
  mod.exports.main([]);
  return lines[lines.length - 1] ?? "";
}
