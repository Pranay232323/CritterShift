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

type BiomeScenery = "garden" | "hollow" | "canopy" | "desert" | "alpine";

const BIOME_ARPEGGIOS: Record<BiomeScenery, { notes: number[]; bass: number[]; tempoMs: number }> = {
  garden: {
    notes: [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880, 698.46],
    bass: [261.63, 293.66],
    tempoMs: 420,
  },
  hollow: {
    notes: [440, 523.25, 659.25, 783.99, 659.25, 523.25, 587.33, 698.46],
    bass: [220, 196],
    tempoMs: 460,
  },
  canopy: {
    notes: [587.33, 739.99, 880, 739.99, 659.25, 783.99, 987.77, 783.99],
    bass: [293.66, 246.94],
    tempoMs: 390,
  },
  desert: {
    notes: [440, 554.37, 659.25, 880, 659.25, 554.37, 587.33, 739.99],
    bass: [220, 293.66],
    tempoMs: 430,
  },
  alpine: {
    notes: [493.88, 659.25, 739.99, 987.77, 739.99, 659.25, 587.33, 880],
    bass: [246.94, 196],
    tempoMs: 400,
  },
};

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicPlaying = false;
  private biome: BiomeScenery = "garden";
  muted = false;
  musicMuted = false;
  private adMuted = false;
  private portalMuted = false;

  private ensure() {
    if (this.ctx) return;
    try {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.45;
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

  suspend() {
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx?.state === "running") {
      void this.ctx.suspend().catch(() => {});
    }
  }

  setBiome(biome: BiomeScenery) {
    this.biome = biome;
  }

  private isSilenced(): boolean {
    return this.muted || this.adMuted || this.portalMuted;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.master) this.master.gain.value = this.isSilenced() ? 0 : 0.45;
    if (!this.isSilenced()) {
      this.resume();
      this.scheduleMusic();
    }
  }

  setAdMuted(adMuted: boolean) {
    this.adMuted = adMuted;
    if (this.master) this.master.gain.value = this.isSilenced() ? 0 : 0.45;
    if (this.isSilenced()) {
      this.suspend();
      return;
    }
    this.resume();
    this.scheduleMusic();
  }

  setPortalMuted(portalMuted: boolean) {
    this.portalMuted = portalMuted;
    if (this.master) this.master.gain.value = this.isSilenced() ? 0 : 0.45;
    if (this.isSilenced()) {
      this.suspend();
      return;
    }
    this.resume();
    this.scheduleMusic();
  }

  setMusicMuted(musicMuted: boolean) {
    this.musicMuted = musicMuted;
    if (musicMuted) {
      if (this.musicTimer !== null) window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    } else if (this.musicPlaying) {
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
    if (!this.musicPlaying || this.musicTimer !== null || !this.ctx || this.isSilenced() || this.musicMuted) return;
    const theme = BIOME_ARPEGGIOS[this.biome] ?? BIOME_ARPEGGIOS.garden;
    const note = theme.notes[this.musicStep % theme.notes.length];
    const bassNote = theme.bass[Math.floor(this.musicStep / 4) % theme.bass.length];
    this.tone(note, 0.36, "triangle", note, 0.085);
    if (this.musicStep % 4 === 0) this.tone(bassNote, 0.72, "sine", bassNote, 0.09);
    this.musicStep++;
    this.musicTimer = window.setTimeout(() => {
      this.musicTimer = null;
      this.scheduleMusic();
    }, theme.tempoMs);
  }

  private tone(freq: number, duration: number, type: OscillatorType = "sine", glideTo?: number, vol = 1) {
    this.ensure();
    if (!this.ctx || !this.master || this.isSilenced()) return;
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
