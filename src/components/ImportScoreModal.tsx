import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  ALLOWED_SCORE_MIME_TYPES,
  MAX_SCORE_FILE_BYTES,
  deriveTitleFromFileName,
} from '../game/scoreImport';
import { formatSongDuration, type SongChart } from '../game/songs';

interface ImportScoreModalProps {
  onClose: () => void;
  onAddSong: (song: SongChart, action: 'save' | 'auto' | 'wait') => void;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('无法读取所选文件，请重试'));
    reader.readAsDataURL(file);
  });
}

function inferMimeType(file: File): string {
  if (file.type) return file.type.toLowerCase();
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf')) return 'application/pdf';
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  if (name.endsWith('.webp')) return 'image/webp';
  return '';
}

export function ImportScoreModal({ onClose, onAddSong }: ImportScoreModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [titleInput, setTitleInput] = useState('');
  const [status, setStatus] = useState<'idle' | 'parsing' | 'ready' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [parsedSong, setParsedSong] = useState<SongChart | null>(null);

  const handlePickedFile = (file: File | null) => {
    if (!file) return;
    setErrorMsg('');
    setParsedSong(null);
    setStatus('idle');

    const mime = inferMimeType(file);
    if (!(ALLOWED_SCORE_MIME_TYPES as readonly string[]).includes(mime)) {
      setSelectedFile(null);
      setStatus('error');
      setErrorMsg('仅支持 PDF 五线谱或 PNG / JPG / WebP 乐谱图片');
      return;
    }

    if (file.size === 0 || file.size > MAX_SCORE_FILE_BYTES) {
      setSelectedFile(null);
      setStatus('error');
      setErrorMsg('文件大小需在 10 MB 以内');
      return;
    }

    setSelectedFile(file);
    if (!titleInput.trim()) {
      setTitleInput(deriveTitleFromFileName(file.name));
    }
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    handlePickedFile(e.target.files?.[0] ?? null);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    handlePickedFile(e.dataTransfer.files?.[0] ?? null);
  };

  const handleParse = async () => {
    if (!selectedFile) return;
    const mimeType = inferMimeType(selectedFile);
    setStatus('parsing');
    setErrorMsg('');
    setParsedSong(null);

    try {
      const dataBase64 = await readFileAsBase64(selectedFile);
      const res = await fetch('/api/import-score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: selectedFile.name,
          mimeType,
          dataBase64,
          titleOverride: titleInput.trim() || undefined,
        }),
      });

      let data: { song?: SongChart; error?: string } = {};
      try {
        data = (await res.json()) as { song?: SongChart; error?: string };
      } catch {
        data = {};
      }

      if (!res.ok || !data.song) {
        setStatus('error');
        setErrorMsg(data.error || '乐谱识别失败，请确认上传的是清晰的五线谱');
        return;
      }

      setParsedSong(data.song);
      setStatus('ready');
    } catch (err) {
      setStatus('error');
      setErrorMsg(err instanceof Error ? err.message : '网络异常，请稍后重试');
    }
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/68 p-4 overflow-y-auto scroll-panel"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && status !== 'parsing') onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="导入五线谱"
        className="panel-ebony-strong rounded-2xl p-6 [@media(max-height:520px)]:p-4 my-auto w-full max-w-md"
      >
        <div className="flex items-start justify-between gap-3 mb-4 [@media(max-height:520px)]:mb-2.5">
          <div>
            <h2 className="font-display text-2xl [@media(max-height:520px)]:text-xl text-[#f5efe6] tracking-wide">
              导入五线谱
            </h2>
            <p className="text-xs text-[#b8aa99] mt-0.5">
              上传 PDF 或乐谱图片，自动识别音符并加入弹奏列表
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭导入窗口"
            disabled={status === 'parsing'}
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-[#231c16] hover:bg-[#33281f] text-[#b8aa99] hover:text-[#f5efe6] flex items-center justify-center cursor-pointer transition-colors disabled:opacity-40 shrink-0"
          >
            ×
          </button>
        </div>

        {/* File Drop / Picker */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => {
            if (status !== 'parsing') inputRef.current?.click();
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && status !== 'parsing') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          aria-label="选择五线谱 PDF 或图片文件"
          className={`rounded-xl border-2 border-dashed p-5 [@media(max-height:520px)]:p-3 text-center transition-colors cursor-pointer ${
            dragging
              ? 'border-[#ecd194] bg-[#2f251b]'
              : selectedFile
                ? 'border-[#d4af68]/70 bg-[#221b14]'
                : 'border-[#d4af68]/30 bg-[#18130f] hover:border-[#d4af68]/60'
          } ${status === 'parsing' ? 'pointer-events-none opacity-75' : ''}`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
            onChange={handleInputChange}
            className="hidden"
          />
          {selectedFile ? (
            <div>
              <div className="text-sm font-medium text-[#ecd194] truncate">{selectedFile.name}</div>
              <div className="text-[11px] text-[#b8aa99] mt-1 font-num">
                {(selectedFile.size / 1024).toFixed(0)} KB · 点击可更换文件
              </div>
            </div>
          ) : (
            <div>
              <div className="text-sm text-[#f5efe6] font-medium">点击选择或拖入五线谱文件</div>
              <div className="text-[11px] text-[#b8aa99] mt-1">
                支持 PDF / PNG / JPG / WebP（10 MB 以内）
              </div>
            </div>
          )}
        </div>

        {/* Custom Title */}
        <label className="block mt-3 [@media(max-height:520px)]:mt-2">
          <span className="text-[11px] text-[#b8aa99]">曲目名称（可选，留空自动从谱面读取）</span>
          <input
            type="text"
            value={titleInput}
            disabled={status === 'parsing'}
            onChange={(e) => setTitleInput(e.target.value)}
            maxLength={48}
            placeholder="例如：欢乐颂片段"
            className="mt-1 w-full px-3 py-2 rounded-lg bg-[#18130f] border border-[#d4af68]/25 text-sm text-[#f5efe6] placeholder:text-[#6f6356] focus:outline-none focus:border-[#d4af68] disabled:opacity-50"
          />
        </label>

        {/* Status / Error / Result Preview */}
        {status === 'parsing' && (
          <div className="mt-3 px-3.5 py-2.5 rounded-lg bg-[#231b14] border border-[#d4af68]/35 flex items-center gap-2.5 text-xs text-[#ecd194]">
            <span className="w-3.5 h-3.5 rounded-full border-2 border-[#d4af68]/35 border-t-[#ecd194] animate-spin shrink-0" />
            <span>正在识别五线谱音符、调号与节奏，通常需要 5–15 秒…</span>
          </div>
        )}

        {status === 'error' && errorMsg && (
          <div
            role="alert"
            className="mt-3 px-3.5 py-2.5 rounded-lg bg-[#341a18] border border-[#d66d66]/50 text-xs text-[#f5c2be]"
          >
            {errorMsg}
          </div>
        )}

        {status === 'ready' && parsedSong && (
          <div className="mt-3 px-3.5 py-2.5 rounded-lg bg-[#1f2419] border border-[#9bd4a8]/40">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-[#f5efe6] truncate">{parsedSong.title}</span>
              <span className="text-[11px] text-[#9bd4a8] shrink-0">{parsedSong.difficulty}</span>
            </div>
            <div className="text-[11px] text-[#b8aa99] mt-1 font-num">
              {parsedSong.notes.length}音 · {formatSongDuration(parsedSong.durationSec)} · {parsedSong.bpm} BPM
              {parsedSong.cues.length > 0 ? ` · ${parsedSong.cues.length}组和弦` : ''}
            </div>
            <div className="text-[11px] text-[#9aa894] mt-0.5 truncate">{parsedSong.composer}</div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-end gap-2 mt-4 [@media(max-height:520px)]:mt-3">
          {status === 'ready' && parsedSong ? (
            <>
              <button
                type="button"
                onClick={() => onAddSong(parsedSong, 'save')}
                className="px-3.5 py-2 rounded-lg bg-[#272019] hover:bg-[#342a21] border border-[#d4af68]/30 text-[#f5efe6] text-xs font-medium cursor-pointer transition-colors"
              >
                仅加入列表
              </button>
              <button
                type="button"
                onClick={() => onAddSong(parsedSong, 'wait')}
                className="px-3.5 py-2 rounded-lg bg-[#272019] hover:bg-[#342a21] border border-[#d4af68]/50 text-[#ecd194] text-xs font-medium cursor-pointer transition-colors"
              >
                加入并跟弹
              </button>
              <button
                type="button"
                onClick={() => onAddSong(parsedSong, 'auto')}
                className="px-4 py-2 rounded-lg bg-[#d4af68] hover:bg-[#e2c27e] text-[#171310] text-xs font-semibold cursor-pointer transition-colors"
              >
                加入并自动播放
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={status === 'parsing'}
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg text-xs text-[#b8aa99] hover:text-[#f5efe6] cursor-pointer transition-colors disabled:opacity-40"
              >
                取消
              </button>
              <button
                type="button"
                disabled={!selectedFile || status === 'parsing'}
                onClick={handleParse}
                className="px-4 py-2 rounded-lg bg-[#d4af68] hover:bg-[#e2c27e] text-[#171310] text-xs font-semibold cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {status === 'parsing' ? '识别中…' : '开始识别并预览'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
