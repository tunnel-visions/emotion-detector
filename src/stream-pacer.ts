/**
 * stream-pacer.ts —— 前端情绪驱动流式吐字节奏控制器（StreamPacer）。
 *
 * 【模块功能简介】
 * 完整移植自 `web-chat/src/stream-pacer.ts`，将快速到达的流式文本缓冲入队列，
 * 结合实时情绪语速倍率（含逐字衰减）、四类话语功能语速调节（`updateUtteranceProfile`）、
 * 标点/省略号停顿、括号/星号舞台动作停顿、`<think>...</think>` 思维链加速与队列积压追赶策略，
 * 以平滑戏剧化节奏释放到 UI。
 *
 * 【对外导出 / 接口契约】
 * - 常量：`EMOTION_SPEED_MAP`、`DEFAULT_STREAM_PACER_CONFIG`
 * - 类型：`StreamPacerConfig`、`PacedCharStep`、`PacerSessionController`、`UtteranceType`
 * - 类与函数：`lookupEmotionSpeed`、`StreamPacer`、`startPacedOutput`
 *
 * 【模块依赖边界】
 * 仅类型依赖 `./utterance.ts`（`UtteranceType`），零 DOM 依赖，可直接在 Node.js 与移动端运行。
 *
 * 【内部代码结构导航】
 * 1. 情绪倍率映射表、配置类型与默认参数
 * 2. StreamPacer 字符队列与节拍计算状态机
 * 3. 异步消费控制器工厂（startPacedOutput）
 */

import type { UtteranceType } from './utterance.ts';

export type { UtteranceType };

// —— 1. 情绪倍率映射表、配置类型与默认参数 ——————————————————

/** 与 llm_emotion_engine/pacer/pacer.py 保持一致的情绪语速倍率表（>1.0 加快，<1.0 放慢）。 */
export const EMOTION_SPEED_MAP: Record<string, number> = {
  // 加速类情绪
  '焦急·紧张': 1.45,
  '惊讶·震惊': 1.35,
  '生气·不悦': 1.3,
  '高兴·大笑': 1.25,
  '调侃·坏笑': 1.12,
  // 平稳 / 略柔情绪
  '发呆·无表情': 1.0,
  '温柔·微笑': 0.95,
  '亲密·恋慕': 0.92,
  // 放慢类情绪
  '悲伤·沮丧': 0.7,
  '害羞·羞耻': 0.75,
  '困惑·为难': 0.78,
  '思考·认真': 0.8,
  '无奈·苦笑': 0.84,
  // 纯净情绪别名兜底
  焦急: 1.45,
  紧张: 1.45,
  惊讶: 1.35,
  震惊: 1.35,
  生气: 1.3,
  愤怒: 1.3,
  不悦: 1.3,
  高兴: 1.25,
  开心: 1.25,
  大笑: 1.25,
  调侃: 1.12,
  坏笑: 1.12,
  平静: 1.0,
  发呆: 1.0,
  温柔: 0.95,
  微笑: 0.95,
  亲密: 0.92,
  恋慕: 0.92,
  悲伤: 0.7,
  沮丧: 0.7,
  害羞: 0.75,
  羞耻: 0.75,
  困惑: 0.78,
  为难: 0.78,
  思考: 0.8,
  认真: 0.8,
  无奈: 0.84,
  苦笑: 0.84,
};

export interface StreamPacerConfig {
  baseCps: number;
  minIntervalMs: number;
  maxIntervalMs: number;
  punctuationPauses: boolean;
  cotSpeedMultiplier: number;
  cotPauseMultiplier: number;
  stageDirectionSpeedMultiplier: number;
  stageDirectionOpenPauseMs: number;
  stageDirectionClosePauseMs: number;
  ellipsisDotMs: number;
  ellipsisCharMs: number;
  ellipsisTailMs: number;
  stutterPauseMs: number;
  commaPauseMs: number;
  sentencePauseMs: number;
  newlinePauseMs: number;
  emotionDecayRate: number;
  catchupThreshold: number;
  catchupMaxSpeedup: number;
}

export const DEFAULT_STREAM_PACER_CONFIG: StreamPacerConfig = {
  baseCps: 18,
  minIntervalMs: 12,
  maxIntervalMs: 1500,
  punctuationPauses: true,
  cotSpeedMultiplier: 2.5,
  cotPauseMultiplier: 0.35,
  stageDirectionSpeedMultiplier: 1.35,
  stageDirectionOpenPauseMs: 30,
  stageDirectionClosePauseMs: 120,
  ellipsisDotMs: 140,
  ellipsisCharMs: 190,
  ellipsisTailMs: 240,
  stutterPauseMs: 150,
  commaPauseMs: 130,
  sentencePauseMs: 280,
  newlinePauseMs: 180,
  emotionDecayRate: 0.92,
  catchupThreshold: 120,
  catchupMaxSpeedup: 2.8,
};

export interface PacedCharStep {
  char: string;
  isCot: boolean;
  inStageDirection: boolean;
  isEllipsis: boolean;
  typingDelayMs: number;
  pauseDelayMs: number;
  totalDelayMs: number;
  emotionSpeedMultiplier: number;
}

interface QueuedChar {
  char: string;
  isCot: boolean;
}

const SENTENCE_END_CHARS = new Set(['。', '！', '？', '!', '?', '；', ';']);
const COMMA_CHARS = new Set(['，', ',']);
const STUTTER_CHARS = new Set(['、']);
const OPEN_PAREN_STAGE_CHARS = new Set(['（', '(']);
const CLOSE_PAREN_STAGE_CHARS = new Set(['）', ')']);
const DIGIT_RE = /^[0-9]$/;
const THINK_OPEN = '<think>';
const THINK_CLOSE = '</think>';

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

// —— 2. StreamPacer 字符队列与节拍计算状态机 —————————————————

/** 根据情绪名/分类查找默认语速倍率（未匹配返回 undefined）。 */
export function lookupEmotionSpeed(emotion?: string | null): number | undefined {
  if (!emotion) return undefined;
  const trimmed = emotion.trim();
  if (!trimmed) return undefined;
  if (trimmed in EMOTION_SPEED_MAP) return EMOTION_SPEED_MAP[trimmed];
  const head = trimmed.split('·')[0]?.trim();
  if (head && head in EMOTION_SPEED_MAP) return EMOTION_SPEED_MAP[head];
  return undefined;
}

const UTTERANCE_SPEED_MAP: Record<UtteranceType, number> = {
  proposition: 1.0,
  exclamation: 1.35,
  filler: 0.62,
  paralinguistic: 0.85,
};

/** 从嵌套或扁平的文本队列中按字符计算输出节拍。 */
export class StreamPacer {
  readonly config: StreamPacerConfig;
  private queue: QueuedChar[] = [];
  private headIndex = 0;
  private inCot = false;
  private tagBuffer = '';
  private emotionMultiplier = 1.0;
  private utteranceMultiplier = 1.0;
  private pendingPostPauseMs = 0;
  private prevChar = '';
  private inAsciiEllipsis = false;
  private parenDepth = 0;
  private inAsteriskStage = false;

  constructor(overrides: Partial<StreamPacerConfig> = {}) {
    this.config = { ...DEFAULT_STREAM_PACER_CONFIG, ...overrides };
  }

  get queuedChars(): number {
    return this.queue.length - this.headIndex;
  }

  get currentEmotionMultiplier(): number {
    return this.emotionMultiplier;
  }

  get currentUtteranceMultiplier(): number {
    return this.utteranceMultiplier;
  }

  get isEmpty(): boolean {
    return this.queuedChars <= 0 && !this.tagBuffer;
  }

  /** 更新当前情绪语速倍率（优先采用引擎返回的 pacerSpeedMultiplier，其次查本地映射表）。 */
  updateEmotionSpeed(multiplier?: number | null, emotion?: string | null): void {
    if (typeof multiplier === 'number' && Number.isFinite(multiplier) && multiplier > 0) {
      this.emotionMultiplier = clamp(multiplier, 0.35, 3.0);
      return;
    }
    const mapped = lookupEmotionSpeed(emotion);
    if (typeof mapped === 'number' && Number.isFinite(mapped) && mapped > 0) {
      this.emotionMultiplier = clamp(mapped, 0.35, 3.0);
    }
  }

  /** 根据四类话语功能动态调整语速与句尾余韵停顿。 */
  updateUtteranceProfile(utteranceType?: UtteranceType | null, postPauseMs?: number | null): void {
    if (utteranceType && utteranceType in UTTERANCE_SPEED_MAP) {
      this.utteranceMultiplier = UTTERANCE_SPEED_MAP[utteranceType];
    } else {
      this.utteranceMultiplier = 1.0;
    }
    if (typeof postPauseMs === 'number' && Number.isFinite(postPauseMs) && postPauseMs > 0) {
      this.pendingPostPauseMs = Math.min(800, postPauseMs);
    }
  }

  /** 推入一块上游文本，同时跨 chunk 解析 <think> / </think> 状态。 */
  push(chunk: string): void {
    if (!chunk) return;
    const text = this.tagBuffer + chunk;
    this.tagBuffer = '';
    const chars = Array.from(text);

    let i = 0;
    while (i < chars.length) {
      if (chars[i] === '<') {
        const rest = chars.slice(i).join('');
        if (rest.startsWith(THINK_OPEN)) {
          this.inCot = true;
          for (const ch of THINK_OPEN) this.queue.push({ char: ch, isCot: true });
          i += THINK_OPEN.length;
          continue;
        }
        if (rest.startsWith(THINK_CLOSE)) {
          for (const ch of THINK_CLOSE) this.queue.push({ char: ch, isCot: true });
          this.inCot = false;
          i += THINK_CLOSE.length;
          continue;
        }
        // 可能是不完整的 <think> / </think> 前缀，暂存等下一个 chunk
        if (
          (THINK_OPEN.startsWith(rest) || THINK_CLOSE.startsWith(rest)) &&
          rest.length < THINK_CLOSE.length
        ) {
          this.tagBuffer = rest;
          break;
        }
      }
      this.queue.push({ char: chars[i], isCot: this.inCot });
      i += 1;
    }
  }

  /** 上游流结束时刷出可能残余的未闭合 '<' 标签前缀。 */
  flushPendingTag(): void {
    if (!this.tagBuffer) return;
    for (const ch of Array.from(this.tagBuffer)) {
      this.queue.push({ char: ch, isCot: this.inCot });
    }
    this.tagBuffer = '';
  }

  private peekChars(count: number): string {
    if (count <= 0) return '';
    const end = Math.min(this.queue.length, this.headIndex + count);
    let out = '';
    for (let i = this.headIndex; i < end; i += 1) {
      out += this.queue[i].char;
    }
    return out;
  }

  private compactQueueIfNeeded(): void {
    if (this.headIndex > 256 && this.headIndex * 2 >= this.queue.length) {
      this.queue = this.queue.slice(this.headIndex);
      this.headIndex = 0;
    }
  }

  private computeCatchupSpeedup(): number {
    const threshold = this.config.catchupThreshold;
    if (threshold <= 0) return 1.0;
    const queued = this.queuedChars;
    if (queued <= threshold) return 1.0;
    const excessRatio = (queued - threshold) / threshold;
    return Math.min(
      this.config.catchupMaxSpeedup,
      1.0 + excessRatio * (this.config.catchupMaxSpeedup - 1.0),
    );
  }

  private updateStageDirectionState(ch: string, nextChars: string): { inStage: boolean; pauseMs: number } {
    let pauseMs = 0;
    if (ch === '\n') {
      this.inAsteriskStage = false;
      if (nextChars.startsWith('\n')) this.parenDepth = 0;
      return { inStage: false, pauseMs: 0 };
    }
    if (OPEN_PAREN_STAGE_CHARS.has(ch)) {
      const wasIn = this.parenDepth > 0 || this.inAsteriskStage;
      this.parenDepth += 1;
      if (!wasIn) pauseMs += this.config.stageDirectionOpenPauseMs;
      return { inStage: true, pauseMs };
    }
    if (CLOSE_PAREN_STAGE_CHARS.has(ch) && this.parenDepth > 0) {
      this.parenDepth -= 1;
      if (this.parenDepth === 0 && !this.inAsteriskStage) {
        pauseMs += this.config.stageDirectionClosePauseMs;
      }
      return { inStage: true, pauseMs };
    }
    if (ch === '*') {
      if (this.inAsteriskStage) {
        this.inAsteriskStage = false;
        if (this.parenDepth === 0) pauseMs += this.config.stageDirectionClosePauseMs;
        return { inStage: true, pauseMs };
      }
      const firstNext = nextChars[0] ?? '';
      if (firstNext && firstNext !== ' ' && firstNext !== '\t' && firstNext !== '*' && firstNext !== '\n') {
        const lineRem = nextChars.split('\n', 1)[0] ?? '';
        if (lineRem.includes('*')) {
          this.inAsteriskStage = true;
          if (this.parenDepth === 0) pauseMs += this.config.stageDirectionOpenPauseMs;
          return { inStage: true, pauseMs };
        }
      }
    }
    return { inStage: this.parenDepth > 0 || this.inAsteriskStage, pauseMs };
  }

  private decayEmotionMultiplier(): void {
    const m = this.emotionMultiplier;
    if (Math.abs(m - 1.0) < 1e-4) {
      this.emotionMultiplier = 1.0;
      return;
    }
    const decayed = 1.0 + (m - 1.0) * this.config.emotionDecayRate;
    this.emotionMultiplier = Math.abs(decayed - 1.0) < 1e-4 ? 1.0 : decayed;
  }

  /** 弹出下一个字符并计算它的输出间隔与标点停顿（ms）。 */
  popNext(): PacedCharStep | null {
    if (this.headIndex >= this.queue.length) return null;
    const item = this.queue[this.headIndex];
    this.headIndex += 1;

    const nextChars = this.peekChars(item.char === '*' && !this.inAsteriskStage ? 64 : 2);
    const nextCh = nextChars[0] ?? '';
    const usedMultiplier = this.emotionMultiplier;

    const { inStage, pauseMs: stagePauseMs } = this.updateStageDirectionState(item.char, nextChars);

    let effectiveSpeed = usedMultiplier * this.utteranceMultiplier;
    if (item.isCot) {
      effectiveSpeed *= this.config.cotSpeedMultiplier;
      if (this.queuedChars > 40) {
        effectiveSpeed *= Math.min(6, 1 + (this.queuedChars - 40) / 40);
      }
    }
    if (inStage) effectiveSpeed *= this.config.stageDirectionSpeedMultiplier;
    effectiveSpeed *= this.computeCatchupSpeedup();

    const baseMs = 1000 / Math.max(1, this.config.baseCps);
    const minMs = item.isCot ? Math.min(this.config.minIntervalMs, 2) : this.config.minIntervalMs;
    const typingDelayMs = clamp(
      baseMs / Math.max(0.05, effectiveSpeed),
      minMs,
      this.config.maxIntervalMs,
    );

    let pauseDelayMs = this.config.punctuationPauses ? stagePauseMs : 0;
    let isEllipsis = false;

    if (this.config.punctuationPauses) {
      if (item.char === '…') {
        isEllipsis = true;
        this.inAsciiEllipsis = false;
        pauseDelayMs += this.config.ellipsisCharMs;
        if (nextCh !== '…') pauseDelayMs += this.config.ellipsisTailMs;
      } else if (item.char === '.') {
        if (this.inAsciiEllipsis || nextCh === '.') {
          isEllipsis = true;
          this.inAsciiEllipsis = true;
          pauseDelayMs += this.config.ellipsisDotMs;
          if (nextCh !== '.') {
            this.inAsciiEllipsis = false;
            pauseDelayMs += this.config.ellipsisTailMs;
          }
        } else {
          this.inAsciiEllipsis = false;
          const isDecimal = DIGIT_RE.test(this.prevChar) && DIGIT_RE.test(nextCh);
          if (
            !isDecimal &&
            (nextCh === '' ||
              nextCh === ' ' ||
              nextCh === '\t' ||
              nextCh === '\n' ||
              nextCh === '\r' ||
              CLOSE_PAREN_STAGE_CHARS.has(nextCh))
          ) {
            pauseDelayMs += this.config.sentencePauseMs;
          }
        }
      } else {
        this.inAsciiEllipsis = false;
        if (STUTTER_CHARS.has(item.char)) {
          pauseDelayMs += this.config.stutterPauseMs;
        } else if (COMMA_CHARS.has(item.char)) {
          const isNumericSep = DIGIT_RE.test(this.prevChar) && DIGIT_RE.test(nextCh);
          if (!isNumericSep) pauseDelayMs += this.config.commaPauseMs;
        } else if (SENTENCE_END_CHARS.has(item.char)) {
          pauseDelayMs += SENTENCE_END_CHARS.has(nextCh)
            ? this.config.sentencePauseMs * 0.25
            : this.config.sentencePauseMs;
          if (!SENTENCE_END_CHARS.has(nextCh) && this.pendingPostPauseMs > 0) {
            pauseDelayMs += this.pendingPostPauseMs;
            this.pendingPostPauseMs = 0;
          }
        } else if (item.char === '\n') {
          pauseDelayMs += this.config.newlinePauseMs;
        }
      }
      if (item.isCot && pauseDelayMs > 0) {
        pauseDelayMs *= this.config.cotPauseMultiplier;
      }
    } else {
      this.inAsciiEllipsis = false;
    }

    this.prevChar = item.char;
    this.decayEmotionMultiplier();
    this.compactQueueIfNeeded();

    return {
      char: item.char,
      isCot: item.isCot,
      inStageDirection: inStage,
      isEllipsis,
      typingDelayMs,
      pauseDelayMs,
      totalDelayMs: typingDelayMs + pauseDelayMs,
      emotionSpeedMultiplier: usedMultiplier,
    };
  }
}

// —— 3. 异步消费控制器工厂（startPacedOutput） ——————————————

const waitAbortable = (ms: number, signal: AbortSignal): Promise<boolean> =>
  ms <= 0
    ? Promise.resolve(!signal.aborted)
    : new Promise((resolve) => {
        if (signal.aborted) {
          resolve(false);
          return;
        }
        const onAbort = () => {
          clearTimeout(timer);
          resolve(false);
        };
        const timer = setTimeout(() => {
          signal.removeEventListener('abort', onAbort);
          resolve(true);
        }, ms);
        signal.addEventListener('abort', onAbort, { once: true });
      });

export interface PacerSessionController {
  push(chunk: string): void;
  updateEmotionSpeed(multiplier?: number | null, emotion?: string | null): void;
  updateUtteranceProfile(utteranceType?: UtteranceType | null, postPauseMs?: number | null): void;
  finishUpstream(): void;
  done: Promise<void>;
}

/**
 * 启动一个与上游流解耦的异步节奏消费器：
 * 上游通过 controller.push(chunk) 推入文本，并在结束后调用 controller.finishUpstream()，
 * await controller.done 会在缓冲区内所有字符按情绪节奏释放完毕后 resolve。
 */
export function startPacedOutput(
  pacer: StreamPacer,
  signal: AbortSignal,
  onEmit: (text: string, step: PacedCharStep) => void,
): PacerSessionController {
  let upstreamDone = false;
  let notifyWake: (() => void) | null = null;

  const wake = () => {
    if (!notifyWake) return;
    const fn = notifyWake;
    notifyWake = null;
    fn();
  };

  const waitForData = (): Promise<void> =>
    new Promise((resolve) => {
      if (signal.aborted || upstreamDone || pacer.queuedChars > 0) {
        resolve();
        return;
      }
      const onAbort = () => {
        notifyWake = null;
        resolve();
      };
      notifyWake = () => {
        signal.removeEventListener('abort', onAbort);
        resolve();
      };
      signal.addEventListener('abort', onAbort, { once: true });
    });

  const done = (async () => {
    // 16ms 以下极高语速时合并释放，避免浏览器 setTimeout(>=4ms) 钳制上限导致达不到高 CPS
    const MIN_TIMER_SLICE_MS = 14;
    while (!signal.aborted) {
      if (pacer.queuedChars <= 0) {
        if (upstreamDone) {
          pacer.flushPendingTag();
          if (pacer.queuedChars <= 0) break;
        } else {
          await waitForData();
          continue;
        }
      }

      let batchText = '';
      let batchDelayMs = 0;
      let lastStep: PacedCharStep | null = null;

      while (pacer.queuedChars > 0) {
        const step = pacer.popNext();
        if (!step) break;
        batchText += step.char;
        batchDelayMs += step.totalDelayMs;
        lastStep = step;
        if (batchDelayMs >= MIN_TIMER_SLICE_MS || step.pauseDelayMs > 0) {
          break;
        }
      }

      if (batchText && lastStep) {
        onEmit(batchText, lastStep);
      }

      if (batchDelayMs > 0 && (pacer.queuedChars > 0 || !upstreamDone)) {
        const cont = await waitAbortable(Math.round(batchDelayMs), signal);
        if (!cont) break;
      }
    }
  })();

  return {
    push(chunk: string) {
      pacer.push(chunk);
      wake();
    },
    updateEmotionSpeed(multiplier?: number | null, emotion?: string | null) {
      pacer.updateEmotionSpeed(multiplier, emotion);
    },
    updateUtteranceProfile(utteranceType?: UtteranceType | null, postPauseMs?: number | null) {
      pacer.updateUtteranceProfile(utteranceType, postPauseMs);
    },
    finishUpstream() {
      upstreamDone = true;
      pacer.flushPendingTag();
      wake();
    },
    done,
  };
}
