import type { SongResultSnapshot } from '../game/engine';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onBackToTitle: () => void;
}

export function PauseModal({ onResume, onRestart, onBackToTitle }: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-4 overflow-y-auto scroll-panel">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="游戏已暂停"
        className="panel-ebony-strong rounded-2xl p-7 [@media(max-height:520px)]:p-5 my-auto w-full max-w-sm text-center"
      >
        <h2 className="font-display text-3xl [@media(max-height:520px)]:text-2xl text-[#f5efe6] tracking-wider mb-1.5 [@media(max-height:520px)]:mb-1">已暂停</h2>
        <p className="text-xs text-[#b8aa99] mb-6 [@media(max-height:520px)]:mb-3.5">按下 Esc 可随时继续演奏</p>
        <div className="flex flex-col gap-2.5 [@media(max-height:520px)]:gap-2">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 rounded-lg bg-[#d4af68] hover:bg-[#e2c27e] text-[#171310] font-semibold text-sm transition-colors cursor-pointer"
          >
            继续演奏
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 rounded-lg bg-[#272019] hover:bg-[#342a21] border border-[#d4af68]/30 text-[#f5efe6] text-sm transition-colors cursor-pointer"
          >
            重新开始
          </button>
          <button
            type="button"
            onClick={onBackToTitle}
            className="w-full py-2.5 rounded-lg text-[#b8aa99] hover:text-[#f5efe6] text-sm transition-colors cursor-pointer"
          >
            返回主界面
          </button>
        </div>
      </div>
    </div>
  );
}

interface ResultsModalProps {
  result: SongResultSnapshot;
  onReplay: () => void;
  onPracticeSong: () => void;
  onNextSong: () => void;
  onBackToTitle: () => void;
}

export function ResultsModal({
  result,
  onReplay,
  onPracticeSong,
  onNextSong,
  onBackToTitle,
}: ResultsModalProps) {
  if (result.isDemo) {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-4 overflow-y-auto scroll-panel">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="演示完成"
          className="panel-ebony-strong rounded-2xl p-7 [@media(max-height:520px)]:p-5 my-auto w-full max-w-md text-center"
        >
          <div className="text-xs text-[#d4af68] tracking-wider">自动演示完成</div>
          <h2 className="font-display text-2xl [@media(max-height:520px)]:text-xl text-[#f5efe6] mt-1 mb-2 [@media(max-height:520px)]:mb-1">{result.songTitle}</h2>
          <p className="text-xs text-[#b8aa99] mb-6 [@media(max-height:520px)]:mb-3.5">
            已完整播放全曲共 {result.totalNotes} 个音符
          </p>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              data-start="true"
              onClick={onPracticeSong}
              className="flex-1 py-2.5 rounded-lg bg-[#d4af68] hover:bg-[#e2c27e] text-[#171310] font-semibold text-sm transition-colors cursor-pointer"
            >
              切换跟弹练习
            </button>
            <button
              type="button"
              onClick={onReplay}
              className="flex-1 py-2.5 rounded-lg bg-[#272019] hover:bg-[#342a21] border border-[#d4af68]/30 text-[#f5efe6] text-sm transition-colors cursor-pointer"
            >
              再看一遍
            </button>
          </div>
          <div className="flex items-center justify-center gap-6 mt-3">
            <button
              type="button"
              onClick={onNextSong}
              className="py-1.5 text-xs text-[#ecd194] hover:text-[#f5efe6] transition-colors cursor-pointer"
            >
              下一首演示
            </button>
            <button
              type="button"
              onClick={onBackToTitle}
              className="py-1.5 text-xs text-[#b8aa99] hover:text-[#f5efe6] transition-colors cursor-pointer"
            >
              返回主界面
            </button>
          </div>
        </div>
      </div>
    );
  }

  const rankColor =
    result.rank === 'S'
      ? 'text-[#f2d079] border-[#f2d079]'
      : result.rank === 'A'
        ? 'text-[#7ac8f2] border-[#7ac8f2]'
        : result.rank === 'B'
          ? 'text-[#d4c3a3] border-[#d4c3a3]'
          : 'text-[#c99595] border-[#c99595]';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-4 overflow-y-auto scroll-panel">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="演奏结算"
        className="panel-ebony-strong rounded-2xl p-7 [@media(max-height:520px)]:p-4 my-auto w-full max-w-md"
      >
        <div className="flex items-center justify-between mb-6 [@media(max-height:520px)]:mb-3">
          <div>
            <div className="text-xs text-[#d4af68] tracking-wider">演奏完成</div>
            <h2 className="font-display text-2xl [@media(max-height:520px)]:text-xl text-[#f5efe6] mt-0.5">{result.songTitle}</h2>
          </div>
          <div
            className={`w-16 h-16 [@media(max-height:520px)]:w-12 [@media(max-height:520px)]:h-12 rounded-full border-2 flex items-center justify-center font-display text-4xl [@media(max-height:520px)]:text-2xl font-semibold ${rankColor}`}
          >
            {result.rank}
          </div>
        </div>

        {/* Core Mastery Stats */}
        <div className="grid grid-cols-3 gap-3 [@media(max-height:520px)]:gap-2 mb-5 [@media(max-height:520px)]:mb-3">
          <div className="bg-[#1b1612] border border-[#d4af68]/20 rounded-lg p-3 [@media(max-height:520px)]:p-2 text-center">
            <div className="text-[11px] text-[#b8aa99]">总得分</div>
            <div className="font-num text-xl [@media(max-height:520px)]:text-lg font-semibold text-[#f5efe6] mt-0.5">
              {result.score}
            </div>
            <div className="font-num text-[10px] text-[#d4af68] mt-0.5">
              最佳 {result.bestScore}
            </div>
          </div>
          <div className="bg-[#1b1612] border border-[#d4af68]/20 rounded-lg p-3 [@media(max-height:520px)]:p-2 text-center">
            <div className="text-[11px] text-[#b8aa99]">准确度</div>
            <div className="font-num text-xl [@media(max-height:520px)]:text-lg font-semibold text-[#f5efe6] mt-0.5">
              {result.accuracy.toFixed(1)}%
            </div>
          </div>
          <div className="bg-[#1b1612] border border-[#d4af68]/20 rounded-lg p-3 [@media(max-height:520px)]:p-2 text-center">
            <div className="text-[11px] text-[#b8aa99]">最高连击</div>
            <div className="font-num text-xl [@media(max-height:520px)]:text-lg font-semibold text-[#d4af68] mt-0.5">
              {result.maxCombo}
            </div>
          </div>
        </div>

        {/* Judgment Breakdown */}
        <div className="flex items-center justify-between text-xs text-[#b8aa99] px-2 pb-5 [@media(max-height:520px)]:pb-2.5 border-b border-[#d4af68]/15 mb-5 [@media(max-height:520px)]:mb-3 font-num">
          <span>完美 <strong className="text-[#f2d079]">{result.perfect}</strong></span>
          <span>良好 <strong className="text-[#7ac8f2]">{result.great}</strong></span>
          <span>一般 <strong className="text-[#dfd3be]">{result.good}</strong></span>
          <span>失误 <strong className="text-[#e06a6a]">{result.miss}</strong></span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onReplay}
            className="flex-1 py-2.5 rounded-lg bg-[#d4af68] hover:bg-[#e2c27e] text-[#171310] font-semibold text-sm transition-colors cursor-pointer"
          >
            再弹一次
          </button>
          <button
            type="button"
            onClick={onNextSong}
            className="flex-1 py-2.5 rounded-lg bg-[#272019] hover:bg-[#342a21] border border-[#d4af68]/30 text-[#f5efe6] text-sm transition-colors cursor-pointer"
          >
            下一首曲目
          </button>
        </div>
        <button
          type="button"
          onClick={onBackToTitle}
          className="w-full mt-2.5 py-2 text-xs text-[#b8aa99] hover:text-[#f5efe6] transition-colors cursor-pointer"
        >
          返回主界面
        </button>
      </div>
    </div>
  );
}
