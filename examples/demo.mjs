/**
 * demo.mjs —— schat-emotion-engine 快速上手演示脚本。
 * 运行方式：node examples/demo.mjs
 */
import {
  analyzeEmotionLocal,
  constrainTtsForSegment,
  smoothEmotionSequenceViterbi,
  StreamPacer,
} from '../src/index.ts';

console.log('=== 1. 单句情感 + 腮红 + 语速 + 话语功能判定 ===');
const samples = [
  { text: '太好了！我就知道你一定能做到！', persona: 'genki' },
  { text: '才、才不是特意为你准备的呢……笨蛋！', persona: 'tsundere' },
  { text: '虽然一开始很紧张，不过现在安心多了。', persona: 'default' },
  { text: '（低着头小声嘀咕）非常抱歉，总是给您添麻烦……', persona: 'dandere' },
  { text: '你的备注写着「笨蛋生气了」，但我其实一点也不生气。', persona: 'default' },
  { text: '（咚！）什么声音！？', persona: 'default' },
];

for (const { text, persona } of samples) {
  const res = analyzeEmotionLocal(text, { persona });
  console.log(`\n[${persona}] ${text}`);
  console.log(
    `  -> 情绪: ${res.emotion} (${res.pureEmotion}) | 腮红: ${res.blush} (heat=${res.blushHeat}) | 话语: ${res.utteranceType}`,
  );
  console.log(
    `  -> 文本类型: ${res.textType} | 语速档: ${res.speechRateTier ?? 'none'} (x${res.pacerSpeedMultiplier}) | 命中: ${res.matchedBy}`,
  );
}

console.log('\n=== 2. 序列级转折保护 Viterbi 平滑 ===');
const seqTexts = [
  '今天真是太开心了！',
  '嗯……',
  '等等，前面那是什么？！',
];
const seqScores = [
  { '高兴·大笑': 2.5, '温柔·微笑': 0.5 },
  { '发呆·无表情': 0.2, '高兴·大笑': 0.1 },
  { '惊讶·震惊': 2.2, '焦急·紧张': 0.8 },
];
console.log('输入片段:', seqTexts);
console.log('平滑结果:', smoothEmotionSequenceViterbi(seqScores, seqTexts));

console.log('\n=== 3. TTS 二次约束仲裁（ACG 合法反差白名单 + 语速钳位） ===');
const ttsPlan = constrainTtsForSegment(
  {
    text: '（气鼓鼓地别过脸）才不是在担心你呢~♡',
    emotion: '生气·不悦',
    blush: '腮红',
    personaId: 'tsundere',
    speechRateTier: 'fast',
  },
  { emotion: '害羞·羞耻', speechRate: 'very_fast' },
);
console.log({
  shouldSynthesize: ttsPlan.shouldSynthesize,
  ttsText: ttsPlan.ttsText,
  finalEmotion: ttsPlan.finalEmotion,
  finalSpeechRate: ttsPlan.finalSpeechRate,
  constraintStatus: ttsPlan.constraintStatus,
  styleHint: ttsPlan.styleHint,
  reasons: ttsPlan.reasons,
});

console.log('\n=== 4. StreamPacer 流式吐字节拍预览 ===');
const pacer = new StreamPacer({ baseCps: 18 });
pacer.updateEmotionSpeed(0.75, '害羞·羞耻');
pacer.push('那、那个……谢谢你。');
const steps = [];
let step;
while ((step = pacer.popNext()) !== null) {
  steps.push(`${step.char}(${Math.round(step.totalDelayMs)}ms)`);
}
console.log('逐字节拍:', steps.join(' '));
