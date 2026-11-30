/**
 * text-zone-mask.ts —— 统一字符级分区 Mask 状态机（带换行/超长跨度熔断保护）。
 * 零 DOM / Node 依赖，供词库轨、脸红轨、句式轨与连续标点轨共享同一套分区语义：
 * - DIALOGUE       : 正常说话台词
 * - STAGE_DIR      : 括号/星号动作描写
 * - EMBEDDED_QUOTE : 带转述/命名/元语言前缀的嵌入式引号（全局静默）
 * - META           : 模板变量大括号 {…}（全局静默）
 */

export type TextZone = 'DIALOGUE' | 'STAGE_DIR' | 'EMBEDDED_QUOTE' | 'META';

const EMBEDDED_QUOTE_META_RE =
  /(?:叫|名为|名叫|备注是|写着|写的是|内容是|他说|她说|说：|说:|把|存成|改成|叫做|里的|念|读)[\s：:]*$/;
const EMBEDDED_QUOTE_PARALLEL_RE = /[」』”][和与或跟、]\s*$/;

const STAGE_OPEN_TO_CLOSE: Record<string, string> = { '（': '）', '(': ')' };
const QUOTE_OPEN_TO_CLOSE: Record<string, string> = { '「': '」', '『': '』', '“': '”' };
const META_OPEN_TO_CLOSE: Record<string, string> = { '{': '}' };

interface StackFrame {
  zone: TextZone;
  closeChar: string;
  spanLen: number;
}

export class TextZoneMask {
  readonly zones: TextZone[];

  constructor(text: string, maxSpan = 100) {
    this.zones = computeTextZones(text, maxSpan);
  }

  /** 判断 [start, end) 区间是否落入全局静默区（EMBEDDED_QUOTE 或 META）。 */
  isSilencedSpan(start: number, end: number): boolean {
    const s = Math.max(0, start);
    const e = Math.min(this.zones.length, end);
    for (let i = s; i < e; i += 1) {
      const z = this.zones[i];
      if (z === 'EMBEDDED_QUOTE' || z === 'META') return true;
    }
    return false;
  }

  /** 判断单字符位置是否处于全局静默区。 */
  isSilencedPos(pos: number): boolean {
    if (pos < 0 || pos >= this.zones.length) return false;
    const z = this.zones[pos];
    return z === 'EMBEDDED_QUOTE' || z === 'META';
  }
}

export function computeTextZones(text: string, maxSpan = 100): TextZone[] {
  const limit = Math.max(16, maxSpan);
  const stack: StackFrame[] = [];
  let inAsterisk = false;
  let asteriskLen = 0;
  const zones: TextZone[] = new Array(text.length);

  const currentZone = (): TextZone => {
    for (let i = stack.length - 1; i >= 0; i -= 1) {
      const z = stack[i].zone;
      if (z === 'EMBEDDED_QUOTE' || z === 'META') return z;
    }
    if (stack.length > 0) return stack[stack.length - 1].zone;
    if (inAsterisk) return 'STAGE_DIR';
    return 'DIALOGUE';
  };

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    // 换行符强制熔断未闭合括号/引号/元标签
    if (ch === '\n') {
      stack.length = 0;
      inAsterisk = false;
      asteriskLen = 0;
      zones[i] = 'DIALOGUE';
      continue;
    }

    // 超长跨度熔断保护
    if (stack.length > 0) {
      for (let j = stack.length - 1; j >= 0; j -= 1) {
        stack[j].spanLen += 1;
        if (stack[j].spanLen > limit) {
          stack.splice(j, 1);
        }
      }
    }
    if (inAsterisk) {
      asteriskLen += 1;
      if (asteriskLen > limit) {
        inAsterisk = false;
        asteriskLen = 0;
      }
    }

    let explicitZone: TextZone | null = null;
    if (stack.length > 0 && ch === stack[stack.length - 1].closeChar) {
      explicitZone = stack.pop()!.zone;
    } else if (ch === '*') {
      inAsterisk = !inAsterisk;
      asteriskLen = 0;
      explicitZone = 'STAGE_DIR';
    } else if (META_OPEN_TO_CLOSE[ch]) {
      stack.push({ zone: 'META', closeChar: META_OPEN_TO_CLOSE[ch], spanLen: 0 });
      explicitZone = 'META';
    } else if (QUOTE_OPEN_TO_CLOSE[ch]) {
      const tail = text.slice(Math.max(0, i - 14), i);
      if (EMBEDDED_QUOTE_META_RE.test(tail) || EMBEDDED_QUOTE_PARALLEL_RE.test(tail)) {
        stack.push({ zone: 'EMBEDDED_QUOTE', closeChar: QUOTE_OPEN_TO_CLOSE[ch], spanLen: 0 });
        explicitZone = 'EMBEDDED_QUOTE';
      }
    } else if (STAGE_OPEN_TO_CLOSE[ch]) {
      stack.push({ zone: 'STAGE_DIR', closeChar: STAGE_OPEN_TO_CLOSE[ch], spanLen: 0 });
      explicitZone = 'STAGE_DIR';
    }

    zones[i] = explicitZone ?? currentZone();
  }

  return zones;
}

/** 移除 STAGE_DIR / EMBEDDED_QUOTE / META 与残留半边括号，供句式正则匹配使用。 */
export function stripMaskedZonesForPatterns(text: string): string {
  if (!text) return '';
  const zones = computeTextZones(text, 120);
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    if (zones[i] === 'DIALOGUE') out += text[i];
  }
  return out
    .replace(/【[^】]*】/g, '')
    .replace(/[（(\[【][^）)\]】]*$/, '')
    .replace(/^[^（(\[【]*[）)\]】]/, '')
    .trim();
}

/** 仅移除静默区（EMBEDDED_QUOTE / META），保留括号动作描写（供躯体动作句式使用）。 */
export function stripSilencedZonesOnly(text: string): string {
  if (!text) return '';
  const zones = computeTextZones(text, 120);
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    if (zones[i] !== 'EMBEDDED_QUOTE' && zones[i] !== 'META') out += text[i];
  }
  return out;
}
