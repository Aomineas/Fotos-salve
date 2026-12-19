import { useEffect, useMemo, useRef, useState } from 'react';
import type { MediaItem } from '../types';
import { api } from '../api';

interface Quota { limitBytes: number; usedBytes: number; remainingBytes: number; percent: number; }
interface Props {
  cloudItems: MediaItem[];
  onUploadFiles: (files: File[], kindHint: 'photo' | 'video') => Promise<void>;
  onOpenCloud: (item: MediaItem) => void;
  onRefreshCloud: () => Promise<void>;
  search: string;
  quota?: Quota | null;
}

type LocalEntry = { id: string; name: string; size: number; type: string; lastModified: number; kind: 'photo' | 'video'; };
type Filter = 'all' | 'synced' | 'pending' | 'photo' | 'video';

const LS_KEY = 'fotos-salve-device-index-v1';

function fmtBytes(b: number) { if (!b) return '0 B'; const k=1024,s=['B','KB','MB','GB','TB']; const i=Math.floor(Math.log(b)/Math.log(k)); return `${(b/Math.pow(k,i)).toFixed(i?1:0)} ${s[i]}`; }
function normName(n: string) { return (n||'').toLowerCase().trim().replace(/\s+/g,' '); }
function mediaName(m: any): string { return String(m?.name ?? m?.fileName ?? 'arquivo'); }
function mediaDate(m: any): string { return String(m?.createdAt ?? m?.dateUploaded ?? ''); }
function isImage(type: string, name: string) { return (type||'').startsWith('image/') || /\.(jpe?g|png|gif|webp|heic|heif|bmp|avif)$/i.test(name); }
function isVideo(type: string, name: string) { return (type||'').startsWith('video/') || /\.(mp4|mov|mkv|webm|avi|3gp|m4v)$/i.test(name); }
function fileKind(type: string, name: string): 'photo' | 'video' { return isVideo(type, name) ? 'video' : 'photo'; }
function sig(name: string, size: number) { return `${normName(name)}__${size}`; }

function loadIndex(): LocalEntry[] {
  try { const raw = localStorage.getItem(LS_KEY); if (!raw) return []; const arr = JSON.parse(raw); return Array.isArray(arr) ? arr.filter(x=>x && x.name) : []; } catch { return []; }
}
function saveIndex(entries: LocalEntry[]) { try { localStorage.setItem(LS_KEY, JSON.stringify(entries.slice(0, 5000))); } catch {} }

export function DeviceView({ cloudItems, onUploadFiles, onOpenCloud, onRefreshCloud, search, quota }: Props) {
  const safeCloud = (cloudItems || []).filter((i): i is MediaItem => !!i && !!(i as any).id);
  const limitBytes = quota?.limitBytes || (50 * 1024 * 1024 * 1024);
  const usedBytes = quota?.usedBytes ?? safeCloud.reduce((a, i: any) => a + (Number(i?.size) || 0), 0);
  const percent = Math.min(100, limitBytes > 0 ? (usedBytes / limitBytes) * 100 : 0);
  const barColor = percent >= 90 ? '#ff6b6b' : percent >= 75 ? '#ffb86b' : '#5b86e5';
  const [entries, setEntries] = useState<LocalEntry[]>(() => loadIndex());
  const [sessionUrls, setSessionUrls] = useState<Record<string, string>>({});
  const [sessionFiles, setSessionFiles] = useState<Record<string, File>>({});
  const [filter, setFilter] = useState<Filter>('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const pickRef = useRef<HTMLInputElement>(null);
  const pickVidRef = useRef<HTMLInputElement>(null);

  useEffect(() => { saveIndex(entries); }, [entries]);
  useEffect(() => () => { Object.values(sessionUrls).forEach(u => URL.revokeObjectURL(u)); }, [sessionUrls]);

  const cloudBySig = useMemo(() => {
    const m = new Map<string, MediaItem>();
    for (const it of safeCloud) {
      if (!it) continue;
      m.set(sig(mediaName(it), Number((it as any).size) || 0), it);
    }
    return m;
  }, [safeCloud]);
  const cloudByName = useMemo(() => {
    const m = new Map<string, MediaItem>();
    for (const it of safeCloud) {
      if (!it) continue;
      const k = normName(mediaName(it));
      if (k && !m.has(k)) m.set(k, it);
    }
    return m;
  }, [safeCloud]);

  function matchCloud(e: LocalEntry): MediaItem | undefined {
    if (!e) return undefined;
    return cloudBySig.get(sig(e.name, e.size)) || cloudByName.get(normName(e.name));
  }

  const enriched = useMemo(() => (entries || []).filter(Boolean).map(e => ({ ...e, cloud: matchCloud(e) })), [entries, cloudBySig, cloudByName]);
  const q = (search || '').trim().toLowerCase();
  const filtered = useMemo(() => enriched.filter(e => {
    if (!e) return false;
    const name = (e.name || '').toLowerCase();
    if (q && !name.includes(q)) return false;
    if (filter === 'synced') return !!e.cloud;
    if (filter === 'pending') return !e.cloud;
    if (filter === 'photo') return e.kind === 'photo';
    if (filter === 'video') return e.kind === 'video';
    return true;
  }), [enriched, filter, q]);

  const total = enriched.length;
  const synced = enriched.filter(e => e.cloud).length;
  const pending = total - synced;
  const photos = enriched.filter(e => e.kind === 'photo').length;
  const videos = enriched.filter(e => e.kind === 'video').length;

  function mergeFiles(files: FileList | File[]) {
    const list = Array.from(files || []);
    if (!list.length) return;
    const next = [...entries];
    const seen = new Set(entries.map(e => sig(e.name, e.size)));
    const urlMap: Record<string, string> = { ...sessionUrls };
    const fileMap: Record<string, File> = { ...sessionFiles };
    let added = 0;
    for (const f of list) {
      if (!isImage(f.type, f.name) && !isVideo(f.type, f.name)) continue;
      const s = sig(f.name, f.size || 0);
      if (seen.has(s)) {
        // keep file ref for possible upload
        const existing = next.find(e => sig(e.name, e.size) === s);
        if (existing) { fileMap[existing.id] = f; if (!urlMap[existing.id]) urlMap[existing.id] = URL.createObjectURL(f); }
        continue;
      }
      const id = `local_${Date.now()}_${Math.random().toString(36).slice(2,8)}_${added}`;
      const entry: LocalEntry = { id, name: f.name, size: f.size || 0, type: f.type || '', lastModified: f.lastModified || Date.now(), kind: fileKind(f.type, f.name) };
      next.push(entry);
      seen.add(s);
      urlMap[id] = URL.createObjectURL(f);
      fileMap[id] = f;
      added++;
    }
    // newest first
    next.sort((a,b) => (b.lastModified||0) - (a.lastModified||0));
    setEntries(next);
    setSessionUrls(urlMap);
    setSessionFiles(fileMap);
    setNotice(added > 0 ? `${added} item(ns) do celular adicionados à verificação.` : 'Nenhum item novo (já estavam na lista).');
  }

  async function uploadOne(e: LocalEntry & { cloud?: MediaItem }) {
    const f = sessionFiles[e.id];
    if (!f) { setNotice('Selecione este arquivo novamente pelo botão "Escanear celular" para enviar (o navegador não guarda o arquivo após fechar).'); return; }
    setBusy(e.id);
    try {
      await onUploadFiles([f], e.kind);
      await onRefreshCloud();
      setNotice(`"${e.name}" salvo na nuvem.`);
    } catch (err: any) {
      setNotice(err?.message || 'Falha ao enviar.');
    } finally { setBusy(null); }
  }

  async function uploadAllPending() {
    const pendingEntries = enriched.filter(e => !e.cloud && sessionFiles[e.id]);
    if (!pendingEntries.length) { setNotice('Nenhum arquivo pendente disponível para envio nesta sessão. Toque em "Escanear celular" e selecione os arquivos para enviar.'); return; }
    setBusy('all');
    let ok = 0; let fail = 0;
    for (const e of pendingEntries) {
      try { await onUploadFiles([sessionFiles[e.id]], e.kind); ok++; }
      catch { fail++; }
    }
    await onRefreshCloud().catch(()=>{});
    setBusy(null);
    setNotice(`Backup concluído: ${ok} enviado(s)${fail?`, ${fail} falha(s)`:''}.`);
  }

  function clearIndex() {
    if (!confirm('Limpar a lista de verificação do celular? (Isso não apaga fotos do seu celular nem da nuvem)')) return;
    Object.values(sessionUrls).forEach(u => URL.revokeObjectURL(u));
    setEntries([]); setSessionUrls({}); setSessionFiles({});
    try { localStorage.removeItem(LS_KEY); } catch {}
    setNotice('Lista local limpa.');
  }

  return (
    <div className="page-wrap">
      <div className="page-header">
        <div className="page-header-row">
          <div>
            <p className="page-kicker">Sincronização inteligente</p>
            <h1>Meu celular</h1>
            <p className="page-sub">Veja quais fotos e vídeos do seu celular já estão salvos na nuvem.</p>
          </div>
          <div className="device-actions">
            <button className="btn-primary" onClick={() => pickRef.current?.click()}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M10 17h4"/></svg>
              <span>Escanear celular</span>
            </button>
            <button className="btn-secondary" onClick={() => pickVidRef.current?.click()}>Selecionar vídeos</button>
          </div>
        </div>

        <div className="quota-card">
          <div className="quota-head">
            <div>
              <span className="quota-title">Armazenamento na nuvem</span>
              <span className="quota-sub">{fmtBytes(usedBytes)} de {fmtBytes(limitBytes)} usados (limite: 50 GB por conta)</span>
            </div>
            <span className={`quota-pill ${percent>=90?'danger':percent>=75?'warn':'ok'}`}>{percent.toFixed(1)}%</span>
          </div>
          <div className="quota-bar"><div className="quota-fill" style={{ width: `${Math.max(percent, usedBytes>0?1:0)}%`, background: barColor }} /></div>
          <div className="quota-meta">
            <span>Restam {fmtBytes(Math.max(0, limitBytes - usedBytes))}</span>
            <span>Limite: 50 GB por conta</span>
          </div>
          {busy && <div className="quota-uploading"><span className="spin-dot" /> Enviando para a nuvem{busy === 'all' ? ' (vários arquivos)...' : '...'}</div>}
        </div>

        <div className="device-summary">
          <div className="device-stat"><span className="device-stat-num">{total}</span><span className="device-stat-label">No celular (verificados)</span></div>
          <div className="device-stat ok"><span className="device-stat-num">{synced}</span><span className="device-stat-label">Salvos na nuvem</span></div>
          <div className="device-stat warn"><span className="device-stat-num">{pending}</span><span className="device-stat-label">Pendentes</span></div>
          <div className="device-stat"><span className="device-stat-num">{photos}</span><span className="device-stat-label">Fotos</span></div>
          <div className="device-stat"><span className="device-stat-num">{videos}</span><span className="device-stat-label">Vídeos</span></div>
        </div>

        <div className="filter-chips" style={{ marginTop: 14 }}>
          {([
            ['all','Todos'], ['synced','Na nuvem'], ['pending','Não salvos'], ['photo','Fotos'], ['video','Vídeos']
          ] as [Filter,string][]).map(([k,label]) => (
            <button key={k} className={`chip ${filter===k?'active':''}`} onClick={() => setFilter(k)}>{label}</button>
          ))}
        </div>

        <div className="device-toolbar">
          <p className="device-note">
            <span className="seal-inline ok">✓ Na nuvem</span> = já salvo. <span className="seal-inline warn">! Pendente</span> = ainda não salvo.
          </p>
          <div className="device-toolbar-actions">
            <button className="btn-ghost" onClick={uploadAllPending} disabled={busy==='all' || pending===0}>{busy==='all'?'Enviando...':'Salvar pendentes na nuvem'}</button>
            <button className="btn-ghost danger" onClick={clearIndex} disabled={!entries.length}>Limpar lista</button>
          </div>
        </div>
        {notice && <div className="device-notice">{notice}</div>}
      </div>

      <input ref={pickRef} type="file" accept="image/*,video/*" multiple hidden onChange={e => { if (e.target.files) mergeFiles(e.target.files); e.target.value=''; }} />
      <input ref={pickVidRef} type="file" accept="video/*" multiple hidden onChange={e => { if (e.target.files) mergeFiles(e.target.files); e.target.value=''; }} />

      {entries.length === 0 ? (
        <div className="empty-state">
          <div className="empty-visual">
            <svg width="120" height="120" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="0.8" opacity="0.55"><rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M10 17h4"/><path d="M9 8l2 2 4-4"/></svg>
          </div>
          <h2>Verifique seu celular</h2>
          <p>Toque em <strong>Escanear celular</strong> e selecione suas fotos e vídeos. O app vai mostrar quais já estão salvos na nuvem e quais ainda faltam.</p>
          <button className="btn-primary" onClick={() => pickRef.current?.click()}>Escanear celular</button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state small"><div className="empty-icon">🔎</div><h2>Nada encontrado</h2><p>Nenhum item corresponde a este filtro.</p></div>
      ) : (
        <div className="device-grid">
          {filtered.map(e => {
            const cloud = e.cloud;
            const url = cloud ? api.mediaFileUrl(cloud.id) : (sessionUrls[e.id] || '');
            const isSynced = !!cloud;
            return (
              <article key={e.id} className={`device-card ${isSynced ? 'is-synced' : 'is-pending'}`}>
                <div className="device-thumb" onClick={() => { if (cloud) onOpenCloud(cloud); }} role={cloud ? 'button' : undefined}>
                  {e.kind === 'photo' ? (
                    url ? <img src={url} alt={e.name} loading="lazy" decoding="async" /> : <div className="device-thumb-fallback">🖼️</div>
                  ) : (
                    url ? <video src={url} muted preload="metadata" /> : <div className="device-thumb-fallback">🎬</div>
                  )}
                  <span className={`cloud-seal ${isSynced ? 'ok' : 'warn'}`} title={isSynced ? 'Salvo na nuvem' : 'Não salvo na nuvem'}>
                    {isSynced ? (
                      <><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M20 6 9 17l-5-5"/></svg><span>Nuvem</span></>
                    ) : (
                      <><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M12 8v5l3 2"/><circle cx="12" cy="12" r="8"/></svg><span>Pendente</span></>
                    )}
                  </span>
                  <span className="device-kind">{e.kind === 'photo' ? 'Foto' : 'Vídeo'}</span>
                </div>
                <div className="device-card-body">
                  <p className="device-name" title={e.name}>{e.name}</p>
                  <p className="device-meta">{fmtBytes(e.size)}{e.lastModified ? ` • ${new Date(e.lastModified).toLocaleDateString('pt-BR')}` : ''}</p>
                  <div className="device-card-actions">
                    {isSynced ? (
                      <button className="btn-chip ok" onClick={() => cloud && onOpenCloud(cloud)}>Ver na nuvem</button>
                    ) : (
                      <button className="btn-chip warn" onClick={() => uploadOne(e)} disabled={busy===e.id || busy==='all'}>
                        {busy===e.id ? 'Enviando...' : 'Salvar na nuvem'}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
