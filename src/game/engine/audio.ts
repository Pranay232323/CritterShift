// Lightweight procedural sound effects via WebAudio oscillators.
// No external audio assets are required, so there is nothing with unclear
// licensing bundled with the game. If WebAudio is unavailable the game
// simply stays silent and fully playable.

type SfxName =
  | "jump"
  | "flap"
  | "land"
  | "collect"
  | "hidden"
  | "transform"
  | "magnetAttach"
  | "magnetDetach"
  | "checkpoint"
  | "finish"
  | "click"
  | "hurt"
  | "bounce"
  | "boost"
  | "smash";

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicPlaying = false;
  muted = false;

  private ensure() {
    if (this.ctx) return;
    try {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  resume() {
    this.ensure();
    if (this.ctx?.state === "suspended") {
      void this.ctx.resume().then(() => this.scheduleMusic()).catch(() => {});
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
    if (!muted) {
      this.resume();
      this.scheduleMusic();
    }
  }

  setMusicPlaying(playing: boolean) {
    this.musicPlaying = playing;
    if (!playing) {
      if (this.musicTimer !== null) window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
      return;
    }
    this.ensure();
    if (this.ctx?.state === "suspended") {
      void this.ctx.resume().then(() => this.scheduleMusic()).catch(() => {});
    } else {
      this.scheduleMusic();
    }
  }

  private scheduleMusic() {
    if (!this.musicPlaying || this.musicTimer !== null || !this.ctx || this.muted) return;
    const melody = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880, 698.46];
    const note = melody[this.musicStep % melody.length];
    this.tone(note, 0.32, "sine", note * 1.01, 0.18);
    if (this.musicStep % 4 === 0) this.tone(note / 2, 0.62, "triangle", note / 2, 0.12);
    this.musicStep++;
    this.musicTimer = window.setTimeout(() => {
      this.musicTimer = null;
      this.scheduleMusic();
    }, 360);
  }

  private tone(freq: number, duration: number, type: OscillatorType = "sine", glideTo?: number, vol = 1) {
    this.ensure();
    if (!this.ctx || !this.master || this.muted) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    if (glideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, glideTo), this.ctx.currentTime + duration);
    gain.gain.setValueAtTime(vol, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start();
    osc.stop(this.ctx.currentTime + duration + 0.02);
  }

  play(name: SfxName) {
    this.ensure();
    if (this.ctx?.state === "suspended") {
      void this.ctx.resume().then(() => this.scheduleMusic()).catch(() => {});
    }
    switch (name) {
      case "jump":
        this.tone(320, 0.18, "square", 540, 0.25);
        break;
      case "flap":
        this.tone(240, 0.1, "triangle", 420, 0.18);
        break;
      case "bounce":
        this.tone(240, 0.18, "sine", 780, 0.3);
        break;
      case "boost":
        this.tone(280, 0.14, "sawtooth", 860, 0.2);
        setTimeout(() => this.tone(520, 0.16, "triangle", 1040, 0.22), 50);
        break;
      case "smash":
        this.tone(180, 0.12, "square", 75, 0.28);
        break;
      case "land":
        this.tone(160, 0.12, "sine", 80, 0.3);
        break;
      case "collect":
        this.tone(740, 0.1, "triangle", 1100, 0.3);
        break;
      case "hidden":
        this.tone(500, 0.12, "triangle", 900, 0.25);
        setTimeout(() => this.tone(900, 0.18, "triangle", 1300, 0.25), 90);
        break;
      case "transform":
        this.tone(220, 0.22, "sawtooth", 660, 0.22);
        break;
      case "magnetAttach":
        this.tone(180, 0.15, "square", 420, 0.22);
        break;
      case "magnetDetach":
        this.tone(420, 0.12, "square", 180, 0.2);
        break;
      case "checkpoint":
        this.tone(440, 0.1, "sine", 660, 0.25);
        setTimeout(() => this.tone(660, 0.14, "sine", 880, 0.25), 80);
        break;
      case "finish":
        [0, 90, 180, 280].forEach((d, i) =>
          setTimeout(() => this.tone(440 + i * 120, 0.22, "triangle", 440 + i * 180, 0.3), d)
        );
        break;
      case "click":
        this.tone(500, 0.05, "square", 500, 0.15);
        break;
      case "hurt":
        this.tone(150, 0.2, "sawtooth", 60, 0.28);
        break;
    }
  }
}

export const audio = new AudioManager();
