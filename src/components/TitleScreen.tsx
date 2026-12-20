import { useMemo, useState } from 'react';
import {
  CHORD_DRILLS,
  MUSICAL_KEYS,
  type ChordDrillId,
} from '../game/chords';
import type { SongCategory, SongChart } from '../game/songs';

interface TitleScreenProps {
  songs: readonly SongChart[];
  selectedSongId: string;
  bestScores: Record<string, number>;
  chordRootPc: number;
  chordDrillId: ChordDrillId;
  onSelectSong: (songId: string) => void;
  onChangeChordConfig: (rootPc: number, drillId: ChordDrillId) => void;
  onStartRhythm: () => void;
  onStartChordPractice: () => void;
  onStartFreePlay: () => void;
}

type CategoryFilter = 'all' | SongCategory;

const FILTER_TABS: Array<{ id: CategoryFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'pop', label: '流行' },
  { id: 'classic', label: '古典' },
  { id: 'chord', label: '和弦' },
  { id: 'random', label: '随机' },
];

export function TitleScreen({
  songs,
  selectedSongId,
  bestScores,
  chordRootPc,
  chordDrillId,
  onSelectSong,
  onChangeChordConfig,
  onStartRhythm,
  onStartChordPractice,
  onStartFreePlay,
}: TitleScreenProps) {
  const [filter, setFilter] = useState<CategoryFilter>('all');

  const isChordTab = filter === 'chord';
  const filteredSongs = useMemo(
    () => (filter === 'all' ? songs.filter((s) => s.category !== 'chord') : songs.filter((s) => s.category === filter)),
    [songs, filter],
  );

  const selectedKey = MUSICAL_KEYS.find((k) => k.pc === chordRootPc) ?? MUSICAL_KEYS[0];
  const selectedDrill = CHORD_DRILLS.find((d) => d.id === chordDrillId) ?? CHORD_DRILLS[0];
  const activeChordBest = bestScores[`chord-${selectedKey.name}-${selectedDrill.id}`] ?? 0;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-5 md:p-12 bg-gradient-to-r from-[#120e0b]/94 via-[#120e0b]/62 to-transparent">
      {/* Asymmetric Left-Third Lockup over calm concert-hall negative space */}
      <div className="my-auto max-w-[392px] w-full pointer-events-auto">
        {/* Custom Inline SVG Grand Piano Emblem + Display Title */}
        <div className="flex items-center gap-4 mb-5">
          <svg
            width="52"
            height="52"
            viewBox="0 0 64 64"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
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
              className="font-display text-5xl md:text-6xl font-semibold tracking-wider text-[#f5efe6]"
              style={{ textShadow: '0 4px 24px rgba(0,0,0,0.65)' }}
            >
              琴境
            </h1>
            <p className="text-xs tracking-[0.24em] text-[#d4af68] mt-1">
              3D 三角钢琴演奏厅
            </p>
          </div>
        </div>

        {/* Category Filter Tabs + Song / Chord Practice Selector */}
        <div className="mb-5">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="text-xs text-[#b8aa99] truncate">
              {isChordTab ? '十二调 · 和弦与转位练习' : '流行独奏 · 弹唱 · 古典'}
            </span>
            <div className="flex items-center gap-1 shrink-0" role="tablist" aria-label="曲库分类">
              {FILTER_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === tab.id}
                  onClick={() => setFilter(tab.id)}
                  className={`px-2 py-0.5 rounded text-xs cursor-pointer transition-colors whitespace-nowrap ${
                    filter === tab.id
                      ? 'bg-[#d4af68] text-[#171310] font-semibold'
                      : 'text-[#b8aa99] hover:text-[#f5efe6] bg-[#1a1511]/80'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {isChordTab ? (
            <div className="flex flex-col gap-2.5" data-testid="chord-practice-panel">
              {/* 12 Musical Keys Grid */}
              <div className="bg-[#171310]/86 border border-[#d4af68]/25 rounded-lg p-2.5">
                <div className="flex items-center justify-between mb-1.5">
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
                        onClick={() => onChangeChordConfig(k.pc, chordDrillId)}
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

              {/* 6 Chord Drills */}
              <div
                role="radiogroup"
                aria-label="选择和弦练习类型"
                className="flex flex-col gap-1.5 max-h-[178px] overflow-y-auto pr-1"
              >
                {CHORD_DRILLS.map((drill) => {
                  const active = drill.id === chordDrillId;
                  return (
                    <button
                      key={drill.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => onChangeChordConfig(chordRootPc, drill.id)}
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
            <div
              role="radiogroup"
              aria-label="选择演奏曲目"
              className="flex flex-col gap-1.5 max-h-[256px] overflow-y-auto pr-1"
            >
              {filteredSongs.map((s) => {
                const active = s.id === selectedSongId;
                const best = bestScores[s.id] ?? 0;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onSelectSong(s.id)}
                    className={`w-full text-left px-3.5 py-2 rounded-lg transition-colors flex items-center justify-between gap-3 cursor-pointer shrink-0 ${
                      active
                        ? 'bg-[#2a2119]/92 border border-[#d4af68] text-[#f5efe6]'
                        : 'bg-[#171310]/82 border border-[#d4af68]/20 text-[#c9bca9] hover:border-[#d4af68]/50 hover:text-[#f5efe6]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{s.title}</div>
                      <div className="text-xs text-[#b8aa99] flex items-center gap-1.5 mt-0.5">
                        <span className={s.style === '弹唱' ? 'text-[#7ac8f2]' : 'text-[#ecd194]'}>
                          {s.style}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{s.difficulty}</span>
                        <span aria-hidden="true">·</span>
                        <span>{s.bpm} BPM</span>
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
                );
              })}
            </div>
          )}
        </div>

        {/* Primary Action CTAs */}
        <div className="flex items-center gap-3">
          {isChordTab ? (
            <button
              type="button"
              data-start="true"
              onClick={onStartChordPractice}
              className="px-6 py-3 rounded-lg bg-[#d4af68] hover:bg-[#e2c27e] text-[#171310] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shadow-lg"
            >
              开始和弦练习
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onStartRhythm}
              className="px-6 py-3 rounded-lg bg-[#d4af68] hover:bg-[#e2c27e] text-[#171310] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shadow-lg"
            >
              开始演奏
            </button>
          )}
          <button
            type="button"
            onClick={onStartFreePlay}
            className="px-5 py-3 rounded-lg panel-ebony hover:border-[#d4af68]/70 text-[#f5efe6] text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            自由弹奏
          </button>
        </div>
      </div>

      {/* Single flat borderless control hint in bottom safe margin */}
      <div className="text-xs text-[#b8aa99]/90 tracking-wide">
        键盘 A–J / K–M 弹奏 · 鼠标或手机多点触控琴键 · 空格 延音踏板 · Enter 开始
      </div>
    </div>
  );
}
