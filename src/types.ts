export type MediaKind = 'photo' | 'video';

export interface MediaItem {
  id: string;
  userId: string;
  kind: MediaKind;
  name: string;
  mimeType: string;
  size: number;
  createdAt: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
}

export interface Stats {
  photosCount: number;
  videosCount: number;
  totalCount: number;
  totalBytes: number;
  storageReady?: boolean;
}

export type View = 'home' | 'photos' | 'videos' | 'library' | 'settings';

export interface UploadState {
  isUploading: boolean;
  progress: number;
  currentFile: string;
  error: string | null;
  success: string | null;
}

export interface Toast {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}
