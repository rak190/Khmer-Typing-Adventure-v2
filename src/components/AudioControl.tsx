import { Volume1, Volume2, VolumeX } from 'lucide-react';
import { useAudioSettings } from '../audio/soundEngine';

export function AudioControl({ compact = false }: { compact?: boolean }) {
  const { muted, volume, toggleMute, setVolume } = useAudioSettings();

  const Icon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <div
      className="flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2 py-1"
      data-testid="audio-control"
    >
      <button
        type="button"
        data-testid="audio-mute-btn"
        onClick={(e) => {
          toggleMute();
          e.currentTarget.blur();
        }}
        title={muted ? 'Unmute Sound' : 'Mute Sound'}
        aria-label={muted ? 'Unmute Sound' : 'Mute Sound'}
        className={`transition ${
          muted ? 'text-rose-400 hover:text-rose-300' : 'text-slate-200 hover:text-amber-300'
        }`}
      >
        <Icon className="h-4 w-4" />
      </button>

      {!compact && (
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={muted ? 0 : Math.round(volume * 100)}
          aria-label="Sound Volume"
          data-testid="audio-volume-slider"
          onChange={(e) => {
            setVolume(Number(e.target.value) / 100);
          }}
          onMouseUp={(e) => e.currentTarget.blur()}
          className="h-1.5 w-14 cursor-pointer accent-amber-400"
        />
      )}
    </div>
  );
}
