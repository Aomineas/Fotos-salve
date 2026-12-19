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
function kindOf(file: File): 'photo'|'video' { return (file.type || '').startsWith('video/') ? 'video' : 'photo'; }
function signature(name: string, size: number) { return `${name.trim().toLowerCase()}__${size}`; }

function loadIndex(): LocalEntry[] {
  try { const raw = localStorage.getItem(LS_KEY); if (!raw) return []; const arr = JSON.parse(raw); return Array.isArray(arr) ? arr : []; } catch { return []; }
}
function saveIndex(entries: LocalEntry[]) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(entries.slice(0, 3000))); } catch {}
}

export function DeviceView({ cloudItems, onUploadFiles, onOpenCloud, onRefreshCloud, search, quota }: Props) {
  const [local, setLocal] = useState<LocalEntry[]>(() => loadIndex());
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all'|'pending'|'cloud'|'photo'|'video'>('all');
  const photoInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const scanInputRef = useRef<HTMLInputElement>(null);

  const safeCloud = useMemo(() => (cloudItems || []).filter((i): i is MediaItem => !!i && !!(i as any).id && !!(i as any).fileName), [cloudItems]);
  const cloudSigs = useMemo(() => {
    const s = new Set<string>();
    for (const it of safeCloud) s.add(signature(it.fileName, it.size || 0));
    return s;
  }, [safeCloud]);

  useEffect(() => {
    setLocal(prev => {
      const next = prev.map(e => ({ ...e, inCloud: cloudSigs.has(signature(e.name, e.size)) }));
      const changed = next.length !== prev.length || next.some((n,i)=>n.inCloud!==prev[i].inCloud);
      if (changed) { saveIndex(next); return next; }
      return prev;
    });
  }, [cloudSigs]);

  const merged = useMemo(() => {
    const list = local.map(e => ({ ...e, inCloud: cloudSigs.has(signature(e.name, e.size)) }));
    const q = search.trim().toLowerCase();
    return list.filter(e => {
      if (q && !e.name.toLowerCase().includes(q)) return false;
      if (filter === 'pending') return !e.inCloud;
      if (filter === 'cloud') return e.inCloud;
      if (filter === 'photo') return e.kind === 'photo';
      if (filter === 'video') return e.kind === 'video';
      return true;
    }).sort((a,b)=> b.lastModified - a.lastModified);
  }, [local, cloudSigs, search, filter]);

  const counts = useMemo(() => {
    const all = local.map(e => ({ ...e, inCloud: cloudSigs.has(signature(e.name, e.size)) }));
    const cloudPhotos = safeCloud.filter(i => i.kind === 'photo').length;
    const cloudVideos = safeCloud.filter(i => i.kind === 'video').length;
    return {
      totalLocal: all.length,
      pending: all.filter(x=>!x.inCloud).length,
      localCloud: all.filter(x=>x.inCloud).length,
      cloudTotal: safeCloud.length,
      cloudPhotos,
      cloudVideos,
      photos: all.filter(x=>x.kind==='photo').length,
      videos: all.filter(x=>x.kind==='video').length,
    };
  }, [local, cloudSigs, safeCloud]);

  async function handlePick(filesList: FileList | null) {
    const files = Array.from(filesList || []);
    if (!files.length) return;
    setNote(null);
    const bySig = new Map<string, LocalEntry>();
    for (const e of local) bySig.set(signature(e.name, e.size), e);
    let added = 0;
    for (const f of files) {
      const sig = signature(f.name, f.size || 0);
      if (bySig.has(sig)) continue;
      bySig.set(sig, { id: uid(), name: f.name, size: f.size || 0, type: f.type || '', lastModified: f.lastModified || Date.now(), kind: kindOf(f), inCloud: cloudSigs.has(sig) });
      added++;
    }
    const next = Array.from(bySig.values()).sort((a,b)=>b.lastModified-a.lastModified).slice(0, 3000);
    setLocal(next);
    saveIndex(next);
    if (added === 0) setNote('Nenhum arquivo novo encontrado (os selecionados já estavam na lista).');
    else setNote(`${added} arquivo(s) adicionados à verificação do celular.`);
    setTimeout(() => { if (photoInputRef.current) photoInputRef.current.value = ''; if (videoInputRef.current) videoInputRef.current.value = ''; if (scanInputRef.current) scanInputRef.current.value = ''; }, 0);
  }

  async function uploadEntry(entry: LocalEntry) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = entry.kind === 'video' ? 'video/*' : 'image/*';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      setBusy(entry.id);
      setNote(null);
      try {
        await onUploadFiles([f], entry.kind);
        const sig = signature(entry.name, entry.size);
        const next = local.map(e => (signature(e.name,e.size)===sig ? { ...e, inCloud: true } : e));
        setLocal(next); saveIndex(next);
        setNote(`"${entry.name}" foi enviado para a nuvem.`);
      } catch (e: any) {
        setNote(e?.message || 'Falha ao enviar arquivo.');
      } finally { setBusy(null); }
    };
    input.click();
  }

  async function uploadPendingBatch() {
    const pending = local.filter(e => !cloudSigs.has(signature(e.name, e.size)));
    if (!pending.length) { setNote('Não há arquivos pendentes. Tudo já está na nuvem.'); return; }
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = 'image/*,video/*';
    input.onchange = async () => {
      const files = Array.from(input.files || []);
      if (!files.length) return;
      setBusy('all'); setNote(null);
      try {
        await onUploadFiles(files, 'photo');
        await onRefreshCloud();
        setNote(`${files.length} arquivo(s) enviados. A verificação foi atualizada.`);
      } catch (e: any) {
        setNote(e?.message || 'Falha no envio em lote.');
      } finally { setBusy(null); }
    };
    setNote('Selecione os arquivos pendentes para enviar. Vamos comparar e marcar os que já estiverem na nuvem.');
    input.click();
  }

  function clearIndex() {
    if (!confirm('Limpar a lista de verificação do celular neste dispositivo? Isso NÃO apaga nada da nuvem.')) return;
    setLocal([]); saveIndex([]); setNote('Lista local limpa.');
  }

  const cloudPreview = safeCloud.slice(0, 12);

  return (
    <div className="view device-view">
      <div className="view-head">
        <div>
          <p className="eyebrow">Sincronização inteligente</p>
          <h1>Meu celular</h1>
          <p className="view-sub">Veja o que já está salvo na nuvem e identifique o que ainda falta enviar.</p>
        </div>
        <div className="view-head-actions">
          <button className="btn-primary" onClick={() => scanInputRef.current?.click()}>Escanear celular</button>
          <button className="btn-soft" onClick={() => videoInputRef.current?.click()}>Selecionar vídeos</button>
          <input ref={photoInputRef} type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={e => void handlePick(e.target.files)} />
          <input ref={videoInputRef} type="file" accept="video/*" multiple style={{ display: 'none' }} onChange={e => void handlePick(e.target.files)} />
          <input ref={scanInputRef} type="file" accept="image/*,video/*" multiple style={{ display: 'none' }} onChange={e => void handlePick(e.target.files)} />
        </div>
      </div>

      <div className="device-stats-row">
        <div className="device-stat-card">
          <span className="device-stat-label">Armazenamento na nuvem</span>
          <span className="device-stat-value">{fmtBytes(quota?.usedBytes || 0)} <small>de {fmtBytes(quota?.limitBytes || 50*1024*1024*1024)}</small></span>
          <div className="device-storage-bar"><div className="device-storage-fill" style={{ width: `${Math.min(100, quota?.percent || 0)}%` }} /></div>
          <span className="device-stat-sub">Restam {fmtBytes(quota?.remainingBytes || 0)} • Limite: {fmtBytes(quota?.limitBytes || 0)} por conta</span>
        </div>
      </div>

      <div className="device-counters">
        <div className="device-counter"><span className="num">{counts.totalLocal}</span><span className="lbl">No celular (verificados)</span></div>
        <div className="device-counter ok"><span className="num">{counts.cloudTotal}</span><span className="lbl">Salvos na nuvem</span></div>
        <div className="device-counter warn"><span className="num">{counts.pending}</span><span className="lbl">Pendentes</span></div>
        <div className="device-counter"><span className="num">{counts.cloudPhotos}</span><span className="lbl">Fotos na nuvem</span></div>
        <div className="device-counter"><span className="num">{counts.cloudVideos}</span><span className="lbl">Vídeos na nuvem</span></div>
      </div>

      <div className="device-toolbar">
        <div className="device-filters">
          {([
            ['all','Todos'],
            ['cloud','Na nuvem'],
            ['pending','Não salvos'],
            ['photo','Fotos'],
            ['video','Vídeos'],
          ] as const).map(([id,label]) => (
            <button key={id} className={`pill ${filter===id?'active':''}`} onClick={() => setFilter(id)}>{label}</button>
          ))}
        </div>
        <div className="device-toolbar-actions">
          <button className="btn-soft" onClick={() => void uploadPendingBatch()} disabled={busy==='all' || counts.pending===0}>Salvar pendentes na nuvem</button>
          <button className="btn-ghost-danger" onClick={clearIndex} disabled={!local.length}>Limpar lista</button>
        </div>
      </div>

      {note && <div className="device-note">{note}</div>}

      <div className="device-cloud-strip">
        <div className="device-cloud-strip-head">
          <h3>Já na nuvem</h3>
          <span className="muted">{counts.cloudTotal} itens salvos na sua conta</span>
        </div>
        {cloudPreview.length === 0 ? (
          <p className="muted" style={{ padding: '8px 0' }}>Nenhuma mídia na nuvem ainda. Envie suas fotos e vídeos para começar.</p>
        ) : (
          <div className="device-cloud-thumbs">
            {cloudPreview.map(item => (
              <button key={item.id} className="device-cloud-thumb" onClick={() => onOpenCloud(item)} title={item.fileName}>
                {item.kind === 'photo' ? (
                  <img src={api.thumbUrl(item.id)} alt={item.fileName} loading="lazy" />
                ) : (
                  <div className="device-cloud-video"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5l11 7-11 7z"/></svg></div>
                )}
                <span>{item.kind === 'video' ? 'Vídeo' : 'Foto'}</span>
              </button>
            ))}
            {safeCloud.length > 12 && <div className="device-cloud-more">+{safeCloud.length - 12}</div>}
          </div>
        )}
      </div>

      {local.length === 0 ? (
        <div className="empty-state">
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
            <div className="device-empty-filter">Nenhum item neste filtro.</div>
          ) : merged.map(e => (
            <article key={e.id} className={`device-item ${e.inCloud ? 'is-cloud' : 'is-pending'}`}>
              <div className="device-item-icon">
                {e.kind === 'photo' ? (
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="9.5" r="1.2"/><path d="M21 16l-5.2-5.2L5 21"/></svg>
                ) : (
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3z" fill="currentColor" stroke="none"/></svg>
                )}
              </div>
              <div className="device-item-body">
                <div className="device-item-name" title={e.name}>{e.name}</div>
                <div className="device-item-meta">{e.kind === 'photo' ? 'Foto' : 'Vídeo'} • {fmtBytes(e.size)} • {fmtDate(e.lastModified)}</div>
              </div>
              <div className="device-item-status">
                {e.inCloud ? (
                  <span className="cloud-badge" title="Já está salvo na nuvem">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 6 9 17l-5-5"/></svg>
                    Na nuvem
                  </span>
                ) : (
                  <span className="cloud-badge warn">Pendente</span>
                )}
              </div>
              <div className="device-item-actions">
                {!e.inCloud && (
                  <button className="btn-chip warn" onClick={() => void uploadEntry(e)} disabled={busy===e.id || busy==='all'}>
                    {busy===e.id ? 'Enviando...' : 'Salvar na nuvem'}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
