// 학생 코드의 클래스 파일이 써도 되는 클래스만 쓰는지 본다(서버 재판정의 engine ClassAllowlist 와 같은 울타리, 같은 정본 class-allowlist.json).
// 브라우저(TeaVM)에서도 System·Runtime·Thread 는 컴파일되므로 실행하기 전에 여기서 막는다: 그러지 않으면 실행은 되고 서버 제출만 금지 클래스로 거절돼
// 컴파일 오류처럼 세어지지 않고 「진도를 저장하지 못했어요」로 보였다(#214). 상수 풀의 클래스 항목과 메서드·필드 서술자에 나오는 클래스가 모두 허용 목록 안이어야 한다.
import allow from "../../../engine/src/main/resources/kr/sandcorp/dungeon/class-allowlist.json" with { type: "json" };

const ENGINE = new Set<string>(allow.engine);
const LANG = new Set<string>(allow.lang);
const BOOTSTRAP = new Set<string>(allow.bootstrap);
const UTIL = new Set<string>(allow.util);
const SYNTHETIC_CALLS = new Set<string>(allow.syntheticCalls);

function allowed(internalName: string, own: Set<string>): boolean {
  let top = internalName;
  const dollar = top.indexOf("$");
  // 학생의 안쪽 클래스(`Walker$Leg`)는 own 에 통째로 있고, 표준 안쪽 클래스(`Map$Entry`)는 바깥 이름으로 본다.
  if (own.has(top)) return true;
  if (dollar > 0) top = top.slice(0, dollar);
  if (own.has(top)) return true;
  if (ENGINE.has(top) || BOOTSTRAP.has(internalName) || BOOTSTRAP.has(top)) return true;
  if (top.startsWith("java/lang/") && top.indexOf("/", 10) < 0) return LANG.has(top.slice(10));
  for (const open of allow.openPackages) if (top.startsWith(open)) return top.indexOf("/", open.length) < 0;
  if (top.startsWith("java/util/") && top.indexOf("/", 10) < 0) return UTIL.has(top.slice(10));
  return false;
}

const UTF8 = new TextDecoder();

function addDescriptor(out: Set<string>, d: string): void {
  for (let i = 0; i < d.length; i++) {
    if (d[i] === "L") {
      const end = d.indexOf(";", i);
      if (end < 0) return;
      out.add(d.slice(i + 1, end));
      i = end;
    }
  }
}

/** 상수 풀에서 클래스 항목·서술자에 나오는 클래스의 내부 이름들(배열은 원소 클래스, 기본형은 뺌). */
export function referencedClasses(bytes: Uint8Array): Set<string> {
  const out = new Set<string>();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 0;
  const u1 = () => view.getUint8(at++);
  const u2 = () => {
    const v = view.getUint16(at);
    at += 2;
    return v;
  };
  if (view.getUint32(0) !== 0xcafebabe) throw new Error("클래스 파일이 아니다");
  at = 8;
  const count = u2();
  const utf8: Array<string | undefined> = new Array(count);
  const classNames = new Array<number>(count).fill(-1);
  const descriptors = new Array<number>(count).fill(-1);
  const nameOf = new Array<number>(count).fill(0);
  const refOwner = new Array<number>(count).fill(0);
  const refNameAndType = new Array<number>(count).fill(0);
  for (let i = 1; i < count; i++) {
    const tag = u1();
    switch (tag) {
      case 1: {
        const len = u2();
        utf8[i] = UTF8.decode(bytes.subarray(at, at + len));
        at += len;
        break;
      }
      case 3:
      case 4:
        at += 4;
        break;
      case 5:
      case 6:
        at += 8;
        i++;
        break;
      case 7:
        classNames[i] = u2();
        break;
      case 8:
      case 16:
      case 19:
      case 20: {
        const idx = u2();
        if (tag === 16) descriptors[i] = idx; // MethodType
        break;
      }
      case 10:
      case 11:
        refOwner[i] = u2();
        refNameAndType[i] = u2();
        break;
      case 9:
      case 17:
      case 18:
        at += 4;
        break;
      case 12:
        nameOf[i] = u2();
        descriptors[i] = u2();
        break;
      case 15:
        at += 3;
        break;
      default:
        throw new Error(`알 수 없는 상수 풀 태그 ${tag}`);
    }
  }
  // 서술자 검사를 건너뛸 NameAndType: 그것을 쓰는 호출이 모두 컴파일러가 끼워 넣는 호출인 것
  const used = new Array<boolean>(count).fill(false);
  const onlySynthetic = new Array<boolean>(count).fill(true);
  for (let i = 1; i < count; i++) {
    const nt = refNameAndType[i];
    if (nt <= 0) continue;
    used[nt] = true;
    const ownerIdx = classNames[refOwner[i]];
    const owner = ownerIdx > 0 ? utf8[ownerIdx] : null;
    if (!SYNTHETIC_CALLS.has(`${owner}.${utf8[nameOf[nt]]}`)) onlySynthetic[nt] = false;
  }
  for (let i = 1; i < count; i++) {
    const cn = classNames[i];
    if (cn > 0 && utf8[cn] !== undefined) {
      const name = utf8[cn]!;
      if (name.startsWith("[")) addDescriptor(out, name);
      else out.add(name);
    }
    const skip = used[i] && onlySynthetic[i];
    const d = descriptors[i];
    if (!skip && d > 0 && utf8[d] !== undefined) addDescriptor(out, utf8[d]!);
  }
  return out;
}

/**
 * 클래스 파일 하나가 허용 밖 클래스를 쓰면 그 이름(내부 이름 `java/lang/System`)들을 정렬해 돌려주고, 아니면 빈 목록을 돌려준다.
 * `own` 은 학생이 만든 클래스 이름들(`Solution`·`Solution$1`·같은 파일의 다른 클래스).
 */
export function violations(classFile: Uint8Array, own: Set<string>): string[] {
  return [...referencedClasses(classFile)].filter((n) => !allowed(n, own)).sort();
}
