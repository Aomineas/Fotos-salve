import { useState } from 'react';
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

export function SettingsView({ user, stats, onUserUpdate, onNotify, onLogout, onUpdateFound }: Props) {
  const [name, setName] = useState(user.name);
  const [savingName, setSavingName] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setSavingName(true);
    try {
      const res = await api.updateMe(trimmed);
      onUserUpdate(res.user);
      onNotify('success', 'Nome atualizado.');
    } catch (err: any) {
      onNotify('error', err.message || 'Erro ao atualizar nome.');
    } finally {
      setSavingName(false);
    }
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    try {
      clearDismissedVersion();
      const r = await checkForUpdate({ force: true });
      if (r.update) {
        onNotify('info', `Nova versão ${r.update.version} disponível.`);
        onUpdateFound?.(r.update);
      } else if (r.latest) {
        onNotify('success', `Você já está na versão mais recente (${APP_VERSION}).`);
      } else {
        onNotify('error', r.error || 'Não foi possível verificar agora.');
      }
    } finally {
      setCheckingUpdate(false);
    }
  };

  const pctPhotos = stats.totalBytes > 0 ? Math.round((stats.photoBytes / stats.totalBytes) * 100) : 0;
  const pctVideos = stats.totalBytes > 0 ? 100 - pctPhotos : 0;

  return (
    <div className="view settings-view">
      <div className="view-header">
        <div>
          <h1>Configurações</h1>
          <p className="view-sub">Gerencie sua conta e veja o uso do seu espaço.</p>
        </div>
      </div>

      <div className="settings-grid">
        <section className="settings-card">
          <h2>Perfil</h2>
          <p className="settings-card-sub">Informações da sua conta no Fotos Salve.</p>
          <form className="settings-form" onSubmit={saveName}>
            <label className="field">
              <span>Nome</span>
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
            </label>
            <label className="field">
              <span>E-mail</span>
              <input value={user.email} disabled />
            </label>
            <div className="settings-actions">
              <button type="submit" className="btn-primary" disabled={savingName || !name.trim()}>
                {savingName ? 'Salvando...' : 'Salvar nome'}
              </button>
            </div>
          </form>
        </section>

        <section className="settings-card">
          <h2>Armazenamento</h2>
          <p className="settings-card-sub">Suas fotos e vídeos ficam salvos com segurança na sua conta.</p>
          <div className="storage-block">
            <div className="storage-nums">
              <span className="storage-used">{fmtBytes(stats.totalBytes)}</span>
              <span className="storage-total">usados</span>
            </div>
            <div className="storage-bar big">
              <div className="storage-fill photo" style={{ width: `${pctPhotos}%` }} />
              <div className="storage-fill video" style={{ width: `${pctVideos}%`, background: 'linear-gradient(90deg, #a78bfa, #f472b6)' }} />
            </div>
            <div className="storage-legend">
              <span className="legend-item"><span className="dot photo" /> Fotos: {stats.photosCount} ({fmtBytes(stats.photoBytes)})</span>
              <span className="legend-item"><span className="dot video" /> Vídeos: {stats.videosCount} ({fmtBytes(stats.videoBytes)})</span>
            </div>
            <div className="storage-total-row">
              <span>Total</span>
              <strong>{stats.totalCount} itens</strong>
            </div>
          </div>
        </section>

        <section className="settings-card">
          <h2>Conta e sessão</h2>
          <p className="settings-card-sub">Você está conectado neste dispositivo.</p>
          <div className="account-row">
            <div className="account-avatar">{(user.name || user.email || '?').charAt(0).toUpperCase()}</div>
            <div className="account-meta">
              <span className="account-name">{user.name}</span>
              <span className="account-email">{user.email}</span>
            </div>
          </div>

          <div className="settings-actions" style={{ marginTop: 18 }}>
            <button type="button" className="btn-secondary" onClick={onLogout}>Sair da conta</button>
          </div>
        </section>

        <section className="settings-card">
          <h2>Sobre o Fotos Salve</h2>
          <p className="settings-card-sub">Seu app de fotos e vídeos, simples e seguro.</p>
          <ul className="about-list">
            <li><span className="about-k">App</span><span className="about-v">Fotos Salve</span></li>
            <li><span className="about-k">Versão</span><span className="about-v">{APP_VERSION} (Android)</span></li>
            <li><span className="about-k">Fotos</span><span className="about-v">{stats.photosCount}</span></li>
            <li><span className="about-k">Vídeos</span><span className="about-v">{stats.videosCount}</span></li>
          </ul>
          <p className="about-note">Suas mídias são sincronizadas automaticamente para sua conta, para você acessar com segurança.</p>
          <div className="about-links">
            <a className="about-link" href="/privacy.html" target="_blank" rel="noreferrer">Política de Privacidade</a>
            <a className="about-link" href="/terms.html" target="_blank" rel="noreferrer">Termos de Serviço</a>
          </div>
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
