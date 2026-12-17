import { spawn } from 'node:child_process';

const procs = [];
function run(name, cmd, args, env = {}) {
  const p = spawn(cmd, args, { stdio: 'pipe', shell: process.platform === 'win32', env: { ...process.env, ...env } });
  procs.push(p);
  const prefix = `[${name}]`;
  p.stdout.on('data', d => process.stdout.write(d.toString().split(/\r?\n/).filter(Boolean).map(l => `${prefix} ${l}\n`).join('')));
  p.stderr.on('data', d => process.stderr.write(d.toString().split(/\r?\n/).filter(Boolean).map(l => `${prefix} ${l}\n`).join('')));
  p.on('close', (code) => {
    console.log(`${prefix} saiu com código ${code}`);
    // if one dies, kill others
    for (const other of procs) { if (other !== p && !other.killed) try { other.kill(); } catch {} }
    process.exit(code || 0);
  });
}

run('api', 'node', ['--watch', 'server/index.js']);
run('web', 'npx', ['vite', '--host']);

// Increase Node memory a bit for large uploads if needed

function shutdown() {
  for (const p of procs) { try { p.kill(); } catch {} }
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
