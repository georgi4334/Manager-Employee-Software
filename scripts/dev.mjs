// One command for local development: database, migrations, then contracts + API + web in watch mode.
// Data in the database is kept; only pending migrations are applied.
import { Buffer } from 'node:buffer';
import { execSync, spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWindows = process.platform === 'win32';
const PORTS = [3000, 5173];

function run(title, command) {
  console.log(`\n> ${title}`);
  const result = spawnSync(command, { cwd: root, stdio: 'inherit', shell: true });
  if (result.status !== 0) {
    console.error(`\nFailed: ${title}`);
    process.exit(result.status ?? 1);
  }
}

function capture(command) {
  try {
    return execSync(command, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return '';
  }
}

/** Processes listening on a port, with their command line. */
function listeners(port) {
  if (isWindows) {
    const script = `Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | ForEach-Object { $p = Get-CimInstance Win32_Process -Filter "ProcessId=$($_.OwningProcess)"; "$($_.OwningProcess)|$($p.CommandLine)" }`;
    const encoded = Buffer.from(script, 'utf16le').toString('base64');
    const out = capture(`powershell -NoProfile -EncodedCommand ${encoded}`);
    return parse(out);
  }
  const pids = capture(`lsof -ti tcp:${port} -sTCP:LISTEN`).split('\n').filter(Boolean);
  return pids.map((pid) => ({ pid, cmd: capture(`ps -o command= -p ${pid}`).trim() }));
}

function parse(out) {
  return [...new Set(out.split(/\r?\n/).filter(Boolean))].map((line) => {
    const i = line.indexOf('|');
    return { pid: line.slice(0, i), cmd: line.slice(i + 1) };
  });
}

function stop(pid) {
  if (isWindows) capture(`taskkill /PID ${pid} /T /F`);
  else capture(`kill ${pid}`);
}

// Leftover dev servers of this project would push Vite to another port (and the API rejects other origins).
function freePorts() {
  const normalizedRoot = root.toLowerCase().replace(/\\/g, '/');
  for (const port of PORTS) {
    for (const { pid, cmd } of listeners(port)) {
      if (cmd.toLowerCase().replace(/\\/g, '/').includes(normalizedRoot)) {
        console.log(`  port ${port}: stopping an old dev server of this project (PID ${pid})`);
        stop(pid);
      } else {
        console.error(
          `\nPort ${port} is used by another program (PID ${pid}): ${cmd || 'unknown'}`,
        );
        console.error('Close it and run "pnpm dev" again.');
        process.exit(1);
      }
    }
  }
}

const envFile = path.join(root, 'apps/api/.env');
if (!existsSync(envFile)) {
  copyFileSync(path.join(root, 'apps/api/.env.example'), envFile);
  console.log(
    'Created apps/api/.env from .env.example. Set JWT_ACCESS_SECRET there (at least 32 characters).',
  );
}

if (spawnSync('docker info', { shell: true, stdio: 'ignore' }).status !== 0) {
  console.error('Docker is not running. Start Docker Desktop and run "pnpm dev" again.');
  process.exit(1);
}
run('Starting the database', 'docker compose up -d --wait');
run('Applying database migrations', 'pnpm --filter @intime/api db:deploy');
console.log('\n> Checking ports 3000 and 5173');
freePorts();

console.log(
  '\n> Starting contracts, API (http://localhost:3000) and web (http://localhost:5173)\n',
);
const child = spawn('pnpm exec turbo run dev', { cwd: root, stdio: 'inherit', shell: true });
child.on('exit', (code) => process.exit(code ?? 0));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
