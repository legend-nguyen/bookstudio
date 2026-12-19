// npm run storage:cors [-- --dev] [https://prod.origin ...] — sets the bucket's CORS (songs + images) through the S3 API (PutBucketCors), then reads it back.
// Origins: APP_ORIGIN, plus http://localhost:5173 when APP_ORIGIN is localhost or with --dev, plus any extra origin URLs passed on the CLI.
import { createHash } from 'node:crypto';
import { GetBucketCorsCommand, PutBucketCorsCommand } from '@aws-sdk/client-s3';
import { loadConfig, loadEnv } from '../src/config';
import { s3Client, s3Config } from '../src/storage';

/** The only provider-specific bits: what to check when the provider refuses. */
const HINT = {
  b2: 'Backblaze B2: application key cần quyền writeBuckets + readBuckets cho bucket này; nếu bucket đang có CORS rule kiểu "B2 Native" (đặt trên web B2), hãy xoá chúng rồi chạy lại.',
  r2: 'Cloudflare R2: API token cần quyền "Admin Read & Write" để đổi CORS của bucket.',
  s3: 'AWS S3: IAM user cần quyền s3:PutBucketCORS và s3:GetBucketCORS.',
} as const;

loadEnv();
const config = loadConfig(), c = s3Config(config);
if (!c) { console.error('Thiếu cấu hình S3_* trong .env (xem .env.example).'); process.exit(1); }
const args = process.argv.slice(2), dev = args.includes('--dev') || /^http:\/\/localhost(:|$)/.test(config.APP_ORIGIN);
const extra = args.filter(a => a !== '--dev').map(s => new URL(s).origin);
const origins = [...new Set([config.APP_ORIGIN, ...(dev ? ['http://localhost:5173'] : []), ...extra])];
const client = s3Client(c);
// PutBucketCors requires an integrity header; the SDK now sends CRC32, some S3-compatible stores still want Content-MD5
client.middlewareStack.add(next => async args => {
  const r = args.request as { headers?: Record<string, string>; body?: unknown };
  if (r.headers && typeof r.body === 'string') r.headers['content-md5'] = createHash('md5').update(r.body).digest('base64');
  return next(args);
}, { step: 'build', name: 'contentMd5' });

try {
  await client.send(new PutBucketCorsCommand({
    Bucket: c.S3_BUCKET,
    CORSConfiguration: { CORSRules: [{
      AllowedOrigins: origins, AllowedMethods: ['GET', 'HEAD', 'PUT'], AllowedHeaders: ['Content-Type', 'Range', 'Cache-Control'],
      ExposeHeaders: ['ETag', 'Content-Length', 'Content-Range', 'Accept-Ranges'], MaxAgeSeconds: 3600,
    }] },
  }));
  const r = await client.send(new GetBucketCorsCommand({ Bucket: c.S3_BUCKET }));
  console.log(`Đã đặt CORS cho bucket "${c.S3_BUCKET}" (${c.S3_PROVIDER}). Đọc lại từ máy chủ:\n` + JSON.stringify(r.CORSRules, null, 2));
} catch (e) {
  const err = e as { name?: string; message?: string; $metadata?: { httpStatusCode?: number } };
  console.error(`Nhà cung cấp "${c.S3_PROVIDER}" từ chối cấu hình CORS của bucket "${c.S3_BUCKET}".\nLỗi: ${err.name ?? 'Error'} (HTTP ${err.$metadata?.httpStatusCode ?? '?'}): ${err.message ?? String(e)}\nGợi ý: ${HINT[c.S3_PROVIDER]}`);
  process.exitCode = 1;
}
