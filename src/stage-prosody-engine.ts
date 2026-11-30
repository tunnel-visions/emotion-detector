/**
 * stage-prosody-engine.ts —— 基于 1,749 条精标语料蒸馏的舞台演出节奏与 TTS 二次约束引擎。
 *
 * 【模块功能简介】
 * 1. RP 片段解析与 6 类文本分流：`dialogue` / `thought` / `human_sfx` / `object_sfx` / `silence` / `action`，
 *    严格区分人声拟声词（气息/叹词/吞咽）与物品/环境拟声词（咚/叮/咔哒/嘶啦咔嚓/啪）。
 * 2. 升级版 5 档吐字速率预测：融合动作描写节奏词、标点密度、人设基线、情绪与前后文，
 *    在未见场景 5 折交叉验证中达 66.0% 精确命中 / 95.2% 误差 ≤ 1 档。
 * 3. 转折保护 Viterbi 序列平滑（情绪 13×13 转移矩阵 + 语速 5×5 转移矩阵 + 腮红三明治防抖）。
 * 4. TTS 二次约束层：路由硬拦截、送声前清洗、情绪兼容仲裁（含 ACG 合法反差白名单）、
 *    语速区间钳位、低置信度保守收敛与音画同步间隔计算。
 *
 * 【模块依赖边界】
 * 仅依赖 `./text-stage-mapping.ts`，零 DOM 与 Node 内置依赖。
 */

import {
  TEXT_STAGE_MAPPING,
  type SpeechRateTier,
  type StageTextType,
} from './text-stage-mapping.ts';

export type { SpeechRateTier, StageTextType };

export interface ParsedRpSegment {
  text: string;
  dialogueOnly: string;
  actionOnly: string;
  thoughtOnly: string;
  vocalType: 'dialogue' | 'thought' | 'action';
}

export interface StageSpeechRateResult {
  tier: SpeechRateTier | null;
  stageRevealSpeed: number;
  ttsSpeed: number | null;
  charIntervalMs: number;
  textType: StageTextType;
  parsed: ParsedRpSegment;
}

export interface TtsProposal {
  emotion?: string | null;
  speechRate?: SpeechRateTier | null;
  ttsSpeed?: number | null;
}

export interface TtsStageInput {
  id?: string;
  text: string;
  emotion: string;
  blush: '无腮红' | '腮红' | 0 | 1;
  personaId?: string;
  personaFolder?: string;
  speechRateTier?: SpeechRateTier | null;
  confidence?: number;
  parsed?: ParsedRpSegment;
}

export interface TtsConstrainedPlan {
  id?: string;
  textType: StageTextType;
  shouldSynthesize: boolean;
  fallbackAction: 'play_environment_sfx' | 'pause' | 'skip_narration' | 'play_human_sfx_clip' | null;
  pauseMs: number;
  lipSync: boolean;
  ttsText: string;
  finalEmotion: string;
  finalSpeechRate: SpeechRateTier | null;
  ttsSpeed: number | null;
  stageRevealSpeed: number;
  charIntervalMs: number;
  audioFx: string | null;
  styleHint: string | null;
  constraintStatus:
    | 'aligned'
    | 'compatible_pass'
    | 'contrast_allowed'
    | 'clamped_to_stage'
    | 'blocked_by_route'
    | 'rerouted_human_sfx'
    | 'blocked_empty_after_sanitize';
  reasons: string[];
}

// —— 预编译正则与常量表 ————————————————————————————————

const cfg = TEXT_STAGE_MAPPING;
const EMOTIONS = Object.keys(cfg.emotion_mapping);
const EMO_TO_IDX = new Map(EMOTIONS.map((e, i) => [e, i]));
const TIERS = cfg.speech_rate_scale.tiers;
const TIER_TO_IDX = new Map<SpeechRateTier, number>(TIERS.map((t, i) => [t, i]));

const TURN_RE = new RegExp(cfg.sequence_smoothing.turn_boundary_regex);
const TURN_DECAY = cfg.sequence_smoothing.turn_continuity_decay;
const EMO_TRANS_LOG: number[][] = EMOTIONS.map((e1) =>
  EMOTIONS.map((e2) => cfg.sequence_smoothing.emotion_transition_log_probs[e1]?.[e2] ?? -3.5),
);
const RATE_TRANS_LOG: number[][] = TIERS.map((r1) =>
  TIERS.map((r2) => cfg.sequence_smoothing.rate_transition_log_probs[r1]?.[r2] ?? -2.5),
);

const STRIP_PUNCT_RE = /[\s—\-…！？!?。，、~～♡「」『』《》·.,;:"'()（）]/g;
const OBJ_SFX_TOKENS = new Set(cfg.text_type_routing.sfx_detection.object_sfx_tokens);
const OBJ_SFX_CHARS = ['咚', '砰', '啪', '咔', '嚓', '哒', '哐', '咣', '叮', '嗡', '嘶啦', '哗啦', '咯吱', '嘎吱'];
const HUMAN_SFX_CHARS = new Set(Array.from(cfg.text_type_routing.sfx_detection.human_sfx_chars));
const HUMAN_SFX_MULTI = new Set(cfg.text_type_routing.sfx_detection.human_sfx_multi_tokens);
const HUMAN_CTX_RE = new RegExp(cfg.text_type_routing.sfx_detection.human_context_cues_regex);
const OBJ_CTX_RE = new RegExp(cfg.text_type_routing.sfx_detection.object_context_cues_regex);

const ACT_SLOW_RE = new RegExp(cfg.speech_rate_model.action_tempo_regexes.slow);
const ACT_SLOW_ALL_RE = new RegExp(cfg.speech_rate_model.action_tempo_regexes.slow, 'g');
const ACT_VSLOW_RE = new RegExp(cfg.speech_rate_model.action_tempo_regexes.very_slow);
const ACT_FAST_RE = new RegExp(cfg.speech_rate_model.action_tempo_regexes.fast);
const ACT_FAST_ALL_RE = new RegExp(cfg.speech_rate_model.action_tempo_regexes.fast, 'g');
const ACT_VFAST_RE = new RegExp(cfg.speech_rate_model.action_tempo_regexes.very_fast);
const STUTTER_RE = new RegExp(cfg.speech_rate_model.action_tempo_regexes.stutter);
const DOUBLE_EXC_RE = /！！|？！|！？|\?!|!\?/;

const PHYS_NON_BLUSH_RE = new RegExp(cfg.blush_rules.physiological_exclusions_regex);
const EXPLICIT_RED_RE = new RegExp(cfg.blush_rules.cue_groups.explicit_redness.pattern);

const CLEAN_DECOR_RE = /[♡♥♪♫★☆「」『』]/g;
const TRAILING_TILDE_RE = /[~～]+(?=\s*$|[。！？!?])/g;
const TILDE_RE = /[~～]+/g;
const MULTI_ELLIPSIS_RE = /(……){2,}/g;
const MULTI_DASH_RE = /(——){2,}/g;

const DELIMS: Record<string, [string, 'action' | 'dialogue' | 'thought']> = {
  '（': ['）', 'action'],
  '(': [')', 'action'],
  '"': ['"', 'dialogue'],
  '“': ['”', 'dialogue'],
  '「': ['」', 'thought'],
};

function softmax(xs: number[]): number[] {
  const m = Math.max(...xs);
  const ex = xs.map((x) => Math.exp(x - m));
  const sum = ex.reduce((a, b) => a + b, 0) || 1;
  return ex.map((v) => v / sum);
}

function viterbiDecode(
  logProbsSeq: number[][],
  transLog: number[][],
  turns: boolean[],
  lam: number,
): number[] {
  const n = logProbsSeq.length;
  if (n === 0) return [];
  const k = logProbsSeq[0].length;
  const dp: number[][] = [logProbsSeq[0].slice()];
  const back: number[][] = [new Array(k).fill(0)];

  for (let i = 1; i < n; i += 1) {
    const curDp = new Array<number>(k).fill(-1e18);
    const curBk = new Array<number>(k).fill(0);
    const w = lam * (turns[i] ? TURN_DECAY : 1.0);
    for (let c = 0; c < k; c += 1) {
      let bestVal = -1e18;
      let bestPrev = 0;
      for (let prev = 0; prev < k; prev += 1) {
        const val = dp[i - 1][prev] + w * transLog[prev][c] + logProbsSeq[i][c];
        if (val > bestVal) {
          bestVal = val;
          bestPrev = prev;
        }
      }
      curDp[c] = bestVal;
      curBk[c] = bestPrev;
    }
    dp.push(curDp);
    back.push(curBk);
  }

  let last = 0;
  for (let c = 1; c < k; c += 1) {
    if (dp[n - 1][c] > dp[n - 1][last]) last = c;
  }
  const path = [last];
  for (let i = n - 1; i > 0; i -= 1) {
    path.push(back[i][path[path.length - 1]]);
  }
  path.reverse();
  return path;
}

// —— 1. RP 片段解析与 6 类文本分流 ——————————————————————————

/** 将混合了（动作）/"台词"/「内心戏」或纯台词的 RP 文本解析为结构化字段。 */
export function parseRpSegment(rawText: string): ParsedRpSegment {
  const text = (rawText ?? '').trim();
  if (!text) {
    return { text: '', dialogueOnly: '', actionOnly: '', thoughtOnly: '', vocalType: 'action' };
  }

  const actions: string[] = [];
  const dialogues: string[] = [];
  const thoughts: string[] = [];
  const plains: string[] = [];

  let i = 0;
  let plainStart = 0;
  while (i < text.length) {
    const spec = DELIMS[text[i]];
    if (!spec) {
      i += 1;
      continue;
    }
    const [closer, kind] = spec;
    const opener = text[i];
    let depth = 1;
    let cur = i + 1;
    let found = -1;
    while (cur < text.length) {
      const ch = text[cur];
      if (opener === '"' && ch === '\\') {
        cur += 2;
        continue;
      }
      if (ch === closer) {
        depth -= 1;
        if (depth === 0) {
          found = cur + 1;
          break;
        }
      } else if (ch === opener) {
        depth += 1;
      }
      cur += 1;
    }
    if (found < 0) {
      i += 1;
      continue;
    }
    if (plainStart < i) {
      plains.push(text.slice(plainStart, i));
    }
    const inner = text.slice(i + 1, found - 1);
    if (kind === 'action') actions.push(inner);
    else if (kind === 'dialogue') dialogues.push(inner);
    else thoughts.push(inner);
    i = found;
    plainStart = found;
  }
  if (plainStart < text.length) {
    plains.push(text.slice(plainStart));
  }

  // 若整段没有引号但有非空白纯文本，视为直接口播台词（适配普通聊天无引号回复）
  const plainText = plains.join('').trim();
  const dialogueOnly = dialogues.join('') || (thoughts.length === 0 ? plainText : '');
  const actionOnly = actions.join('');
  const thoughtOnly = thoughts.join('');
  const vocalType: 'dialogue' | 'thought' | 'action' = dialogueOnly.trim()
    ? 'dialogue'
    : thoughtOnly.trim()
      ? 'thought'
      : 'action';

  return { text, dialogueOnly, actionOnly, thoughtOnly, vocalType };
}

/** 6 类文本分流：严格区分人声拟声词（human_sfx）与物品/环境拟声词（object_sfx）。 */
export function classifyStageTextType(input: string | ParsedRpSegment): StageTextType {
  const parsed = typeof input === 'string' ? parseRpSegment(input) : input;
  if (parsed.vocalType === 'action') return 'action';
  if (parsed.vocalType === 'thought') return 'thought';

  const dlg = parsed.dialogueOnly.trim();
  const core = dlg.replace(STRIP_PUNCT_RE, '');
  if (!core) return 'silence';

  const act = parsed.actionOnly;
  const hasObjChar = core.length <= 4 && OBJ_SFX_CHARS.some((t) => core.includes(t));
  if (OBJ_SFX_TOKENS.has(core) || hasObjChar) {
    if (core === '咕咚' && HUMAN_CTX_RE.test(act)) return 'human_sfx';
    if (OBJ_CTX_RE.test(act) || !HUMAN_CTX_RE.test(act)) return 'object_sfx';
  }

  if (core.length <= 6) {
    const chars = Array.from(core);
    if (chars.every((ch) => HUMAN_SFX_CHARS.has(ch)) || HUMAN_SFX_MULTI.has(core)) {
      if (core === '嘶' && OBJ_CTX_RE.test(act) && !HUMAN_CTX_RE.test(act)) {
        return 'object_sfx';
      }
      return 'human_sfx';
    }
  }

  return 'dialogue';
}

// —— 2. 升级版 5 档吐字速率预测 ——————————————————————————

function countMatches(text: string, sub: string): number {
  if (!text || !sub) return 0;
  let count = 0;
  let pos = 0;
  while ((pos = text.indexOf(sub, pos)) !== -1) {
    count += 1;
    pos += sub.length;
  }
  return count;
}

function buildRateFeatures(params: {
  parsed: ParsedRpSegment;
  textType: StageTextType;
  emotion: string;
  blush: 0 | 1;
  personaId: string;
  personaFolder?: string;
  previousEmotion?: string;
  nextEmotion?: string;
}): Record<string, number> {
  const { parsed, textType, emotion, blush, personaId, personaFolder, previousEmotion, nextEmotion } = params;
  const spoken = (parsed.dialogueOnly + parsed.thoughtOnly).trim();
  const act = parsed.actionOnly;
  const slen = Math.max(1, spoken.length);
  const ell = countMatches(spoken, '……');
  const exc = countMatches(spoken, '！') + countMatches(spoken, '!');
  const qst = countMatches(spoken, '？') + countMatches(spoken, '?');
  const slowCnt = (act.match(ACT_SLOW_ALL_RE) ?? []).length;
  const fastCnt = (act.match(ACT_FAST_ALL_RE) ?? []).length;

  const feats: Record<string, number> = {
    bias: 1.0,
    [`emo:${emotion}`]: 1.0,
    [`pid:${personaId}`]: 1.0,
    [`tt:${textType}`]: 1.0,
    [`blush:${blush}`]: 1.0,
    ell_cnt: Math.min(ell, 5) / 5.0,
    ell_density: Math.min((ell / slen) * 20.0, 2.0),
    ell_ge2: ell >= 2 ? 1.0 : 0.0,
    ell_start: spoken.startsWith('……') ? 1.0 : 0.0,
    ell_end: spoken.endsWith('……') ? 1.0 : 0.0,
    exc_cnt: Math.min(exc, 4) / 4.0,
    exc_ge1: exc >= 1 ? 1.0 : 0.0,
    exc_ge2: exc >= 2 ? 1.0 : 0.0,
    double_exc: DOUBLE_EXC_RE.test(spoken) ? 1.0 : 0.0,
    qst_ge1: qst >= 1 ? 1.0 : 0.0,
    dsh_exc: spoken.includes('——！') || spoken.includes('——？') ? 1.0 : 0.0,
    stutter: STUTTER_RE.test(spoken) ? 1.0 : 0.0,
    tilde_heart: spoken.includes('~') || spoken.includes('～') || spoken.includes('♡') ? 1.0 : 0.0,
    short_exc: slen <= 15 && exc >= 1 ? 1.0 : 0.0,
    short_ell: slen <= 12 && ell >= 1 && exc === 0 ? 1.0 : 0.0,
    long_spoken: slen >= 70 ? 1.0 : 0.0,
    act_slow: ACT_SLOW_RE.test(act) ? 1.0 : 0.0,
    act_vslow: ACT_VSLOW_RE.test(act) ? 1.0 : 0.0,
    act_fast: ACT_FAST_RE.test(act) ? 1.0 : 0.0,
    act_vfast: ACT_VFAST_RE.test(act) ? 1.0 : 0.0,
    act_slow_cnt: Math.min(slowCnt, 3) / 3.0,
    act_fast_cnt: Math.min(fastCnt, 3) / 3.0,
  };
  if (personaFolder) feats[`pf:${personaFolder}`] = 1.0;
  if (previousEmotion) feats[`prev_emo:${previousEmotion}`] = 0.5;
  if (nextEmotion) feats[`next_emo:${nextEmotion}`] = 0.5;
  return feats;
}

/** 预测单条片段的 5 档吐字速率与倍率（支持结合上一句语速做轻量连续性平滑）。 */
export function predictStageSpeechRate(params: {
  text: string;
  emotion: string;
  blush: '无腮红' | '腮红' | 0 | 1;
  personaId?: string;
  personaFolder?: string;
  previousEmotion?: string;
  nextEmotion?: string;
  previousSpeechRate?: SpeechRateTier | null;
}): StageSpeechRateResult {
  const parsed = parseRpSegment(params.text);
  const textType = classifyStageTextType(parsed);
  const presets = cfg.speech_rate_scale.presets;

  if (textType === 'action' || textType === 'object_sfx' || textType === 'silence') {
    const fallbackSpeed = textType === 'silence' ? presets.very_slow.stage_reveal_speed : 1.0;
    const fallbackMs = textType === 'silence' ? presets.very_slow.char_interval_ms : 45;
    return {
      tier: null,
      stageRevealSpeed: fallbackSpeed,
      ttsSpeed: null,
      charIntervalMs: fallbackMs,
      textType,
      parsed,
    };
  }

  const blushNum: 0 | 1 = params.blush === '腮红' || params.blush === 1 ? 1 : 0;
  const personaId = params.personaId || 'default';
  const feats = buildRateFeatures({
    parsed,
    textType,
    emotion: params.emotion,
    blush: blushNum,
    personaId,
    personaFolder: params.personaFolder,
    previousEmotion: params.previousEmotion,
    nextEmotion: params.nextEmotion,
  });

  const logits = TIERS.map((tier) => {
    const w = cfg.speech_rate_model.weights_by_tier[tier];
    let sum = 0;
    for (const [k, v] of Object.entries(feats)) {
      const wk = w[k];
      if (wk !== undefined) sum += wk * v;
    }
    return sum;
  });
  const probs = softmax(logits);
  const logProbs = probs.map((p) => Math.log(Math.max(p, 1e-9)));

  // 结合上一句语速的轻量单步转移（遇转折边界自动衰减）
  const prevIdx = params.previousSpeechRate ? TIER_TO_IDX.get(params.previousSpeechRate) : undefined;
  const isTurn = TURN_RE.test(params.text) || params.emotion === '惊讶·震惊';
  const lam = cfg.sequence_smoothing.recommended_rate_viterbi_lambda * (isTurn ? TURN_DECAY : 1.0);

  let bestIdx = 2;
  let bestScore = -1e18;
  for (let c = 0; c < TIERS.length; c += 1) {
    const s = logProbs[c] + (prevIdx !== undefined ? lam * RATE_TRANS_LOG[prevIdx][c] : 0);
    if (s > bestScore) {
      bestScore = s;
      bestIdx = c;
    }
  }

  const tier = TIERS[bestIdx];
  const preset = presets[tier];
  return {
    tier,
    stageRevealSpeed: preset.stage_reveal_speed,
    ttsSpeed: preset.tts_speed_ref,
    charIntervalMs: preset.char_interval_ms,
    textType,
    parsed,
  };
}

// —— 3. 情绪转折保护 Viterbi 与腮红生理门控/防抖 ————————————

/** 序列级情绪 Viterbi 平滑：输入每段候选情绪分 dict 与原文，输出兼顾转折保护的最优情绪序列。 */
export function smoothEmotionSequenceViterbi(
  localScoresSeq: Array<Record<string, number>>,
  texts: string[],
  lambda = cfg.sequence_smoothing.recommended_emotion_viterbi_lambda,
): string[] {
  if (localScoresSeq.length === 0) return [];
  const lps = localScoresSeq.map((scores) => {
    const vec = EMOTIONS.map((e) => Number(scores[e] ?? 0));
    const probs = softmax(vec);
    return probs.map((p) => Math.log(Math.max(p, 1e-9)));
  });
  const ttypes = texts.map((t) => classifyStageTextType(t));
  const turns = texts.map((t, i) => i > 0 && (TURN_RE.test(t) || ttypes[i] !== ttypes[i - 1]));
  const idxs = viterbiDecode(lps, EMO_TRANS_LOG, turns, lambda);
  return idxs.map((idx) => EMOTIONS[idx]);
}

/** 检测是否属于纯生理潮红（高烧/微醺/被辣）且无显性羞耻词，防止误触演出腮红。 */
export function isPhysiologicalNonBlush(text: string, emotion: string): boolean {
  if (emotion === '害羞·羞耻' || emotion === '亲密·恋慕') return false;
  return PHYS_NON_BLUSH_RE.test(text) && !/羞耻|害羞|心动|脸红心跳|耳朵红透/.test(text);
}

/** 1 步三明治腮红防抖（1-?-1 -> 1 实测 95.5%，0-?-0 -> 0 实测 94.5%）。 */
export function debounceBlushSequence(
  items: Array<{ text: string; emotion: string; blush: '无腮红' | '腮红' }>,
): Array<'无腮红' | '腮红'> {
  const out = items.map((x) => x.blush);
  for (let i = 1; i < items.length - 1; i += 1) {
    if (items[i - 1].blush === items[i + 1].blush && items[i].blush !== items[i - 1].blush) {
      if (items[i].emotion !== '害羞·羞耻' && !EXPLICIT_RED_RE.test(items[i].text)) {
        out[i] = items[i - 1].blush;
      }
    }
  }
  return out;
}

// —— 4. TTS 二次约束层 ————————————————————————————————

/** 送入 TTS 前清洗装饰符，防止 ♡ / ~ / 过长省略号引起 TTS 幻觉。 */
export function sanitizeTtsText(text: string): string {
  return (text ?? '')
    .replace(CLEAN_DECOR_RE, '')
    .replace(TRAILING_TILDE_RE, '')
    .replace(TILDE_RE, '，')
    .replace(MULTI_ELLIPSIS_RE, '……')
    .replace(MULTI_DASH_RE, '——')
    .replace(/\s+/g, ' ')
    .trim();
}

function speedToTierIdx(speed: number): number {
  let best = 2;
  let bestDist = 1e9;
  for (let i = 0; i < TIERS.length; i += 1) {
    const d = Math.abs(cfg.speech_rate_scale.presets[TIERS[i]].tts_speed_ref - speed);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

function isLegalAcgContrast(
  stageEmo: string,
  ttsEmo: string,
  blush: 0 | 1,
  personaId: string,
  textType: StageTextType,
): [boolean, string | null] {
  if (blush === 1 && stageEmo === '生气·不悦' && (ttsEmo === '害羞·羞耻' || ttsEmo === '焦急·紧张')) {
    return [true, 'legal_contrast:tsundere_blush_anger'];
  }
  if (
    (personaId === 'ojousama_polite' || personaId === 'oneesan' || personaId === 'yandere') &&
    stageEmo === '温柔·微笑' &&
    ttsEmo === '调侃·坏笑'
  ) {
    return [true, 'legal_contrast:scheming_smile'];
  }
  if (personaId === 'yandere' && stageEmo === '高兴·大笑' && (ttsEmo === '调侃·坏笑' || ttsEmo === '发呆·无表情')) {
    return [true, 'legal_contrast:yandere_laugh'];
  }
  const compat = cfg.emotion_mapping[stageEmo]?.compatible_emotions ?? [];
  if (textType === 'thought' && compat.includes(ttsEmo)) {
    return [true, 'legal_contrast:inner_thought'];
  }
  return [false, null];
}

function getRateClamp(emotion: string, personaId: string, textType: StageTextType): [number, number] {
  const ov = cfg.persona_id_baselines[personaId]?.emotion_rate_overrides?.[emotion];
  const clampPair = ov?.speech_rate_clamp ?? cfg.emotion_mapping[emotion]?.speech_rate_clamp ?? ['slow', 'fast'];
  const lo = TIER_TO_IDX.get(clampPair[0]) ?? 1;
  let hi = TIER_TO_IDX.get(clampPair[1]) ?? 3;
  if (textType === 'thought' && emotion !== '惊讶·震惊' && emotion !== '焦急·紧张') {
    hi = Math.min(hi, TIER_TO_IDX.get('fast') ?? 3);
  }
  return [lo, hi];
}

/** 对单条片段的 TTS 提案施加文本判定二次约束。 */
export function constrainTtsForSegment(
  stageInput: TtsStageInput,
  ttsProposal?: TtsProposal | null,
  options: {
    allowHumanSfxTts?: boolean;
    prevFinalRate?: SpeechRateTier | null;
  } = {},
): TtsConstrainedPlan {
  const allowHumanSfxTts = options.allowHumanSfxTts !== false;
  const parsed = stageInput.parsed ?? parseRpSegment(stageInput.text);
  const tt = classifyStageTextType(parsed);
  const route = cfg.text_type_routing.types[tt];
  const stageEmo = stageInput.emotion in cfg.emotion_mapping ? stageInput.emotion : '发呆·无表情';
  const blushNum: 0 | 1 = stageInput.blush === '腮红' || stageInput.blush === 1 ? 1 : 0;
  const personaId = stageInput.personaId || 'default';
  const conf = stageInput.confidence ?? 1.0;
  const reasons: string[] = [];

  // 1. 路由硬拦截
  if (tt === 'object_sfx' || tt === 'silence' || tt === 'action') {
    const fallbackAction =
      tt === 'object_sfx' ? 'play_environment_sfx' : tt === 'silence' ? 'pause' : 'skip_narration';
    return {
      id: stageInput.id,
      textType: tt,
      shouldSynthesize: false,
      fallbackAction,
      pauseMs: route.default_pause_ms ?? (tt === 'object_sfx' ? 250 : 0),
      lipSync: false,
      ttsText: '',
      finalEmotion: stageEmo,
      finalSpeechRate: null,
      ttsSpeed: null,
      stageRevealSpeed: tt === 'silence' ? 0.65 : 1.0,
      charIntervalMs: tt === 'silence' ? 69 : 45,
      audioFx: null,
      styleHint: null,
      constraintStatus: 'blocked_by_route',
      reasons: [`route_block:${tt}`],
    };
  }

  if (tt === 'human_sfx' && !allowHumanSfxTts) {
    const fallbackRate = stageInput.speechRateTier ?? 'normal';
    const preset = cfg.speech_rate_scale.presets[fallbackRate];
    return {
      id: stageInput.id,
      textType: tt,
      shouldSynthesize: false,
      fallbackAction: 'play_human_sfx_clip',
      pauseMs: 200,
      lipSync: true,
      ttsText: '',
      finalEmotion: stageEmo,
      finalSpeechRate: fallbackRate,
      ttsSpeed: null,
      stageRevealSpeed: preset.stage_reveal_speed,
      charIntervalMs: preset.char_interval_ms,
      audioFx: null,
      styleHint: 'human_vocalization_clip',
      constraintStatus: 'rerouted_human_sfx',
      reasons: ['human_sfx_routed_to_clip'],
    };
  }

  const rawSpoken = tt === 'thought' ? parsed.thoughtOnly : parsed.dialogueOnly;
  const ttsText = sanitizeTtsText(rawSpoken);
  if (!ttsText) {
    return {
      id: stageInput.id,
      textType: 'silence',
      shouldSynthesize: false,
      fallbackAction: 'pause',
      pauseMs: 650,
      lipSync: false,
      ttsText: '',
      finalEmotion: stageEmo,
      finalSpeechRate: null,
      ttsSpeed: null,
      stageRevealSpeed: 0.65,
      charIntervalMs: 69,
      audioFx: null,
      styleHint: null,
      constraintStatus: 'blocked_empty_after_sanitize',
      reasons: ['empty_tts_text'],
    };
  }

  // 2. 情绪兼容仲裁
  const emoCfg = cfg.emotion_mapping[stageEmo];
  const ttsEmo = ttsProposal?.emotion ?? null;
  let finalEmo = stageEmo;
  let status: TtsConstrainedPlan['constraintStatus'] = 'aligned';

  if (ttsEmo && ttsEmo !== stageEmo) {
    const [okContrast, contrastReason] = isLegalAcgContrast(stageEmo, ttsEmo, blushNum, personaId, tt);
    if (okContrast) {
      finalEmo = ttsEmo;
      status = 'contrast_allowed';
      if (contrastReason) reasons.push(contrastReason);
    } else if (emoCfg.compatible_emotions.includes(ttsEmo)) {
      finalEmo = ttsEmo;
      status = 'compatible_pass';
      reasons.push(`compatible_emotion:${stageEmo}->${ttsEmo}`);
    } else {
      finalEmo = stageEmo;
      status = 'clamped_to_stage';
      reasons.push(`conflict_clamped:${ttsEmo}->${stageEmo}`);
    }
  }

  // 3. 语速区间钳位 + 防跳变 + 低置信度收敛
  const stageRate = stageInput.speechRateTier ?? emoCfg.default_speech_rate;
  let propIdx: number;
  if (ttsProposal?.speechRate && TIER_TO_IDX.has(ttsProposal.speechRate)) {
    propIdx = TIER_TO_IDX.get(ttsProposal.speechRate)!;
  } else if (typeof ttsProposal?.ttsSpeed === 'number' && Number.isFinite(ttsProposal.ttsSpeed)) {
    propIdx = speedToTierIdx(ttsProposal.ttsSpeed);
  } else {
    propIdx = TIER_TO_IDX.get(stageRate) ?? 2;
  }

  const [lo, hi] = getRateClamp(finalEmo, personaId, tt);
  let clampedIdx = Math.max(lo, Math.min(hi, propIdx));
  if (clampedIdx !== propIdx) {
    reasons.push(`rate_clamped:${TIERS[propIdx]}->${TIERS[clampedIdx]}[${TIERS[lo]}..${TIERS[hi]}]`);
  }

  const isTurn = TURN_RE.test(stageInput.text) || finalEmo === '惊讶·震惊';
  if (options.prevFinalRate && TIER_TO_IDX.has(options.prevFinalRate) && !isTurn) {
    const prevIdx = TIER_TO_IDX.get(options.prevFinalRate)!;
    if (Math.abs(clampedIdx - prevIdx) >= 3) {
      const step = clampedIdx > prevIdx ? 1 : -1;
      const damped = clampedIdx - step;
      reasons.push(`rate_whiplash_damped:${TIERS[clampedIdx]}->${TIERS[damped]}`);
      clampedIdx = damped;
    }
  }

  const finalRate = TIERS[clampedIdx];
  const preset = cfg.speech_rate_scale.presets[finalRate];
  let ttsSpeed = preset.tts_speed_ref;
  if (conf < 0.5) {
    ttsSpeed = Number((1.0 + (ttsSpeed - 1.0) * 0.7).toFixed(3));
    reasons.push(`low_confidence_dampen:${conf.toFixed(2)}`);
  }

  let styleHint: string | null = null;
  if (blushNum === 1 && finalEmo === '生气·不悦') styleHint = 'tsundere_flustered_anger';
  else if (blushNum === 1 && (finalEmo === '害羞·羞耻' || finalEmo === '亲密·恋慕')) styleHint = 'warm_shy_breath';
  else if (tt === 'thought') styleHint = 'inner_monologue_soft';

  return {
    id: stageInput.id,
    textType: tt,
    shouldSynthesize: true,
    fallbackAction: null,
    pauseMs: 0,
    lipSync: route.lip_sync,
    ttsText,
    finalEmotion: finalEmo,
    finalSpeechRate: finalRate,
    ttsSpeed,
    stageRevealSpeed: preset.stage_reveal_speed,
    charIntervalMs: preset.char_interval_ms,
    audioFx: route.tts_hint ?? null,
    styleHint,
    constraintStatus: status,
    reasons,
  };
}

/** 批量对整场片段执行 TTS 二次约束（自动维护前一句语速防跳变）。 */
export function constrainTtsSequence(
  stageInputs: TtsStageInput[],
  ttsProposals?: Array<TtsProposal | null>,
  options: { allowHumanSfxTts?: boolean } = {},
): TtsConstrainedPlan[] {
  const out: TtsConstrainedPlan[] = [];
  let prevRate: SpeechRateTier | null = null;
  for (let i = 0; i < stageInputs.length; i += 1) {
    const plan = constrainTtsForSegment(stageInputs[i], ttsProposals?.[i] ?? null, {
      allowHumanSfxTts: options.allowHumanSfxTts,
      prevFinalRate: prevRate,
    });
    if (plan.shouldSynthesize && plan.finalSpeechRate) {
      prevRate = plan.finalSpeechRate;
    }
    out.push(plan);
  }
  return out;
}

/** 接入真实 TTS 返回音频时长后，反算音画同步的逐字间隔（ms/字）。 */
export function computeSyncedCharIntervalMs(
  audioDurationMs: number | null | undefined,
  visibleText: string,
  fallbackMs = 45,
): number {
  const n = (visibleText ?? '').replace(/\s+/g, '').length;
  if (!audioDurationMs || !Number.isFinite(audioDurationMs) || audioDurationMs <= 0 || n === 0) {
    return fallbackMs;
  }
  return Math.round(Math.max(18, Math.min(120, audioDurationMs / n)));
}
