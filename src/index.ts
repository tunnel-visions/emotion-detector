/**
 * schat-emotion-engine —— 零依赖纯 TypeScript 中文 ACG / 拟真对话离线情感与演出节奏引擎。
 *
 * 统一出口：
 * - 情感判定与热切换映射表（emotion-engine）
 * - 四类话语功能前置判定（utterance）
 * - 6 类舞台文本分流、5 档语速预测、Viterbi 平滑与 TTS 二次约束（stage-prosody-engine）
 * - 情绪驱动流式吐字节奏控制器（stream-pacer）
 * - Aho-Corasick 多模式自动机与统一字符级分区 Mask（emotion-automaton / text-zone-mask）
 */

export * from './emotion-engine.ts';
export * from './utterance.ts';
export * from './stream-pacer.ts';
export * from './emotion-automaton.ts';
export * from './text-zone-mask.ts';
export {
  TEXT_STAGE_MAPPING,
  type EmotionMappingEntry,
  type PersonaEmotionRateOverride,
  type PersonaIdBaseline,
  type SpeechRatePreset,
  type TextStageMappingData,
} from './text-stage-mapping.ts';
