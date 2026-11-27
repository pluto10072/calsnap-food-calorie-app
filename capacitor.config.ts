import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.calsnap.app',
  appName: '食刻',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  ios: {
    // Use 'never' so WKWebView renders edge-to-edge and passes accurate
    // env(safe-area-inset-top/bottom) values to .pt-safe / .pb-safe CSS
    // without causing double safe-area padding alongside viewport-fit=cover.
    contentInset: 'never',
    allowsLinkPreview: false,
  },
  android: {
    // Allow mixed content only if user explicitly points Ollama to a LAN HTTP server
    // from the https://localhost Capacitor WebView origin.
    allowMixedContent: true,
  },
  plugins: {
    // Patch window.fetch / XHR through native HTTP on iOS & Android so BYOK
    // JSON POST calls in src/services/aiVision.ts (Qwen, Zhipu, Gemini,
    // OpenAI-compatible relays, LAN Ollama) bypass WebView CORS cleanly.
    // Verified against native-bridge.js: all fetch calls in src/ are JSON POST
    // with response.text()/.ok/.status; AbortController signals are accepted
    // without throwing (native layer applies its own request timeout).
    CapacitorHttp: {
      enabled: true,
    },
    // Capacitor 8 edge-to-edge safe-area support on Android 15/16+
    SystemBars: {
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
    },
  },
};

export default config;
