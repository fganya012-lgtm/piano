import { midiToFrequency } from '../game/notes';

interface ActiveVoice {
  midi: number;
  gain: GainNode;
  filter: BiquadFilterNode;
  oscillators: OscillatorNode[];
  noiseSource: AudioBufferSourceNode | null;
  released: boolean;
  sustained: boolean;
  stopTimer: number | null;
}

/**
 * Procedural Concert Grand Piano Synthesizer using Web Audio API.
 * Features:
 * - Multi-partial harmonic layering with slightly detuned unison string pairs
 * - Pitch-scaled decay (bass rings longer than treble)
 * - Soft felt hammer transient (filtered noise burst)
 * - Velocity-sensitive low-pass tone filter envelope
 * - Algorithmic concert-hall stereo reverb impulse buffer
 * - Polyphonic voice management with sustain pedal support & master limiter
 */
export class PianoSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private hammerBuffer: AudioBuffer | null = null;
  private voices = new Map<number, ActiveVoice[]>();
  private muted = false;
  private sustainActive = false;
  private volume = 0.85;

  private unlocked = false;

  public unlock(): void {
    try {
      // On iOS Safari 16.4+, switch audio session to 'playback' so the piano plays even if the ring/silent switch is ON
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if (nav.audioSession && nav.audioSession.type !== 'playback') {
        nav.audioSession.type = 'playback';
      }
    } catch {
      // Ignore unsupported audioSession API
    }

    if (!this.ctx) {
      this.initContext();
    }
    const ctx = this.ctx;
    if (!ctx) return;

    // Handle both 'suspended' AND iOS 'interrupted' states (e.g. after switching apps or locking screen)
    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => {
        // Ignore autoplay restrictions before gesture
      });
    }

    // Play a 1-sample silent buffer synchronously inside the user gesture to wake iOS WebKit / WeChat audio hardware
    if (!this.unlocked || ctx.state !== 'running') {
      try {
        const buffer = ctx.createBuffer(1, 1, ctx.sampleRate || 44100);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start(0);
        if (typeof source.stop === 'function') {
          source.stop(0);
        }
        this.unlocked = true;
      } catch {
        // Ignore if blocked before gesture
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.015);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.015);
    }
  }

  public setSustain(active: boolean): void {
    if (this.sustainActive === active) return;
    this.sustainActive = active;
    if (!active) {
      // Release all voices held solely by sustain pedal
      for (const [, list] of this.voices) {
        for (const v of list) {
          if (v.sustained && !v.released) {
            this.fadeOutVoice(v, 0.34);
          }
        }
      }
    }
  }

  private initContext(): void {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    let ctx: AudioContext;
    try {
      ctx = new AudioCtx({ latencyHint: 'interactive' });
    } catch {
      // Older Safari/WebView throws if latencyHint option is unsupported
      ctx = new AudioCtx();
    }
    this.ctx = ctx;

    // Gentle mastering compressor so big polyphonic chords stay warm & clean
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 3.5;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.18;

    const masterGain = ctx.createGain();
    masterGain.gain.value = this.muted ? 0 : this.volume;

    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.86;

    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.25;

    dryGain.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    // Optional hall reverb: guard so any mobile WebView quirk never breaks dry piano playback
    let convolver: ConvolverNode | null = null;
    try {
      const isMobile = /iPhone|iPad|iPod|Android|Mobile/i.test(navigator.userAgent);
      convolver = ctx.createConvolver();
      convolver.buffer = this.createConcertHallImpulse(ctx, isMobile ? 1.45 : 2.15, 2.6);
      wetGain.connect(convolver);
      convolver.connect(compressor);
    } catch {
      wetGain.connect(compressor);
    }

    this.compressor = compressor;
    this.masterGain = masterGain;
    this.dryGain = dryGain;
    this.wetGain = wetGain;
    this.convolver = convolver;
    this.hammerBuffer = this.createHammerNoiseBuffer(ctx);
  }

  private createConcertHallImpulse(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        // Early reflection warmth + smooth exponential tail
        const env = Math.pow(1 - t, decay) * (i < ctx.sampleRate * 0.012 ? i / (ctx.sampleRate * 0.012) : 1);
        const white = Math.random() * 2 - 1;
        // Simple one-pole lowpass so hall tail feels plush and woody, never metallic
        lp = lp * 0.72 + white * 0.28;
        data[i] = lp * env * 0.55;
      }
    }
    return impulse;
  }

  private createHammerNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.045);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, 2.8);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    return buffer;
  }

  public noteOn(midi: number, velocity = 0.82): void {
    this.unlock();
    if (!this.ctx || !this.dryGain || !this.wetGain || this.muted) return;

    const now = this.ctx.currentTime;
    const freq = midiToFrequency(midi);
    const vel = Math.max(0.18, Math.min(1.0, velocity));

    // Register factor: 0 at low C4, 1 at high B5
    const reg = Math.max(0, Math.min(1, (midi - 48) / 48));
    const decaySec = 3.2 - reg * 1.45; // Bass rings longer, treble crisper

    // Retrigger gracefully if same key already has too many overlapping voices
    const existing = this.voices.get(midi) ?? [];
    if (existing.length >= 3) {
      const oldest = existing.shift();
      if (oldest) this.fadeOutVoice(oldest, 0.05);
    }

    const voiceGain = this.ctx.createGain();
    voiceGain.gain.setValueAtTime(0.0001, now);
    // Crisp felt attack with slight bloom
    const peakGain = 0.26 * vel * (1.08 - reg * 0.16);
    voiceGain.gain.linearRampToValueAtTime(peakGain, now + 0.006);
    voiceGain.gain.exponentialRampToValueAtTime(peakGain * 0.54, now + 0.12);
    voiceGain.gain.exponentialRampToValueAtTime(0.0008, now + decaySec);

    // Subtle stereo panning matching piano bass-left -> treble-right (safe fallback for older mobile WebViews)
    let outputNode: AudioNode = voiceGain;
    if (typeof this.ctx.createStereoPanner === 'function') {
      try {
        const pan = this.ctx.createStereoPanner();
        pan.pan.value = Math.max(-0.55, Math.min(0.55, (midi - 71.5) / 22));
        voiceGain.connect(pan);
        outputNode = pan;
      } catch {
        outputNode = voiceGain;
      }
    }

    // Velocity-sensitive warm low-pass filter sweep
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const startCutoff = Math.min(11500, freq * (4.8 + vel * 5.2));
    const settleCutoff = Math.min(6200, freq * 2.15 + 320);
    filter.frequency.setValueAtTime(startCutoff, now);
    filter.frequency.exponentialRampToValueAtTime(settleCutoff, now + 0.42);
    filter.Q.value = 0.85;

    // Layer 1: Pure warm fundamental (sine)
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);
    const g1 = this.ctx.createGain();
    g1.gain.value = 0.62;
    osc1.connect(g1).connect(filter);

    // Layer 2: Unison string pair slightly sharp (warm acoustic chorus)
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq, now);
    osc2.detune.setValueAtTime(2.6, now);
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.36;
    osc2.connect(g2).connect(filter);

    // Layer 3: Second harmonic with subtle inharmonicity (piano string stiffness)
    const osc3 = this.ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 2.0018, now);
    osc3.detune.setValueAtTime(-1.8, now);
    const g3 = this.ctx.createGain();
    g3.gain.setValueAtTime(0.24 * vel, now);
    g3.gain.exponentialRampToValueAtTime(0.03, now + decaySec * 0.45);
    osc3.connect(g3).connect(filter);

    // Layer 4: Delicate 3rd harmonic sparkle for acoustic bell-like presence
    const osc4 = this.ctx.createOscillator();
    osc4.type = 'sawtooth';
    osc4.frequency.setValueAtTime(freq * 3.004, now);
    const g4 = this.ctx.createGain();
    g4.gain.setValueAtTime(0.055 * vel, now);
    g4.gain.exponentialRampToValueAtTime(0.0005, now + 0.38);
    osc4.connect(g4).connect(filter);

    // Soft felt hammer strike transient
    let noiseSource: AudioBufferSourceNode | null = null;
    if (this.hammerBuffer) {
      noiseSource = this.ctx.createBufferSource();
      noiseSource.buffer = this.hammerBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = Math.min(4800, 900 + freq * 1.4);
      bp.Q.value = 1.4;
      const ng = this.ctx.createGain();
      ng.gain.value = 0.14 * vel;
      noiseSource.connect(bp).connect(ng).connect(voiceGain);
      noiseSource.start(now);
    }

    filter.connect(voiceGain);
    outputNode.connect(this.dryGain);
    outputNode.connect(this.wetGain);

    const oscillators = [osc1, osc2, osc3, osc4];
    for (const o of oscillators) {
      o.start(now);
    }

    const voice: ActiveVoice = {
      midi,
      gain: voiceGain,
      filter,
      oscillators,
      noiseSource,
      released: false,
      sustained: false,
      stopTimer: window.setTimeout(() => {
        this.cleanupVoice(voice);
      }, (decaySec + 0.2) * 1000),
    };

    existing.push(voice);
    this.voices.set(midi, existing);
  }

  public noteOff(midi: number): void {
    const list = this.voices.get(midi);
    if (!list || list.length === 0) return;

    for (const v of list) {
      if (v.released) continue;
      if (this.sustainActive) {
        v.sustained = true;
      } else {
        this.fadeOutVoice(v, 0.28);
      }
    }
  }

  public playChime(type: 'start' | 'victory' = 'start'): void {
    this.unlock();
    if (this.muted || !this.ctx) return;
    const notes = type === 'victory' ? [60, 64, 67, 72, 76, 79] : [60, 67, 72];
    notes.forEach((m, idx) => {
      window.setTimeout(() => {
        this.noteOn(m, 0.58);
        window.setTimeout(() => this.noteOff(m), 520);
      }, idx * 85);
    });
  }

  public releaseAll(): void {
    for (const [, list] of this.voices) {
      for (const v of list) {
        if (!v.released) this.fadeOutVoice(v, 0.14);
      }
    }
  }

  private fadeOutVoice(voice: ActiveVoice, releaseSec: number): void {
    if (!this.ctx || voice.released) return;
    voice.released = true;
    const now = this.ctx.currentTime;
    try {
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueAtTime(Math.max(0.0001, voice.gain.gain.value), now);
      voice.gain.gain.exponentialRampToValueAtTime(0.0001, now + releaseSec);
    } catch {
      // Ignore already-closed audio nodes
    }
    if (voice.stopTimer !== null) {
      window.clearTimeout(voice.stopTimer);
    }
    voice.stopTimer = window.setTimeout(() => {
      this.cleanupVoice(voice);
    }, (releaseSec + 0.08) * 1000);
  }

  private cleanupVoice(voice: ActiveVoice): void {
    if (voice.stopTimer !== null) {
      window.clearTimeout(voice.stopTimer);
      voice.stopTimer = null;
    }
    for (const o of voice.oscillators) {
      try {
        o.stop();
        o.disconnect();
      } catch {
        // Ignore already stopped oscillators
      }
    }
    if (voice.noiseSource) {
      try {
        voice.noiseSource.stop();
        voice.noiseSource.disconnect();
      } catch {
        // Ignore
      }
    }
    try {
      voice.filter.disconnect();
      voice.gain.disconnect();
    } catch {
      // Ignore
    }
    const list = this.voices.get(voice.midi);
    if (list) {
      const idx = list.indexOf(voice);
      if (idx >= 0) list.splice(idx, 1);
      if (list.length === 0) this.voices.delete(voice.midi);
    }
  }

  public dispose(): void {
    this.releaseAll();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.convolver = null;
    this.compressor = null;
    this.masterGain = null;
    this.dryGain = null;
    this.wetGain = null;
  }
}

export const pianoSynth = new PianoSynth();
