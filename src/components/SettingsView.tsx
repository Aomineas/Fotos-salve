import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import type { User, Stats } from '../types';
import { APP_VERSION, checkForUpdate, clearDismissedVersion, type UpdateInfo } from '../update';

interface Props {
  user: User;
  stats: Stats;
  onUserUpdate: (user: User) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  onLogout: () => void;
  onUpdateFound?: (info: UpdateInfo) => void;
}

function fmtBytes(bytes: number) {
  if (!bytes) return '0 B';
  const k = 1024; const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function IconLogout() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>;
}

export function SettingsView({ user, stats, onUserUpdate, onNotify, onLogout, onUpdateFound }: Props) {
  const [name, setName] = useState(user.name);
  const [picture, setPicture] = useState(user.picture || '');
  const [saving, setSaving] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<UpdateInfo | null>(null);
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'updated' | 'available' | 'error'>('idle');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setName(user.name); setPicture(user.picture || ''); }, [user.name, user.picture]);

  useEffect(() => {
    let dead = false;
    (async () => {
      const r = await checkForUpdate(false);
      if (dead) return;
      if (r.update) { setAvailableUpdate(r.update); setUpdateStatus('available'); }
      else if (!r.error) { setUpdateStatus('updated'); }
    })();
    return () => { dead = true; };
  }, []);

  const initials = useMemo(() => {
    const base = (name || user.name || 'U').trim();
    const parts = base.split(/\s+/).filter(Boolean);
    return ((parts[0]?.[0] || 'U') + (parts[1]?.[0] || '')).toUpperCase();
  }, [name, user.name]);

  const hasChanges = name.trim() !== (user.name || '').trim() || (picture || '') !== (user.picture || '');

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2) { onNotify('error', 'O nome precisa ter pelo menos 2 caracteres.'); return; }
    setSaving(true);
    try {
      let picturePayload: string | null | undefined = undefined;
      if ((picture || '') !== (user.picture || '')) picturePayload = picture ? picture : null;
      const res = await api.updateProfile(cleanName, picturePayload);
      onUserUpdate(res.user);
      onNotify('success', 'Perfil atualizado com sucesso.');
    } catch (err: any) {
      onNotify('error', err?.message || 'Não foi possível salvar o perfil.');
    } finally {
      setSaving(false);
    }
  }

  function handlePickPhoto() { fileRef.current?.click(); }

  function handlePhotoFile(file?: File | null) {
    if (!file) return;
    if (!file.type.startsWith('image/')) { onNotify('error', 'Escolha uma imagem válida.'); return; }
    if (file.size > 2.5 * 1024 * 1024) { onNotify('error', 'A foto deve ter no máximo 2,5 MB.'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      if (!result.startsWith('data:image/')) { onNotify('error', 'Não foi possível ler a imagem.'); return; }
      setPicture(result);
    };
    reader.onerror = () => onNotify('error', 'Falha ao ler a imagem.');
    reader.readAsDataURL(file);
  }

  async function handleCheckUpdate() {
    setCheckingUpdate(true);
    try {
      clearDismissedVersion();
      const r = await checkForUpdate(true);
      if (r.update) {
        setAvailableUpdate(r.update);
        setUpdateStatus('available');
        onNotify('info', `Nova versão disponível: ${r.update.version}.`);
        onUpdateFound?.(r.update);
      } else if (r.error) {
        setUpdateStatus('error');
        onNotify('error', r.error);
      } else {
        setAvailableUpdate(null);
        setUpdateStatus('updated');
        onNotify('success', `Você já está na versão mais recente (v${APP_VERSION}).`);
      }
    } finally {
      setCheckingUpdate(false);
    }
  }

  function handleDownloadUpdate() {
    const url = availableUpdate?.url || '/downloads/Fotos-Salve.apk';
    const a = document.createElement('a');
    a.href = url;
    a.download = '';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  const totalLimit = 50 * 1024 * 1024 * 1024;
  const usedPercent = Math.min(100, Math.max(0, (stats.totalBytes / totalLimit) * 100));

  return (
    <div className="content view-settings">
      <div className="page-header">
        <div>
          <p className="page-kicker">Conta</p>
          <h1>Perfil &amp; Configurações</h1>
          <p className="page-sub">Gerencie seu perfil, veja seu espaço e mantenha o app atualizado.</p>
        </div>
        <div className="profile-badge">
          <span className="profile-badge-dot" />
          Conta ativa
        </div>
      </div>

      <div className="settings-grid settings-grid-pro">
        <section className="settings-card settings-card-profile">
          <div className="settings-card-head">
            <div className="settings-card-icon">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M20 21a8 8 0 0 0-16 0"/><circle cx="12" cy="7" r="4"/></svg>
            </div>
            <div>
              <h2>Seu perfil</h2>
              <p>Personalize como você aparece no Fotos Salve.</p>
            </div>
          </div>

          <div className="profile-hero">
            <div className="profile-hero-glow" aria-hidden="true" />
            <div className="profile-hero-main">
              <button type="button" className="profile-avatar-btn" onClick={handlePickPhoto} title="Trocar foto de perfil" aria-label="Trocar foto de perfil">
                <span className="profile-avatar-ring">
                  <span className="profile-avatar-core">
                    {picture ? <img src={picture} alt={name || user.name} className="profile-avatar-img" /> : <span className="profile-avatar-fallback">{initials}</span>}
                  </span>
                </span>
                <span className="profile-avatar-camera">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
                </span>
                <span className="profile-avatar-pulse" aria-hidden="true" />
              </button>
              <div className="profile-hero-info">
                <p className="profile-hero-name">{name.trim() || user.name || 'Seu nome'}</p>
                <p className="profile-hero-email">{user.email}</p>
                <div className="profile-hero-tags">
                  <span className="profile-tag">Nuvem pessoal</span>
                  <span className="profile-tag muted">Privado</span>
                </div>
              </div>
            </div>
            <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => { handlePhotoFile(e.target.files?.[0]); e.currentTarget.value = ''; }} />
            <div className="profile-hero-actions">
              <button type="button" className="btn-soft" onClick={handlePickPhoto}>Trocar foto</button>
              {picture ? <button type="button" className="btn-soft" onClick={() => setPicture('')}>Remover foto</button> : null}
              <span className="profile-hero-hint">PNG ou JPG, até 2,5 MB.</span>
            </div>
          </div>

          <form className="profile-form" onSubmit={handleSaveProfile}>
            <label className="profile-field">
              <span className="profile-label">Nome</span>
              <div className="profile-input-wrap">
                <span className="profile-input-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M20 21a8 8 0 0 0-16 0"/><circle cx="12" cy="7" r="4"/></svg>
                </span>
                <input className="profile-input" type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Seu nome" maxLength={60} autoComplete="name" />
              </div>
            </label>
            <label className="profile-field">
              <span className="profile-label">E-mail</span>
              <div className="profile-input-wrap readonly">
                <span className="profile-input-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 4h16v16H4z" fill="none" stroke="none"/><path d="M4 6h16v12H4z"/><path d="m22 6-10 7L2 6"/></svg>
                </span>
                <input className="profile-input" type="email" value={user.email} readOnly disabled />
              </div>
              <span className="profile-field-hint">O e-mail da conta não pode ser alterado aqui.</span>
            </label>

            <div className="settings-actions profile-actions">
              <button type="submit" className={`btn-primary ${hasChanges ? 'btn-glow' : ''}`} disabled={saving || !hasChanges}>
                {saving ? 'Salvando...' : 'Salvar alterações'}
              </button>
              {!hasChanges && <span className="settings-note-inline">Tudo salvo.</span>}
            </div>
          </form>
        </section>

        <section className="settings-card">
          <div className="settings-card-head">
            <div className="settings-card-icon">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><ellipse cx="12" cy="5" rx="8" ry="2.5"/><path d="M4 5v7c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5V5"/><path d="M4 12v7c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5v-7"/></svg>
            </div>
            <div>
              <h2>Armazenamento</h2>
              <p>Veja o espaço usado pelas suas mídias na nuvem.</p>
            </div>
          </div>
          <div className="storage-used">
            <span className="storage-used-number">{fmtBytes(stats.totalBytes)}</span>
            <span className="storage-used-label">usados na nuvem</span>
          </div>
          <p className="storage-detail">
            Fotos: {stats.photosCount} ({fmtBytes(stats.photoBytes)}) • Vídeos: {stats.videosCount} ({fmtBytes(stats.videoBytes)})
          </p>
          <p className="storage-detail">Total: {stats.totalCount} {stats.totalCount === 1 ? 'item' : 'itens'}</p>
          <div className="storage-bar-wrap">
            <div className="storage-bar">
              <div className="storage-bar-fill" style={{ width: `${Math.min(100, Math.max(usedPercent > 0 ? 2 : 0, usedPercent))}%` }} />
            </div>
            <div className="storage-bar-labels">
              <span>0</span><span>50 GB por conta</span>
            </div>
          </div>
        </section>

        <section className="settings-card">
          <div className="settings-card-head">
            <div className="settings-card-icon">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 2v4"/><path d="m6.3 6.3 2.8 2.8"/><path d="M2 12h4"/><path d="m6.3 17.7 2.8-2.8"/><path d="M12 22v-4"/><path d="m17.7 17.7-2.8-2.8"/><path d="M22 12h-4"/><path d="m17.7 6.3-2.8 2.8"/></svg>
            </div>
            <div>
              <h2>Conta e sessão</h2>
              <p>Você está conectado neste dispositivo.</p>
            </div>
          </div>
          <div className="settings-account">
            <div className="settings-account-avatar">
              {user.picture ? <img src={user.picture} alt={user.name} className="profile-avatar-img" /> : <span className="profile-avatar-fallback">{initials}</span>}
            </div>
            <div>
              <strong>{user.name}</strong>
              <p className="muted">{user.email}</p>
            </div>
          </div>
          <div className="settings-actions">
            <button className="btn-danger-soft" onClick={onLogout}><IconLogout /> <span>Sair da conta</span></button>
          </div>
        </section>

        <section className="settings-card">
          <div className="settings-card-head">
            <div className="settings-card-icon">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
            </div>
            <div>
              <h2>Sobre e atualizações</h2>
              <p>Mantenha seu Fotos Salve sempre na versão mais recente.</p>
            </div>
          </div>

          <div className="update-status-card">
            <div className="update-status-row">
              <div className="update-status-info">
                <span className="update-status-label">Versão instalada</span>
                <span className="update-status-version">v{APP_VERSION}</span>
              </div>
              <span className={`update-status-pill ${updateStatus === 'available' ? 'warn' : updateStatus === 'updated' ? 'ok' : updateStatus === 'error' ? 'err' : 'idle'}`}>
                {updateStatus === 'available' ? `Atualização disponível${availableUpdate?.version ? ` (v${availableUpdate.version})` : ''}` :
                 updateStatus === 'updated' ? 'App atualizado' :
                 updateStatus === 'error' ? 'Falha ao verificar' :
                 'Toque em verificar'}
              </span>
            </div>

            {availableUpdate && (
              <div className="update-available-note">
                <strong>Nova versão v{availableUpdate.version}</strong>
                <span>{availableUpdate.notes || 'Uma nova versão está pronta para download.'}</span>
              </div>
            )}

            <div className="update-actions">
              <button type="button" className="btn-primary" onClick={handleCheckUpdate} disabled={checkingUpdate}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0}}>
                  <path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/>
                </svg>
                <span>{checkingUpdate ? 'Verificando...' : 'Verificar atualização'}</span>
              </button>
              <button type="button" className="btn-soft btn-download-update" onClick={handleDownloadUpdate} title="Baixar o APK da atualização">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0}}>
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
                </svg>
                <span>Baixar nova atualização</span>
              </button>
            </div>
            <p className="update-actions-hint">Verifique se há uma versão nova e, se houver, baixe o APK pelo botão ao lado.</p>
          </div>

          <p className="muted" style={{ lineHeight: 1.8, marginTop: 14 }}>
            O Fotos Salve guarda suas fotos e vídeos em uma nuvem pessoal segura. Suas mídias são privadas e só você tem acesso pela sua conta.
          </p>
        </section>
      </div>
    </div>
  );
}
