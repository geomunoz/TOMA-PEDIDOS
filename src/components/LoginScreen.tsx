import React, { useState, useId } from 'react';
import { BakeryLogo } from './BakeryLogo';
import { AppBackground } from './AppBackground';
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
    <div className="relative min-h-screen flex items-center justify-center px-3 sm:px-4 py-6 sm:py-10 text-[#1a1826]">
      <AppBackground variant="login" />

      <div className="w-full max-w-md bg-white/92 backdrop-blur-lg rounded-2xl border border-[#cfcbe0] shadow-xl p-5 sm:p-8 space-y-5 sm:space-y-6">
        <div className="flex flex-col items-center text-center border-b border-[#e7e5f2] pb-5 sm:pb-6">
          <BakeryLogo variant="full" size="md" showSubtitle={true} showTomaPedidos={true} />
          <h1 className="font-serif-title text-2xl font-bold text-[#1a1826] mt-4">
            Iniciar Sesión
          </h1>
          <p className="text-xs text-[#3e3a52] mt-1">
            Ingresa tus credenciales para acceder al sistema de pedidos
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor={usuarioInputId}
              className="block text-xs font-bold uppercase tracking-wider text-[#1a1826]"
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
                className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm bg-[#f7f6fc] border border-[#cfcbe0] rounded-xl focus:ring-2 focus:ring-[#6d28a6]/25 focus:border-[#6d28a6] focus:outline-none text-[#1a1826]"
              />
              <User className="w-4 h-4 text-[#544f69] absolute left-3 top-3.5" />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={passwordInputId}
              className="block text-xs font-bold uppercase tracking-wider text-[#1a1826]"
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
                className="w-full min-h-[44px] pl-10 pr-12 py-2.5 text-sm bg-[#f7f6fc] border border-[#cfcbe0] rounded-xl focus:ring-2 focus:ring-[#6d28a6]/25 focus:border-[#6d28a6] focus:outline-none text-[#1a1826]"
              />
              <Lock className="w-4 h-4 text-[#544f69] absolute left-3 top-3.5" />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-1 top-1 min-w-[40px] min-h-[40px] flex items-center justify-center text-[#544f69] hover:text-[#1a1826] cursor-pointer rounded-lg"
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
              className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2 text-xs text-rose-900"
            >
              <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full min-h-[48px] py-3 px-4 bg-[#6d28a6] hover:bg-[#561e85] active:scale-[0.99] text-white font-bold text-sm rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shadow-sm"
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
