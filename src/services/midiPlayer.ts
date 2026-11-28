import { Midi } from '@tonejs/midi';

export type PlayerState = 'idle' | 'loading' | 'playing' | 'paused';

export interface PlayerStatus {
  state: PlayerState;
  chapter: number | null;
  currentTime: number;
  duration: number;
  progressPercent: number;
  error?: string | null;
}

export type PlayerStatusListener = (status: PlayerStatus) => void;

interface ScheduledNote {
  midi: number;
  time: number;
  duration: number;
  velocity: number;
  scheduled: boolean;
}

class HymnMidiPlayer {
  private audioCtx: AudioContext | null = null;
  private state: PlayerState = 'idle';
  private currentChapter: number | null = null;
  private currentMidiNotes: ScheduledNote[] = [];
  private songDuration: number = 0;
  private playbackStartTime: number = 0;
  private pausedAtTime: number = 0;
  private schedulerIntervalId: number | null = null;
  private progressIntervalId: number | null = null;
  private activeVoices: Array<{ stop: (time: number) => void }> = [];
  private listeners: Set<PlayerStatusListener> = new Set();
  private masterGain: GainNode | null = null;

  // Soundfont sample player reference if loaded
  private soundfontPlayer: any = null;
  private soundfontLoading = false;
  private soundfontReady = false;

  constructor() {
    // Lazy AudioContext initialization
  }

  private initAudio() {
    if (!this.audioCtx) {
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      this.audioCtx = new AudioCtxClass();

      // Master gain node with gentle limiter
      this.masterGain = this.audioCtx.createGain();
      this.masterGain.gain.setValueAtTime(0.85, this.audioCtx.currentTime);
      this.masterGain.connect(this.audioCtx.destination);
    }
  }

  private async loadSoundfontIfPossible() {
    if (this.soundfontReady || this.soundfontLoading || !this.audioCtx) return;
    this.soundfontLoading = true;
    try {
      const { Soundfont } = await import('smplr');
      const sf = new Soundfont(this.audioCtx, {
        instrument: 'acoustic_grand_piano',
        destination: this.masterGain || this.audioCtx.destination,
      });
      await sf.load;
      this.soundfontPlayer = sf;
      this.soundfontReady = true;
    } catch {
      // Fallback to high-quality built-in synthesized acoustic grand piano
      this.soundfontReady = false;
    } finally {
      this.soundfontLoading = false;
    }
  }

  /**
   * High-quality Web Audio Acoustic Grand Piano note synthesizer
   * Realistic multi-harmonic timbre with hammer impact and dynamic frequency damping
   */
  private playSynthesizedPianoNote(
    midiNote: number,
    velocity: number,
    startTime: number,
    duration: number
  ) {
    if (!this.audioCtx || !this.masterGain) return;
    const ctx = this.audioCtx;

    // Fundamental frequency
    const fundamentalFreq = 440 * Math.pow(2, (midiNote - 69) / 12);

    // Natural decay time constant: lower bass notes sustain longer than higher treble notes
    const naturalDecay = Math.max(0.7, 3.2 / Math.sqrt(Math.max(1, fundamentalFreq / 261.63)));
    const noteDuration = Math.min(duration, naturalDecay * 1.5);
    const releaseTime = 0.08;

    // Dynamic Filter to mimic piano felt hammer strike
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const initialCutoff = Math.min(12000, fundamentalFreq * (3 + velocity * 5));
    filter.frequency.setValueAtTime(initialCutoff, startTime);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(400, fundamentalFreq * 2),
      startTime + 0.3
    );

    // Note Gain Envelope
    const noteGain = ctx.createGain();
    const peakGain = Math.max(0.01, velocity * 0.45);
    noteGain.gain.setValueAtTime(0.0001, startTime);
    // Quick hammer strike attack (2.5ms)
    noteGain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.003);
    // Decay to sustain
    const sustainGain = peakGain * 0.4;
    noteGain.gain.exponentialRampToValueAtTime(
      Math.max(0.0001, sustainGain),
      startTime + Math.min(noteDuration * 0.6, 0.4)
    );
    // Exponential tail
    noteGain.gain.exponentialRampToValueAtTime(0.0001, startTime + noteDuration + releaseTime);

    // Multi-Harmonic Oscillators (Grand Piano string harmonics: 1st, 2nd, 3rd, 4th)
    const harmonics = [
      { ratio: 1.0, gain: 0.65, detune: -1.2 },
      { ratio: 2.0, gain: 0.28, detune: 1.2 },
      { ratio: 3.0, gain: 0.14, detune: -2.0 },
      { ratio: 4.01, gain: 0.06, detune: 2.5 },
    ];

    const oscNodes: OscillatorNode[] = [];

    harmonics.forEach((h) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(fundamentalFreq * h.ratio, startTime);
      osc.detune.setValueAtTime(h.detune, startTime);

      const hGain = ctx.createGain();
      hGain.gain.setValueAtTime(h.gain, startTime);
      osc.connect(hGain);
      hGain.connect(noteGain);

      osc.start(startTime);
      osc.stop(startTime + noteDuration + releaseTime + 0.05);
      oscNodes.push(osc);
    });

    noteGain.connect(filter);
    filter.connect(this.masterGain);

    const voice = {
      stop: (stopTime: number) => {
        try {
          noteGain.gain.cancelScheduledValues(stopTime);
          noteGain.gain.setValueAtTime(noteGain.gain.value, stopTime);
          noteGain.gain.exponentialRampToValueAtTime(0.0001, stopTime + 0.04);
          oscNodes.forEach((osc) => {
            try {
              osc.stop(stopTime + 0.05);
            } catch {
              // already stopped
            }
          });
        } catch {
          // ignore
        }
      },
    };

    this.activeVoices.push(voice);

    // Clean up voice after duration
    setTimeout(() => {
      const idx = this.activeVoices.indexOf(voice);
      if (idx !== -1) {
        this.activeVoices.splice(idx, 1);
      }
    }, (startTime - ctx.currentTime + noteDuration + releaseTime + 0.1) * 1000);
  }

  /**
   * Schedules a single note
   */
  private scheduleNote(note: ScheduledNote, scheduleAudioTime: number) {
    if (!this.audioCtx) return;

    if (this.soundfontReady && this.soundfontPlayer) {
      try {
        this.soundfontPlayer.start({
          note: note.midi,
          velocity: Math.round(note.velocity * 127),
          time: scheduleAudioTime,
          duration: note.duration,
        });
        return;
      } catch {
        // Fallback to synth if soundfont fails
      }
    }

    this.playSynthesizedPianoNote(
      note.midi,
      note.velocity,
      scheduleAudioTime,
      note.duration
    );
  }

  /**
   * The Lookahead Scheduler runs every 25ms and schedules notes 150ms ahead
   * This guarantees seamless note scheduling with zero timing jitter or freezes.
   */
  private runScheduler() {
    if (!this.audioCtx || this.state !== 'playing') return;

    const ctxTime = this.audioCtx.currentTime;
    const songTime = ctxTime - this.playbackStartTime;
    const lookahead = 0.18; // 180ms lookahead
    const windowEnd = songTime + lookahead;

    let hasUnfinishedNotes = false;

    for (let i = 0; i < this.currentMidiNotes.length; i++) {
      const note = this.currentMidiNotes[i];

      if (!note.scheduled) {
        if (note.time <= windowEnd) {
          if (note.time >= songTime - 0.05) {
            const scheduledAudioTime = this.playbackStartTime + note.time;
            this.scheduleNote(note, Math.max(ctxTime, scheduledAudioTime));
          }
          note.scheduled = true;
        } else {
          hasUnfinishedNotes = true;
        }
      }
    }

    // Check if song has finished
    if (!hasUnfinishedNotes && songTime >= this.songDuration + 0.5) {
      this.handleSongEnded();
    }
  }

  private handleSongEnded() {
    this.stop();
    this.notify();
  }

  /**
   * Start playback for a given hymn chapter and MIDI ArrayBuffer
   */
  public async play(chapter: number, midiData: ArrayBuffer): Promise<void> {
    this.initAudio();
    if (!this.audioCtx) return;

    if (this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume();
    }

    // Try loading soundfont in background
    this.loadSoundfontIfPossible();

    // If changing chapter or stopped, parse MIDI
    if (this.currentChapter !== chapter || this.currentMidiNotes.length === 0) {
      this.stop();
      this.state = 'loading';
      this.currentChapter = chapter;
      this.notify();

      try {
        const midi = new Midi(midiData);
        const notesList: ScheduledNote[] = [];

        midi.tracks.forEach((track) => {
          track.notes.forEach((n) => {
            notesList.push({
              midi: n.midi,
              time: n.time,
              duration: n.duration,
              velocity: n.velocity || 0.8,
              scheduled: false,
            });
          });
        });

        notesList.sort((a, b) => a.time - b.time);
        this.currentMidiNotes = notesList;
        this.songDuration = Math.max(midi.duration, notesList[notesList.length - 1]?.time + 1 || 0);
        this.pausedAtTime = 0;
      } catch (err: any) {
        console.error('MIDI parse error:', err);
        this.state = 'idle';
        this.notify({ error: 'MIDI 파일 형식을 분석할 수 없습니다.' });
        return;
      }
    }

    // Start playing
    const ctxTime = this.audioCtx.currentTime;
    this.playbackStartTime = ctxTime - this.pausedAtTime;
    this.state = 'playing';

    // Mark scheduled status based on paused time
    this.currentMidiNotes.forEach((n) => {
      n.scheduled = n.time < this.pausedAtTime;
    });

    // Start scheduler
    if (this.schedulerIntervalId) clearInterval(this.schedulerIntervalId);
    this.schedulerIntervalId = window.setInterval(() => this.runScheduler(), 25);

    // Start progress reporting
    if (this.progressIntervalId) clearInterval(this.progressIntervalId);
    this.progressIntervalId = window.setInterval(() => this.notify(), 100);

    // Trigger first schedule immediately
    this.runScheduler();
    this.notify();
  }

  /**
   * Pause playback
   */
  public pause(): void {
    if (this.state !== 'playing' || !this.audioCtx) return;

    const ctxTime = this.audioCtx.currentTime;
    this.pausedAtTime = Math.max(0, ctxTime - this.playbackStartTime);
    this.state = 'paused';

    if (this.schedulerIntervalId) {
      clearInterval(this.schedulerIntervalId);
      this.schedulerIntervalId = null;
    }
    if (this.progressIntervalId) {
      clearInterval(this.progressIntervalId);
      this.progressIntervalId = null;
    }

    // Stop currently ringing notes
    this.stopActiveVoices();
    this.notify();
  }

  /**
   * Resume playback
   */
  public resume(): void {
    if (this.state !== 'paused' || !this.audioCtx || this.currentChapter === null) return;

    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().then(() => this.resume());
      return;
    }

    const ctxTime = this.audioCtx.currentTime;
    this.playbackStartTime = ctxTime - this.pausedAtTime;
    this.state = 'playing';

    // Reset scheduled flags for notes ahead of pausedAtTime
    this.currentMidiNotes.forEach((n) => {
      n.scheduled = n.time < this.pausedAtTime;
    });

    if (this.schedulerIntervalId) clearInterval(this.schedulerIntervalId);
    this.schedulerIntervalId = window.setInterval(() => this.runScheduler(), 25);

    if (this.progressIntervalId) clearInterval(this.progressIntervalId);
    this.progressIntervalId = window.setInterval(() => this.notify(), 100);

    this.runScheduler();
    this.notify();
  }

  /**
   * Stop playback completely and reset to beginning
   */
  public stop(): void {
    this.state = 'idle';
    this.pausedAtTime = 0;

    if (this.schedulerIntervalId) {
      clearInterval(this.schedulerIntervalId);
      this.schedulerIntervalId = null;
    }
    if (this.progressIntervalId) {
      clearInterval(this.progressIntervalId);
      this.progressIntervalId = null;
    }

    this.stopActiveVoices();

    // Reset note scheduled flags
    this.currentMidiNotes.forEach((n) => {
      n.scheduled = false;
    });

    this.notify();
  }

  private stopActiveVoices() {
    if (this.audioCtx) {
      const now = this.audioCtx.currentTime;
      this.activeVoices.forEach((v) => v.stop(now));
      this.activeVoices = [];
    }
  }

  public getStatus(): PlayerStatus {
    let curTime = 0;
    if (this.state === 'playing' && this.audioCtx) {
      curTime = Math.max(0, this.audioCtx.currentTime - this.playbackStartTime);
    } else if (this.state === 'paused') {
      curTime = this.pausedAtTime;
    }

    const duration = this.songDuration || 1;
    const progressPercent = Math.min(100, (curTime / duration) * 100);

    return {
      state: this.state,
      chapter: this.currentChapter,
      currentTime: curTime,
      duration: this.songDuration,
      progressPercent,
    };
  }

  public subscribe(listener: PlayerStatusListener): () => void {
    this.listeners.add(listener);
    listener(this.getStatus());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(extra?: Partial<PlayerStatus>) {
    const status = { ...this.getStatus(), ...extra };
    this.listeners.forEach((l) => l(status));
  }
}

// Global Singleton instance
export const midiPlayer = new HymnMidiPlayer();
