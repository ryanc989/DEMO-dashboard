// 將 public/data/real-*.json 上傳到 Firebase Storage 的 data/ 路徑。
// 認證：
//   - CI：env var GOOGLE_CREDENTIALS_JSON（Service Account JSON 字串）
//   - Dev：fallback 到本地 google-credentials.json
// Bucket：env var FIREBASE_STORAGE_BUCKET，例如 "fir-corp-dashboard.appspot.com"
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import admin from 'firebase-admin';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const BUCKET = process.env.FIREBASE_STORAGE_BUCKET;
if (!BUCKET) {
  console.error('❌ 缺少 FIREBASE_STORAGE_BUCKET 環境變數');
  process.exit(1);
}

let credential;
if (process.env.GOOGLE_CREDENTIALS_JSON) {
  const parsed = JSON.parse(process.env.GOOGLE_CREDENTIALS_JSON);
  credential = admin.credential.cert(parsed);
} else {
  const keyPath = path.join(ROOT, 'google-credentials.json');
  const raw = await fs.readFile(keyPath, 'utf8');
  credential = admin.credential.cert(JSON.parse(raw));
}

admin.initializeApp({ credential, storageBucket: BUCKET });
const bucket = admin.storage().bucket();

const FILES = [
  { local: 'public/data/real-sales.json',     remote: 'data/real-sales.json' },
  { local: 'public/data/real-marketing.json', remote: 'data/real-marketing.json' },
];

async function uploadOne({ local, remote }) {
  const abs = path.join(ROOT, local);
  try {
    await fs.access(abs);
  } catch {
    console.warn(`⚠️  跳過：找不到 ${local}`);
    return;
  }
  await bucket.upload(abs, {
    destination: remote,
    metadata: {
      contentType: 'application/json',
      cacheControl: 'no-store, no-cache, must-revalidate',
    },
  });
  console.log(`✅ 上傳 ${local} → gs://${BUCKET}/${remote}`);
}

for (const f of FILES) {
  await uploadOne(f);
}
console.log('🎉 Storage 上傳完成');
