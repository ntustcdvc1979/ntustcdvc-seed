/**
 * 同步心田的引導題目到 Firestore（reflection_prompts）。
 *
 * 題目來源：同目錄的 prompts.txt（一行一題）；沒有這個檔案就用 src/data/defaultReflectionPrompts.json。
 * 會讓資料庫的題目「完全等於」來源：新增的會加上、改過的會更新、拿掉的會刪除，重複執行也沒關係。
 *
 * 用法（在 src/utils 目錄下）：
 *   node .\uploadPrompts.cjs
 */
const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');
const serviceAccount = require('./serviceAccount.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

function loadPrompts() {
  const txtPath = path.join(__dirname, 'prompts.txt');
  if (fs.existsSync(txtPath)) {
    console.log('📄 使用 prompts.txt');
    return fs.readFileSync(txtPath, 'utf8')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }
  console.log('📄 使用預設題目（src/data/defaultReflectionPrompts.json）');
  return require('../data/defaultReflectionPrompts.json');
}

async function syncPrompts() {
  const prompts = loadPrompts();
  if (prompts.length === 0) throw new Error('沒有任何題目，請檢查 prompts.txt');

  const collection = db.collection('reflection_prompts');
  const ids = prompts.map((_, i) => `prompt_${String(i + 1).padStart(2, '0')}`);
  const existing = await collection.get();

  const batch = db.batch();
  prompts.forEach((text, i) => batch.set(collection.doc(ids[i]), { text, order: i + 1 }));
  existing.docs
    .filter((doc) => !ids.includes(doc.id))
    .forEach((doc) => batch.delete(doc.ref));
  await batch.commit();

  console.log(`✅ 心田題目已同步，共 ${prompts.length} 題：`);
  prompts.forEach((text, i) => console.log(`   ${i + 1}. ${text}`));
}

syncPrompts().catch((err) => {
  console.error('❌ 同步失敗：', err.message);
  process.exit(1);
});
