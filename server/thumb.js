import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';

function run(cmd, args, { timeoutMs = 15000 } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const p = spawn(cmd, args, { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    const t = setTimeout(() => { if (done) return; done = true; try { p.kill('SIGKILL'); } catch {} resolve({ ok: false, error: 'timeout' }); }, timeoutMs);
    p.stderr.on('data', (d) => { err += String(d || ''); if (err.length > 2000) err = err.slice(-2000); });
    p.on('error', (e) => { if (done) return; done = true; clearTimeout(t); resolve({ ok: false, error: e?.message || String(e) }); });
    p.on('close', (code) => { if (done) return; done = true; clearTimeout(t); resolve({ ok: code === 0, code, error: err }); });
  });
}

export async function makeVideoThumbJpeg(videoBuffer, { seekSec = 1, width = 480, quality = 4 } = {}) {
  if (!videoBuffer || !videoBuffer.length) return null;
  const id = crypto.randomBytes(6).toString('hex');
  const tmpDir = path.join(os.tmpdir(), 'fotos-salve-thumbs');
  await fs.promises.mkdir(tmpDir, { recursive: true });
  const inPath = path.join(tmpDir, `in-${id}.mp4`);
  const outPath = path.join(tmpDir, `out-${id}.jpg`);
  try {
    await fs.promises.writeFile(inPath, videoBuffer);
    // Try at seekSec; if it fails (short video), retry at 0.
    const attempts = [seekSec, 0, 0.2].filter((v, i, a) => a.indexOf(v) === i);
    for (const ss of attempts) {
      try { await fs.promises.unlink(outPath); } catch {}
      const args = ['-y', '-ss', String(ss), '-i', inPath, '-frames:v', '1', '-vf', `scale=${width}:-2:flags=lanczos`, '-q:v', String(quality), outPath];
      const r = await run(process.env.FFMPEG_PATH || 'ffmpeg', args, { timeoutMs: 20000 });
      if (r.ok && fs.existsSync(outPath)) {
        const buf = await fs.promises.readFile(outPath);
        if (buf && buf.length > 512) return buf;
      }
    }
    return null;
  } catch {
    return null;
  } finally {
    try { await fs.promises.unlink(inPath); } catch {}
    try { await fs.promises.unlink(outPath); } catch {}
  }
}
