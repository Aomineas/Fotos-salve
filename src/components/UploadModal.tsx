import { useEffect, useRef, useState } from 'react';
import type { MediaKind, UploadState } from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onUpload: (files: File[], kind: MediaKind) => Promise<void>;
  defaultKind?: MediaKind;
  uploadState: UploadState;
}

export function UploadModal({ isOpen, onClose, onUpload, defaultKind = 'photo', uploadState }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [selected, setSelected] = useState<File[]>([]);
  const [kind, setKind] = useState<MediaKind>(defaultKind);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) { setSelected([]); setLocalError(null); setKind(defaultKind); }
  }, [isOpen, defaultKind]);

  if (!isOpen) return null;

  const accept = kind === 'photo' ? 'image/*' : 'video/*';
  const title = kind === 'photo' ? 'Enviar fotos' : 'Enviar vídeos';
  const hint = kind === 'photo' ? 'JPG, PNG, WEBP, GIF, HEIC e outros' : 'MP4, MOV, WEBM, MKV e outros';

  const addFiles = (fileList: FileList | File[]) => {
    const arr = Array.from(fileList);
    const filtered = arr.filter(f => kind === 'photo' ? f.type.startsWith('image/') : f.type.startsWith('video/'));
    if (filtered.length === 0) { setLocalError(`Selecione apenas arquivos de ${kind === 'photo' ? 'imagem' : 'vídeo'}.`); return; }
    setLocalError(null);
    setSelected(prev => {
      const existing = new Set(prev.map(f => `${f.name}-${f.size}`));
      const merged = [...prev];
      for (const f of filtered) { const k = `${f.name}-${f.size}`; if (!existing.has(k)) merged.push(f); }
      return merged;
    });
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault(); setDragOver(false);
    if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
  };

  const removeFile = (idx: number) => setSelected(prev => prev.filter((_, i) => i !== idx));
  const formatSize = (bytes: number) => {
    if (!bytes) return '0 B';
    const k = 1024; const sizes = ['B', 'KB', 'MB', 'GB']; const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
  };

  const submit = async () => {
    if (selected.length === 0) { setLocalError('Selecione pelo menos um arquivo.'); return; }
    setLocalError(null);
    await onUpload(selected, kind);
  };

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget && !uploadState.isUploading) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-header">
          <div>
            <span className="modal-kicker">Nuvem Fotos Salve</span>
            <h2>{title}</h2>
            <p className="modal-sub">{hint}. Seus arquivos ficam salvos com segurança na sua conta.</p>
          </div>
          <button className="icon-btn" onClick={onClose} disabled={uploadState.isUploading} aria-label="Fechar">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M6 6l12 12M18 6 6 18"/></svg>
          </button>
        </div>

        <div style={{ padding: '18px 28px 0', display: 'flex', gap: 10 }}>
          <button className={`chip ${kind === 'photo' ? 'active' : ''}`} onClick={() => { setKind('photo'); setSelected([]); }} disabled={uploadState.isUploading}>Fotos</button>
          <button className={`chip ${kind === 'video' ? 'active' : ''}`} onClick={() => { setKind('video'); setSelected([]); }} disabled={uploadState.isUploading}>Vídeos</button>
        </div>

        <div
          className={`dropzone ${dragOver ? 'dragover' : ''}`}
          onDragEnter={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={(e) => { e.preventDefault(); setDragOver(false); }}
          onDrop={handleDrop}
          onClick={() => !uploadState.isUploading && inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click(); }}
        >
          <input ref={inputRef} type="file" accept={accept} multiple hidden onChange={(e) => { if (e.target.files?.length) addFiles(e.target.files); e.target.value = ''; }} />
          <div className="dropzone-icon">
            <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 16V4m0 0 4 4m-4-4-4 4" />
              <path d="M4 20h16" />
            </svg>
          </div>
          <h3>Arraste e solte {kind === 'photo' ? 'suas fotos' : 'seus vídeos'} aqui</h3>
          <p>ou clique para escolher do seu dispositivo</p>
          <span className="btn-secondary dropzone-pick">Selecionar arquivos</span>
        </div>

        {selected.length > 0 && (
          <div className="selected-files">
            <div className="selected-files-head">
              <strong>{selected.length} arquivo{selected.length > 1 ? 's' : ''} selecionado{selected.length > 1 ? 's' : ''}</strong>
              <span>{formatSize(selected.reduce((a, f) => a + f.size, 0))} no total</span>
            </div>
            <ul className="selected-files-list">
              {selected.map((file, idx) => (
                <li key={`${file.name}-${idx}`} className="selected-file">
                  <span className="selected-file-icon">{kind === 'photo' ? '▣' : '▶'}</span>
                  <div className="selected-file-info">
                    <span className="selected-file-name" title={file.name}>{file.name}</span>
                    <span className="selected-file-size">{formatSize(file.size)}</span>
                  </div>
                  <button className="selected-file-remove" onClick={(e) => { e.stopPropagation(); removeFile(idx); }} disabled={uploadState.isUploading} aria-label="Remover">✕</button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {(localError || uploadState.error) && (
          <div className="upload-error" role="alert">{localError || uploadState.error}</div>
        )}

        {uploadState.isUploading && (
          <div className="upload-progress-wrap">
            <div className="upload-progress-bar">
              <div className="upload-progress-fill" style={{ width: `${uploadState.progress}%` }} />
            </div>
            <div className="upload-progress-text">
              Enviando {uploadState.currentIndex}/{uploadState.total} • {uploadState.progress}% {uploadState.currentFileName ? `• ${uploadState.currentFileName}` : ''}
            </div>
          </div>
        )}

        <div className="modal-footer">
          <button className="btn-secondary" onClick={onClose} disabled={uploadState.isUploading}>Cancelar</button>
          <button className="btn-primary" onClick={submit} disabled={selected.length === 0 || uploadState.isUploading}>
            {uploadState.isUploading ? 'Enviando...' : `Enviar ${selected.length > 0 ? `(${selected.length})` : ''}`}
          </button>
        </div>
      </div>
    </div>
  );
}
