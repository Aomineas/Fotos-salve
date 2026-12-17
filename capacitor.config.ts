import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.fotossalve.app',
  appName: 'Fotos Salve',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    // Para desenvolvimento local com servidor na mesma rede, você pode descomentar:
    // url: 'http://SEU_IP:8787',
    // cleartext: true,
  },
  android: {
    allowMixedContent: true,
  },
};

export default config;
