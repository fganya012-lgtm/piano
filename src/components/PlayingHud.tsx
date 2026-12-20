import {
  JUDGMENT_LABELS,
  getComboMultiplier,
  type PlayMode,
} from '../game/engine';
import type { KeyboardMode } from '../game/notes';
import {
  CHORD_DRILLS,
  CHORD_PATTERNS,
  CHORD_RHYTHMS,
  MUSICAL_KEYS,
  type ChordDrillId,
  type ChordPatternId,
  type ChordRhythmId,
} from '../game/chords';
import { getActiveSongCue, type SongChart } from '../game/songs';
import type { CameraPreset, HudSnapshot } from '../three/PianoSceneController';

interface PlayingHudProps {
  hud: HudSnapshot;
  songs: readonly SongChart[];
  selectedSong: SongChart;
  chordRootPc: number;
  chordDrillId: ChordDrillId;
  chordPatternId: ChordPatternId;
  chordRhythmId: ChordRhythmId;
  playMode: PlayMode;
  keyboardMode: KeyboardMode;
  cameraPreset: CameraPreset;
  showLegends: boolean;
  speedScale: number;
  muted: boolean;
  dockOpen: boolean;
  onToggleDock: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onChangeMode: (mode: PlayMode) => void;
  onChangeKeyboardMode: (mode: KeyboardMode) => void;
  onSelectSong: (songId: string) => void;
  onUpdateChordConfig: (patch: {
    rootPc?: number;
    drillId?: ChordDrillId;
    patternId?: ChordPatternId;
    rhythmId?: ChordRhythmId;
    refSongId?: string | null;
  }) => void;
  onChangeCamera: (preset: CameraPreset) => void;
  onToggleLegends: () => void;
  onChangeSpeed: (speed: number) => void;
  onRefreshRandom: () => void;
}

const CAMERA_OPTIONS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'overhead', label: '俯视全景' },
  { id: 'play', label: '演奏视角' },
  { id: 'side', label: '侧翼欣赏' },
];

const MODE_OPTIONS: Array<{ id: PlayMode; label: string }> = [
  { id: 'wait', label: '等待跟弹' },
  { id: 'rhythm', label: '实时节奏' },
  { id: 'free', label: '自由弹奏' },
  { id: 'auto', label: '自动播放' },
];

export function PlayingHud({
  hud,
  songs,
  selectedSong,
  chordRootPc,
  chordDrillId,
  chordPatternId,
  chordRhythmId,
  playMode,
  keyboardMode,
  cameraPreset,
  showLegends,
  speedScale,
  muted,
  dockOpen,
  onToggleDock,
  onToggleMute,
  onPause,
  onRestart,
  onChangeMode,
  onChangeKeyboardMode,
  onSelectSong,
  onUpdateChordConfig,
  onChangeCamera,
  onToggleLegends,
  onChangeSpeed,
  onRefreshRandom,
}: PlayingHudProps) {
  const { score, accuracy, progress, songTime, targetKeys, targetReady, sustainOn } = hud;
  const rawCue = playMode !== 'free' ? getActiveSongCue(selectedSong.cues, songTime) : null;
  const activeCue =
    rawCue ??
    (playMode !== 'free' && selectedSong.isChordPractice && selectedSong.cues.length > 0
      ? selectedSong.cues[0]
      : null);
  const multiplier = getComboMultiplier(score.combo);
  const lastGrade = score.lastJudgment;
  const chordLabel =
    playMode === 'auto'
      ? targetKeys.length >= 4
        ? `${targetKeys.length}音和弦 · 演示`
        : targetKeys.length === 3
          ? '三音和弦 · 演示'
          : targetKeys.length === 2
            ? '双音和弦 · 演示'
            : '自动演示'
      : targetKeys.length >= 4
        ? `${targetKeys.length}音和弦 · 同时按下`
        : targetKeys.length === 3
          ? '三音和弦 · 同时按下'
          : targetKeys.length === 2
            ? '双音同时按下'
            : playMode === 'wait'
              ? '请按此键'
              : '下一音';

  const judgmentColorClass =
    lastGrade === 'perfect'
      ? 'text-[#f2d079]'
      : lastGrade === 'great'
        ? 'text-[#7ac8f2]'
        : lastGrade === 'good'
          ? 'text-[#dfd3be]'
          : 'text-[#e06a6a]';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none">
      {/* Live Chord & Sing-Along Lyric Cue (top-center on desktop, neatly below score row on mobile) */}
      {activeCue && (
        selectedSong.isChordPractice ? (
          <div
            data-testid="chord-lyric-cue"
            className="fixed top-[106px] md:top-3.5 [@media(max-height:520px)]:top-[max(0.55rem,env(safe-area-inset-top))] left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 px-3 md:px-4 [@media(max-height:520px)]:px-2.5 py-1.5 [@media(max-height:520px)]:py-1 rounded-xl panel-ebony max-w-[92vw] md:max-w-[58vw] [@media(max-height:520px)]:max-w-[54vw] pointer-events-none"
          >
            <div className="flex items-center justify-center gap-2 max-w-full flex-wrap">
              <span className="font-num text-xs md:text-sm font-semibold text-[#f3d48a] shrink-0">
                {activeCue.chord}
              </span>
              {selectedSong.refSongLabel && (
                <span className="text-[10px] md:text-[11px] px-1.5 py-0 rounded bg-[#d4af68]/16 border border-[#d4af68]/35 text-[#ecd194] truncate max-w-[240px] md:max-w-none md:whitespace-nowrap">
                  弹唱参考 {selectedSong.refSongLabel}
                </span>
              )}
            </div>
            {selectedSong.progressionTokens && selectedSong.progressionTokens.length > 0 && (
              <div className="flex items-center justify-center gap-1 max-w-full overflow-hidden [@media(max-height:360px)]:hidden">
                {selectedSong.progressionTokens.map((deg, idx) => {
                  const isCurrent = activeCue.barIndex === idx;
                  return (
                    <span
                      key={`${deg}-${idx}`}
                      className={`font-num text-[10px] px-1.5 py-0 rounded leading-snug transition-colors shrink-0 ${
                        isCurrent
                          ? 'bg-[#d4af68] text-[#171310] font-bold'
                          : 'bg-[#251e18] text-[#9b8f80]'
                      }`}
                    >
                      {deg}
                    </span>
                  );
                })}
              </div>
            )}
            {(activeCue.singHint || activeCue.lyric) && (
              <div className="text-[11px] md:text-xs text-[#f5efe6] truncate max-w-full tracking-wide">
                <span>{activeCue.singHint ?? activeCue.lyric}</span>
                {activeCue.singHint && activeCue.lyric && (
                  <span className="hidden [@media(min-width:768px)_and_(min-height:521px)]:inline text-[#a89a87] ml-2">
                    ({activeCue.lyric})
                  </span>
                )}
              </div>
            )}
          </div>
        ) : (
          <div
            data-testid="chord-lyric-cue"
            className="fixed top-[106px] md:top-4 [@media(max-height:520px)]:top-2.5 left-1/2 -translate-x-1/2 flex items-center gap-2 md:gap-3 px-3 md:px-4 [@media(max-height:520px)]:px-2.5 py-1 md:py-1.5 [@media(max-height:520px)]:py-0.5 rounded-lg panel-ebony max-w-[90vw] md:max-w-[46vw] [@media(max-height:520px)]:max-w-[38vw] pointer-events-none"
          >
            <span className="font-num text-xs md:text-sm font-semibold text-[#ecd194] shrink-0">
              {activeCue.chord}
            </span>
            {activeCue.lyric && (
              <>
                <span aria-hidden="true" className="hidden sm:inline text-[#5a4b3c]">·</span>
                <span className="hidden sm:inline text-xs md:text-sm text-[#f5efe6] truncate tracking-wide">
                  {activeCue.lyric}
                </span>
              </>
            )}
          </div>
        )
      )}

      {/* Top-Left Compact Score / Mode Cluster */}
      <div className="absolute top-4 left-3 md:top-5 md:left-6 [@media(max-height:520px)]:top-[max(0.6rem,env(safe-area-inset-top))] [@media(max-height:520px)]:left-[max(0.75rem,env(safe-area-inset-left))] pointer-events-auto">
        {playMode === 'auto' ? (
          <div
            data-testid="auto-play-status"
            className="panel-ebony rounded-xl px-3.5 md:px-4 py-2 md:py-2.5 [@media(max-height:520px)]:px-3 [@media(max-height:520px)]:py-1.5 min-w-[164px] md:min-w-[214px] [@media(max-height:520px)]:min-w-[168px]"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="text-sm font-medium text-[#ecd194]">自动播放演示</div>
              <span className="font-num text-xs text-[#d4af68]">
                {Math.round(Math.max(0, Math.min(1, progress)) * 100)}%
              </span>
            </div>
            <div className="text-xs text-[#b8aa99] mt-0.5 truncate max-w-[180px]">
              {selectedSong.title} · 示范中无需按键
            </div>
            <div className="w-full h-1 bg-[#2c241d] rounded-full mt-2 overflow-hidden">
              <div
                className="h-full bg-[#d4af68] transition-transform duration-150 origin-left"
                style={{ transform: `scaleX(${Math.max(0, Math.min(1, progress))})` }}
              />
            </div>
          </div>
        ) : playMode !== 'free' ? (
          <div className="panel-ebony rounded-xl px-3 md:px-4 py-2 md:py-2.5 [@media(max-height:520px)]:py-1.5 min-w-[146px] md:min-w-[210px] [@media(max-height:520px)]:min-w-[152px]">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <div className="text-[11px] text-[#b8aa99]">得分</div>
                <div
                  data-testid="score-value"
                  className="font-num text-2xl [@media(max-height:520px)]:text-xl font-semibold text-[#f5efe6] leading-tight"
                >
                  {score.score}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-[#b8aa99]">连击</div>
                <div className="font-num text-2xl [@media(max-height:520px)]:text-xl font-semibold text-[#d4af68] leading-tight">
                  {score.combo}
                  {multiplier > 1 && (
                    <span className="text-xs ml-1 text-[#ecd194]">×{multiplier}</span>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs text-[#b8aa99] mt-1.5">
              <span className="truncate max-w-[130px]">{selectedSong.title}</span>
              <span className="font-num">{accuracy.toFixed(0)}%</span>
            </div>
            <div className="w-full h-1 bg-[#2c241d] rounded-full mt-1.5 overflow-hidden">
              <div
                className="h-full bg-[#d4af68] transition-transform duration-150 origin-left"
                style={{ transform: `scaleX(${Math.max(0, Math.min(1, progress))})` }}
              />
            </div>
          </div>
        ) : (
          <div className="panel-ebony rounded-xl px-4 py-2.5">
            <div className="text-sm font-medium text-[#f5efe6]">自由弹奏模式</div>
            <div className="text-xs text-[#b8aa99] mt-0.5 flex items-center gap-2">
              <span>支持多点触控与和弦</span>
              {sustainOn && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#d4af68]">延音踏板开启</span>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Top-Right Compact Utility Buttons */}
      <div className="absolute top-4 right-4 md:top-5 md:right-6 [@media(max-height:520px)]:top-[max(0.6rem,env(safe-area-inset-top))] [@media(max-height:520px)]:right-[max(0.75rem,env(safe-area-inset-right))] flex items-center gap-2 [@media(max-height:520px)]:gap-1.5 pointer-events-auto">
        <button
          type="button"
          tabIndex={-1}
          aria-label={muted ? '取消静音' : '静音'}
          title={muted ? '取消静音' : '静音'}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className="w-10 h-10 [@media(max-height:520px)]:w-9 [@media(max-height:520px)]:h-9 rounded-lg panel-ebony hover:border-[#d4af68]/70 flex items-center justify-center text-[#f5efe6] cursor-pointer transition-colors"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            {muted ? (
              <>
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </>
            ) : (
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" />
            )}
          </svg>
        </button>

        {playMode !== 'free' && (
          <button
            type="button"
            tabIndex={-1}
            aria-label="重新开始"
            title="重新开始 (R)"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            className="w-10 h-10 [@media(max-height:520px)]:w-9 [@media(max-height:520px)]:h-9 rounded-lg panel-ebony hover:border-[#d4af68]/70 flex items-center justify-center text-[#f5efe6] cursor-pointer transition-colors"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          </button>
        )}

        <button
          type="button"
          tabIndex={-1}
          aria-label="暂停"
          title="暂停 (Esc)"
          onClick={(e) => {
            e.currentTarget.blur();
            onPause();
          }}
          className="w-10 h-10 [@media(max-height:520px)]:w-9 [@media(max-height:520px)]:h-9 rounded-lg panel-ebony hover:border-[#d4af68]/70 flex items-center justify-center text-[#f5efe6] cursor-pointer transition-colors"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <line x1="8" y1="5" x2="8" y2="19" />
            <line x1="16" y1="5" x2="16" y2="19" />
          </svg>
        </button>
      </div>

      {/* Transient Judgment Pop (upper-center, never blocks keys) */}
      {playMode !== 'free' && playMode !== 'auto' && lastGrade && score.lastJudgmentSeq > 0 && (
        <div
          key={score.lastJudgmentSeq}
          className={`fixed top-[16%] left-1/2 font-display text-3xl md:text-4xl font-semibold tracking-wider animate-judgment ${judgmentColorClass}`}
          style={{ textShadow: '0 3px 16px rgba(0,0,0,0.85)' }}
        >
          {JUDGMENT_LABELS[lastGrade]}
        </div>
      )}

      {/* Multi-Key Simultaneous Chord / Keycap Hints (open top-right on desktop, compact centered strip below chord cue on mobile) */}
      {playMode !== 'free' && targetKeys.length > 0 && (
        <div
          data-testid="target-keys-hint"
          className={`fixed ${
            selectedSong.isChordPractice ? 'top-[206px]' : 'top-[146px]'
          } left-1/2 -translate-x-1/2 md:top-[74px] md:left-auto md:right-6 md:translate-x-0 [@media(max-height:520px)]:top-[calc(max(0.6rem,env(safe-area-inset-top))+44px)] [@media(max-height:520px)]:left-auto [@media(max-height:520px)]:right-[max(0.75rem,env(safe-area-inset-right))] [@media(max-height:520px)]:translate-x-0 flex flex-col items-center md:items-end [@media(max-height:520px)]:items-end gap-1.5 [@media(max-height:520px)]:gap-1 pointer-events-none max-w-[92vw] md:max-w-[360px] transition-transform duration-100 ${
            targetReady
              ? 'scale-105 origin-top md:origin-top-right'
              : 'scale-100 origin-top md:origin-top-right'
          }`}
        >
          <div
            className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold tracking-wider whitespace-nowrap ${
              targetKeys.length >= 2
                ? targetReady
                  ? 'bg-[#f2ca68] text-[#18120c] shadow-[0_0_16px_rgba(242,202,104,0.65)]'
                  : 'bg-[#2a2118]/95 text-[#f4d88c] border border-[#d4af68]/55'
                : 'bg-[#1e1812]/90 text-[#d8cab4] border border-[#d4af68]/35'
            }`}
          >
            {chordLabel}
          </div>
          <div className="flex flex-wrap items-center justify-center md:justify-end gap-1 md:gap-1.5">
            {targetKeys.map((tk, idx) => (
              <div key={tk.midi} className="flex items-center gap-1 md:gap-1.5">
                {idx > 0 && (
                  <span
                    aria-hidden="true"
                    className={`font-num text-sm md:text-base font-bold ${
                      targetReady ? 'text-[#ffe494]' : 'text-[#c49f52]'
                    }`}
                    style={{ textShadow: '0 2px 10px rgba(0,0,0,0.85)' }}
                  >
                    +
                  </span>
                )}
                <div
                  className={`flex flex-col items-center justify-center min-w-[44px] md:min-w-[54px] px-2 py-1 md:py-1.5 rounded-xl border-2 transition-all duration-100 ${
                    tk.isBlack
                      ? targetReady
                        ? 'bg-[#0e2d40] border-[#78dcff] text-[#d8f6ff] shadow-[0_0_20px_rgba(95,208,255,0.72)]'
                        : 'bg-[#10222f]/95 border-[#52b8e8]/75 text-[#bfeaff] shadow-[0_0_10px_rgba(82,184,232,0.3)]'
                      : targetReady
                        ? 'bg-[#382a10] border-[#ffe184] text-[#fff6d6] shadow-[0_0_22px_rgba(255,215,102,0.75)]'
                        : 'bg-[#21190f]/95 border-[#d9b25f]/80 text-[#f8e7b8] shadow-[0_0_10px_rgba(217,178,95,0.28)]'
                  }`}
                >
                  <span className="font-num text-base md:text-xl font-bold leading-none">
                    {tk.keyLabel}
                  </span>
                  <span
                    className={`text-[9px] md:text-[10px] font-medium mt-0.5 leading-none whitespace-nowrap ${
                      tk.isBlack ? 'text-[#8fd9fa]' : 'text-[#dfc481]'
                    }`}
                  >
                    {tk.name}·{tk.solfege}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock (never clips horizontally on landscape phones/tablets) */}
      <div className="fixed bottom-[max(0.5rem,env(safe-area-inset-bottom))] [@media(min-height:521px)]:bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-auto max-w-[calc(100vw-16px)]">
        <button
          type="button"
          tabIndex={-1}
          aria-expanded={dockOpen}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleDock();
          }}
          className="px-3.5 py-1 [@media(max-height:520px)]:py-0.5 rounded-t-lg panel-ebony border-b-0 text-[11px] text-[#d4af68] hover:text-[#f5efe6] transition-colors cursor-pointer whitespace-nowrap"
        >
          {dockOpen ? '▾ 收起控制' : '▴ 展开控制'}
        </button>

        {dockOpen && (
          <div className="panel-ebony rounded-xl px-2.5 py-1.5 [@media(max-height:520px)]:px-2 [@media(max-height:520px)]:py-1 flex flex-wrap xl:flex-nowrap items-center justify-center gap-x-2 gap-y-1.5 [@media(max-height:520px)]:gap-x-1.5 [@media(max-height:520px)]:gap-y-1 max-w-[calc(100vw-16px)] [@media(max-height:520px)]:max-w-[96vw] max-h-[42vh] overflow-y-auto scroll-panel">
            {/* Mode Switcher */}
            <div className="flex items-center gap-1" role="group" aria-label="演奏模式">
              {MODE_OPTIONS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onChangeMode(m.id);
                  }}
                  className={`px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer whitespace-nowrap ${
                    playMode === m.id
                      ? 'bg-[#d4af68] text-[#16120e] font-semibold'
                      : 'text-[#c9bca9] hover:text-[#f5efe6] hover:bg-[#2a221b]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <span aria-hidden="true" className="hidden xl:inline text-[#4c4034]">|</span>

            {/* Song / Chord Quick Switcher */}
            <div className="flex items-center gap-1.5">
              <label htmlFor="song-select" className="sr-only">
                曲目
              </label>
              <select
                id="song-select"
                value={selectedSong.id}
                onChange={(e) => {
                  onSelectSong(e.target.value);
                  e.currentTarget.blur();
                }}
                className="bg-[#231d17] border border-[#d4af68]/30 text-[#f5efe6] text-xs rounded-md px-2 py-1 focus:outline-none focus:border-[#d4af68] cursor-pointer max-w-[175px]"
              >
                {songs.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} · {s.style}
                  </option>
                ))}
              </select>

              {selectedSong.isChordPractice && (
                <>
                  <label htmlFor="chord-key-select" className="sr-only">
                    调号
                  </label>
                  <select
                    id="chord-key-select"
                    value={chordRootPc}
                    onChange={(e) => {
                      onUpdateChordConfig({ rootPc: Number(e.target.value) });
                      e.currentTarget.blur();
                    }}
                    className="bg-[#2a2117] border border-[#d4af68]/50 text-[#ecd194] font-num text-xs rounded-md px-1.5 py-1 focus:outline-none focus:border-[#d4af68] cursor-pointer"
                  >
                    {MUSICAL_KEYS.map((k) => (
                      <option key={k.pc} value={k.pc}>
                        {k.shortLabel} 调
                      </option>
                    ))}
                  </select>
                  <label htmlFor="chord-drill-select" className="sr-only">
                    和弦类型
                  </label>
                  <select
                    id="chord-drill-select"
                    value={chordDrillId}
                    onChange={(e) => {
                      onUpdateChordConfig({ drillId: e.target.value as ChordDrillId });
                      e.currentTarget.blur();
                    }}
                    className="bg-[#2a2117] border border-[#d4af68]/50 text-[#ecd194] text-xs rounded-md px-1.5 py-1 focus:outline-none focus:border-[#d4af68] cursor-pointer"
                  >
                    {CHORD_DRILLS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.shortLabel}
                      </option>
                    ))}
                  </select>
                  <label htmlFor="chord-pattern-select" className="sr-only">
                    演奏织体
                  </label>
                  <select
                    id="chord-pattern-select"
                    value={chordPatternId}
                    onChange={(e) => {
                      onUpdateChordConfig({ patternId: e.target.value as ChordPatternId });
                      e.currentTarget.blur();
                    }}
                    className="bg-[#2a2117] border border-[#d4af68]/50 text-[#ecd194] text-xs rounded-md px-1.5 py-1 focus:outline-none focus:border-[#d4af68] cursor-pointer"
                  >
                    {CHORD_PATTERNS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.shortLabel}
                      </option>
                    ))}
                  </select>
                  <label htmlFor="chord-rhythm-select" className="sr-only">
                    节奏型
                  </label>
                  <select
                    id="chord-rhythm-select"
                    value={chordRhythmId}
                    onChange={(e) => {
                      onUpdateChordConfig({ rhythmId: e.target.value as ChordRhythmId });
                      e.currentTarget.blur();
                    }}
                    className="bg-[#2a2117] border border-[#d4af68]/50 text-[#ecd194] text-xs rounded-md px-1.5 py-1 focus:outline-none focus:border-[#d4af68] cursor-pointer"
                  >
                    {CHORD_RHYTHMS.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.shortLabel}
                      </option>
                    ))}
                  </select>
                </>
              )}

              {selectedSong.isRandom && (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onRefreshRandom();
                  }}
                  className="px-2 py-1 rounded-md text-xs bg-[#2a221b] hover:bg-[#382d23] text-[#ecd194] cursor-pointer whitespace-nowrap"
                >
                  换一首
                </button>
              )}
            </div>

            <span aria-hidden="true" className="hidden xl:inline text-[#4c4034]">|</span>

            {/* Camera Presets */}
            <div className="flex items-center gap-1" role="group" aria-label="镜头视角">
              {CAMERA_OPTIONS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onChangeCamera(c.id);
                  }}
                  className={`px-2 py-1 rounded-md text-xs transition-colors cursor-pointer whitespace-nowrap ${
                    cameraPreset === c.id
                      ? 'bg-[#362b21] text-[#ecd194] border border-[#d4af68]/50'
                      : 'text-[#b8aa99] hover:text-[#f5efe6]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <span aria-hidden="true" className="hidden xl:inline text-[#4c4034]">|</span>

            {/* Key Hints, Keyboard Range & Speed */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onChangeKeyboardMode(keyboardMode === 'complex' ? 'standard' : 'complex');
                }}
                className={`px-2 py-1 rounded-md text-xs cursor-pointer whitespace-nowrap transition-colors ${
                  keyboardMode === 'complex'
                    ? 'bg-[#d4af68] text-[#16120e] font-semibold'
                    : 'bg-[#2a221b] text-[#ecd194] border border-[#d4af68]/35 hover:border-[#d4af68]'
                }`}
                title="切换 24 键标准模式与 37 键复杂扩展模式"
              >
                {keyboardMode === 'complex' ? '37键 · 复杂' : '24键 · 标准'}
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleLegends();
                }}
                className={`px-2 py-1 rounded-md text-xs cursor-pointer whitespace-nowrap transition-colors ${
                  showLegends
                    ? 'bg-[#362b21] text-[#ecd194] border border-[#d4af68]/40'
                    : 'text-[#b8aa99] hover:text-[#f5efe6]'
                }`}
              >
                键位提示
              </button>

              {playMode !== 'free' && (
                <label className="flex items-center gap-1.5 text-xs text-[#b8aa99] whitespace-nowrap">
                  <span>速度</span>
                  <input
                    type="range"
                    min="0.7"
                    max="1.3"
                    step="0.1"
                    value={speedScale}
                    onChange={(e) => onChangeSpeed(parseFloat(e.target.value))}
                    className="w-14 accent-[#d4af68] cursor-pointer"
                    aria-label="下落速度"
                  />
                  <span className="font-num text-[#f5efe6] w-7">{speedScale.toFixed(1)}×</span>
                </label>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
