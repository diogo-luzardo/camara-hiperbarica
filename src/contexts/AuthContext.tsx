import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { User, UserRole, Permission, RoleConfig } from '../types/auth';
import { MOCK_USERS, ROLE_CONFIGS, VIEW_ROLE_MAPPING, ALL_PERMISSIONS } from '../utils/rbac';
import { AUTH_MODE, AuthMode, IDLE_TIMEOUT_MS } from '../config/appMode';
import { apiJson, onUnauthorized, redirectToLogin, redirectToLogout, SessionExpiredError } from '../services/apiClient';

type AppView = 'pacientes' | 'agendamentos' | 'acervo' | 'financeiro' | 'arquitetura';

interface AuthContextType {
  user: User | null;
  role: UserRole;
  /** "cognito" = login real; "demo" = dados fictícios e login simulado */
  authMode: AuthMode;
  isDemoMode: boolean;
  /** true enquanto o modo cognito consulta a sessão no servidor */
  isLoading: boolean;
  /** Mensagem exibida na tela de login (ex.: sessão expirada por inatividade) */
  authNotice: string | null;
  isAuthenticated: boolean;
  isStrictMode: boolean;
  roleConfig: RoleConfig;
  rolePermissions: Record<UserRole, Permission[]>;
  setStrictMode: (enabled: boolean) => void;
  toggleRolePermission: (role: UserRole, permission: Permission) => void;
  resetRolePermissions: () => void;
  login: (email: string, password: string, rememberMe?: boolean) => Promise<{ success: boolean; error?: string }>;
  quickLogin: (role: UserRole) => void;
  switchRole: (role: UserRole) => void;
  logout: () => void;
  hasPermission: (permission: Permission) => boolean;
  canAccessView: (view: AppView) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const AUTH_STORAGE_KEY = 'ohb_auth_user_v1';
const STRICT_MODE_KEY = 'ohb_rbac_strict_mode_v1';
const ROLE_PERMISSIONS_STORAGE_KEY = 'ohb_custom_role_permissions_v1';
const IDLE_NOTICE_KEY = 'ohb_idle_logout_notice';

const defaultRolePermissions = (): Record<UserRole, Permission[]> => ({
  administrador: [...ROLE_CONFIGS.administrador.defaultPermissions],
  operacional: [...ROLE_CONFIGS.operacional.defaultPermissions],
  administrativo: [...ROLE_CONFIGS.administrativo.defaultPermissions],
  financeiro: [...ROLE_CONFIGS.financeiro.defaultPermissions],
});

/** Resposta de GET /api/me (backend: AuthResource.CurrentUser) */
interface MeResponse {
  id: string;
  name: string;
  email: string;
  role: UserRole | null;
  roles: string[];
  permissions: string[];
  title?: string | null;
  registrationNumber?: string | null;
  department?: string | null;
}

function userFromMe(me: MeResponse): User | null {
  if (!me.role || !ROLE_CONFIGS[me.role]) return null;
  const known = new Set<string>(ALL_PERMISSIONS);
  return {
    id: me.id,
    name: me.name || me.email,
    email: me.email,
    role: me.role,
    roleLabel: ROLE_CONFIGS[me.role].label,
    title: me.title || ROLE_CONFIGS[me.role].label,
    registrationNumber: me.registrationNumber || undefined,
    department: me.department || 'Medicina Hiperbárica',
    permissions: me.permissions.filter((p): p is Permission => known.has(p)),
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode; mode?: AuthMode }> = ({
  children,
  mode = AUTH_MODE,
}) => {
  const isDemoMode = mode === 'demo';

  // ---------------------------------------------------------------------------
  // Estado comum
  // ---------------------------------------------------------------------------
  const [user, setUser] = useState<User | null>(() => {
    if (!isDemoMode) return null; // modo cognito: a sessão vem do servidor (cookie HttpOnly)
    try {
      const saved = localStorage.getItem(AUTH_STORAGE_KEY) || sessionStorage.getItem(AUTH_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.role && ROLE_CONFIGS[parsed.role as UserRole]) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Erro ao restaurar sessão de demonstração:', e);
    }
    return null;
  });
  const [isLoading, setIsLoading] = useState<boolean>(!isDemoMode);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Demonstração: modo permissivo opcional. Sistema real: sempre rigoroso.
  const [demoStrictMode, setDemoStrictMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STRICT_MODE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const isStrictMode = isDemoMode ? demoStrictMode : true;

  // Demonstração: matriz editável salva no navegador. Sistema real: matriz fixa do servidor.
  const [rolePermissions, setRolePermissionsState] = useState<Record<UserRole, Permission[]>>(() => {
    if (!isDemoMode) return defaultRolePermissions();
    try {
      const saved = localStorage.getItem(ROLE_PERMISSIONS_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Erro ao carregar permissões personalizadas:', e);
    }
    return defaultRolePermissions();
  });

  // ---------------------------------------------------------------------------
  // Modo cognito: carrega a sessão do servidor, trata expiração e inatividade
  // ---------------------------------------------------------------------------
  const loadServerSession = useCallback(async () => {
    try {
      const me = await apiJson<MeResponse>('/me');
      const serverUser = userFromMe(me);
      setUser(serverUser);
      if (!serverUser) {
        setAuthNotice(
          'Seu usuário entrou, mas ainda não tem perfil de acesso definido. Fale com o administrador do sistema.'
        );
      }
    } catch (err) {
      setUser(null);
      if (!(err instanceof SessionExpiredError)) {
        setAuthNotice('Não foi possível falar com o servidor. Verifique a conexão e tente novamente.');
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isDemoMode) return;
    try {
      if (sessionStorage.getItem(IDLE_NOTICE_KEY)) {
        sessionStorage.removeItem(IDLE_NOTICE_KEY);
        setAuthNotice('Sua sessão foi encerrada após 30 minutos sem uso. Entre novamente.');
      }
    } catch {
      /* sessionStorage indisponível */
    }
    onUnauthorized(() => {
      setUser(null);
      setAuthNotice('Sua sessão expirou. Entre novamente.');
    });
    loadServerSession();
    return () => onUnauthorized(null);
  }, [isDemoMode, loadServerSession]);

  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (isDemoMode || !user) return;
    const reset = () => {
      if (idleTimer.current) clearTimeout(idleTimer.current);
      idleTimer.current = setTimeout(() => {
        try {
          sessionStorage.setItem(IDLE_NOTICE_KEY, '1');
        } catch {
          /* ignora */
        }
        redirectToLogout();
      }, IDLE_TIMEOUT_MS);
    };
    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => {
      events.forEach((e) => window.removeEventListener(e, reset));
      if (idleTimer.current) clearTimeout(idleTimer.current);
    };
  }, [isDemoMode, user]);

  // ---------------------------------------------------------------------------
  // Ações
  // ---------------------------------------------------------------------------
  const persistDemoUser = (u: User, remember = true) => {
    const storage = remember ? localStorage : sessionStorage;
    storage.setItem(AUTH_STORAGE_KEY, JSON.stringify(u));
  };

  const setStrictMode = (enabled: boolean) => {
    if (!isDemoMode) return;
    setDemoStrictMode(enabled);
    localStorage.setItem(STRICT_MODE_KEY, String(enabled));
  };

  const toggleRolePermission = (targetRole: UserRole, permission: Permission) => {
    if (!isDemoMode) return; // no sistema real a matriz é definida no servidor
    setRolePermissionsState((prev) => {
      const currentList = prev[targetRole] || ROLE_CONFIGS[targetRole].defaultPermissions;
      const nextList = currentList.includes(permission)
        ? currentList.filter((p) => p !== permission)
        : [...currentList, permission];
      const updated = { ...prev, [targetRole]: nextList };
      try {
        localStorage.setItem(ROLE_PERMISSIONS_STORAGE_KEY, JSON.stringify(updated));
      } catch (err) {
        console.error('Erro ao salvar permissões personalizadas:', err);
      }
      if (user && user.role === targetRole) {
        const updatedUser: User = { ...user, permissions: nextList };
        setUser(updatedUser);
        persistDemoUser(updatedUser);
      }
      return updated;
    });
  };

  const resetRolePermissions = () => {
    if (!isDemoMode) return;
    const defaults = defaultRolePermissions();
    setRolePermissionsState(defaults);
    localStorage.removeItem(ROLE_PERMISSIONS_STORAGE_KEY);
    if (user) {
      const updatedUser: User = { ...user, permissions: defaults[user.role] };
      setUser(updatedUser);
      persistDemoUser(updatedUser);
    }
  };

  const role: UserRole = user ? user.role : 'administrador';
  const roleConfig = ROLE_CONFIGS[role];

  const login = async (
    email: string,
    password: string,
    rememberMe: boolean = true
  ): Promise<{ success: boolean; error?: string }> => {
    if (!isDemoMode) {
      // Senha e 2FA são digitados na tela do Cognito, nunca nesta aplicação.
      redirectToLogin();
      return { success: true };
    }

    // ---- Login SIMULADO (somente demonstração com dados fictícios) ----
    await new Promise((resolve) => setTimeout(resolve, 500));
    const cleanEmail = email.trim().toLowerCase();
    const matchedUser = MOCK_USERS.find(
      (u) =>
        u.email.toLowerCase() === cleanEmail ||
        u.email.split('@')[0].toLowerCase() === cleanEmail ||
        u.role.toLowerCase() === cleanEmail
    );

    if (!matchedUser) {
      if (cleanEmail.length > 0 && password.length >= 3) {
        const username = cleanEmail.includes('@') ? cleanEmail.split('@')[0] : cleanEmail;
        const customUser: User = {
          id: 'user-custom-' + Date.now(),
          name: username.toUpperCase(),
          email: cleanEmail.includes('@') ? cleanEmail : `${cleanEmail}@ohb.med.br`,
          role: 'administrador',
          roleLabel: 'Administrador Clínico',
          title: 'Profissional de Saúde',
          department: 'Medicina Hiperbárica',
          permissions: ROLE_CONFIGS.administrador.defaultPermissions,
        };
        setUser(customUser);
        if (rememberMe) persistDemoUser(customUser);
        return { success: true };
      }
      return { success: false, error: 'Usuário ou credenciais não encontrados no sistema.' };
    }

    if (password.length < 3) {
      return { success: false, error: 'A senha informada deve ter no mínimo 3 caracteres.' };
    }

    setUser(matchedUser);
    persistDemoUser(matchedUser, rememberMe);
    return { success: true };
  };

  const quickLogin = (targetRole: UserRole) => {
    if (!isDemoMode) return;
    const matched = MOCK_USERS.find((u) => u.role === targetRole) || MOCK_USERS[0];
    setUser(matched);
    persistDemoUser(matched);
  };

  const switchRole = (newRole: UserRole) => {
    if (!isDemoMode) return; // perfil real só muda pelo grupo no Cognito
    const matched = MOCK_USERS.find((u) => u.role === newRole);
    if (matched) {
      setUser(matched);
      persistDemoUser(matched);
    } else if (user) {
      const updatedUser: User = {
        ...user,
        role: newRole,
        roleLabel: ROLE_CONFIGS[newRole].label,
        permissions: ROLE_CONFIGS[newRole].defaultPermissions,
      };
      setUser(updatedUser);
      persistDemoUser(updatedUser);
    }
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem(AUTH_STORAGE_KEY);
    sessionStorage.removeItem(AUTH_STORAGE_KEY);
    if (!isDemoMode) redirectToLogout();
  };

  const hasPermission = (permission: Permission): boolean => {
    if (!user) return false;
    if (!isDemoMode) return user.permissions.includes(permission);
    if (!isStrictMode) return true; // demonstração em modo permissivo
    const currentList = rolePermissions[user.role] || ROLE_CONFIGS[user.role]?.defaultPermissions || [];
    return currentList.includes(permission);
  };

  const canAccessView = (view: AppView): boolean => {
    if (!user) return false;
    if (isDemoMode && !isStrictMode) return true;
    const viewMapping = VIEW_ROLE_MAPPING[view];
    if (!viewMapping) return true;
    return hasPermission(viewMapping.requiredPermission);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        authMode: mode,
        isDemoMode,
        isLoading,
        authNotice,
        isAuthenticated: !!user,
        isStrictMode,
        roleConfig,
        rolePermissions,
        setStrictMode,
        toggleRolePermission,
        resetRolePermissions,
        login,
        quickLogin,
        switchRole,
        logout,
        hasPermission,
        canAccessView,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    // Fallback para testes unitários de componentes isolados (sem AuthProvider)
    return {
      user: null,
      role: 'administrador',
      authMode: 'demo',
      isDemoMode: true,
      isLoading: false,
      authNotice: null,
      isAuthenticated: false,
      isStrictMode: false,
      roleConfig: ROLE_CONFIGS.administrador,
      rolePermissions: defaultRolePermissions(),
      setStrictMode: () => {},
      toggleRolePermission: () => {},
      resetRolePermissions: () => {},
      login: async () => ({ success: true }),
      quickLogin: () => {},
      switchRole: () => {},
      logout: () => {},
      hasPermission: () => true,
      canAccessView: () => true,
    };
  }
  return context;
};
