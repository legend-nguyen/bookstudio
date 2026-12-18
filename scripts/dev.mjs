// `npm run dev`: web (Vite :5173, proxies /api) + api (Fastify :3000) in one terminal; Ctrl+C stops both.
import { spawn, spawnSync } from 'node:child_process';

const procs = ['@bs/api', '@bs/web'].map(w => spawn('npm', ['run', 'dev', '-w', w], { stdio: 'inherit', shell: true }));
let stopping = false;
const stopAll = () => {
  if (stopping) return;
  stopping = true;
  for (const q of procs) {
    if (!q.pid || q.exitCode !== null) continue;
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(q.pid), '/t', '/f'], { stdio: 'ignore' });
    else q.kill();
  }
};
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { stopAll(); process.exit(0); });
for (const p of procs) p.on('exit', code => { process.exitCode ||= code ?? 0; stopAll(); });
