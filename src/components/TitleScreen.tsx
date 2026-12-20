import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CHORD_DRILLS,
  CHORD_PATTERNS,
  CHORD_RHYTHMS,
  MUSICAL_KEYS,
  resolveRhythmSteps,
  type ChordDrillId,
  type ChordPatternId,
  type ChordRhythmId,
} from '../game/chords';
import type { PlayMode } from '../game/engine';
import type { KeyboardMode } from '../game/notes';
import {
  formatSongDuration,
  sortSongsByDifficulty,
  type SongCategory,
  type SongChart,
  type SongDifficulty,
} from '../game/songs';

interface TitleScreenProps {
  songs: readonly SongChart[];
  selectedSongId: string;
  bestScores: Record<string, number>;
  preferredMode: PlayMode;
  keyboardMode: KeyboardMode;
  chordRootPc: number;
  chordDrillId: ChordDrillId;
  chordPatternId: ChordPatternId;
  chordRhythmId: ChordRhythmId;
  chordCustomSteps: readonly boolean[];
  chordBpm: number;
  chordRefSongId: string | null;
  onChangeKeyboardMode: (mode: KeyboardMode) => void;
  onSelectSong: (songId: string) => void;
  onUpdateChordConfig: (patch: {
    rootPc?: number;
    drillId?: ChordDrillId;
    patternId?: ChordPatternId;
    rhythmId?: ChordRhythmId;
    customSteps?: boolean[];
    bpm?: number;
    refSongId?: string | null;
  }) => void;
  onStartRhythm: () => void;
  onStartChordPractice: () => void;
  onStartFreePlay: () => void;
  onStartAutoPlay: () => void;
  onOpenImport: () => void;
  onDeleteImportedSong: (songId: string) => void;
}

type CategoryFilter = 'all' | SongCategory;

const FILTER_TABS: Array<{ id: CategoryFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'kids', label: '儿歌' },
  { id: 'classic', label: '古典' },
  { id: 'imported', label: '导入' },
  { id: 'chord', label: '和弦' },
  { id: 'random', label: '随机' },
];

type DifficultyFilter = 'all' | Exclude<SongDifficulty, '随机'>;

const DIFFICULTY_TABS: Array<{ id: DifficultyFilter; label: string }> = [
  { id: 'all', label: '全部难度' },
  { id: '入门', label: '入门' },
  { id: '适中', label: '适中' },
  { id: '进阶', label: '进阶' },
  { id: '挑战', label: '挑战' },
];

const DIFFICULTY_TEXT_CLASS: Record<SongDifficulty, string> = {
  '入门': 'text-[#9bd4a8]',
  '适中': 'text-[#7ac8f2]',
  '进阶': 'text-[#ecd194]',
  '挑战': 'text-[#f09a7a]',
  '随机': 'text-[#c9bca9]',
};

export function TitleScreen({
  songs,
  selectedSongId,
  bestScores,
  preferredMode,
  keyboardMode,
  chordRootPc,
  chordDrillId,
  chordPatternId,
  chordRhythmId,
  chordCustomSteps,
  chordBpm,
  chordRefSongId,
  onChangeKeyboardMode,
  onSelectSong,
  onUpdateChordConfig,
  onStartRhythm,
  onStartChordPractice,
  onStartFreePlay,
  onStartAutoPlay,
  onOpenImport,
  onDeleteImportedSong,
}: TitleScreenProps) {
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyFilter>('all');
  const songListRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const centerActive = () => {
      const activeEl = songListRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]');
      activeEl?.scrollIntoView({ block: 'center' });
    };
    centerActive();
    window.addEventListener('resize', centerActive);
    return () => window.removeEventListener('resize', centerActive);
  }, []);

  const isChordTab = filter === 'chord';
  const importedCount = useMemo(
    () => songs.filter((s) => s.isImported).length,
    [songs],
  );
  const showDifficultyBar =
    !isChordTab && filter !== 'random' && !(filter === 'imported' && importedCount === 0);
  const filteredSongs = useMemo(() => {
    const byCat =
      filter === 'all'
        ? songs.filter((s) => s.category !== 'chord')
        : songs.filter((s) => s.category === filter);
    const byDiff =
      showDifficultyBar && difficultyFilter !== 'all'
        ? byCat.filter((s) => s.difficulty === difficultyFilter)
        : byCat;
    return sortSongsByDifficulty(byDiff);
  }, [songs, filter, showDifficultyBar, difficultyFilter]);

  const selectedKey = MUSICAL_KEYS.find((k) => k.pc === chordRootPc) ?? MUSICAL_KEYS[0];
  const selectedDrill = CHORD_DRILLS.find((d) => d.id === chordDrillId) ?? CHORD_DRILLS[0];
  const activeChordBest = bestScores[`chord-${selectedKey.name}-${selectedDrill.id}`] ?? 0;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 md:p-12 [@media(max-height:520px)]:p-3 [@media(max-height:520px)]:pl-[max(1.25rem,env(safe-area-inset-left))] [@media(max-height:520px)]:pr-[max(1.25rem,env(safe-area-inset-right))] [@media(max-height:520px)]:justify-center overflow-y-auto scroll-panel bg-gradient-to-r from-[#120e0b]/94 via-[#120e0b]/62 to-transparent">
      {/* Asymmetric Left-Third Lockup (expands cleanly to 2-column for chord settings on short landscape) */}
      <div
        className={`my-auto w-full pointer-events-auto ${
          isChordTab
            ? 'max-w-[392px] [@media(max-height:520px)]:max-w-[740px] [@media(max-height:520px)]:bg-[#120e0b]/82 [@media(max-height:520px)]:rounded-2xl [@media(max-height:520px)]:p-3 [@media(max-height:520px)]:border [@media(max-height:520px)]:border-[#d4af68]/20'
            : 'max-w-[392px] [@media(max-height:520px)]:max-w-[356px]'
        }`}
      >
        {/* Custom Inline SVG Grand Piano Emblem + Display Title */}
        <div className="flex items-center gap-3 md:gap-4 mb-3 md:mb-5 [@media(max-height:520px)]:gap-2.5 [@media(max-height:520px)]:mb-2">
          <svg
            width="52"
            height="52"
            viewBox="0 0 64 64"
            fill="none"
            aria-hidden="true"
            className="shrink-0 [@media(max-height:520px)]:w-9 [@media(max-height:520px)]:h-9"
          >
            <rect
              x="6"
              y="10"
              width="52"
              height="44"
              rx="10"
              fill="#1b1612"
              stroke="#d4af68"
              strokeWidth="2"
            />
            <path
              d="M16 42V22h32v20H16Z"
              fill="#f5efe6"
              stroke="#d4af68"
              strokeWidth="1.5"
            />
            <path d="M24 22v12h4V22h-4Zm10 0v12h4V22h-4Z" fill="#1b1612" />
            <path
              d="M20 42v-8m11 8v-8m13 8v-8"
              stroke="#c9bda8"
              strokeWidth="1.2"
            />
          </svg>
          <div>
            <h1
              className="font-display text-5xl md:text-6xl [@media(max-height:520px)]:text-3xl font-semibold tracking-wider text-[#f5efe6] [@media(max-height:520px)]:leading-none"
              style={{ textShadow: '0 4px 24px rgba(0,0,0,0.65)' }}
            >
              3D 钢琴
            </h1>
            <p className="text-xs [@media(max-height:520px)]:text-[10px] tracking-[0.24em] text-[#d4af68] mt-1 [@media(max-height:520px)]:mt-0.5">
              三角钢琴 · 演奏与和弦
            </p>
          </div>
        </div>

        {/* Category Filter Tabs + Song / Chord Practice Selector */}
        <div className="mb-3.5 md:mb-5 [@media(max-height:520px)]:mb-2">
          <div className="flex items-center justify-between gap-2 mb-1.5 [@media(max-height:520px)]:mb-1">
            <div
              className="inline-flex items-center rounded bg-[#171310]/85 border border-[#d4af68]/25 p-0.5 shrink-0"
              role="group"
              aria-label="琴键模式"
            >
              <button
                type="button"
                aria-pressed={keyboardMode === 'standard'}
                onClick={() => onChangeKeyboardMode('standard')}
                className={`px-2 py-0.5 rounded-[3px] text-[11px] cursor-pointer transition-colors whitespace-nowrap ${
                  keyboardMode === 'standard'
                    ? 'bg-[#d4af68] text-[#171310] font-semibold'
                    : 'text-[#b8aa99] hover:text-[#f5efe6]'
                }`}
              >
                标准 24键
              </button>
              <button
                type="button"
                aria-pressed={keyboardMode === 'complex'}
                onClick={() => onChangeKeyboardMode('complex')}
                className={`px-2 py-0.5 rounded-[3px] text-[11px] cursor-pointer transition-colors whitespace-nowrap ${
                  keyboardMode === 'complex'
                    ? 'bg-[#d4af68] text-[#171310] font-semibold'
                    : 'text-[#b8aa99] hover:text-[#f5efe6]'
                }`}
              >
                复杂 37键
              </button>
            </div>
            <button
              type="button"
              onClick={onOpenImport}
              className="px-2.5 py-0.5 rounded text-[11px] font-medium border border-[#d4af68]/55 bg-[#221b14]/90 hover:bg-[#2f251b] hover:border-[#d4af68] text-[#ecd194] transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1"
            >
              <span aria-hidden="true">+</span>
              <span>导入乐谱</span>
            </button>
          </div>
          <div
            className="flex items-center gap-1 flex-wrap mb-2 [@media(max-height:520px)]:mb-1.5"
            role="tablist"
            aria-label="曲库分类"
          >
            {FILTER_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={`px-2.5 py-0.5 rounded text-xs cursor-pointer transition-colors whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-[#d4af68] text-[#171310] font-semibold'
                    : 'text-[#b8aa99] hover:text-[#f5efe6] bg-[#1a1511]/80'
                }`}
              >
                {tab.id === 'imported' && importedCount > 0
                  ? `${tab.label} (${importedCount})`
                  : tab.label}
              </button>
            ))}
          </div>

          {isChordTab ? (
            <div
              className="flex flex-col [@media(max-height:520px)]:grid [@media(max-height:520px)]:grid-cols-2 gap-1.5 max-h-[520px] [@media(max-height:520px)]:max-h-[234px] [@media(max-height:360px)]:max-h-[172px] overflow-y-auto scroll-panel pr-1"
              data-testid="chord-practice-panel"
            >
              {/* Pop Song Sing-Along Reference Presets */}
              <div className="[@media(max-height:520px)]:col-span-2 bg-[#211910]/90 border border-[#d4af68]/40 rounded-lg p-2">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[11px] font-medium text-[#ecd194]">
                    流行弹唱参考 · 点选套用伴奏与速度
                  </span>
                  <span className="text-[10px] font-num text-[#b8aa99] truncate">
                    {selectedDrill.progressionLabel}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1" role="group" aria-label="流行弹唱参考曲目">
                  {selectedDrill.popSongs.map((song) => {
                    const active = song.id === chordRefSongId;
                    return (
                      <button
                        key={song.id}
                        type="button"
                        aria-pressed={active}
                        title={`${song.artist} · ${song.bpm} BPM · ${song.feel}`}
                        onClick={() =>
                          onUpdateChordConfig({
                            drillId: selectedDrill.id,
                            patternId: song.patternId,
                            rhythmId: song.rhythmId,
                            bpm: song.bpm,
                            refSongId: song.id,
                          })
                        }
                        className={`px-2 py-1 rounded text-[11px] cursor-pointer transition-colors border flex items-center gap-1 whitespace-nowrap ${
                          active
                            ? 'bg-[#d4af68] border-[#f2d28b] text-[#171310] font-semibold'
                            : 'bg-[#2a2118] border-[#d4af68]/20 text-[#e4d7c3] hover:border-[#d4af68]/60 hover:text-[#fff6e5]'
                        }`}
                      >
                        <span>《{song.title}》</span>
                        <span
                          className={`text-[10px] font-num ${
                            active ? 'text-[#3a2d14]' : 'text-[#b8aa99]'
                          }`}
                        >
                          {song.bpm}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {(() => {
                  const activeRef = selectedDrill.popSongs.find((s) => s.id === chordRefSongId);
                  if (!activeRef) return null;
                  return (
                    <div className="text-[10px] text-[#c9bca9] mt-1 truncate">
                      {activeRef.artist} · {activeRef.feel} ·{' '}
                      {keyboardMode === 'complex'
                        ? '已开启 37 键低音扩展'
                        : '切至「复杂 37键」可弹更宽和弦'}
                    </div>
                  );
                })()}
              </div>

              {/* 12 Musical Keys Grid */}
              <div className="bg-[#171310]/86 border border-[#d4af68]/25 rounded-lg p-2">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] text-[#b8aa99]">选择调号</span>
                  <span className="text-[11px] font-medium text-[#ecd194]">
                    当前：{selectedKey.label}
                    {activeChordBest > 0 && ` · 最佳 ${activeChordBest}`}
                  </span>
                </div>
                <div className="grid grid-cols-6 gap-1" role="group" aria-label="选择调号">
                  {MUSICAL_KEYS.map((k) => {
                    const active = k.pc === chordRootPc;
                    return (
                      <button
                        key={k.pc}
                        type="button"
                        onClick={() => onUpdateChordConfig({ rootPc: k.pc })}
                        className={`py-1 rounded text-xs font-num font-semibold cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#d4af68] text-[#171310]'
                            : 'bg-[#241d17] text-[#d6c9b8] hover:bg-[#332920] hover:text-[#f5efe6]'
                        }`}
                      >
                        {k.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Chord Texture / Broken-Chord Selector */}
              <div className="bg-[#171310]/86 border border-[#d4af68]/25 rounded-lg p-2">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] text-[#b8aa99]">演奏织体</span>
                  <span className="text-[11px] text-[#ecd194] truncate max-w-[200px]">
                    {CHORD_PATTERNS.find((p) => p.id === chordPatternId)?.shortLabel}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1" role="group" aria-label="演奏织体">
                  {CHORD_PATTERNS.map((pat) => {
                    const active = pat.id === chordPatternId;
                    return (
                      <button
                        key={pat.id}
                        type="button"
                        title={pat.description}
                        onClick={() => onUpdateChordConfig({ patternId: pat.id })}
                        className={`py-1 px-1.5 rounded text-xs cursor-pointer transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#d4af68] text-[#171310] font-semibold'
                            : 'bg-[#241d17] text-[#d6c9b8] hover:bg-[#332920] hover:text-[#f5efe6]'
                        }`}
                      >
                        {pat.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Rhythm Presets + Interactive Step Sequencer + BPM */}
              <div className="bg-[#171310]/86 border border-[#d4af68]/25 rounded-lg p-2">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[11px] text-[#b8aa99]">节奏型与速度</span>
                  <label className="flex items-center gap-1.5 text-[11px] text-[#ecd194] font-num">
                    <input
                      type="range"
                      min={50}
                      max={140}
                      step={2}
                      value={chordBpm}
                      aria-label="和弦练习速度 BPM"
                      onChange={(e) => onUpdateChordConfig({ bpm: Number(e.target.value) })}
                      className="w-20 accent-[#d4af68] cursor-pointer"
                    />
                    <span className="w-[52px] text-right">{chordBpm} BPM</span>
                  </label>
                </div>

                <div className="flex flex-wrap gap-1 mb-2" role="group" aria-label="节奏型预设">
                  {CHORD_RHYTHMS.map((r) => {
                    const active = r.id === chordRhythmId;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => onUpdateChordConfig({ rhythmId: r.id })}
                        className={`px-2 py-0.5 rounded text-[11px] cursor-pointer transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#d4af68] text-[#171310] font-semibold'
                            : 'bg-[#241d17] text-[#c9bca9] hover:bg-[#332920] hover:text-[#f5efe6]'
                        }`}
                      >
                        {r.shortLabel}
                      </button>
                    );
                  })}
                </div>

                {/* Clickable beat step grid (8 eighth-notes for 4/4, 6 for 3/4 waltz) */}
                {(() => {
                  const { steps } = resolveRhythmSteps(chordRhythmId, chordCustomSteps);
                  const stepLabels =
                    steps.length === 6
                      ? ['1', '&', '2', '&', '3', '&']
                      : ['1', '&', '2', '&', '3', '&', '4', '&'];
                  return (
                    <div
                      className={`grid gap-1 ${steps.length === 6 ? 'grid-cols-6' : 'grid-cols-8'}`}
                      role="group"
                      aria-label="自定义节奏拍点"
                    >
                      {steps.map((on, idx) => {
                        const isDownbeat = idx % 2 === 0;
                        return (
                          <button
                            key={idx}
                            type="button"
                            aria-pressed={on}
                            aria-label={`第 ${stepLabels[idx]} 拍 ${on ? '已启用' : '休止'}`}
                            onClick={() => {
                              const base =
                                chordRhythmId === 'custom'
                                  ? [...chordCustomSteps]
                                  : steps.length === 8
                                    ? [...steps]
                                    : [...steps, false, false];
                              while (base.length < 8) base.push(false);
                              base[idx] = !base[idx];
                              if (!base.some(Boolean)) {
                                base[0] = true;
                              }
                              onUpdateChordConfig({
                                rhythmId: 'custom',
                                customSteps: base,
                              });
                            }}
                            className={`h-8 rounded flex flex-col items-center justify-center font-num text-[10px] font-semibold cursor-pointer transition-colors border ${
                              on
                                ? isDownbeat
                                  ? 'bg-[#d4af68] border-[#f2d28b] text-[#171310]'
                                  : 'bg-[#9b7b3e] border-[#d4af68] text-[#fff8e6]'
                                : 'bg-[#201913] border-[#3d3228] text-[#7a6f61] hover:border-[#d4af68]/50'
                            }`}
                          >
                            <span>{stepLabels[idx]}</span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              {/* 6 Chord Drills */}
              <div
                role="radiogroup"
                aria-label="选择和弦练习类型"
                className="flex flex-col gap-1"
              >
                {CHORD_DRILLS.map((drill) => {
                  const active = drill.id === chordDrillId;
                  return (
                    <button
                      key={drill.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => onUpdateChordConfig({ drillId: drill.id })}
                      className={`w-full text-left px-3 py-1.5 rounded-lg transition-colors flex items-center justify-between gap-2 cursor-pointer shrink-0 ${
                        active
                          ? 'bg-[#2a2119]/92 border border-[#d4af68] text-[#f5efe6]'
                          : 'bg-[#171310]/82 border border-[#d4af68]/20 text-[#c9bca9] hover:border-[#d4af68]/50 hover:text-[#f5efe6]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#f5efe6] flex items-center gap-1.5">
                          <span>{drill.label}</span>
                          <span className="text-[10px] text-[#d4af68]">{drill.difficulty}</span>
                        </div>
                        <div className="text-[11px] text-[#b8aa99] truncate mt-0.5">
                          {drill.description}
                        </div>
                        <div className="text-[10px] text-[#d4af68]/90 truncate mt-0.5">
                          参考：{drill.popSongs.slice(0, 3).map((s) => `《${s.title}》`).join('')}
                        </div>
                      </div>
                      <span
                        aria-hidden="true"
                        className={`text-[11px] shrink-0 ${active ? 'text-[#d4af68]' : 'text-[#7a6f61]'}`}
                      >
                        {active ? '已选' : '选择'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {showDifficultyBar && (
                <div
                  className="flex items-center gap-1 flex-wrap"
                  role="tablist"
                  aria-label="按难度筛选"
                >
                  {DIFFICULTY_TABS.map((dt) => {
                    const active = difficultyFilter === dt.id;
                    return (
                      <button
                        key={dt.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setDifficultyFilter(dt.id)}
                        className={`px-2 py-0.5 rounded text-[11px] cursor-pointer transition-colors whitespace-nowrap border ${
                          active
                            ? 'bg-[#2f251b] border-[#d4af68] text-[#ecd194] font-semibold'
                            : 'bg-[#171310]/80 border-[#d4af68]/15 text-[#b8aa99] hover:text-[#f5efe6] hover:border-[#d4af68]/40'
                        }`}
                      >
                        {dt.label}
                      </button>
                    );
                  })}
                </div>
              )}

              <div
                ref={songListRef}
                role="radiogroup"
                aria-label="选择演奏曲目"
                className="flex flex-col gap-1.5 max-h-[268px] [@media(max-height:520px)]:max-h-[136px] [@media(max-height:360px)]:max-h-[104px] overflow-y-auto scroll-panel pr-1"
              >
                {filteredSongs.length === 0 ? (
                  filter === 'imported' && importedCount === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-2.5 text-center py-5 px-4 bg-[#171310]/80 border border-dashed border-[#d4af68]/35 rounded-lg">
                      <p className="text-xs text-[#c9bca9] leading-relaxed">
                        尚未导入乐谱。上传 PDF 五线谱或清晰的乐谱图片，自动识别音符、速度与和弦并加入曲库。
                      </p>
                      <button
                        type="button"
                        onClick={onOpenImport}
                        className="px-3.5 py-1.5 rounded-lg bg-[#d4af68] hover:bg-[#e2c27e] text-[#171310] text-xs font-semibold cursor-pointer transition-colors"
                      >
                        上传五线谱 PDF
                      </button>
                    </div>
                  ) : (
                    <div className="text-center py-6 text-xs text-[#b8aa99] bg-[#171310]/70 border border-[#d4af68]/15 rounded-lg">
                      当前分类暂无「{difficultyFilter}」难度的曲目
                    </div>
                  )
                ) : (
                  filteredSongs.map((s) => {
                    const active = s.id === selectedSongId;
                    const best = bestScores[s.id] ?? 0;
                    return (
                      <div key={s.id} className="flex items-stretch gap-1.5 shrink-0">
                        <button
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => onSelectSong(s.id)}
                          className={`flex-1 min-w-0 text-left px-3.5 py-2 [@media(max-height:520px)]:px-3 [@media(max-height:520px)]:py-1.5 rounded-lg transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                            active
                              ? 'bg-[#2a2119]/92 border border-[#d4af68] text-[#f5efe6]'
                              : 'bg-[#171310]/82 border border-[#d4af68]/20 text-[#c9bca9] hover:border-[#d4af68]/50 hover:text-[#f5efe6]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-medium truncate flex items-center gap-1.5">
                              <span className="truncate">{s.title}</span>
                              {s.isImported && (
                                <span className="text-[10px] px-1 py-0 rounded bg-[#d4af68]/18 text-[#ecd194] border border-[#d4af68]/35 shrink-0 leading-tight">
                                  导入
                                </span>
                              )}
                              {s.isComplexShowcase && (
                                <span
                                  className={`text-[10px] px-1 py-0 rounded shrink-0 leading-tight border ${
                                    keyboardMode === 'complex'
                                      ? 'bg-[#d4af68]/24 text-[#f5d996] border-[#d4af68]/55'
                                      : 'bg-[#2a2118] text-[#cbb692] border-[#d4af68]/25'
                                  }`}
                                >
                                  37键
                                </span>
                              )}
                              <span
                                className={`text-[11px] font-medium shrink-0 ${DIFFICULTY_TEXT_CLASS[s.difficulty]}`}
                              >
                                {s.difficulty}
                              </span>
                            </div>
                            <div className="text-xs text-[#b8aa99] flex items-center gap-1.5 mt-0.5 flex-wrap">
                              <span className={s.style === '弹唱' ? 'text-[#7ac8f2]' : 'text-[#ecd194]'}>
                                {s.style}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-num">{formatSongDuration(s.durationSec)}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-num">{s.notes.length}音</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-num">{s.bpm} BPM</span>
                              {best > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-num text-[#d4af68]">最佳 {best}</span>
                                </>
                              )}
                            </div>
                          </div>
                          <span
                            aria-hidden="true"
                            className={`text-xs shrink-0 ${active ? 'text-[#d4af68]' : 'text-[#7a6f61]'}`}
                          >
                            {active ? '已选' : '选择'}
                          </span>
                        </button>
                        {s.isImported && (
                          <button
                            type="button"
                            aria-label={`删除导入曲目 ${s.title}`}
                            title="删除导入曲目"
                            onClick={() => onDeleteImportedSong(s.id)}
                            className="w-8 shrink-0 rounded-lg bg-[#171310]/82 border border-[#d4af68]/20 hover:border-[#f09a7a]/70 hover:bg-[#3a1f19]/85 text-[#9a8e7f] hover:text-[#f8c4b0] transition-colors cursor-pointer flex items-center justify-center text-sm"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* Primary Action CTAs (highlights the user's anchored/remembered mode; first visit anchors to 自动播放) */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 [@media(max-height:520px)]:gap-2">
          {isChordTab ? (
            <button
              type="button"
              data-start="true"
              onClick={onStartChordPractice}
              className="px-5 py-3 [@media(max-height:520px)]:px-4 [@media(max-height:520px)]:py-2 rounded-lg bg-[#d4af68] hover:bg-[#e2c27e] text-[#171310] font-semibold text-sm [@media(max-height:520px)]:text-xs transition-colors cursor-pointer whitespace-nowrap shadow-lg"
            >
              开始和弦练习
            </button>
          ) : (
            <button
              type="button"
              data-start={preferredMode === 'wait' || preferredMode === 'rhythm' ? 'true' : undefined}
              onClick={onStartRhythm}
              className={`px-5 py-3 [@media(max-height:520px)]:px-4 [@media(max-height:520px)]:py-2 rounded-lg text-sm [@media(max-height:520px)]:text-xs transition-colors cursor-pointer whitespace-nowrap ${
                preferredMode === 'wait' || preferredMode === 'rhythm'
                  ? 'bg-[#d4af68] hover:bg-[#e2c27e] text-[#171310] font-semibold shadow-lg'
                  : 'panel-ebony hover:border-[#d4af68]/70 text-[#f5efe6] font-medium'
              }`}
            >
              开始演奏
            </button>
          )}
          <button
            type="button"
            data-start={!isChordTab && preferredMode === 'free' ? 'true' : undefined}
            onClick={onStartFreePlay}
            className={`px-4 py-3 [@media(max-height:520px)]:px-3.5 [@media(max-height:520px)]:py-2 rounded-lg text-sm [@media(max-height:520px)]:text-xs transition-colors cursor-pointer whitespace-nowrap ${
              !isChordTab && preferredMode === 'free'
                ? 'bg-[#d4af68] hover:bg-[#e2c27e] text-[#171310] font-semibold shadow-lg'
                : 'panel-ebony hover:border-[#d4af68]/70 text-[#f5efe6] font-medium'
            }`}
          >
            自由弹奏
          </button>
          <button
            type="button"
            data-start={!isChordTab && preferredMode === 'auto' ? 'true' : undefined}
            onClick={onStartAutoPlay}
            className={`px-4 py-3 [@media(max-height:520px)]:px-3.5 [@media(max-height:520px)]:py-2 rounded-lg text-sm [@media(max-height:520px)]:text-xs transition-colors cursor-pointer whitespace-nowrap ${
              !isChordTab && preferredMode === 'auto'
                ? 'bg-[#d4af68] hover:bg-[#e2c27e] text-[#171310] font-semibold shadow-lg'
                : 'panel-ebony border-[#d4af68]/45 hover:border-[#d4af68] text-[#ecd194] font-medium'
            }`}
          >
            自动播放
          </button>
        </div>
      </div>

      {/* Single flat borderless control hint in bottom safe margin */}
      <div className="text-xs text-[#b8aa99]/90 tracking-wide [@media(max-height:520px)]:hidden">
        {keyboardMode === 'complex'
          ? "复杂 37 键 (C3–C6)：1–= 低音区 · A–J / K–M / ' 弹奏 · 空格 延音踏板 · Enter 开始"
          : '键盘 A–J / K–M 弹奏 · 鼠标或手机多点触控琴键 · 空格 延音踏板 · Enter 开始'}
      </div>
    </div>
  );
}
