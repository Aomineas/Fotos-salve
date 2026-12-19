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
  const [savingProfile, setSavingProfile] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(user.picture || null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setName(user.name); setAvatarPreview(user.picture || null); }, [user.name, user.picture]);

  const initials = useMemo(() => (name || user.name || 'U').trim().slice(0, 1).toUpperCase(), [name, user.name]);
  const hasChanges = name.trim() !== user.name || !!avatarFile;

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2) { onNotify('error', 'Nome muito curto.'); return; }
    setSavingProfile(true);
    try {
      let picturePayload: string | undefined;
      if (avatarFile) {
        picturePayload = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const img = new Image();
            img.onload = () => {
              const canvas = document.createElement('canvas');
              const size = 256;
              canvas.width = size; canvas.height = size;
              const ctx = canvas.getContext('2d')!;
              const scale = Math.max(size / img.width, size / img.height);
              const w = img.width * scale; const h = img.height * scale;
              ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
              resolve(canvas.toDataURL('image/jpeg', 0.86));
            };
            img.onerror = () => reject(new Error('Falha ao ler imagem.'));
            img.src = String(reader.result || '');
          };
          reader.onerror = () => reject(new Error('Falha ao ler arquivo.'));
          reader.readAsDataURL(avatarFile);
        });
      }
      const r = await api.updateProfile({ name: cleanName, picture: picturePayload });
      onUserUpdate(r.user);
      setAvatarFile(null);
      onNotify('success', 'Perfil atualizado com sucesso.');
    } catch (err: any) {
      onNotify('error', err.message || 'Erro ao salvar perfil.');
    } finally {
      setSavingProfile(false);
    }
  }

  function pickAvatar(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!f.type.startsWith('image/')) { onNotify('error', 'Escolha uma imagem válida.'); return; }
    if (f.size > 8 * 1024 * 1024) { onNotify('error', 'Imagem muito grande (máx. 8 MB).'); return; }
    setAvatarFile(f);
    const url = URL.createObjectURL(f);
    setAvatarPreview(url);
  }

  async function handleCheckUpdate() {
    setCheckingUpdate(true);
    try {
      clearDismissedVersion();
      const r = await checkForUpdate({ force: true });
      if (r.update) {
        onNotify('info', `Nova versão disponível: ${r.update.version}.`);
        onUpdateFound?.(r.update);
      } else if (r.latest) {
        onNotify('success', 'Você já está na versão mais recente.');
      } else if (r.error) {
        onNotify('error', r.error);
      } else {
        onNotify('info', 'Nenhuma atualização encontrada.');
      }
    } finally {
      setCheckingUpdate(false);
    }
  }

  return (
    <div className="view settings-view">
      <div className="view-head">
        <div>
          <p className="eyebrow">Sua conta</p>
          <h1>Configurações</h1>
          <p className="view-sub">Gerencie seu perfil e veja o uso do seu espaço.</p>
        </div>
      </div>

      <div className="settings-layout">
        <section className="settings-card settings-card-profile" aria-label="Perfil">
          <div className="settings-card-head profile-head">
            <div className="settings-card-icon">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M20 21a8 8 0 0 0-16 0"/><circle cx="12" cy="7" r="4"/></svg>
            </div>
            <div>
              <h2>Perfil</h2>
              <p>Personalize como você aparece no Fotos Salve.</p>
            </div>
          </div>

          <div className="profile-hero">
            <div className="profile-hero-glow" aria-hidden="true" />
            <div className="profile-hero-main">
              <button type="button" className="profile-avatar-btn" onClick={() => fileRef.current?.click()} aria-label="Trocar foto de perfil" title="Trocar foto">
                <span className="profile-avatar-ring">
                  <span className="profile-avatar-core">
                    {avatarPreview ? <img src={avatarPreview} alt="Foto de perfil" /> : <span className="profile-avatar-fallback">{initials}</span>}
                  </span>
                </span>
                <span className="profile-avatar-camera">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
                </span>
                <span className="profile-avatar-pulse" aria-hidden="true" />
              </button>
              <input ref={fileRef} type="file" accept="image/*" className="sr-only" onChange={pickAvatar} />

              <div className="profile-hero-info">
                <p className="profile-hero-label">Seu perfil</p>
                <h3 className="profile-hero-name">{name.trim() || user.name || 'Seu nome'}</h3>
                <p className="profile-hero-email">{user.email}</p>
                <div className="profile-hero-badges">
                  <span className="profile-badge ok">Conta ativa</span>
                  <span className="profile-badge muted">Nuvem sincronizada</span>
                </div>
              </div>
            </div>
            <p className="profile-hero-hint">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" style={{verticalAlign:'-2px'}}><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
              {' '}Toque na foto para alterar. Use um nome fácil de reconhecer.
            </p>
          </div>

          <form className="profile-form" onSubmit={handleSaveProfile}>
            <label className={`profile-field ${name.trim() ? 'filled' : ''}`}>
              <span className="profile-field-label">Nome de exibição</span>
              <div className="profile-input-wrap">
                <span className="profile-input-icon" aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M20 21a8 8 0 0 0-16 0"/><circle cx="12" cy="7" r="4"/></svg>
                </span>
                <input
                  className="profile-input"
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Como você quer ser chamado"
                  maxLength={60}
                  autoComplete="name"
                />
                <span className="profile-input-count">{name.trim().length}/60</span>
              </div>
            </label>

            <div className="profile-form-footer">
              <p className="profile-form-note">Seu e-mail de acesso: <strong>{user.email}</strong></p>
              <div className="settings-actions">
                <button type="submit" className={`btn-primary btn-glow ${hasChanges ? '' : 'btn-idle'}`} disabled={savingProfile || !hasChanges}>
                  {savingProfile ? 'Salvando...' : (hasChanges ? 'Salvar alterações' : 'Salvo')}
                </button>
              </div>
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
              <p>Suas fotos e vídeos ficam salvos com segurança na sua conta.</p>
            </div>
          </div>
          <div className="storage-block">
            <div className="storage-numbers">
              <span className="storage-used">{fmtBytes(stats.totalBytes)}</span>
              <span className="storage-label"> usados</span>
            </div>
            <p className="storage-detail">
              Fotos: {stats.photosCount} ({fmtBytes(stats.photoBytes)}) &bull; Vídeos: {stats.videosCount} ({fmtBytes(stats.videoBytes)})
            </p>
            <p className="storage-detail">Total: {stats.totalCount} {stats.totalCount === 1 ? 'item' : 'itens'}</p>
            <div className="storage-bar-wrap">
              <div className="storage-bar">
                <div className="storage-bar-fill" style={{ width: `${Math.min(100, Math.max(2, (stats.totalBytes / (50 * 1024 * 1024 * 1024)) * 100))}%` }} />
              </div>
              <div className="storage-bar-labels">
                <span>0</span><span>50 GB por conta</span>
              </div>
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
              <h2>Sobre o Fotos Salve</h2>
              <p>Versão atual do aplicativo: <strong>v{APP_VERSION}</strong></p>
            </div>
          </div>
          <p className="muted" style={{ lineHeight: 1.8 }}>
            O Fotos Salve guarda suas fotos e vídeos em uma nuvem pessoal segura. Suas mídias são privadas e só você tem acesso pela sua conta.
          </p>
          <div className="settings-actions" style={{ marginTop: 14 }}>
            <button type="button" className="btn-primary" onClick={handleCheckUpdate} disabled={checkingUpdate}>
              {checkingUpdate ? 'Verificando...' : 'Verificar atualização'}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
