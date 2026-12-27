import axios, { AxiosError } from 'axios';
import { useAuthStore } from '@/store/auth.store';

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  withCredentials: true, // sends the httpOnly refresh cookie on /auth/refresh
});

apiClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshInFlight: Promise<string | null> | null = null;

apiClient.interceptors.response.use(
  (res) => res,
  async (error: AxiosError<{ code?: string }>) => {
    const original = error.config;
    const isExpired = error.response?.status === 401 && error.response.data?.code === 'TOKEN_EXPIRED';

    if (isExpired && original && !(original as { _retried?: boolean })._retried) {
      (original as { _retried?: boolean })._retried = true;

      // Coalesce concurrent 401s into a single /refresh call.
      refreshInFlight ??= refreshAccessToken();
      const newToken = await refreshInFlight;
      refreshInFlight = null;

      if (newToken) {
        original.headers = original.headers ?? {};
        original.headers.Authorization = `Bearer ${newToken}`;
        return apiClient(original);
      }

      useAuthStore.getState().clear();
    }

    return Promise.reject(error);
  }
);

async function refreshAccessToken(): Promise<string | null> {
  try {
    const { data } = await axios.post<{ accessToken: string }>(
      `${import.meta.env.VITE_API_BASE_URL}/auth/refresh`,
      {},
      { withCredentials: true }
    );
    useAuthStore.getState().setAccessToken(data.accessToken);
    return data.accessToken;
  } catch {
    return null;
  }
}

/**
 * Render's free tier sleeps after ~15 min idle and takes up to a minute to wake.
 * Polls /health until the backend answers (never gives up), shared by every caller.
 */
let awake: Promise<void> | null = null;
export function waitForServer(): Promise<void> {
  awake ??= (async () => {
    for (;;) {
      try {
        await axios.get(`${import.meta.env.VITE_API_BASE_URL}/health`, { timeout: 10000 });
        return;
      } catch {
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  })();
  return awake;
}
