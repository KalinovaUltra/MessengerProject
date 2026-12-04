import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.tgchat.app',
  appName: 'TG Chat',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
}

export default config
