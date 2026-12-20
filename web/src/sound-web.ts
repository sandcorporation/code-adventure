// 실제 재생(Web Audio). 첫 키 입력 뒤(unlock)에 오디오 장치를 깨우고 소리 파일을 받아 풀어 둔다. 받기·풀기가 실패하면 그 소리만 조용히 건너뛴다.
import type { SoundBackend, SoundId } from "./sound.ts";
import { SOUND_IDS } from "./sound.ts";

interface SoundEntry { file: string }

const VOLUME = 0.5;

export class WebAudioBackend implements SoundBackend {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private readonly buffers = new Map<SoundId, AudioBuffer>();
  private loading: Promise<void> | null = null;
  private readonly base: string;

  constructor(base = `${import.meta.env.BASE_URL}assets/`) {
    this.base = base;
  }

  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = VOLUME;
      this.gain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => undefined);
    this.loading ??= this.load();
  }

  private async load(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      const res = await fetch(`${this.base}manifest.json`);
      if (!res.ok) throw new Error(String(res.status));
      const sounds = ((await res.json()) as { sounds?: Record<string, SoundEntry> }).sounds ?? {};
      await Promise.all(
        SOUND_IDS.map(async (id) => {
          const entry = sounds[id];
          if (!entry) return;
          try {
            const bytes = await (await fetch(`${this.base}${entry.file}`)).arrayBuffer();
            this.buffers.set(id, await ctx.decodeAudioData(bytes));
          } catch {
            console.warn(`소리 ${id} 를 못 읽음 — 이 소리는 건너뛴다`);
          }
        }),
      );
    } catch {
      console.warn("에셋 목록(manifest.json)의 소리를 못 읽음 — 소리 없이 간다");
    }
  }

  play(id: SoundId): void {
    const ctx = this.ctx;
    const buffer = this.buffers.get(id);
    if (!ctx || !this.gain || !buffer || ctx.state !== "running") return;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.gain);
    src.start();
  }
}
