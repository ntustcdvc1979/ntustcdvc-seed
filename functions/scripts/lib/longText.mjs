/**
 * 長篇內容的 RAG 輔助函式（只給電腦版 ask.mjs 用，不會部署）。
 *
 * 長文常常同時談好幾件事，整篇只轉成一個向量會讓重點被稀釋；
 * 所以先切成幾段，每段各自比對，再把每則慈語「最相關那一段」的分數當作它的分數。
 */

// 句子結尾的標點（保留在句子裡）
const SENTENCE_PATTERN = /[^。！？!?；;]+[。！？!?；;]*/g;

const hardSplit = (text, maxChars) => {
  const parts = [];
  for (let i = 0; i < text.length; i += maxChars) parts.push(text.slice(i, i + maxChars));
  return parts;
};

/** 把一段過長的文字切成不超過 maxChars 的句子群 */
const splitLongUnit = (unit, maxChars) =>
  (unit.match(SENTENCE_PATTERN) || [unit]).flatMap((s) => (s.length > maxChars ? hardSplit(s, maxChars) : [s]));

/**
 * 依段落、句子切成每段不超過 maxChars 字的片段，盡量不把一句話從中間切斷。
 * @returns {string[]}
 */
export function splitIntoChunks(text, maxChars = 500) {
  const units = String(text)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .flatMap((line) => (line.length > maxChars ? splitLongUnit(line, maxChars) : [line]));

  const chunks = [];
  let current = '';
  for (const unit of units) {
    if (current && current.length + 1 + unit.length > maxChars) {
      chunks.push(current);
      current = unit;
    } else {
      current = current ? `${current}\n${unit}` : unit;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

const dot = (a, b) => {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
};

/**
 * 每則慈語取「與它最相關的那一段」的分數，回傳分數最高的 k 則。
 * @param {Array<ArrayLike<number>>} chunkVectors 每段的向量（已正規化）
 * @param {Array<{ vector: ArrayLike<number> }>} items 帶有向量的慈語
 * @returns {Array<object>} 原本的慈語欄位，加上 score 與 bestChunk（第幾段，0 起算）
 */
export function retrieveForChunks(chunkVectors, items, k) {
  return items
    .filter((item) => item.vector)
    .map((item) => {
      let score = -Infinity;
      let bestChunk = 0;
      chunkVectors.forEach((v, i) => {
        const s = dot(v, item.vector);
        if (s > score) { score = s; bestChunk = i; }
      });
      return { ...item, score, bestChunk };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}
