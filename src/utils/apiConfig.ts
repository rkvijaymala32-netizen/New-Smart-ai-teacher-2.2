export interface NativeTtsPlugin {
  speak: (options: {
    text: string;
    lang?: string;
    rate?: number;
    pitch?: number;
    volume?: number;
    category?: string;
  }) => Promise<void>;
  stop: () => Promise<void>;
}

interface CapacitorWindow {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      TextToSpeech?: NativeTtsPlugin;
    };
  };
}

function getApiBase(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";
  return raw.trim().replace(/\/+$/, "");
}

export function isNativeApp(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean((window as unknown as CapacitorWindow).Capacitor?.isNativePlatform?.());
}

export function getNativeTtsPlugin(): NativeTtsPlugin | null {
  if (typeof window === "undefined") return null;
  const plugin = (window as unknown as CapacitorWindow).Capacitor?.Plugins?.TextToSpeech;
  if (plugin && typeof plugin.speak === "function" && typeof plugin.stop === "function") {
    return plugin;
  }
  return null;
}

export function hasBackendApi(): boolean {
  return !isNativeApp() || getApiBase().length > 0;
}

export function apiUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  const base = getApiBase();
  return base ? `${base}${normalized}` : normalized;
}
