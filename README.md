# 情绪判定机 (emotion-detector)

> **零依赖、纯 TypeScript、亚毫秒级离线的中文 ACG / 拟真对话情感判定、腮红热度、演出节奏与 TTS 约束引擎**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.7+-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)](#)
[![Runtime](https://img.shields.io/badge/runtime-Browser%20%7C%20Node%20%7C%20Mobile%20%7C%20Edge-orange)](#)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

`schat-emotion-engine` 是专为 **AI 角色扮演（RP）、Galgame / 视觉小说演出、虚拟主播（Live2D / 立绘驱动）与 TTS 语音合成管线** 设计的离线情感与演出节奏引擎。

它完全不依赖大语言模型二次调用，也无任何 DOM、Node 内置模块或第三方 npm 依赖，可在浏览器、移动端 WebView / Capacitor、Node.js、Deno、Bun 及 Edge Workers 中以 **亚毫秒级延迟** 稳定运行。

---

## 为什么做这个引擎？

在 AI 拟真对话与二次元立绘/语音演出场景中，常见的两种方案都有明显痛点：

1. **用 LLM 二次判定情绪**：延迟高、Token 成本高，流式输出过程中难以逐句实时驱动立绘与吐字节奏，且容易出现前后帧频繁闪烁。
2. **传统关键词匹配 / 通用情感分析**：
   - 无法处理 **嵌入式引用与元语言**（如 `她的备注写着「超级愤怒」，其实今天只是普通聊聊`）；
   - 无法区分 **否定、双重否定、祈使安抚、长距认知否定**（如 `一点也不觉得有什么好开心的`、`别难过啦`）；
   - 无法识别 **人设语义反差**（如傲娇的 `才不是特意为你做的！`、病娇的 `永远留在这个牢笼里吧`、大小姐的敬语冷拒 `完全不需要，请自便`）；
   - 容易将 **生理潮红**（发烧、喝酒、吃辣）误判为害羞腮红，或将 **环境/物品拟声词**（`咚——！！`、`嘶啦咔嚓`）送进 TTS 产生语音幻觉。

`schat-emotion-engine` 通过 **编译原理自动机 + 字符级分区状态机 + 语言学规则轨 + 语料蒸馏统计模型（Logistic Regression & Viterbi）** 的混合架构，系统性解决了上述问题。

---

## 核心特性一览

- **13 维标准情绪分类 + 正交连续腮红维度**：输出主情绪、纯情绪标签、归一化情绪分布向量、强度、置信度，以及带衰减与上下文门控的连续腮红热度（`blushHeat`）。
- **O(N) Aho-Corasick 多模式自动机**：内置 588 条核心情绪词典与 93 条腮红触发词表，单趟扫描完成全部匹配并自动做区间最长覆盖消歧。
- **统一字符级分区 Mask（`TextZoneMask`）**：自动划分 `DIALOGUE` / `STAGE_DIR` / `EMBEDDED_QUOTE` / `META` 四类区域，彻底防止引用文本与模板变量污染情绪判定。
- **9 种内置人设偏置策略**：覆盖通用、傲娇、高冷三无、病娇、雌小鬼、胆小社恐、温柔御姐、元气开朗、礼貌护甲大小姐。
- **4 类话语功能前置判定 + 6 类 RP 舞台文本分流**：精准区分命题/感叹/犹豫缓冲/副语言，严格分离人声拟声词（`human_sfx`）与物品环境拟声词（`object_sfx`），提供 `suppressSpriteChange` 与 `holdMs` 防止立绘闪烁。
- **基于 1,749 条精标 ACG 语料蒸馏的节奏与序列模型**：
  - 5 档吐字速率预测（5 折未见场景交叉验证：**66.0% 精确命中 / 95.2% 误差 ≤ 1 档**）；
  - 转折保护 **Viterbi 序列平滑**（13×13 情绪转移矩阵 + 5×5 语速转移矩阵）；
  - **1 步三明治腮红防抖**（实测 1-?-1 稳定性 95.5%，0-?-0 稳定性 94.5%，整体准确率提升至 86.6%）。
- **TTS 二次约束仲裁层**：自动执行路由硬拦截、装饰符清洗（防 `♡`/`~` 引起 TTS 幻觉）、ACG 合法反差白名单放行、语速区间钳位、跨句跳变阻尼与音画同步字间隔反算。
- **情绪驱动流式节奏控制器（`StreamPacer`）**：支持 `<think>` 思维链加速、括号/星号舞台动作停顿、标点与省略号节奏停顿、情绪倍率逐字衰减与队列积压追赶。
- **映射表可自由增添、替换、修改（零重启热切换 + 个性化迭代）**：词典、腮红触发词、句式正则、人设偏置与纯情绪映射均支持标准 JSON 导出与 `merge`（增量增添/修改）/ `replace`（整表替换）热加载。你可以通过**投喂目标模型（如 DeepSeek / Claude / Gemini）生成的语料、自己或他人的真实发言记录**，经过 **AI 预标注 + 人工复核** 重新总结并更新映射表，持续个性化提升特定画风或特定说话人的判定准确率。

---

## 系统架构与处理管线

```mermaid
flowchart TD
    A["输入文本 text + 上下文 options<br/>(persona / previousEmotion / previousBlushHeat)"] --> B["1. 思维链 & 预处理<br/>识别 &lt;think&gt; 块 / 提取目标文本"]
    B --> C["2. TextZoneMask 字符级分区<br/>DIALOGUE / STAGE_DIR / EMBEDDED_QUOTE / META"]
    C --> D["3. 分句切分 (保留字符偏移量)"]

    D --> E1["词典轨 (O(N) AC 自动机)<br/>588 词 + 最长覆盖消歧<br/>否定/双重否定/祈使安抚/长距否定<br/>他指归属降权 + 歧义词消歧"]
    D --> E2["句式轨 (48 条正则规则)<br/>{SELF}/{OTHER} 占位符归一化<br/>台词句式 vs 躯体/亲密动作句式"]
    D --> E3["话语功能轨 (utterance.ts)<br/>proposition / exclamation<br/>filler / paralinguistic"]
    D --> E4["人设偏置轨 (9 种 Persona)<br/>微表情放大 / 傲娇反驳 / 病娇控制<br/>结巴害羞 / 冰山默认偏置"]
    D --> E5["标点 & 平复轨<br/>连缀 ?! / ？？？ 特征<br/>明确平复 vs 否定平复"]

    E1 & E2 & E3 & E4 & E5 --> F["4. 句间权重聚合<br/>转折词前段 0.25x / 后段 1.35x<br/>旧状态锚点衰减 + 明确平复截断"]
    F --> G["5. 正交腮红轨道<br/>93 腮红词 AC + 热度衰减 (0.78x)<br/>唔嗯/哈啊上下文门控 + 生理潮红排除"]
    G --> H["6. 舞台节奏与 TTS 约束 (stage-prosody-engine)<br/>6 类文本分流 + 5 档语速预测<br/>Viterbi 序列平滑 + TTS 二次约束"]
    H --> I["输出 EmotionSnapshot<br/>(驱动立绘 / StreamPacer / TTS)"]
```

---

## 核心实现原理详解

### 1. Aho-Corasick 多模式自动机与区间消歧（`emotion-automaton.ts`）

传统词典匹配若采用 `for (word of lexicon) text.indexOf(word)`，时间复杂度为 $O(M \times N)$（$M$ 为词典规模，$N$ 为文本长度）。本引擎内置了零依赖的纯 TypeScript **Aho-Corasick 自动机**：

- **离线构建**：词典加载或热切换时构建 Trie 树并通过 BFS 计算 `fail` 失配指针，将短词输出沿失配链汇聚。
- **单趟扫描**：推理时仅需 $O(N)$ 单趟遍历即可提取全部命中区间 `[start, end)`。
- **最长语义覆盖消歧（`filterContainedMatches`）**：按起始位置升序、跨度降序排序，剔除被更长命中严格包含的短子串（例如命中 `超开心` 时自动过滤内部的 `开心`，同时允许相同跨度的多义条目共存）。

### 2. 统一字符级分区 Mask 状态机（`text-zone-mask.ts`）

RP 文本常混杂台词、括号/星号动作描写、转述引号与模板占位符。`TextZoneMask` 为输入文本的每一个字符打上精确分区标签：

| 分区类型 | 语义说明 | 引擎处理策略 |
| :--- | :--- | :--- |
| `DIALOGUE` | 正常说话台词 | 全轨道参与判定 |
| `STAGE_DIR` | `（...）` / `(...)` / `*...*` 动作描写 | 躯体/亲密动作句式与词典轨参与，对话句式轨剥离 |
| `EMBEDDED_QUOTE` | 带转述/命名/元语言前缀的引号（如 `备注是「...」`、`他说「...」`） | **全局静默**（词典、腮红、标点、话语轨全部屏蔽） |
| `META` | `{...}` 模板变量 | **全局静默** |

状态机内置 **换行符强制熔断** 与 **超长跨度熔断（默认 100 字符）**，防止流式输出中未闭合的括号或星号导致整段文本被错误静默。

### 3. 精细语言学修饰与歧义消解（`emotion-engine.ts`）

针对中文口语与二次元文学描写的复杂语境，词典轨在命中后会执行多层上下文校验：

- **前缀修饰窗口（前 8 字 / 长距 24 字）**：
  - 屏蔽固定复合词（如 `不过`、`没什么`、`非常`、`太好了`），避免误切分其中的否定字或程度字；
  - 识别 **程度副词**（`超级`/`稍微`）、**双重否定**（`没法不`/`又不是不`，触发 1.4× 强化）、**单重否定极性反转**（`POLARITY_INVERSION`）、**祈使安抚**（`别难过` → `温柔·微笑`）以及 **长距认知否定框架**（`一点也不觉得这件事有什么好开心的` → 直接消解原情绪）。
- **他指归属降权（`isOtherAttributedHit`）**：区分「说话者自身情绪」与「描述对方情绪」（如 `你生气了吗` 降权至 0.12×，同时保护 `你可把我吓了一跳` 等说话者受感句）。
- **高频歧义词上下文消歧**：例如 `对不准袋口` 不误命中 `不准`（生气）；普通指代 `数着什么` 不误命中 `什么`（惊讶）；紧张语境的 `心跳好快` 归入 `焦急·紧张` 而非 `害羞·羞耻`；礼貌搭话 `不好意思，请问……` 归入 `温柔·微笑` 且不触发腮红。
- **`{SELF}` / `{OTHER}` 占位符归一化句式**：将角色名、自定义别名与默认人称代词统一归一化为 `{SELF}` / `{OTHER}`（同时保护 `我们`、`自己` 等复合词不被单字代词拆毁），驱动 48 条结构化句式正则（如嫉妒反问、傲娇嘴硬、敬语冷拒、DeepSeek 风格躯体微表情描写）。
- **转折后段加权与明确平复截断**：检测到 `不过`/`但是`/`可是`/`其实`/`然而` 等转折标记时，将转折前分句衰减为 `0.25×`、后段强化为 `1.35×`；检测到明确情绪平复且后文无新情绪时，截断前序旧情绪残留。

### 4. 正交腮红维度与防误触机制

腮红不作为单一情绪的附属属性，而是作为与 13 维情绪 **正交的连续状态（`blushHeat ∈ [0, 2.5]`）** 独立建模：

- 触发阈值：`blushHeat >= 0.8` 判定为 `腮红`，随非触发分句以 `0.78×` 指数衰减，支持跨句/流式延续；
- **`唔嗯` / `哈啊` 上下文门控**：脱离亲密/害羞语境或存在警惕/质问词（`哈啊？！`）时绝不误触腮红；
- **生理潮红排除（`isPhysiologicalNonBlush`）**：自动识别高烧、饮酒微醺、吃辣等纯生理脸红，压低腮红热度避免误触演出羞红；
- **序列级 1 步三明治防抖（`debounceBlushSequence`）**：修正 `1-0-1` 或 `0-1-0` 的单帧抖动，同时保护显性害羞词不被抹平。

### 5. 9 种内置人设策略偏置

| Persona ID | 模式名称 | 核心机制 |
| :--- | :--- | :--- |
| `default` | 通用平衡模式 | 标准词典与句式权重 |
| `tsundere` | 傲娇嘴硬模式 | 开启否定转害羞（`才不是…` → `害羞·羞耻` + 腮红）、让步词偏置、腮红敏感度 `1.15×` |
| `kuudere` | 高冷三无冰山模式 | 默认偏向 `思考·认真`，微表情动作（`瞳孔`/`耳根`/`微微放大`）放大 `1.6×`，腮红敏感度 `1.35×` |
| `yandere` | 病娇偏执反差模式 | 识别偏执控制词（`牢笼`/`锁链`/`只属于`），压低表面赞美并导向 `调侃·坏笑` |
| `mesugaki` | 雌小鬼挑衅模式 | 将挑衅词（`杂鱼`/`真没用`）由生气重映射为 `调侃·坏笑`，保留傲娇反驳破防 |
| `dandere` | 胆小社恐小动物模式 | 强化结巴口吃害羞（`+0.95`）与自责歉疚词（`添麻烦`/`拖后腿`），腮红敏感度 `1.25×` |
| `oneesan` | 温柔御姐包容模式 | 识别温和打趣（`乖孩子`/`拿你没办法`）强化 `温柔·微笑`，腮红阈值更高（`0.85×`） |
| `genki` | 元气开朗阳光模式 | 强化元气助威词（`好耶`/`冲呀`/`包在我身上`）导向 `高兴·大笑` |
| `ojousama_polite` | 礼貌护甲大小姐模式 | 区分敬语冷拒（`完全不需要`/`请自便` → `生气·不悦`）与标志笑声（`唔呵呵` → `温柔·微笑`） |

### 6. 语料蒸馏的舞台节奏、Viterbi 平滑与 TTS 二次约束（`stage-prosody-engine.ts`）

参数表 `text-stage-mapping.ts` 蒸馏自 **1,749 条精标 ACG 演出语料**（其中 1,454 条有声片段）：

- **6 类 RP 文本分流**：解析 `（动作）` / `"台词"` / `「内心戏」`，严格区分 `dialogue`、`thought`、`human_sfx`（如抽气 `嘶……`、吞咽 `咕咚`）、`object_sfx`（如摔门 `咚——！！`、撕包装 `嘶啦咔嚓`）、`silence`（`……`）与 `action`。
- **5 档吐字速率预测（`very_slow` ~ `very_fast`）**：融合动作节奏词、省略号/感叹号密度、口吃特征、人设基线、当前情绪与前后句情绪，经 Softmax 逻辑回归与单步转移概率输出最优语速档。
  - **5 折未见场景交叉验证表现**：精确命中率 **66.02%**，误差 ≤ 1 档准确率 **95.19%**。
- **转折保护 Viterbi 序列解码（`smoothEmotionSequenceViterbi`）**：利用 13×13 情绪转移对数概率矩阵平滑帧间毛刺，并在检测到转折词或文本类型切换时自动衰减连续性惩罚（`turn_continuity_decay`），既防闪烁又不拖慢情绪突变。
- **TTS 二次约束仲裁（`constrainTtsForSegment`）**：
  1. **路由硬拦截**：`object_sfx` / `silence` / `action` 禁止送入 TTS，返回环境音效/停顿回退指令；
  2. **送声前清洗（`sanitizeTtsText`）**：剥离 `♡`/`♪`/`「」`/多余 `~` 与超长省略号，防止 TTS 幻觉；
  3. **情绪兼容仲裁**：若外部 TTS 提案情绪与舞台情绪冲突则强制拉回，但对 **ACG 合法反差白名单**（如「腮红 + 生气立绘」配「害羞/焦急语音」、病娇/御姐「温柔微笑」配「调侃坏笑」）予以放行；
  4. **语速钳位与防跳变**：按情绪与人设允许区间钳位语速，跨句跨度 ≥ 3 档且无转折时自动阻尼，低置信度时向基准语速保守收敛。

### 7. 映射表可增添、替换、修改与个性化迭代闭环（AI + 人工标注）

不同大语言模型（如 DeepSeek 的躯体微表情描写、Claude 的细腻心理独白、Gemini 的轻小说对话）以及不同用户/角色的语言习惯存在显著风格差异。本引擎将**规则/词库数据与推理引擎完全解耦**，所有映射表均支持**增添、替换、修改与零重启热切换**：

- **支持动态定制的 5 类映射表**：
  1. `lexicon`：核心情绪词典（词条、情绪分类、权重、附带腮红权重）
  2. `blushTriggers`：正交腮红触发词表
  3. `sentencePatterns`：句式与微表情正则规则（含 `{SELF}` / `{OTHER}` 占位符）
  4. `personas`：9 种人设的灵敏度参数与特征线索词
  5. `pureEmotionMap`：复合情绪到纯情绪标签的映射关系
- **推荐的个性化准确率提升闭环**：
  1. **收集目标语料**：收集你常用模型生成的 RP / 对话语料，或导入自己、他人、特定角色的真实发言记录；
  2. **AI + 人工标注**：先调用 LLM 对语料进行批量情绪/腮红/语速预标注，再由人工快速复核边界样本与误判案例；
  3. **总结并生成增量/替换映射表**：从标注结果与错例中提炼高频口癖、专属动作描写、歧义词与句式，写入 JSON 映射包（`mode: "merge"` 用于增量增添与覆盖修改，`mode: "replace"` 用于整表替换）；
  4. **一键热加载生效**：调用 `applyEmotionMappingPack()` 一次性重建内存中的 Aho-Corasick 自动机与预编译正则，零重启生效且运行期无额外解析开销，随时可通过 `resetEmotionMappingPack()` 恢复默认表。

---

## 快速开始

### 环境要求

- **Node.js ≥ 22.6**（原生支持直接执行 `.ts` 文件，无需构建步骤），或任意现代前端打包器（Vite / esbuild / Rollup / Webpack / TypeScript 5.7+）。

### 运行测试与演示

```bash
# 运行全部独立单元测试
npm test

# 运行命令行交互演示
npm run demo

# TypeScript 严格类型检查
npm run typecheck
```

### 基础使用示例

```ts
import {
  analyzeEmotionLocal,
  constrainTtsForSegment,
  smoothEmotionSequenceViterbi,
  StreamPacer,
} from './src/index.ts';

// 1. 单句情感 + 腮红 + 语速 + 话语功能判定
const snap = analyzeEmotionLocal('才、才不是特意为你准备的呢……笨蛋！', {
  persona: 'tsundere',
  char: '大小姐',
});

console.log(snap.emotion);              // '害羞·羞耻'
console.log(snap.pureEmotion);          // '害羞'
console.log(snap.blush, snap.blushHeat);// '腮红' 1.4375
console.log(snap.speechRateTier);       // 'fast'
console.log(snap.pacerSpeedMultiplier); // 1.22
console.log(snap.utteranceType);        // 'proposition'
console.log(snap.suppressSpriteChange); // false
```

### 流式输出延续与情绪驱动打字机（`StreamPacer`）

```ts
import { analyzeEmotionLocal, StreamPacer, startPacedOutput } from './src/index.ts';

// 在流式对话中传入上一帧状态，避免纯描写过渡句回落「发呆·无表情」
const nextSnap = analyzeEmotionLocal('窗外的雪静静落了下来。', {
  previousEmotion: '亲密·恋慕',
  previousBlushHeat: 1.4,
});
// nextSnap.emotion === '亲密·恋慕'
// nextSnap.suppressSpriteChange === true (保持当前立绘防闪烁)

// 启动情绪驱动流式吐字控制器
const pacer = new StreamPacer({ baseCps: 18 });
const ac = new AbortController();
const controller = startPacedOutput(pacer, ac.signal, (chunk) => {
  process.stdout.write(chunk);
});

controller.updateEmotionSpeed(nextSnap.pacerSpeedMultiplier, nextSnap.emotion);
controller.updateUtteranceProfile(nextSnap.utteranceType, nextSnap.postPauseMs);
controller.push('<think>思考中会高速略过</think>（轻声）那、那个……谢谢你。');
controller.finishUpstream();
await controller.done;
```

### 运行期热切换自定义映射表（JSON）

```ts
import {
  exportDefaultEmotionMappingPack,
  parseEmotionMappingJson,
  applyEmotionMappingPack,
  resetEmotionMappingPack,
} from './src/index.ts';

// 导出内置默认映射表作为编辑模板
const template = exportDefaultEmotionMappingPack();

// 合并（merge）或整包替换（replace）自定义词典/腮红词/句式正则/人设参数
const customJson = JSON.stringify({
  name: '自定义角色词包',
  mode: 'merge',
  lexicon: [
    ['咕咕嘎嘎', '高兴·大笑', 1.8],
    ['cpu烧干了', '困惑·为难', 1.5],
  ],
  blushTriggers: [['耳尖冒烟', 1.4]],
});

const summary = applyEmotionMappingPack(parseEmotionMappingJson(customJson));
console.log(summary); // 自动重建 AC 自动机，运行期零额外开销

// 一键恢复内置默认映射表
resetEmotionMappingPack();
```

---

## 目录结构

```text
schat-emotion-engine/
├── src/
│   ├── index.ts                 # 统一导出入口
│   ├── emotion-engine.ts        # 双层情感判定核心、9 人设偏置、腮红热度与热切换系统
│   ├── emotion-automaton.ts     # O(N) Aho-Corasick 多模式自动机与区间消歧
│   ├── text-zone-mask.ts        # 字符级 4 分区 Mask 状态机（带熔断保护）
│   ├── utterance.ts             # 4 类话语功能前置判定器
│   ├── stage-prosody-engine.ts  # 6 类 RP 文本分流、5 档语速预测、Viterbi 与 TTS 约束
│   ├── text-stage-mapping.ts    # 从 1,749 条精标语料蒸馏的先验与模型权重表
│   └── stream-pacer.ts          # 情绪驱动流式吐字节奏控制器
├── examples/
│   └── demo.mjs                 # 命令行演示脚本
├── tests/
│   └── emotion-engine.test.mjs  # 独立单元测试套件
├── package.json
├── tsconfig.json
└── LICENSE
```

---

## 13 维标准情绪列表

| 复合情绪分类（`emotion`） | 纯情绪标签（`pureEmotion`） | 默认语速倍率 |
| :--- | :--- | :---: |
| `高兴·大笑` | 喜悦 | `1.25×` |
| `温柔·微笑` | 温柔 | `0.95×` |
| `害羞·羞耻` | 害羞 | `0.75×` |
| `亲密·恋慕` | 爱慕 | `0.92×` |
| `困惑·为难` | 困扰 | `0.78×` |
| `焦急·紧张` | 焦急 | `1.45×` |
| `生气·不悦` | 愤怒 | `1.30×` |
| `悲伤·沮丧` | 悲伤 | `0.70×` |
| `惊讶·震惊` | 惊讶 | `1.35×` |
| `发呆·无表情` | 平静 | `1.00×` |
| `思考·认真` | 思考 | `0.80×` |
| `无奈·苦笑` | 无奈 | `0.84×` |
| `调侃·坏笑` | 调侃 | `1.12×` |

---

## 作者与致谢（Authors & Credits）

- **项目作者**：[@tunnel-visions](https://github.com/tunnel-visions)（架构设计、语料标注、规则调优与维护）
- **AI 协作伙伴**：
  - **Antigravity (Gemini / Google DeepMind)** — 模块解耦拆包、工程实现、测试与文档编写
  - **GPT (OpenAI)** — 情感规则体系设计、语料分析与迭代协作

---

## License

[MIT](./LICENSE)
