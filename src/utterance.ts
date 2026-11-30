/**
 * utterance.ts —— 四类话语功能前置判定器（Utterance Type Classifier）。
 *
 * 【模块功能简介】
 * 完整转译自 `llm_emotion_engine/utterance.py`，在情感词匹配与语速节奏计算前，
 * 将输入文本或子句判定为以下四类话语功能之一：
 * 1. `proposition`（完整语义的命题话语）：正常陈述、疑问或完整对话，走完整情感引擎。
 * 2. `exclamation`（情绪宣泄的感叹词）：如「太好了！」「不！！！」「欸！？」，触发高唤醒锁定与句尾余韵停顿。
 * 3. `filler`（思考缓冲的填充停顿）：如 `emmm`、`嗯嗯`、`唔……`、`那个……`，保持上一帧立绘防闪烁并放慢吐字。
 * 4. `paralinguistic`（纯生理声的副语言）：如叹气（`呼……`）、哭声（`呜呜` / `啊呜`）、笑声（`唔呵呵♪`）、喘息（`哈啊，哈啊`）。
 *
 * 【对外导出 / 接口契约】
 * - 类型：`UtteranceType`、`UtteranceClassification`
 * - 函数：`classifyUtterance(text)`
 *
 * 【模块依赖边界】
 * 零外部依赖纯函数模块，可在手机前端离线运行与 Node.js 测试中直接执行。
 */

export type UtteranceType = 'proposition' | 'exclamation' | 'filler' | 'paralinguistic';

export interface UtteranceClassification {
  utteranceType: UtteranceType;
  subType: string | null;
  holdMs: number;
  postPauseMs: number;
  speedScale: number;
  suppressSpriteChange: boolean;
}

const STRIP_DECOR_RE = /[「」『』（）()\*\s]+/g;
const PUNCT_ONLY_RE = /^[\s。，、！？!?…\.～~♪——\-—]+$/;
const CORE_STRIP_RE = /[。，、！？!?…\.～~♪——\-—\s]/g;

// 3. 思考缓冲填充停顿（纯缓冲起手或纯犹豫停顿，不含实质命题内容；支持「唔……嗯……」等连缀犹豫声）
const FILLER_CORE_RE =
  /^(?:e+m+|uh+|um+|err+|hmm+|(?:嗯|唔|呃|额)+(?:[…\.—\-、，,\s]+(?:嗯|唔|呃|额)+)*|那个+|这个+|怎么说呢|该怎么说呢|怎么讲呢|让我想想|稍微等一下|等一下|那个[，,、]|原来如此|这样啊|是这样啊|照这么说|这么说来|话说回来|说起来)[，,、。…\.～~—\-\s？！\?!]*$/i;

// 4. 纯生理声副语言（笑声 / 叹气 / 哭声 / 喘息）
const PARA_LAUGH_RE =
  /^(?:唔呵呵+|呵呵+|呼[、，]?呼呼+|啊哈哈+|哈哈+|嘻嘻+|嘿嘿+|诶嘿嘿+|噗嗤|噗噗噗+|噗呼呼+|噗嘻嘻+|呜嘻嘻+|噗)[～~♪。！!…\.\s—\-]*$/;
const PARA_SIGH_RE = /^(?:呼+[—\-…\.]+|哈啊[…\.]+|哈[—\-…\.]+|唉+[…\.。]*|嘶+[…\.]*)[～~♪\s]*$/;
const PARA_CRY_RE = /^(?:呜呜+|呜哇+啊*|啊呜+|呜咕|唔呼|抽泣)[～~♪。！!…\.\s—\-]*$/;
const PARA_GASP_RE = /^(?:哈啊[，,\s]*哈啊|哈呼[，,\s]*哈呼|喘息|咳咳+)[～~♪。！!…\.\s—\-]*$/;

// 2. 情绪宣泄感叹词（短促高唤醒爆发词，或短句强感叹）
const EXCLAMATION_BURST_RE =
  /^(?:太好了|太好啦|太棒了|好耶|好厉害|真厉害|太美味了|不+|不要|不行+|绝对不行|讨厌|变态|禽兽|别别别|别这样|请停下来|诶+|欸+|咦+|什么|哇啊+|呜哇+|啊哇+|呀啊+|哈啊|哈|啊+)[～~♪！!？\?…\.—\-\s]*$/;

const POSITIVE_BURST_KEYS = ['太好了', '太好啦', '太棒了', '好耶', '好厉害', '真厉害', '太美味'] as const;
const NEGATIVE_BURST_KEYS = ['不', '不要', '不行', '讨厌', '变态', '禽兽', '别', '停下来'] as const;

/** 对输入文本或分句进行四类话语功能前置判定。 */
export function classifyUtterance(text: string): UtteranceClassification {
  const raw = (text ?? '').trim();
  if (!raw) {
    return {
      utteranceType: 'filler',
      subType: 'empty',
      holdMs: 0,
      postPauseMs: 0,
      speedScale: 1.0,
      suppressSpriteChange: true,
    };
  }

  const cleaned = raw.replace(STRIP_DECOR_RE, '');
  if (!cleaned || PUNCT_ONLY_RE.test(cleaned)) {
    if (cleaned && (cleaned.includes('！') || cleaned.includes('!'))) {
      return {
        utteranceType: 'exclamation',
        subType: 'burst_surprise',
        holdMs: 900,
        postPauseMs: 320,
        speedScale: 1.25,
        suppressSpriteChange: false,
      };
    }
    return {
      utteranceType: 'filler',
      subType: 'punctuation_only',
      holdMs: 0,
      postPauseMs: 140,
      speedScale: 0.65,
      suppressSpriteChange: true,
    };
  }

  // 先判纯生理副语言（注意「哈啊？！」属于感叹质问，不落入叹气）
  if (PARA_LAUGH_RE.test(cleaned)) {
    return {
      utteranceType: 'paralinguistic',
      subType: 'laugh',
      holdMs: 700,
      postPauseMs: 160,
      speedScale: 1.15,
      suppressSpriteChange: false,
    };
  }

  if (PARA_CRY_RE.test(cleaned)) {
    const subType = cleaned.includes('啊呜') || cleaned.includes('唔呼') ? 'shy_whimper' : 'cry';
    return {
      utteranceType: 'paralinguistic',
      subType,
      holdMs: 800,
      postPauseMs: 260,
      speedScale: 0.82,
      suppressSpriteChange: false,
    };
  }

  if (PARA_GASP_RE.test(cleaned)) {
    return {
      utteranceType: 'paralinguistic',
      subType: 'gasp',
      holdMs: 750,
      postPauseMs: 220,
      speedScale: 0.92,
      suppressSpriteChange: false,
    };
  }

  if (
    PARA_SIGH_RE.test(cleaned) &&
    !cleaned.includes('！') &&
    !cleaned.includes('!') &&
    !cleaned.includes('？') &&
    !cleaned.includes('?')
  ) {
    return {
      utteranceType: 'paralinguistic',
      subType: 'sigh',
      holdMs: 750,
      postPauseMs: 280,
      speedScale: 0.72,
      suppressSpriteChange: false,
    };
  }

  // 再判思考缓冲填充停顿（若带强烈感叹号如「嗯？！」或「唔！」，则视为感叹而非纯缓冲）
  const hasStrongExcl =
    cleaned.includes('！') ||
    cleaned.includes('!') ||
    cleaned.includes('！？') ||
    cleaned.includes('?!');
  if (!hasStrongExcl && FILLER_CORE_RE.test(cleaned)) {
    return {
      utteranceType: 'filler',
      subType: 'hesitation',
      holdMs: 0,
      postPauseMs: 180,
      speedScale: 0.6,
      suppressSpriteChange: true,
    };
  }

  // 再判情绪宣泄的感叹词：命中核心爆发词，或短句（去除标点 <= 8 字）且带有强烈感叹/反问符号
  const coreChars = cleaned.replace(CORE_STRIP_RE, '');
  if (
    EXCLAMATION_BURST_RE.test(cleaned) &&
    (hasStrongExcl || cleaned.includes('？') || cleaned.includes('?') || coreChars.length <= 5)
  ) {
    let subType = 'burst_surprise';
    if (POSITIVE_BURST_KEYS.some((k) => coreChars.includes(k))) {
      subType = 'burst_positive';
    } else if (NEGATIVE_BURST_KEYS.some((k) => coreChars.includes(k))) {
      subType = 'burst_negative';
    }
    return {
      utteranceType: 'exclamation',
      subType,
      holdMs: 1000,
      postPauseMs: 380,
      speedScale: 1.35,
      suppressSpriteChange: false,
    };
  }

  if (hasStrongExcl && coreChars.length >= 1 && coreChars.length <= 8) {
    const isSurprisePunct =
      cleaned.includes('！？') ||
      cleaned.includes('？！') ||
      cleaned.includes('?!') ||
      cleaned.includes('!?');
    return {
      utteranceType: 'exclamation',
      subType: isSurprisePunct ? 'burst_surprise' : 'burst_short',
      holdMs: 1000,
      postPauseMs: 360,
      speedScale: 1.32,
      suppressSpriteChange: false,
    };
  }

  // 默认：完整语义的命题话语
  return {
    utteranceType: 'proposition',
    subType: null,
    holdMs: 700,
    postPauseMs: 0,
    speedScale: 1.0,
    suppressSpriteChange: false,
  };
}
