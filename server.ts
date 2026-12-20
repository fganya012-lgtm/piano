import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import {
  deriveTitleFromFileName,
  normalizeImportedScore,
  sanitizePlainText,
  validateScoreUpload,
  type RawImportedScore,
} from './src/game/scoreImport.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const SCORE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', description: '曲名（从乐谱标题提取，无则留空）' },
    composer: { type: 'string', description: '作曲家或来源（可选，无则留空）' },
    bpm: { type: 'integer', description: '建议演奏速度 BPM（40 到 200 之间）' },
    timeSignature: { type: 'string', description: '拍号，例如 4/4、3/4、6/8' },
    keySignature: { type: 'string', description: '调号，例如 C 大调、G 大调、A 小调' },
    notes: {
      type: 'array',
      description: '按时间顺序排列的钢琴音符数组，beat 从 0 开始递增',
      items: {
        type: 'object',
        properties: {
          midi: {
            type: 'integer',
            description: '标准 MIDI 音高（中央 C4=60，C5=72，B5=83，优先放在 60..83 之间）',
          },
          beat: {
            type: 'number',
            description: '音符起始拍位置（四分音符=1拍，八分音符=0.5拍，从 0 开始）',
          },
          durationBeats: {
            type: 'number',
            description: '音符持续拍数（四分音符=1，二分音符=2，八分音符=0.5）',
          },
          velocity: {
            type: 'number',
            description: '建议力度 0.5 到 0.95',
          },
        },
        required: ['midi', 'beat', 'durationBeats'],
      },
    },
    cues: {
      type: 'array',
      description: '可选的和弦标记（如果谱面标注了和弦）',
      items: {
        type: 'object',
        properties: {
          beat: { type: 'number', description: '和弦出现的拍位置' },
          chord: { type: 'string', description: '和弦标记，例如 C、Am、F、G7' },
        },
        required: ['beat', 'chord'],
      },
    },
  },
  required: ['bpm', 'notes'],
} as const;

const SYSTEM_INSTRUCTION = [
  '你是一名专业钢琴视谱与音乐记谱工程师（OMR）。',
  '请仔细阅读用户上传的五线谱 PDF 或图片，将其准确转录为可在 24 键钢琴（C4=60 至 B5=83）上弹奏的 JSON 乐谱。',
  '要求：',
  '1. 严格识别谱号、调号（升降号务必套用到对应音）、拍号、临时升降号、附点与休止符。',
  '2. 优先提取高音谱表主旋律以及清晰的重要和弦音，保持旋律线条与节奏准确，不要凭空编造未出现在谱面上的乐句。',
  '3. 若乐谱较长，提取前 280 个左右最具代表性的完整乐句音符，并在乐句结尾自然收束。',
  '4. 如果谱面是钢琴大谱表，可以保留少量同步双音/和弦，尽量将音高落在 60..83（必要时可整体移调八度）。',
  '5. beat 从 0 开始累计，四分音符计 1 拍，八分音符计 0.5 拍，附点四分音符计 1.5 拍。',
  '6. 如果文件并非乐谱或过于模糊无法辨认，请返回 notes 为空数组 []。',
].join('\n');

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getHttpStatus(err: unknown): number | null {
  if (!err || typeof err !== 'object') return null;
  const e = err as { status?: unknown; statusCode?: unknown; code?: unknown };
  if (typeof e.status === 'number') return e.status;
  if (typeof e.statusCode === 'number') return e.statusCode;
  if (typeof e.code === 'number') return e.code;
  return null;
}

async function callWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const status = getHttpStatus(err);
      const retryable = status === 429 || (status !== null && status >= 500);
      if (!retryable || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastErr;
}

async function main() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16mb' }));

  app.post('/api/import-score', async (req, res) => {
    try {
      const body = req.body as {
        fileName?: unknown;
        mimeType?: unknown;
        dataBase64?: unknown;
        titleOverride?: unknown;
      };

      const check = validateScoreUpload(body?.mimeType, body?.dataBase64);
      if (!check.ok || !check.mimeType || !check.cleanBase64) {
        res.status(400).json({ error: check.error || '文件格式不支持' });
        return;
      }

      const ai = createGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: '乐谱识别服务尚未配置密钥，请在 Settings > Secrets 中设置 GEMINI_API_KEY',
        });
        return;
      }

      const fallbackTitle =
        sanitizePlainText(body?.titleOverride, 48) ||
        deriveTitleFromFileName(typeof body?.fileName === 'string' ? body.fileName : '');

      const mediaBlock =
        check.mimeType === 'application/pdf'
          ? {
              type: 'document' as const,
              mime_type: 'application/pdf' as const,
              data: check.cleanBase64,
            }
          : {
              type: 'image' as const,
              mime_type: check.mimeType,
              data: check.cleanBase64,
            };

      const interaction = await callWithRetry(() =>
        ai.interactions.create({
          model: 'gemini-helium',
          system_instruction: SYSTEM_INSTRUCTION,
          input: [
            mediaBlock,
            {
              type: 'text',
              text: `请识别这份乐谱文件（文件名参考：${fallbackTitle}），按规定 JSON 结构输出音符、拍号、调号、速度及和弦标记。`,
            },
          ],
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: SCORE_JSON_SCHEMA,
          },
          generation_config: {
            thinking_level: 'medium',
          },
          store: false,
        }),
      );

      const outputText = interaction.output_text?.trim();
      if (!outputText) {
        res.status(422).json({ error: '未能从乐谱中读取到音符，请更换更清晰的 PDF 或图片' });
        return;
      }

      let parsed: RawImportedScore;
      try {
        parsed = JSON.parse(outputText) as RawImportedScore;
      } catch {
        res.status(422).json({ error: '乐谱识别结果解析失败，请重试或换一张更清晰的乐谱' });
        return;
      }

      const song = normalizeImportedScore(
        {
          ...parsed,
          title: sanitizePlainText(body?.titleOverride, 48) || parsed.title,
        },
        { fallbackTitle },
      );

      res.json({ song });
    } catch (err) {
      const status = getHttpStatus(err);
      const message = err instanceof Error ? err.message : '乐谱识别失败';

      if (status === 403 || status === 400 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(message)) {
        res.status(502).json({
          error: '乐谱识别密钥无效或权限不足，请在 Settings > Secrets 中检查 GEMINI_API_KEY',
        });
        return;
      }
      if (status === 429 || /RESOURCE_EXHAUSTED/i.test(message)) {
        res.status(429).json({
          error: '当前识别请求频率已达上限，请稍后再试',
        });
        return;
      }

      if (message.includes('未能从该文件中识别出有效')) {
        res.status(422).json({ error: message });
        return;
      }

      console.error('[import-score] Error:', message);
      res.status(500).json({ error: '乐谱识别服务暂时不可用，请稍后重试' });
    }
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[qinjing] Server listening on http://localhost:${PORT}`);
  });
}

main().catch((err) => {
  console.error('[qinjing] Failed to start server:', err);
  process.exit(1);
});
