import io
p=r'C:\Users\Administrator\fotos_salve\server\index.js'
t=io.open(p,'r',encoding='utf-8',newline='').read()
old_start = "app.post('/api/media/upload', actionLimiter, authRequired, upload.single('file'), asyncHandler(async (req, res) => {"
old_end = "res.status(201).json({ item });"
s = t.find(old_start)
e = t.find(old_end, s)
if s==-1 or e==-1:
    print('NOTFOUND', s, e); raise SystemExit(1)
# include the closing line + "});"
# find the next "});" after end
line_end = t.find("}));", e)
if line_end == -1:
    print('NOEND'); raise SystemExit(1)
line_end = line_end + len("}));")
new = r"""app.post('/api/media/upload', actionLimiter, authRequired, upload.single('file'), asyncHandler(async (req, res) => {
  if (!(await isStorageReady())) return res.status(503).json({ error: 'Armazenamento temporariamente indisponível. Tente novamente em instantes.' });
  if (!req.file) return res.status(400).json({ error: 'Nenhum arquivo enviado.' });
  const used = await getUserUsedBytes(req.user.id);
  if (used + Number(req.file.size || 0) > USER_QUOTA_BYTES) {
    const remaining = Math.max(0, USER_QUOTA_BYTES - used);
    return res.status(413).json({ error: `Limite de 50 GB atingido. Espaço restante: ${(remaining/1024/1024/1024).toFixed(2)} GB.`, quota: { limitBytes: USER_QUOTA_BYTES, usedBytes: used, remainingBytes: remaining } });
  }
  const kind = kindFromMime(req.file.mimetype);
  const name = safeName(req.file.originalname);
  const tg = await sendMedia({ fileBuffer: req.file.buffer, fileName: name, mimeType: req.file.mimetype, caption: name });

  // Gera e salva miniatura de vídeo no storage (best-effort). Se ffmpeg não existir, segue sem thumb.
  let thumb = null;
  if (kind === 'video') {
    try {
      const thumbBuf = await makeVideoThumbJpeg(req.file.buffer, { seekSec: 1, width: 480, quality: 4 });
      if (thumbBuf && thumbBuf.length > 512) {
        const thumbName = `thumb-${name.replace(/\.[^.]+$/, '')}.jpg`.slice(0, 120) || 'thumb.jpg';
        const tgThumb = await sendMedia({ fileBuffer: thumbBuf, fileName: thumbName, mimeType: 'image/jpeg', caption: `thumb:${name}` });
        thumb = { messageId: tgThumb.messageId, fileId: tgThumb.fileId, mimeType: 'image/jpeg', name: thumbName, size: thumbBuf.length };
      }
    } catch (e) { console.warn('[upload] thumb video falhou:', e?.message || e); }
  }

  const item = {
    id: uid('med_'),
    userId: req.user.id,
    kind,
    name,
    mimeType: req.file.mimetype || 'application/octet-stream',
    size: req.file.size || 0,
    createdAt: nowISO(),
    storage: { provider: 'cloud', messageId: tg.messageId, fileId: tg.fileId, fileUniqueId: tg.fileUniqueId || null, accessHash: tg.accessHash || null, fileReference: tg.fileReference || null, dcId: tg.dcId || null, ...(thumb ? { thumbMessageId: thumb.messageId, thumbFileId: thumb.fileId, thumbMimeType: thumb.mimeType, thumbName: thumb.name, thumbSize: thumb.size } : {}) },
  };
  await insertMedia(item);
  res.status(201).json({ item });
}));"""
io.open(p,'w',encoding='utf-8',newline='').write(t[:s] + new + t[line_end:])
print('ok')