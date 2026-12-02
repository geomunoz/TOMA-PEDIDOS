import React, { useState, useId } from 'react';
import { BakeryLogo } from './BakeryLogo';
import { Lock, User, Eye, EyeOff, AlertCircle, LogIn } from 'lucide-react';
import { SessionUser, loginWithGoogleSheets } from '../services/sessionAuth';

interface LoginScreenProps {
  onLoginSuccess: (user: SessionUser) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess }) => {
  const usuarioInputId = useId();
  const passwordInputId = useId();

  const [usuario, setUsuario] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const sessionUser = await loginWithGoogleSheets(usuario, password);
      onLoginSuccess(sessionUser);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Credenciales inválidas. Verifica tu usuario y contraseña.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f6f5f1] px-4 py-10 text-[#1f1e1c]">
      <div className="w-full max-w-md bg-white rounded-2xl border border-[#e3e0d8] shadow-sm p-6 sm:p-8 space-y-6">
        <div className="flex flex-col items-center text-center border-b border-[#ece9e2] pb-6">
          <BakeryLogo variant="full" size="md" showSubtitle={true} showTomaPedidos={true} />
          <h1 className="font-serif-title text-2xl font-bold text-[#1f1e1c] mt-4">
            Iniciar Sesión
          </h1>
          <p className="text-xs text-[#57534e] mt-1">
            Ingresa tus credenciales para acceder al sistema de pedidos
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor={usuarioInputId}
              className="block text-xs font-bold uppercase tracking-wider text-[#44403c]"
            >
              Usuario
            </label>
            <div className="relative">
              <input
                id={usuarioInputId}
                type="text"
                required
                autoComplete="username"
                value={usuario}
                onChange={(e) => setUsuario(e.target.value)}
                placeholder="Ingresa tu usuario"
                className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-[#faf8f5] border border-[#d6d1c7] rounded-xl focus:ring-2 focus:ring-[#6d3b47]/25 focus:border-[#6d3b47] focus:outline-none text-[#1f1e1c]"
              />
              <User className="w-4 h-4 text-[#78716c] absolute left-3 top-3" />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={passwordInputId}
              className="block text-xs font-bold uppercase tracking-wider text-[#44403c]"
            >
              Contraseña
            </label>
            <div className="relative">
              <input
                id={passwordInputId}
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Ingresa tu contraseña"
                className="w-full pl-9 pr-10 py-2.5 text-sm bg-[#faf8f5] border border-[#d6d1c7] rounded-xl focus:ring-2 focus:ring-[#6d3b47]/25 focus:border-[#6d3b47] focus:outline-none text-[#1f1e1c]"
              />
              <Lock className="w-4 h-4 text-[#78716c] absolute left-3 top-3" />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-2.5 p-1 text-[#78716c] hover:text-[#1f1e1c] cursor-pointer"
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2 text-xs text-rose-800"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3 px-4 bg-[#6d3b47] hover:bg-[#572d37] active:scale-[0.99] text-white font-bold text-sm rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Validando...</span>
              </>
            ) : (
              <>
                <LogIn className="w-4 h-4" />
                <span>Ingresar</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
