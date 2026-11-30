/**
 * emotion-automaton.ts —— 纯 TypeScript 轻量 Aho-Corasick 多模式匹配自动机。
 * 零 DOM / Node 依赖，单趟 O(N) 扫描替代线性 indexOf 循环，支持热切换重建与区间最长覆盖消歧。
 */

export interface AcMatch<T> {
  start: number;
  end: number;
  word: string;
  payload: T;
}

class AcNode<T> {
  children: Map<string, AcNode<T>> = new Map();
  fail: AcNode<T> | null = null;
  outputs: Array<{ len: number; word: string; payload: T }> = [];
}

export class AhoCorasickAutomaton<T> {
  private root: AcNode<T> = new AcNode<T>();
  private built = true;

  insert(word: string, payload: T): void {
    if (!word) return;
    let node = this.root;
    for (let i = 0; i < word.length; i += 1) {
      const ch = word[i];
      let next = node.children.get(ch);
      if (!next) {
        next = new AcNode<T>();
        node.children.set(ch, next);
      }
      node = next;
    }
    node.outputs.push({ len: word.length, word, payload });
    this.built = false;
  }

  build(): void {
    if (this.built) return;
    const queue: Array<AcNode<T>> = [];
    this.root.fail = this.root;
    for (const child of this.root.children.values()) {
      child.fail = this.root;
      queue.push(child);
    }

    let head = 0;
    while (head < queue.length) {
      const curr = queue[head++];
      for (const [ch, next] of curr.children.entries()) {
        let f = curr.fail;
        while (f && f !== this.root && !f.children.has(ch)) {
          f = f.fail;
        }
        next.fail = (f && f.children.get(ch)) || this.root;
        if (next.fail === next) next.fail = this.root;
        if (next.fail && next.fail.outputs.length > 0) {
          next.outputs = next.outputs.concat(next.fail.outputs);
        }
        queue.push(next);
      }
    }
    this.built = true;
  }

  /** 单趟 O(N) 提取所有命中区间。 */
  searchAll(text: string): Array<AcMatch<T>> {
    if (!text) return [];
    if (!this.built) this.build();
    const results: Array<AcMatch<T>> = [];
    let node: AcNode<T> = this.root;
    const root = this.root;
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      while (node !== root && !node.children.has(ch)) {
        node = node.fail ?? root;
      }
      node = node.children.get(ch) ?? root;
      if (node.outputs.length > 0) {
        const end = i + 1;
        for (const out of node.outputs) {
          results.push({
            start: end - out.len,
            end,
            word: out.word,
            payload: out.payload,
          });
        }
      }
    }
    return results;
  }
}

/** 过滤被更长命中严格包含的短子串，保留最长语义匹配（允许相同跨度不同 payload 共存）。 */
export function filterContainedMatches<T>(matches: Array<AcMatch<T>>): Array<AcMatch<T>> {
  if (matches.length <= 1) return matches;
  const sorted = [...matches].sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    return (b.end - b.start) - (a.end - a.start);
  });
  const kept: Array<AcMatch<T>> = [];
  let maxEnd = -1;
  let lastStart = -1;
  let lastEnd = -1;
  for (const item of sorted) {
    if (item.start === lastStart && item.end === lastEnd) {
      kept.push(item);
      continue;
    }
    if (item.end <= maxEnd) continue;
    kept.push(item);
    lastStart = item.start;
    lastEnd = item.end;
    if (item.end > maxEnd) maxEnd = item.end;
  }
  return kept;
}
