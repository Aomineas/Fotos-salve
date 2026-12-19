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

type LocalEntry = { id: string; name: string; size: number; type: string; lastModified: number; kind: 'photo' | 'video'; inCloud: boolean; };

const LS_KEY = 'device-media-index-v1';
function uid() { return Math.random().toString(36).slice(2) + Date.now().toString(36); }
function fmtBytes(bytes: number) { if (!bytes) return '0 B'; const k=1024,s=['B','KB','MB','GB','TB']; const i=Math.floor(Math.log(bytes)/Math.log(k)); return `${(bytes/Math.pow(k,i)).toFixed(i?1:0)} ${s[i]}`; }
function fmtDate(ts: number) { try { return new Date(ts).toLocaleDateString('pt-BR'); } catch { return ''; } }
function kindOf(file: File): 'photo'|'video' { return (file.type || '').toLowerCase().startsWith('video/') ? 'video' : 'photo'; }
function safeStr(v: unknown) { return String(v ?? '').trim(); }
function signature(name: unknown, size: unknown) { return `${safeStr(name).toLowerCase()}|${Number(size) || 0}`; }
function loadIndex(): LocalEntry[] {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return [];
    const p = JSON.parse(raw);
    if (!Array.isArray(p)) return [];
    return p.filter(x => x && typeof x === 'object').map((x: any) => ({
      id: safeStr(x.id) || uid(),
      name: safeStr(x.name) || 'arquivo',
      size: Number(x.size) || 0,
      type: safeStr(x.type) || 'application/octet-stream',
      lastModified: Number(x.lastModified) || Date.now(),
      kind: x.kind === 'video' ? 'video' : 'photo',
      inCloud: !!x.inCloud,
    } as LocalEntry));
  } catch { return []; }
}
function saveIndex(items: LocalEntry[]) { try { localStorage.setItem(LS_KEY, JSON.stringify(items.slice(0, 5000))); } catch {} }

export function DeviceView({ cloudItems, onUploadFiles, onOpenCloud, onRefreshCloud, search, quota }: Props) {
  const [local, setLocal] = useState<LocalEntry[]>(() => loadIndex());
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all'|'cloud'|'pending'|'photo'|'video'>('all');
  const [note, setNote] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const photoRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const pendingFilesRef = useRef<File[]>([]);

  useEffect(() => { saveIndex(local); }, [local]);

  const cloudSet = useMemo(() => {
    const s = new Set<string>();
    for (const it of cloudItems) s.add(signature(safeStr(it.fileName), it.size));
    return s;
  }, [cloudItems]);

  const merged = useMemo(() => {
    const q = safeStr(search).toLowerCase();
    return local
      .map(e => ({ ...e, name: safeStr(e.name) || 'arquivo', inCloud: cloudSet.has(signature(safeStr(e.name), e.size)) }))
      .filter(e => {
        if (q && !safeStr(e.name).toLowerCase().includes(q)) return false;
        if (filter === 'cloud') return e.inCloud;
        if (filter === 'pending') return !e.inCloud;
        if (filter === 'photo') return e.kind === 'photo';
        if (filter === 'video') return e.kind === 'video';
        return true;
      })
      .sort((a,b) => (Number(b.lastModified) || 0) - (Number(a.lastModified) || 0));
  }, [local, cloudSet, search, filter]);

  const counts = useMemo(() => {
    const all = local.map(e => ({ ...e, inCloud: cloudSet.has(signature(safeStr(e.name), e.size)) }));
    const inCloud = all.filter(e => e.inCloud).length;
    const pending = all.length - inCloud;
    const photos = all.filter(e => e.kind === 'photo').length;
    const videos = all.filter(e => e.kind === 'video').length;
    return { total: all.length, inCloud, pending, photos, videos, cloudPhotos: cloudItems.filter(i=>i.kind==='photo').length, cloudVideos: cloudItems.filter(i=>i.kind==='video').length, cloudTotal: cloudItems.length };
  }, [local, cloudSet, cloudItems]);

  function handlePick(kind: 'photo'|'video') { (kind === 'photo' ? photoRef : videoRef).current?.click(); }

  function ingestFiles(files: FileList | null, kindHint: 'photo'|'video') {
    if (!files || !files.length) return;
    const arr = Array.from(files);
    const bySig = new Map(local.map(e => [signature(e.name, e.size), e]));
    let added = 0; let already = 0;
    for (const f of arr) {
      const sig = signature(f.name, f.size);
      if (bySig.has(sig)) { already++; continue; }
      const entry: LocalEntry = { id: uid(), name: f.name, size: f.size, type: f.type || '', lastModified: f.lastModified || Date.now(), kind: (f.type||'').startsWith('video/') ? 'video' : kindHint, inCloud: cloudSet.has(sig) };
      bySig.set(sig, entry);
      added++;
    }
    pendingFilesRef.current = [...pendingFilesRef.current, ...arr];
    setLocal(Array.from(bySig.values()));
    const total = arr.length;
    const inCloudNow = arr.filter(f => cloudSet.has(signature(f.name, f.size))).length;
    const pendingNow = total - inCloudNow;
    setNote(`${total} arquivo(s) verificado(s): ${inCloudNow} já na nuvem, ${pendingNow} pendente(s) para salvar.${added ? ` ${added} novo(s) na lista.` : ''}${already ? ` ${already} já estava(m) na lista.` : ''}`);
  }

  async function uploadEntry(entry: LocalEntry) {
    const file = pendingFilesRef.current.find(f => signature(f.name, f.size) === signature(entry.name, entry.size));
    if (!file) { setNote('Arquivo não está mais disponível nesta sessão. Toque em "Escanear celular" e selecione-o novamente para enviar.'); return; }
    setBusy(entry.id);
    try {
      await onUploadFiles([file], entry.kind);
      await onRefreshCloud();
      setNote(`"${entry.name}" salvo na nuvem com sucesso.`);
    } catch (e: any) {
      setNote(e?.message || 'Falha ao enviar o arquivo.');
    } finally { setBusy(null); }
  }

  async function uploadPendingBatch() {
    const pending = local.filter(e => !cloudSet.has(signature(safeStr(e.name), e.size)));
    const files = pending.map(e => pendingFilesRef.current.find(f => signature(f.name, f.size) === signature(e.name, e.size))).filter(Boolean) as File[];
    if (!files.length) { setNote(pending.length ? 'Os arquivos pendentes não estão disponíveis nesta sessão. Escaneie novamente para reenviar.' : 'Nenhum arquivo pendente.'); return; }
    setBusy('all');
    try {
      const photos = files.filter(f => kindOf(f) === 'photo');
      const videos = files.filter(f => kindOf(f) === 'video');
      if (photos.length) await onUploadFiles(photos, 'photo');
      if (videos.length) await onUploadFiles(videos, 'video');
      await onRefreshCloud();
      setNote(`${files.length} arquivo(s) enviado(s) para a nuvem.`);
    } catch (e: any) {
      setNote(e?.message || 'Falha ao enviar pendentes.');
    } finally { setBusy(null); }
  }

  function clearIndex() {
    setLocal([]);
    setSelected({});
    pendingFilesRef.current = [];
    setNote('Lista local limpa. A nuvem não foi alterada.');
  }

  function toggleSelect(id: string) { setSelected(s => ({ ...s, [id]: !s[id] })); }

  const cloudPreview = cloudItems.slice(0, 12);
  const safeCloud = Array.isArray(cloudItems) ? cloudItems : [];

  return (
    <div className="content view-device">
      <div className="page-header">
        <div>
          <p className="page-kicker">Sincronização inteligente</p>
          <h1>Meu celular</h1>
          <p className="page-sub">Veja o que já está salvo na nuvem e identifique o que ainda falta enviar.</p>
        </div>
        <div className="view-head-actions">
          <button className="btn-primary" onClick={() => handlePick('photo')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="4" width="14" height="16" rx="2"/><path d="M7 8h6M7 12h4"/><path d="M17 12l2 2 3-4"/></svg>
            <span>Escanear celular</span>
          </button>
          <button className="btn-soft" onClick={() => handlePick('video')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="2" y="4" width="14" height="16" rx="2"/><path d="m16 8 5-2v12l-5-2z"/></svg>
            <span>Selecionar vídeos</span>
          </button>
        </div>
      </div>

      <input ref={photoRef} type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={e => { ingestFiles(e.target.files, 'photo'); e.currentTarget.value=''; }} />
      <input ref={videoRef} type="file" accept="video/*" multiple style={{ display: 'none' }} onChange={e => { ingestFiles(e.target.files, 'video'); e.currentTarget.value=''; }} />

      <div className="device-stats-row">
        <div className="device-stat-card storage">
          <span className="device-stat-label">Armazenamento na nuvem</span>
          <span className="device-stat-value">{fmtBytes(quota?.usedBytes || 0)} <small>de {fmtBytes(quota?.limitBytes || 50*1024*1024*1024)}</small></span>
          <div className="device-storage-bar">
            <div className="device-storage-fill" style={{ width: `${Math.min(100, Math.max(0, quota?.percent || 0))}%` }} />
          </div>
          <span className="device-stat-sub">Restam {fmtBytes(quota?.remainingBytes ?? (50*1024*1024*1024))} • Limite: 50,0 GB por conta</span>
        </div>
      </div>

      <div className="device-counters">
        <div className="device-counter"><span className="num">{counts.total}</span><span className="lbl">No celular (verificados)</span></div>
        <div className="device-counter ok"><span className="num">{counts.inCloud}</span><span className="lbl">Salvos na nuvem</span></div>
        <div className="device-counter warn"><span className="num">{counts.pending}</span><span className="lbl">Pendentes</span></div>
        <div className="device-counter"><span className="num">{counts.cloudPhotos}</span><span className="lbl">Fotos na nuvem</span></div>
        <div className="device-counter"><span className="num">{counts.cloudVideos}</span><span className="lbl">Vídeos na nuvem</span></div>
      </div>

      <div className="device-toolbar">
        <div className="device-filters">
          {([['all','Todos'],['cloud','Na nuvem'],['pending','Não salvos'],['photo','Fotos'],['video','Vídeos']] as const).map(([id,label]) => (
            <button key={id} className={`filter-pill ${filter===id?'active':''}`} onClick={() => setFilter(id)}>{label}</button>
          ))}
        </div>
        <div className="device-actions">
          <button className="btn-primary" onClick={() => void uploadPendingBatch()} disabled={busy==='all' || counts.pending===0}>
            {busy==='all' ? 'Enviando...' : 'Salvar pendentes na nuvem'}
          </button>
          <button className="btn-soft" onClick={clearIndex} disabled={!local.length}>Limpar lista</button>
        </div>
      </div>

      {note && <div className="device-note">{note}</div>}

      <div className="device-cloud-head">
        <div>
          <p className="page-kicker">Nuvem</p>
          <h2>Já na nuvem</h2>
        </div>
        <span className="muted">{counts.cloudTotal} itens salvos na sua conta</span>
      </div>

      {cloudPreview.length === 0 ? (
        <div className="empty-state" style={{ padding: '28px 20px' }}>
          <p className="muted">Nenhuma mídia na nuvem ainda. Envie suas fotos e vídeos para começar.</p>
        </div>
      ) : (
        <div className="device-cloud-grid">
          {cloudPreview.map(item => (
            <button key={item.id} className="cloud-thumb" onClick={() => onOpenCloud(item)} title={item.fileName}>
              {item.kind === 'photo' ? (
                <img src={api.thumbUrl(item.id)} alt={item.fileName} loading="lazy" />
              ) : (
                <video src={api.mediaUrl(item.id)} muted playsInline preload="metadata" />
              )}
              <span>{item.kind === 'video' ? '▶' : '●'}</span>
            </button>
          ))}
          {safeCloud.length > 12 && <div className="cloud-more">+{safeCloud.length - 12}</div>}
        </div>
      )}

      {local.length === 0 ? (
        <div className="empty-state" style={{ marginTop: 8 }}>
          <div className="empty-icon">
            <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2"><rect x="3" y="4" width="14" height="16" rx="2"/><path d="M7 8h6M7 12h4"/><path d="M17 12l2 2 3-4" strokeWidth="1.6"/></svg>
          </div>
          <h3>Verifique seu celular</h3>
          <p>Toque em <strong>Escanear celular</strong> para selecionar fotos e vídeos do seu aparelho. O Fotos Salve compara com a nuvem e mostra o que já está salvo e o que falta enviar.</p>
          <p className="muted" style={{ marginTop: 8, fontSize: 13 }}>No navegador a verificação é feita pelos arquivos que você selecionar (o navegador não lista a galeria inteira automaticamente).</p>
        </div>
      ) : (
        <div className="device-list">
          {merged.length === 0 ? (
            <div className="empty-state" style={{ padding: 18 }}><p className="muted">Nenhum item neste filtro.</p></div>
          ) : merged.map(e => (
            <div key={e.id} className={`device-row ${e.inCloud ? 'is-cloud' : 'is-pending'}`}>
              <button className={`device-select-btn ${selected[e.id] ? 'on' : ''}`} onClick={() => toggleSelect(e.id)} aria-label="Selecionar">
                {selected[e.id] ? '✓' : ''}
              </button>
              <div className="device-row-main">
                <div className="device-row-name" title={e.name}>{e.name}</div>
                <div className="device-row-meta">
                  <span>{e.kind === 'photo' ? 'Foto' : 'Vídeo'}</span>
                  <span>•</span>
                  <span>{fmtBytes(e.size)}</span>
                  <span>•</span>
                  <span>{fmtDate(e.lastModified)}</span>
                </div>
              </div>
              <span className={`device-status-pill ${e.inCloud ? 'ok' : 'warn'}`}>{e.inCloud ? 'Na nuvem' : 'Pendente'}</span>
              {!e.inCloud && (
                <button className="btn-mini btn-primary-mini" onClick={() => void uploadEntry(e)} disabled={busy===e.id || busy==='all'}>
                  {busy===e.id ? 'Enviando...' : 'Salvar'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

