import io
p=r'C:\Users\Administrator\fotos_salve\server\index.js'
t=io.open(p,'r',encoding='utf-8',newline='').read()
marker = "app.get('/api/media/:id/file', authRequired, asyncHandler(async (req, res) => {"
if "/api/media/:id/thumb" in t:
    print('already')
    raise SystemExit(0)
assert marker in t, 'not found'
ins = r"""
app.get('/api/media/:id/thumb', authRequired, asyncHandler(async (req, res) => {
  const item = await getMediaById(req.user.id, req.params.id);
  if (!item) return res.status(404).json({ error: 'Arquivo não encontrado.' });
  const thumbMessageId = item?.storage?.thumbMessageId;
  if (!thumbMessageId) return res.status(404).json({ error: 'Miniatura não disponível.' });
  const cacheKey = `thumb:${req.user.id}:${req.params.id}:${thumbMessageId}`;
  const hit = cacheGet(cacheKey);
  if (hit) return sendBufferWithRange(req, res, hit.buffer, { mimeType: hit.mimeType || 'image/jpeg', name: hit.fileName || `${item.name}.jpg`, inline: true });
  const out = await fetchTelegramFileStream({ storage: { messageId: thumbMessageId } });
  if (out?.buffer) cacheSet(cacheKey, { buffer: out.buffer, mimeType: out.mimeType || 'image/jpeg', fileName: out.fileName || `${item.name}.jpg`, size: out.size || out.buffer.length });
  sendBufferWithRange(req, res, out.buffer, { mimeType: out.mimeType || 'image/jpeg', name: item.name || 'thumb.jpg', inline: true });
}));
"""
t=t.replace(marker, ins + marker, 1)
io.open(p,'w',encoding='utf-8',newline='').write(t)
print('ok')
