export function resolveApiUrl(path: string, baseUrl?: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const trimmedBase = (baseUrl ?? '').trim().replace(/\/+$/, '');
  if (!trimmedBase) {
    return normalizedPath;
  }
  return `${trimmedBase}${normalizedPath}`;
}

export function getConfiguredApiBaseUrl(): string {
  const envBase =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_API_BASE_URL as string | undefined)
      : undefined;
  return (envBase ?? '').trim();
}

export function apiUrl(path: string): string {
  return resolveApiUrl(path, getConfiguredApiBaseUrl());
}

export function isLocalNativeWebView(params: {
  protocol?: string;
  hostname?: string;
  port?: string;
  hasNativeBridge?: boolean;
  configuredBaseUrl?: string;
}): boolean {
  if ((params.configuredBaseUrl ?? '').trim().length > 0) {
    return false;
  }
  const protocol = (params.protocol ?? '').toLowerCase();
  const hostname = (params.hostname ?? '').toLowerCase();
  const port = (params.port ?? '').trim();
  if (protocol === 'capacitor:' || protocol === 'file:') {
    return true;
  }
  if (protocol === 'https:' && (hostname === 'localhost' || hostname === '127.0.0.1') && !port) {
    return true;
  }
  return Boolean(params.hasNativeBridge) && (hostname === 'localhost' || hostname === '127.0.0.1');
}

export function isStandaloneNativeWithoutApi(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  const hasNativeBridge = typeof cap?.isNativePlatform === 'function' ? Boolean(cap.isNativePlatform()) : false;
  return isLocalNativeWebView({
    protocol: window.location?.protocol,
    hostname: window.location?.hostname,
    port: window.location?.port,
    hasNativeBridge,
    configuredBaseUrl: getConfiguredApiBaseUrl(),
  });
}
