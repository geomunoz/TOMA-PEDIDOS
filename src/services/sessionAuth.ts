export type UserRole = 'admin' | 'vendedor' | 'produccion';

export interface SessionUser {
  usuario: string;
  nombre: string;
  rol: UserRole;
}

export const LOGIN_WEBHOOK_URL =
  import.meta.env.VITE_LOGIN_WEBHOOK_URL ||
  'https://script.google.com/macros/s/AKfycbzbpVl11ZEe2VcSiDuQdpTjJV4v5X2jdB_XsW0eBaQsP-NEJzdf-JhA7q2bM_jealIm1A/exec';

export const SESSION_STORAGE_KEY = 'vina_dulce_user_session';

export function getStoredSession(): SessionUser | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SessionUser>;
    if (
      typeof parsed.usuario === 'string' &&
      parsed.usuario.trim() !== '' &&
      typeof parsed.nombre === 'string' &&
      parsed.nombre.trim() !== '' &&
      (parsed.rol === 'admin' || parsed.rol === 'vendedor' || parsed.rol === 'produccion')
    ) {
      return {
        usuario: parsed.usuario.trim(),
        nombre: parsed.nombre.trim(),
        rol: parsed.rol,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredSession(user: SessionUser): void {
  const safeUser: SessionUser = {
    usuario: user.usuario,
    nombre: user.nombre,
    rol: user.rol,
  };
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(safeUser));
}

export function clearStoredSession(): void {
  localStorage.removeItem(SESSION_STORAGE_KEY);
}

interface LoginResponsePayload {
  status?: string;
  message?: string;
  usuario?: string;
  nombre?: string;
  rol?: string;
  user?: {
    usuario?: string;
    nombre?: string;
    rol?: string;
  };
  data?: {
    usuario?: string;
    nombre?: string;
    rol?: string;
  };
}

export async function loginWithGoogleSheets(
  usuario: string,
  password: string
): Promise<SessionUser> {
  const cleanUser = usuario.trim();
  if (!cleanUser || !password) {
    throw new Error('Ingresa tu usuario y contraseña.');
  }

  let res: Response;
  try {
    res = await fetch(LOGIN_WEBHOOK_URL, {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'login',
        usuario: cleanUser,
        password,
      }),
    });
  } catch {
    throw new Error(
      'No se pudo conectar con el servicio de validación. Verifica que el script esté implementado con acceso para "Cualquier usuario".'
    );
  }

  let payload: LoginResponsePayload;
  try {
    payload = (await res.json()) as LoginResponsePayload;
  } catch {
    throw new Error('Credenciales inválidas o respuesta no válida del servidor.');
  }

  if (!res.ok || payload?.status !== 'success') {
    throw new Error(
      payload?.message || 'Credenciales inválidas. Usuario o contraseña incorrectos.'
    );
  }

  const userSource = payload.user || payload.data || payload;
  const normalizedRole = String(userSource.rol || '')
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const resolvedRole: UserRole =
    normalizedRole === 'admin'
      ? 'admin'
      : normalizedRole === 'produccion'
        ? 'produccion'
        : 'vendedor';

  const sessionUser: SessionUser = {
    usuario: String(userSource.usuario || cleanUser).trim(),
    nombre: String(userSource.nombre || userSource.usuario || cleanUser).trim(),
    rol: resolvedRole,
  };

  saveStoredSession(sessionUser);
  return sessionUser;
}
