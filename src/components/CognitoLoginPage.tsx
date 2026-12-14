import React, { useState } from 'react';
import { ShieldCheck, Smartphone, KeyRound, ArrowRight, AlertCircle, Loader2, LifeBuoy } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

/**
 * Tela de entrada do sistema real. Senha e código 2FA são digitados na página segura do
 * Amazon Cognito (domínio da AWS); esta aplicação nunca recebe a senha.
 */
export const CognitoLoginPage: React.FC = () => {
  const { login, isLoading, authNotice } = useAuth();
  const [redirecting, setRedirecting] = useState(false);

  const handleLogin = () => {
    setRedirecting(true);
    login('', '');
  };

  const busy = isLoading || redirecting;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-cyan-950 text-slate-100 font-sans flex flex-col">
      <header className="w-full border-b border-slate-800/80 bg-slate-950/70 px-4 sm:px-8 py-3 flex items-center justify-between text-xs text-slate-400">
        <span className="font-semibold text-slate-300">Medicina Hiperbárica · Sistema Clínico</span>
        <span className="flex items-center gap-1.5 text-cyan-400">
          <ShieldCheck className="w-4 h-4" />
          <span>Acesso protegido com verificação em duas etapas</span>
        </span>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold font-['Outfit'] text-white">
              Entrar no sistema
            </h1>
            <p className="text-sm text-slate-300">
              Use o seu e-mail da clínica, a sua senha e o código de 6 dígitos do aplicativo autenticador no celular.
            </p>
          </div>

          {authNotice && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-amber-700/60 bg-amber-950/50 p-3 text-sm text-amber-200">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{authNotice}</span>
            </div>
          )}

          <ol className="space-y-3 text-sm text-slate-300">
            <li className="flex gap-3">
              <KeyRound className="w-5 h-5 text-cyan-400 shrink-0" />
              <span>Na próxima tela, informe e-mail e senha.</span>
            </li>
            <li className="flex gap-3">
              <Smartphone className="w-5 h-5 text-cyan-400 shrink-0" />
              <span>Abra o aplicativo autenticador e digite o código de 6 dígitos que aparece para “Clínica OHB”.</span>
            </li>
          </ol>

          <button
            type="button"
            onClick={handleLogin}
            disabled={busy}
            className="w-full min-h-[48px] rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-slate-950 font-bold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <ArrowRight className="w-5 h-5" />}
            <span>{isLoading ? 'Verificando sessão…' : 'Entrar com a conta da clínica'}</span>
          </button>

          <div className="flex items-start gap-2 text-xs text-slate-400 border-t border-slate-800 pt-4">
            <LifeBuoy className="w-4 h-4 shrink-0" />
            <span>
              Primeiro acesso, senha esquecida ou celular trocado? Veja o guia de acesso ou fale com o administrador do sistema.
            </span>
          </div>
        </div>
      </main>
    </div>
  );
};
