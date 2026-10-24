/**
 * 萌芽解憂所（電腦版）：在自己的電腦上用長篇內容找最相關的仙佛慈語。
 *
 * 跟網頁版用同一套 RAG（同樣的慈語目錄、模型與挑選規則），但：
 *   - 沒有 300 字的限制，適合長文
 *   - 長文會切段比對，每一段都能找到對應的慈語
 *   - 可以調整要挑幾則、引言多長
 *   - 不會存進網頁上的歷史紀錄，也不經過 Cloud Function
 *
 * 用法（PowerShell，在 functions 目錄下）：
 *   $env:GEMINI_API_KEY="你的金鑰"
 *   npm run ask -- local\心事.txt
 *   npm run ask -- local\心事.txt --pick 5 --out local\結果.txt
 *   npm run ask -- "最近壓力好大"
 *   npm run ask -- --help
 *
 * 建議把長文放在 functions\local\ 資料夾，這個資料夾不會被推上 git。
 * 金鑰只從環境變數讀取；Firestore 權限沿用 src/utils/serviceAccount.json。
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { loadCatalog, metaRef } from '../catalog.js';
import { CHAT_MODEL, GeminiError, TIMEOUT_STATUS, embedTexts, isKeyError, normalizeApiKey, pickQuotes, toPlainText } from '../rag.js';
import { retrieveForChunks, splitIntoChunks } from './lib/longText.mjs';

const HELP = `
萌芽解憂所（電腦版）

用法：
  npm run ask -- <文字檔或直接輸入內容> [選項]

選項：
  -f, --file <路徑>        從文字檔讀取內容（UTF-8）；直接給檔名也可以
  -o, --out <路徑>         把結果另外存成文字檔
      --pick <數字>        最多挑幾則慈語（1~10，預設 3）
      --top <數字>         交給 AI 挑選的候選數量（預設 12，至少要比 --pick 多）
      --reply-length <數字> 引言字數上限（20~500，預設 100）
      --non-taoqin         只從一般慈語中挑選（等同非道親）
  -v, --verbose            顯示切段結果與每則候選的相似度
  -h, --help               顯示這份說明

範例：
  $env:GEMINI_API_KEY="你的金鑰"
  npm run ask -- local\\心事.txt --pick 5 --out local\\結果.txt
`;

// 每段最多幾字；太長會稀釋重點，太短會失去上下文
const CHUNK_CHARS = 500;
// 最多比對幾段（免費額度每分鐘 100 次向量化，留一些給網頁版的使用者）
const MAX_CHUNKS = 60;

const fail = (message) => {
  console.error(`❌ ${message}`);
  process.exit(1);
};

const parseNumber = (raw, name, min, max, fallback) => {
  if (raw === undefined) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) fail(`${name} 必須是 ${min}~${max} 的整數`);
  return n;
};

let args;
try {
  args = parseArgs({
    allowPositionals: true,
    options: {
      file: { type: 'string', short: 'f' },
      out: { type: 'string', short: 'o' },
      pick: { type: 'string' },
      top: { type: 'string' },
      'reply-length': { type: 'string' },
      'non-taoqin': { type: 'boolean' },
      verbose: { type: 'boolean', short: 'v' },
      help: { type: 'boolean', short: 'h' },
    },
  });
} catch (err) {
  fail(`${err.message}\n${HELP}`);
}
const { values: opts, positionals } = args;

if (opts.help) {
  console.log(HELP);
  process.exit(0);
}

// npm run 會把工作目錄切到 functions，相對路徑要以「你下指令的位置」為準
const baseDir = process.env.INIT_CWD || process.cwd();
const readText = (path) => readFileSync(resolve(baseDir, path), 'utf8');

let content;
if (opts.file) {
  if (!existsSync(resolve(baseDir, opts.file))) fail(`找不到檔案：${opts.file}`);
  content = readText(opts.file);
} else if (positionals.length === 1 && existsSync(resolve(baseDir, positionals[0]))) {
  content = readText(positionals[0]);
} else {
  content = positionals.join(' ');
}
// trim() 也會去掉記事本存檔時可能加在開頭的 BOM
content = content.trim();
if (!content) {
  console.log(HELP);
  fail('請提供內容：給一個文字檔路徑，或直接在指令後面輸入文字');
}

const pick = parseNumber(opts.pick, '--pick', 1, 10, 3);
const top = parseNumber(opts.top, '--top', pick + 1, 50, Math.max(12, pick + 4));
const replyLength = parseNumber(opts['reply-length'], '--reply-length', 20, 500, 100);

const apiKey = normalizeApiKey(process.env.GEMINI_API_KEY);
if (!apiKey) fail('請先設定環境變數 GEMINI_API_KEY，例如：$env:GEMINI_API_KEY="你的金鑰"');

const serviceAccountUrl = new URL('../../src/utils/serviceAccount.json', import.meta.url);
if (!existsSync(serviceAccountUrl)) fail('找不到 src/utils/serviceAccount.json（與上傳慈語的腳本用同一個檔案）');
initializeApp({ credential: cert(JSON.parse(readFileSync(serviceAccountUrl, 'utf8'))) });
const db = getFirestore();

// ── 1. 讀取慈語目錄（約 8 次讀取） ──
const meta = (await metaRef(db).get()).data();
if (!meta?.version) fail('慈語目錄還沒建立，請先執行 npm run build-index');
const catalog = await loadCatalog(db, meta);
const pool = opts['non-taoqin'] ? catalog.withVectors.filter((q) => q.type === 'non_Taoqin') : catalog.withVectors;

// ── 2. 長文切段並向量化 ──
let chunks = splitIntoChunks(content, CHUNK_CHARS);
if (chunks.length > MAX_CHUNKS) {
  console.warn(`⚠️  內容太長，只用前 ${MAX_CHUNKS} 段（約 ${MAX_CHUNKS * CHUNK_CHARS} 字）來比對；AI 挑選時仍會讀完整內容`);
  chunks = chunks.slice(0, MAX_CHUNKS);
}
console.log(`🌱 萌芽解憂所（電腦版）`);
console.log(`   內容 ${content.length} 字，切成 ${chunks.length} 段比對；候選慈語範圍 ${pool.length} 則${opts['non-taoqin'] ? '（僅一般慈語）' : ''}`);

let chunkVectors;
try {
  chunkVectors = await embedTexts(apiKey, chunks, 'RETRIEVAL_QUERY', { maxWaitMs: 120_000, timeoutMs: 60_000 });
} catch (err) {
  fail(isKeyError(err) ? '金鑰無效，請先執行 npm run check-key 確認' : `向量化失敗：${err.message}`);
}

// ── 3. 找出最相關的候選，再交給 Gemini 挑選 ──
const candidates = retrieveForChunks(chunkVectors, pool, top);
if (candidates.length === 0) fail('沒有可比對的慈語，請先執行 npm run build-index');

if (opts.verbose) {
  console.log('\n🔍 候選慈語（依相似度）：');
  candidates.forEach((c, i) => {
    console.log(`   [${i + 1}] ${c.score.toFixed(3)}  第 ${c.bestChunk + 1} 段  ${c.content.slice(0, 40)}${c.content.length > 40 ? '…' : ''} —— ${c.author}`);
  });
}

console.log(`   正在請 ${CHAT_MODEL} 挑選...`);
let reply;
let picked;
let fallback = false;
try {
  ({ reply, picked } = await pickQuotes(apiKey, content, candidates, { timeoutMs: 120_000, maxPicked: pick, replyLength }));
} catch (err) {
  if (isKeyError(err)) fail('金鑰無效，請先執行 npm run check-key 確認');
  const transient = err instanceof GeminiError && (err.status === TIMEOUT_STATUS || err.status === 429 || err.status >= 500);
  if (!transient) fail(`挑選失敗：${err.message}`);
  // 跟網頁版一樣：Gemini 太慢或太忙時，直接用相似度最高的幾則
  console.warn(`⚠️  AI 挑選失敗（${err.message}），改用相似度最高的 ${pick} 則`);
  fallback = true;
  reply = '';
  picked = candidates.slice(0, pick).map((_, i) => i);
}

// ── 4. 輸出（慈語一律是資料庫原文） ──
const lines = [];
if (reply) lines.push(`💬 ${reply}`, '');
if (picked.length === 0) {
  lines.push('（AI 認為候選中沒有合適的慈語。可以試試 --verbose 看看候選，或調整內容）');
} else {
  lines.push(fallback ? '📜 相似度最高的仙佛慈語：' : '📜 仙佛慈語：', '');
  picked.forEach((i, n) => {
    const q = candidates[i];
    // <中> 在網頁上是特殊字圖，純文字裡顯示成「中」
    lines.push(`${n + 1}. 「${toPlainText(q.content)}」`, `   —— ${q.author}`);
    if (opts.verbose) lines.push(`   （相似度 ${q.score.toFixed(3)}，最對應第 ${q.bestChunk + 1} 段）`);
    lines.push('');
  });
}
const output = lines.join('\n');

console.log(`\n${output}`);
if (opts.out) {
  writeFileSync(resolve(baseDir, opts.out), output, 'utf8');
  console.log(`💾 已存到 ${opts.out}`);
}
process.exit(0);
