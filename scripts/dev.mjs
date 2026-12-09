// `npm run dev`: web (Vite :5173, proxies /api) + api (Fastify :3000) in one terminal; Ctrl+C stops both.
import { spawn } from 'node:child_process';

const procs = ['@bs/api', '@bs/web'].map(w => spawn('npm', ['run', 'dev', '-w', w], { stdio: 'inherit', shell: true }));
for (const p of procs) p.on('exit', code => { process.exitCode ||= code ?? 0; for (const q of procs) q.kill(); });
