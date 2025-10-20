// ======================================================
// 🎧 AudioSoil v1.6 — Robust Transport Engine (Multi-Stem)
// ------------------------------------------------------
// - Fixed: play/pause/resume/stop works repeatedly
// - No one-shot lockout (sources rebuilt automatically)
// - Tracks playback time for resume
// - Fully TypeScript-safe, no warnings
// ======================================================

export class AudioSoil {
  private ctx: AudioContext;
  private stems: Record<
    string,
    {
      buffer: AudioBuffer;
      source?: AudioBufferSourceNode;
      analyser: AnalyserNode;
      data: Float32Array;
    }
  > = {};
  private masterGain: GainNode;
  private fftSize: number;
  public isPlaying = false;

  private startTime = 0;
  private pauseTime = 0;
  private offset = 0;

  constructor(fftSize = 2048) {
    this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    this.masterGain = this.ctx.createGain();
    this.masterGain.connect(this.ctx.destination);
    this.fftSize = fftSize;
  }

  // ---------- 📂 Load ----------
  async load(files: Record<string, string> | string): Promise<void> {
    await this._reset();

    if (typeof files === "string") {
      const buffer = await this._fetchAndDecode(files);
      this._createStem("master", buffer);
    } else {
      for (const [name, path] of Object.entries(files)) {
        const buffer = await this._fetchAndDecode(path);
        this._createStem(name, buffer);
      }
    }
  }

  private async _fetchAndDecode(url: string): Promise<AudioBuffer> {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`[AudioSoil] Failed to fetch: ${url}`);
    const arr = await res.arrayBuffer();
    return await this.ctx.decodeAudioData(arr);
  }

  private _createStem(name: string, buffer: AudioBuffer): void {
    const analyser = this.ctx.createAnalyser();
    analyser.fftSize = this.fftSize;
    analyser.smoothingTimeConstant = 0.6;
    const data = new Float32Array(analyser.frequencyBinCount);
    this.stems[name] = { buffer, analyser, data };
  }

  // ---------- ▶️ Transport ----------
  play(): void {
    if (!this.isReady()) return;

    // If already playing, ignore
    if (this.isPlaying) return;

    // Create new buffer sources each time (Web Audio limitation)
    for (const [name, stem] of Object.entries(this.stems)) {
      const src = this.ctx.createBufferSource();
      src.buffer = stem.buffer;
      src.connect(stem.analyser);
      stem.analyser.connect(this.masterGain);
      src.start(0, this.offset);
      stem.source = src;

      // When finished, stop state
      src.onended = () => {
        if (this.isPlaying) this.stop();
      };
    }

    this.startTime = this.ctx.currentTime - this.offset;
    this.isPlaying = true;
    void this.ctx.resume();
  }

  pause(): void {
    if (!this.isPlaying) return;

    this.pauseTime = this.ctx.currentTime;
    this.offset = this.pauseTime - this.startTime;

    for (const stem of Object.values(this.stems)) {
      try {
        stem.source?.stop();
      } catch {}
      stem.source = undefined;
    }

    this.isPlaying = false;
  }

  stop(): void {
    for (const stem of Object.values(this.stems)) {
      try {
        stem.source?.stop();
      } catch {}
      stem.source = undefined;
    }
    this.offset = 0;
    this.pauseTime = 0;
    this.startTime = 0;
    this.isPlaying = false;
  }

  private async _reset(): Promise<void> {
    this.stop();
    this.stems = {};
  }

  // ---------- 🎛️ Energy ----------
  getStemEnergy(name: string): number {
    const stem = this.stems[name];
    if (!stem) return 0;
    (stem.analyser as any).getFloatTimeDomainData(stem.data);
    let sum = 0;
    const buf = stem.data;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    return Math.sqrt(sum / buf.length);
  }

  getEnergies(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const name in this.stems) out[name] = this.getStemEnergy(name);
    return out;
  }

  isReady(): boolean {
    return Object.keys(this.stems).length > 0;
  }
}
