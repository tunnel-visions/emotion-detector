/**
 * emotion-engine.test.mjs —— schat-emotion-engine 独立单元测试套件。
 * 运行方式：node --test tests/emotion-engine.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  AVAILABLE_PERSONAS,
  AhoCorasickAutomaton,
  EMOTION_SPEED_MAP,
  StreamPacer,
  TextZoneMask,
  analyzeEmotion,
  analyzeEmotionLocal,
  applyEmotionMappingPack,
  classifyStageTextType,
  classifyUtterance,
  computeSyncedCharIntervalMs,
  constrainTtsForSegment,
  debounceBlushSequence,
  exportDefaultEmotionMappingPack,
  filterContainedMatches,
  lookupEmotionSpeed,
  parseEmotionMappingJson,
  resetEmotionMappingPack,
  smoothEmotionSequenceViterbi,
  startPacedOutput,
} from '../src/index.ts';

// —— 1. 四类话语功能前置判定（utterance.ts） ——————————————————

test('utterance：四类话语功能分类与节奏/防闪烁参数', () => {
  const prop = classifyUtterance('我昨天在练琴的时候发现这首曲子很适合你。');
  assert.equal(prop.utteranceType, 'proposition');
  assert.equal(prop.subType, null);
  assert.equal(prop.suppressSpriteChange, false);
  assert.equal(prop.speedScale, 1.0);
  assert.equal(prop.holdMs, 700);

  const exclPos = classifyUtterance('太好了！');
  assert.equal(exclPos.utteranceType, 'exclamation');
  assert.equal(exclPos.subType, 'burst_positive');
  assert.equal(exclPos.holdMs, 1000);
  assert.ok(exclPos.postPauseMs >= 360);
  assert.ok(exclPos.speedScale > 1.2);
  assert.equal(exclPos.suppressSpriteChange, false);

  const exclNeg = classifyUtterance('不！！！');
  assert.equal(exclNeg.utteranceType, 'exclamation');
  assert.equal(exclNeg.subType, 'burst_negative');

  const exclSurp = classifyUtterance('欸！？');
  assert.equal(exclSurp.utteranceType, 'exclamation');
  assert.equal(exclSurp.subType, 'burst_surprise');

  for (const fillerText of ['emmm……', '嗯嗯', '那个……', '']) {
    const fill = classifyUtterance(fillerText);
    assert.equal(fill.utteranceType, 'filler', `应判为 filler: ${fillerText}`);
    assert.equal(fill.suppressSpriteChange, true);
    assert.equal(fill.holdMs, 0);
  }
  assert.ok(classifyUtterance('那个……').speedScale < 0.8);

  assert.equal(classifyUtterance('唔呵呵♪').subType, 'laugh');
  assert.equal(classifyUtterance('呼……').subType, 'sigh');
  assert.equal(classifyUtterance('呜呜……').subType, 'cry');
  assert.equal(classifyUtterance('哈啊，哈啊').subType, 'gasp');
});

// —— 2. 本地情感判定引擎（emotion-engine.ts） ——————————————————

test('emotion-engine：唔呵呵/呼呼呼/欸！？/太好了/非常抱歉/敬语冷拒与护短', () => {
  const laugh1 = analyzeEmotionLocal('唔呵呵♪');
  assert.equal(laugh1.emotion, '温柔·微笑');
  assert.equal(laugh1.utteranceType, 'paralinguistic');

  assert.equal(analyzeEmotionLocal('呼呼呼，真有趣呢。').emotion, '温柔·微笑');
  assert.equal(analyzeEmotionLocal('欸！？').emotion, '惊讶·震惊');

  const great = analyzeEmotionLocal('太好了！');
  assert.equal(great.emotion, '高兴·大笑');
  assert.equal(great.utteranceType, 'exclamation');
  assert.equal(great.holdMs, 1000);

  assert.equal(analyzeEmotionLocal('非常抱歉，总是给您添麻烦……').emotion, '悲伤·沮丧');
  assert.equal(analyzeEmotionLocal('您的好意心领了，完全不需要，请自便。').emotion, '生气·不悦');
  assert.equal(
    analyzeEmotionLocal('请放开她，有什么不满先冲我来！绝不容忍！', { char: '大小姐' }).emotion,
    '生气·不悦',
  );
});

test('emotion-engine：转折词 不过/但是/可是 后段加权与 唔嗯/哈啊 腮红上下文门控', () => {
  const turn1 = analyzeEmotionLocal('我才没什么感觉呢。不过，如果你非要夸我的话…');
  assert.ok(
    turn1.emotion === '高兴·大笑' || turn1.emotion === '害羞·羞耻',
    `转折后应偏向高兴/害羞，实际为 ${turn1.emotion}`,
  );
  assert.equal(
    analyzeEmotionLocal('前面其实有点难过，但是看到你回来我就超开心！').emotion,
    '高兴·大笑',
  );
  assert.equal(
    analyzeEmotionLocal('刚才虽然有点慌张，可是有你在就安心啦。').emotion,
    '温柔·微笑',
  );

  assert.equal(analyzeEmotionLocal('唔嗯——').blush, '无腮红');
  assert.equal(analyzeEmotionLocal('哈啊？！').blush, '无腮红');
  assert.equal(analyzeEmotionLocal('哈啊……').blush, '无腮红');
  assert.equal(analyzeEmotionLocal('（被亲了一下脸颊）唔嗯……').blush, '腮红');
  assert.equal(analyzeEmotionLocal('（贴近颈窝轻声喘息）哈啊……好烫').blush, '腮红');
});

test('emotion-engine：9 种人设模式偏好与可选远程/离线回退', async () => {
  assert.deepEqual(AVAILABLE_PERSONAS, [
    'default',
    'tsundere',
    'kuudere',
    'yandere',
    'mesugaki',
    'dandere',
    'oneesan',
    'genki',
    'ojousama_polite',
  ]);

  const tsun = analyzeEmotionLocal('才不是特意为你做的！', { persona: 'tsundere' });
  assert.equal(tsun.emotion, '害羞·羞耻');
  assert.equal(tsun.blush, '腮红');

  assert.equal(analyzeEmotionLocal('今天的数据整理完了。', { persona: 'kuudere' }).emotion, '思考·认真');
  assert.equal(
    analyzeEmotionLocal('你真厉害呢，永远留在这个只属于我们的牢笼里吧。', { persona: 'yandere' }).emotion,
    '调侃·坏笑',
  );
  assert.equal(
    analyzeEmotionLocal('杂鱼大叔真没用，连这点小事都做不到～', { persona: 'mesugaki' }).emotion,
    '调侃·坏笑',
  );
  assert.equal(
    analyzeEmotionLocal('那个……非常抱歉，又添麻烦了……', { persona: 'dandere' }).emotion,
    '悲伤·沮丧',
  );
  assert.equal(
    analyzeEmotionLocal('真是拿你没办法呢，乖孩子～', { persona: 'oneesan' }).emotion,
    '温柔·微笑',
  );
  assert.equal(
    analyzeEmotionLocal('好耶！包在我身上，冲呀！', { persona: 'genki' }).emotion,
    '高兴·大笑',
  );

  const remoteRes = await analyzeEmotion(
    { text: '测试远程', char: '角色A' },
    {
      mode: 'remote',
      fetchImpl: async (url) => {
        assert.equal(url, '/api/emotion/analyze');
        return {
          ok: true,
          status: 200,
          json: async () => ({
            char: '角色A',
            emotion: '温柔·微笑',
            confidence: 0.9,
            score: 2.1,
            intensity: 0.85,
            blush: '无腮红',
            utteranceType: 'proposition',
            pacerSpeedMultiplier: 0.95,
          }),
        };
      },
    },
  );
  assert.equal(remoteRes.emotion, '温柔·微笑');
  assert.equal(remoteRes.pacerSpeedMultiplier, 0.95);

  const fallbackRes = await analyzeEmotion(
    { text: '太好了！', char: '角色A' },
    {
      mode: 'auto',
      fetchImpl: async () => {
        throw new Error('offline');
      },
    },
  );
  assert.equal(fallbackRes.emotion, '高兴·大笑');
  assert.equal(fallbackRes.utteranceType, 'exclamation');
});

// —— 3. 语速控制（stream-pacer.ts） ————————————————————————

test('stream-pacer：情绪倍率、话语类型变速与异步输出', async () => {
  assert.equal(EMOTION_SPEED_MAP['焦急·紧张'], 1.45);
  assert.equal(lookupEmotionSpeed('悲伤·沮丧'), 0.7);
  assert.equal(lookupEmotionSpeed('未知情绪'), undefined);

  const fast = new StreamPacer({ baseCps: 10, punctuationPauses: false });
  fast.push('测试');
  fast.updateEmotionSpeed(1.45, '焦急·紧张');
  const s1 = fast.popNext();
  assert.ok(s1 && s1.typingDelayMs < 100);
  assert.ok(fast.currentEmotionMultiplier < 1.45 && fast.currentEmotionMultiplier > 1.0);

  const exclPacer = new StreamPacer({ baseCps: 10, sentencePauseMs: 200 });
  exclPacer.updateUtteranceProfile('exclamation', 380);
  exclPacer.push('走！');
  const ex1 = exclPacer.popNext();
  const ex2 = exclPacer.popNext();
  assert.ok(ex1 && ex1.typingDelayMs < 80);
  assert.ok(ex2 && ex2.pauseDelayMs >= 580);

  const cotPacer = new StreamPacer({ baseCps: 10, minIntervalMs: 5 });
  cotPacer.push('<thi');
  cotPacer.push('nk>好</think>（点头）你');
  cotPacer.flushPendingTag();
  const steps = [];
  while (!cotPacer.isEmpty) {
    const st = cotPacer.popNext();
    if (st) steps.push(st);
  }
  assert.equal(steps.find((s) => s.char === '好')?.isCot, true);
  assert.equal(steps.find((s) => s.char === '点')?.inStageDirection, true);
  assert.equal(steps.find((s) => s.char === '你')?.inStageDirection, false);

  const ac = new AbortController();
  let collected = '';
  const ctrl = startPacedOutput(
    new StreamPacer({ baseCps: 120, minIntervalMs: 1, punctuationPauses: false }),
    ac.signal,
    (chunk) => {
      collected += chunk;
    },
  );
  ctrl.updateUtteranceProfile('exclamation', 0);
  ctrl.push('太好了！');
  ctrl.finishUpstream();
  await ctrl.done;
  assert.equal(collected, '太好了！');
});

// —— 4. 舞台节奏映射表、拟声词分流、Viterbi 与 TTS 二次约束 ————————

test('stage-prosody-engine：人声/物品拟声词分流、5 档吐字速率、Viterbi 平滑与 TTS 二次约束', () => {
  assert.equal(classifyStageTextType('（摸过一袋薯片，指尖用力一撕）"嘶啦——咔嚓。"'), 'object_sfx');
  assert.equal(classifyStageTextType('（旋身抬腿——）"咚——！！"'), 'object_sfx');
  assert.equal(classifyStageTextType('（喉咙里发出一声极其滑稽的）"咕咚——"'), 'human_sfx');
  assert.equal(classifyStageTextType('（喉间溢出一声极轻的抽气）"嘶……"'), 'human_sfx');
  assert.equal(classifyStageTextType('（整个人瞬间卡壳）"……"'), 'silence');
  assert.equal(classifyStageTextType('（掌心贴上热奶茶）「好暖……可恶……」'), 'thought');

  const objSnap = analyzeEmotionLocal('（灯管突然发出一声刺耳的）"啪——！"');
  assert.equal(objSnap.textType, 'object_sfx');
  assert.equal(objSnap.suppressSpriteChange, true);
  assert.equal(objSnap.ttsConstraint?.shouldSynthesize, false);
  assert.equal(objSnap.ttsConstraint?.fallbackAction, 'play_environment_sfx');

  const slowSnap = analyzeEmotionLocal('（垂眸哽咽着低声呢喃）"算了……反正你从来都不在意……"', {
    persona: 'dandere',
  });
  assert.ok(slowSnap.speechRateTier === 'very_slow' || slowSnap.speechRateTier === 'slow');
  assert.ok(slowSnap.pacerSpeedMultiplier < 0.9);

  const fastSnap = analyzeEmotionLocal('（炸毛跳起来大喊）"哇啊啊啊啊啊——！！什么东西啊——！！"', {
    persona: 'genki',
  });
  assert.ok(fastSnap.speechRateTier === 'fast' || fastSnap.speechRateTier === 'very_fast');
  assert.ok(fastSnap.pacerSpeedMultiplier > 1.15);

  const clamped = constrainTtsForSegment(
    {
      text: '（垂眸低声说）"算了……"',
      emotion: '悲伤·沮丧',
      blush: '无腮红',
      personaId: 'dandere',
      speechRateTier: 'slow',
    },
    { emotion: '高兴·大笑', speechRate: 'very_fast' },
  );
  assert.equal(clamped.shouldSynthesize, true);
  assert.equal(clamped.finalEmotion, '悲伤·沮丧');
  assert.equal(clamped.constraintStatus, 'clamped_to_stage');

  const tsundereContrast = constrainTtsForSegment(
    {
      text: '（耳根通红推开对方）"笨蛋！谁准你这么看着本小姐的！"',
      emotion: '生气·不悦',
      blush: '腮红',
      personaId: 'ojousama_polite',
      speechRateTier: 'fast',
    },
    { emotion: '害羞·羞耻', speechRate: 'fast' },
  );
  assert.equal(tsundereContrast.constraintStatus, 'contrast_allowed');
  assert.equal(tsundereContrast.finalEmotion, '害羞·羞耻');

  assert.deepEqual(
    debounceBlushSequence([
      { text: '耳根泛红', emotion: '害羞·羞耻', blush: '腮红' },
      { text: '低头整理裙摆', emotion: '温柔·微笑', blush: '无腮红' },
      { text: '脸颊发烫', emotion: '亲密·恋慕', blush: '腮红' },
    ]),
    ['腮红', '腮红', '腮红'],
  );

  const smoothed = smoothEmotionSequenceViterbi(
    [
      { '害羞·羞耻': 3.0 },
      { '生气·不悦': 0.55, '害羞·羞耻': 0.5 },
      { '亲密·恋慕': 3.0 },
    ],
    ['"唔……"', '"……"', '"靠近一点……"'],
  );
  assert.equal(smoothed[1], '害羞·羞耻');
  assert.equal(computeSyncedCharIntervalMs(1200, '测试二十个字左右的台词', 45), 109);
});

// —— 5. 文学化长段、躯体微表情、歧义词防误判与统一分区 Mask ——————

test('emotion-engine：文学化长段、躯体微表情、歧义词与流式情绪延续', () => {
  assert.equal(analyzeEmotionLocal('「唔……！？」').emotion, '惊讶·震惊');

  const hesitate = analyzeEmotionLocal('「唔……嗯……」', {
    previousEmotion: '亲密·恋慕',
    previousBlushHeat: 1.5,
  });
  assert.equal(hesitate.utteranceType, 'filler');
  assert.equal(hesitate.suppressSpriteChange, true);
  assert.equal(hesitate.emotion, '亲密·恋慕');

  const carryover = analyzeEmotionLocal('窗外的雪静静落了下来。', {
    previousEmotion: '亲密·恋慕',
  });
  assert.equal(carryover.emotion, '亲密·恋慕');
  assert.equal(carryover.suppressSpriteChange, true);
  assert.equal(carryover.matchedBy, 'carryover');

  assert.equal(
    analyzeEmotionLocal('呼吸越喘越短，指尖冰凉，抖得对不准袋口。').emotion,
    '焦急·紧张',
  );
  assert.equal(
    analyzeEmotionLocal('声音压得很低，收尾时鼻间溜出一声短促的嗤。呼吸也放缓了，像在数着什么。').emotion,
    '生气·不悦',
  );

  const starAction = analyzeEmotionLocal(
    '*她整个人往后仰了半寸，手忙脚乱地撑在你胸口，脸颊已经红到了耳根。*',
  );
  assert.equal(starAction.emotion, '害羞·羞耻');
  assert.equal(starAction.blush, '腮红');

  const politeExcuse = analyzeEmotionLocal('「不好意思，请问可以拜托你吗？」');
  assert.equal(politeExcuse.emotion, '温柔·微笑');
  assert.equal(politeExcuse.blush, '无腮红');
});

// —— 6. AC 自动机、统一分区 Mask 与热切换映射包 ——————————————————

test('infrastructure：AC 自动机、TextZoneMask 静默区与映射包热切换', () => {
  const ac = new AhoCorasickAutomaton();
  ac.insert('开心', 'short');
  ac.insert('超开心', 'long');
  ac.build();
  const kept = filterContainedMatches(ac.searchAll('今天超开心'));
  assert.equal(kept.length, 1);
  assert.equal(kept[0].word, '超开心');

  const quoteText = '她的备注写着「超级愤怒」，其实今天只是普通聊聊。';
  const mask = new TextZoneMask(quoteText);
  const angryStart = quoteText.indexOf('愤怒');
  assert.equal(mask.isSilencedSpan(angryStart, angryStart + 2), true);
  assert.notEqual(analyzeEmotionLocal(quoteText).emotion, '生气·不悦');

  const defaultPack = exportDefaultEmotionMappingPack();
  assert.ok(defaultPack.lexicon && defaultPack.lexicon.length > 500);

  const customJson = JSON.stringify({
    name: '测试热切换包',
    mode: 'merge',
    lexicon: [['咕咕嘎嘎', '高兴·大笑', 1.8]],
  });
  const summary = applyEmotionMappingPack(parseEmotionMappingJson(customJson), { persist: false });
  assert.equal(summary.isCustom, true);
  assert.equal(analyzeEmotionLocal('咕咕嘎嘎').emotion, '高兴·大笑');

  const resetSummary = resetEmotionMappingPack({ persist: false });
  assert.equal(resetSummary.isCustom, false);
});
