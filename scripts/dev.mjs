import { execSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function killPortIfBusy(port) {
  try {
    const out = execSync(`lsof -ti :${port} -sTCP:LISTEN`, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (!out) return;
    const pids = out.split(/\s+/).filter(Boolean);
    for (const pid of pids) {
      try {
        process.kill(Number(pid), 'SIGTERM');
      } catch {
        /* ignore */
      }
    }
    execSync('sleep 0.3');
  } catch {
    /* port is free */
  }
}

// Clear stale Vite prebundle cache and free ports 3001 & 5173 before starting
fs.rmSync(path.join(rootDir, 'client/node_modules/.vite'), { recursive: true, force: true });
killPortIfBusy(3001);
killPortIfBusy(5173);

// Ensure shared/dist is up to date before tsx watch starts server
console.log('[dev] Building @tworivals/shared...');
execSync('npm run build -w shared', { cwd: rootDir, stdio: 'inherit' });

const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const procs = [
  { name: 'shared', args: ['run', 'dev', '-w', 'shared'] },
  { name: 'server', args: ['run', 'dev', '-w', 'server'] },
  { name: 'client', args: ['run', 'dev', '-w', 'client'] },
];

const children = [];
let shuttingDown = false;

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) {
      try {
        child.kill('SIGTERM');
      } catch {
        /* ignore */
      }
    }
  }
  setTimeout(() => process.exit(code), 300).unref();
}

for (const p of procs) {
  const child = spawn(npmBin, p.args, {
    cwd: rootDir,
    stdio: 'inherit',
    env: process.env,
  });
  child.on('exit', (code) => {
    if (!shuttingDown && code !== 0 && code !== null) {
      console.error(`[dev] ${p.name} exited with code ${code}`);
      shutdown(code);
    }
  });
  children.push(child);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
