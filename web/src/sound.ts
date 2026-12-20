// 효과음: 소리 ID(assets.yaml 의 `sounds`)로만 부른다. 끄기는 학생 설정(이 브라우저에 저장)과 반 설정(서버가 준 값) 둘 다 켜져 있어야 켜진다.
// 브라우저 자동재생 정책: 첫 키 입력 전에는 소리를 내지 않는다(SoundService.play 는 그 전에 아무것도 하지 않는다).
// 이 파일은 순수하다 — 실제 재생은 SoundBackend(sound-web.ts)가 맡아 시험이 가짜로 바꿔 끼운다.

export type SoundId =
  | "sfx-step"
  | "sfx-bump"
  | "sfx-pickup"
  | "sfx-door"
  | "sfx-crash"
  | "sfx-clear"
  | "sfx-star"
  | "sfx-floor-clear"
  | "sfx-fail";

export const SOUND_IDS: readonly SoundId[] = ["sfx-step", "sfx-bump", "sfx-pickup", "sfx-door", "sfx-crash", "sfx-clear", "sfx-star", "sfx-floor-clear", "sfx-fail"];

/** 소리를 내는 곳. 화면의 재생 코드는 이것만 안다. */
export interface SoundSink {
  play(id: SoundId): void;
}

export interface SoundBackend {
  /** 첫 키 입력에서 부른다(소리 내기 준비: 오디오 장치 깨우기·소리 파일 받기) */
  unlock(): void;
  play(id: SoundId): void;
}

export interface KeyValue {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** 브라우저 저장소. 막혀 있으면 이 화면이 열려 있는 동안만 기억한다. */
export function browserStore(): KeyValue {
  const memory = new Map<string, string>();
  return {
    getItem(key) {
      try {
        return localStorage.getItem(key);
      } catch {
        return memory.get(key) ?? null;
      }
    },
    setItem(key, value) {
      memory.set(key, value);
      try {
        localStorage.setItem(key, value);
      } catch {
        // 저장하지 못해도 이 화면에서는 바뀐 대로 간다
      }
    },
  };
}

export const SOUND_KEY = "dungeon.sound";

/** 학생 설정이 저장되는 칸 이름: 계정마다 따로(같은 PC 를 여럿이 쓴다). 로그인 전은 `guest`. */
export function soundKey(owner: string): string {
  return `${SOUND_KEY}.${owner}`;
}

export class SoundService implements SoundSink {
  private owner = "guest";
  private student = true;
  private cls = true;
  private keyed = false;
  private readonly listeners = new Set<() => void>();
  private readonly backend: SoundBackend;
  private readonly store: KeyValue;

  constructor(backend: SoundBackend, store: KeyValue = browserStore()) {
    this.backend = backend;
    this.store = store;
    this.student = this.read();
  }

  private read(): boolean {
    return this.store.getItem(soundKey(this.owner)) !== "off";
  }

  /** 로그인·로그아웃으로 쓰는 사람이 바뀌면 그 사람의 저장된 설정을 읽는다. 없으면 `guest`. */
  setOwner(owner: string | null): void {
    this.owner = owner ?? "guest";
    this.student = this.read();
    this.emit();
  }

  /** 학생 설정(저장된다). */
  studentOn(): boolean {
    return this.student;
  }

  setStudentOn(on: boolean): void {
    this.student = on;
    this.store.setItem(soundKey(this.owner), on ? "on" : "off");
    this.emit();
  }

  /** 반 설정(서버가 준 값). 받기 전·서버가 없을 때는 켜짐. */
  classOn(): boolean {
    return this.cls;
  }

  setClassOn(on: boolean): void {
    this.cls = on;
    this.emit();
  }

  /** 학생 설정과 반 설정 중 하나라도 끄면 꺼짐. */
  enabled(): boolean {
    return this.student && this.cls;
  }

  /** 첫 키 입력이 있었나(그 전에는 소리를 내지 않는다). */
  unlocked(): boolean {
    return this.keyed;
  }

  /** 키가 눌렸다: 소리를 낼 수 있게 된다. 키마다 불러도 된다(장치가 잠들었으면 다시 깨운다). */
  keyPressed(): void {
    this.keyed = true;
    this.backend.unlock();
  }

  play(id: SoundId): void {
    if (!this.keyed || !this.enabled()) return;
    this.backend.play(id);
  }

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    this.listeners.forEach((fn) => fn());
  }
}

/** 문서의 키 입력을 지켜 첫 키에서 소리를 연다. 끄는 함수를 돌려준다. */
export function unlockOnKey(target: Pick<EventTarget, "addEventListener" | "removeEventListener">, sound: SoundService): () => void {
  const onKey = () => sound.keyPressed();
  target.addEventListener("keydown", onKey, true);
  return () => target.removeEventListener("keydown", onKey, true);
}
