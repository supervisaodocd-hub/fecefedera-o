import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const pbBin = path.resolve('apps/pocketbase/pocketbase');
if (fs.existsSync(pbBin)) {
  try { fs.chmodSync(pbBin, 0o755); } catch {}
  const pb = spawn(pbBin, [
    'serve',
    '--http=0.0.0.0:8090',
    '--encryptionEnv=PB_ENCRYPTION_KEY',
    '--dir=./apps/pocketbase/pb_data',
    '--migrationsDir=./apps/pocketbase/pb_migrations',
    '--hooksDir=./apps/pocketbase/pb_hooks',
    '--hooksWatch=false',
  ], { stdio: 'inherit', env: process.env });
  pb.on('error', (err) => console.error('PocketBase error:', err));
}

await import('./apps/web/server.ts');
