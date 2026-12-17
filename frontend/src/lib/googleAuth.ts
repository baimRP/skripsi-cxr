import type { GoogleUserProfile } from '../types';

export const GOOGLE_OAUTH_SCOPES =
  'openid email profile https://www.googleapis.com/auth/drive.file';

export interface GoogleTokenResult {
  accessToken: string;
  expiresAt: number;
}

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: GoogleTokenResponse) => void;
            error_callback?: (error: { type?: string; message?: string }) => void;
          }) => GoogleTokenClient;
          revoke: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

export function getGoogleClientId(): string {
  return (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
}

async function waitForGoogleIdentityScript(timeoutMs = 8000): Promise<void> {
  if (window.google?.accounts?.oauth2) return;

  const started = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      if (window.google?.accounts?.oauth2) {
        resolve();
        return;
      }
      if (Date.now() - started >= timeoutMs) {
        reject(
          new Error(
            'Layanan Google Identity Services gagal dimuat. Periksa koneksi internet Anda lalu muat ulang halaman.'
          )
        );
        return;
      }
      window.setTimeout(check, 120);
    };
    check();
  });
}

export async function requestGoogleAccessToken(
  prompt: 'consent' | 'select_account' | '' = 'select_account'
): Promise<GoogleTokenResult> {
  const clientId = getGoogleClientId();
  if (!clientId) {
    throw new Error(
      'VITE_GOOGLE_CLIENT_ID belum dikonfigurasi pada berkas frontend/.env.'
    );
  }

  await waitForGoogleIdentityScript();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google OAuth2 client tidak tersedia.');
  }

  return new Promise<GoogleTokenResult>((resolve, reject) => {
    const tokenClient = oauth2.initTokenClient({
      client_id: clientId,
      scope: GOOGLE_OAUTH_SCOPES,
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(
            new Error(
              response.error_description ||
                response.error ||
                'Otorisasi akun Google dibatalkan atau gagal.'
            )
          );
          return;
        }
        const expiresInSec = Number(response.expires_in || 3600);
        // Reserve 60s safety margin before actual expiry
        const expiresAt = Date.now() + Math.max(60, expiresInSec - 60) * 1000;
        resolve({
          accessToken: response.access_token,
          expiresAt,
        });
      },
      error_callback: (err) => {
        if (err.type === 'popup_closed') {
          reject(new Error('Jendela login Google ditutup sebelum proses selesai.'));
        } else if (err.type === 'popup_failed_to_open') {
          reject(
            new Error(
              'Popup login Google diblokir oleh browser. Izinkan popup untuk situs ini lalu coba lagi.'
            )
          );
        } else {
          reject(new Error(err.message || 'Gagal membuka autentikasi Google.'));
        }
      },
    });

    tokenClient.requestAccessToken({ prompt });
  });
}

export async function fetchGoogleUserProfile(accessToken: string): Promise<GoogleUserProfile> {
  const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Gagal memuat profil pengguna Google (HTTP ${response.status}).`);
  }

  const data = (await response.json()) as Partial<GoogleUserProfile>;
  if (!data.email || !data.name) {
    throw new Error('Data profil akun Google tidak lengkap.');
  }

  return {
    sub: data.sub || data.email,
    name: data.name,
    email: data.email,
    picture: data.picture,
  };
}

export function revokeGoogleToken(accessToken: string): void {
  try {
    window.google?.accounts?.oauth2?.revoke(accessToken, () => {});
  } catch {
    // Ignore revoke errors on logout
  }
}
