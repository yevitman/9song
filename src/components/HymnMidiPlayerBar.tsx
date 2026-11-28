import React, { useEffect, useState, useCallback } from 'react';
import { Play, Pause, Square, Music, Loader2 } from 'lucide-react';
import { getMidiFile } from '../services/midiDb';
import { midiPlayer, PlayerStatus } from '../services/midiPlayer';

interface HymnMidiPlayerBarProps {
  chapter: number;
  hymnTitle: string;
}

export const HymnMidiPlayerBar: React.FC<HymnMidiPlayerBarProps> = ({
  chapter,
}) => {
  const [midiData, setMidiData] = useState<ArrayBuffer | null>(null);
  const [isCheckingMidi, setIsCheckingMidi] = useState<boolean>(true);
  const [playerStatus, setPlayerStatus] = useState<PlayerStatus>(() => midiPlayer.getStatus());

  // Load MIDI for current chapter
  useEffect(() => {
    let active = true;
    setIsCheckingMidi(true);

    // Stop previous playing song if chapter changes
    const current = midiPlayer.getStatus();
    if (current.chapter !== chapter && current.state !== 'idle') {
      midiPlayer.stop();
    }

    getMidiFile(chapter)
      .then((data) => {
        if (!active) return;
        setMidiData(data);
        setIsCheckingMidi(false);
      })
      .catch(() => {
        if (!active) return;
        setMidiData(null);
        setIsCheckingMidi(false);
      });

    return () => {
      active = false;
      midiPlayer.stop();
    };
  }, [chapter]);

  // Subscribe to player status
  useEffect(() => {
    const unsubscribe = midiPlayer.subscribe((status) => {
      setPlayerStatus(status);
    });
    return () => {
      unsubscribe();
    };
  }, []);

  const isCurrentChapter = playerStatus.chapter === chapter;
  const isPlaying = isCurrentChapter && playerStatus.state === 'playing';
  const isPaused = isCurrentChapter && playerStatus.state === 'paused';
  const isLoading = isCurrentChapter && playerStatus.state === 'loading';

  const handlePlayToggle = useCallback(async () => {
    if (!midiData) return;

    if (isPlaying) {
      midiPlayer.pause();
    } else if (isPaused) {
      midiPlayer.resume();
    } else {
      await midiPlayer.play(chapter, midiData);
    }
  }, [midiData, isPlaying, isPaused, chapter]);

  const handleStop = useCallback(() => {
    midiPlayer.stop();
  }, []);

  // Checking MIDI state
  if (isCheckingMidi) {
    return (
      <div className="flex items-center justify-center w-8 h-8 rounded-full bg-stone-100 text-stone-400" title="반주 확인 중">
        <Loader2 className="w-4 h-4 animate-spin" />
      </div>
    );
  }

  // Case 1: No MIDI registered for this chapter
  if (!midiData) {
    return (
      <div
        id="btn-midi-none"
        className="flex items-center justify-center w-8 h-8 rounded-full bg-stone-100 text-stone-300 select-none cursor-not-allowed border border-stone-200/60"
        title="반주 음원 미등록"
        aria-label="반주 음원 미등록"
      >
        <Music className="w-4 h-4" />
      </div>
    );
  }

  // Case 2: MIDI exists - Only symbols (icons)
  return (
    <div
      id="midi-player-controls"
      className="inline-flex items-center space-x-1.5"
    >
      {/* Play / Pause Toggle Button (Symbol Only) */}
      <button
        type="button"
        id="btn-midi-play-toggle"
        onClick={handlePlayToggle}
        disabled={isLoading}
        aria-label={isPlaying ? '일시정지' : '재생'}
        title={isPlaying ? '일시정지' : isPaused ? '계속 재생' : '반주 재생'}
        className={`w-8.5 h-8.5 rounded-full flex items-center justify-center transition-all active:scale-92 shadow-xs cursor-pointer ${
          isPlaying
            ? 'bg-amber-700 hover:bg-amber-800 text-white ring-2 ring-amber-400 ring-offset-1'
            : isPaused
            ? 'bg-amber-700 hover:bg-amber-800 text-white'
            : 'bg-amber-800 hover:bg-amber-900 text-white'
        }`}
      >
        {isLoading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : isPlaying ? (
          <Pause className="w-4 h-4 fill-current" />
        ) : (
          <Play className="w-4 h-4 fill-current ml-0.5" />
        )}
      </button>

      {/* Stop Button (Symbol Only, shown during playback or pause) */}
      {(isPlaying || isPaused) && (
        <button
          type="button"
          id="btn-midi-stop"
          onClick={handleStop}
          aria-label="정지"
          title="처음부터 정지"
          className="w-8.5 h-8.5 rounded-full border border-stone-300 bg-white hover:bg-stone-100 text-stone-700 active:scale-92 flex items-center justify-center shadow-2xs transition-all cursor-pointer"
        >
          <Square className="w-3.5 h-3.5 fill-current" />
        </button>
      )}
    </div>
  );
};
