import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { LoginPage } from '../components/LoginPage';
import { apiFetch, onUnauthorized, SessionExpiredError, ApiError } from '../services/apiClient';

const jsonResponse = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const ME_ENFERMAGEM = {
  id: 'sub-123',
  name: 'Enfermeira Teste',
  email: 'enfermagem@clinica.test',
  role: 'operacional',
  roles: ['operacional'],
  permissions: ['patients:view', 'sessions:view', 'sessions:create'],
  title: 'Enfermeira',
  registrationNumber: 'COREN 000',
  department: null,
};

const originalLocation = window.location;
let assignSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  assignSpy = vi.fn();
  Object.defineProperty(window, 'location', {
    configurable: true,
    writable: true,
    value: { ...originalLocation, assign: assignSpy },
  });
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  Object.defineProperty(window, 'location', { configurable: true, writable: true, value: originalLocation });
  vi.restoreAllMocks();
  onUnauthorized(null);
});

describe('apiClient (modo cognito)', () => {
  it('envia o cabeçalho anti-CSRF e o cookie da mesma origem', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(200, []));
    await apiFetch('/patients', { method: 'POST', body: '{}' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/patients');
    expect((init as RequestInit).credentials).toBe('same-origin');
    const headers = (init as RequestInit).headers as Headers;
    expect(headers.get('X-Requested-With')).toBe('JavaScript');
    expect(headers.get('Content-Type')).toBe('application/json');
  });

  it.each([401, 499])('trata %i como sessão expirada e avisa o AuthContext', async (status) => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(status));
    const listener = vi.fn();
    onUnauthorized(listener);
    await expect(apiFetch('/patients')).rejects.toBeInstanceOf(SessionExpiredError);
    expect(listener).toHaveBeenCalledOnce();
  });

  it('transforma 403 em mensagem de permissão', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(403));
    const err = await apiFetch('/patients').catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(403);
    expect((err as ApiError).message).toMatch(/permissão/);
  });
});

const Probe: React.FC = () => {
  const { user, isAuthenticated, hasPermission, switchRole, role, isDemoMode } = useAuth();
  return (
    <div>
      <span data-testid="auth">{isAuthenticated ? 'sim' : 'nao'}</span>
      <span data-testid="demo">{isDemoMode ? 'demo' : 'real'}</span>
      <span data-testid="name">{user?.name}</span>
      <span data-testid="role">{role}</span>
      <span data-testid="can-create-session">{String(hasPermission('sessions:create'))}</span>
      <span data-testid="can-delete-patient">{String(hasPermission('patients:delete'))}</span>
      <button onClick={() => switchRole('administrador')}>virar admin</button>
    </div>
  );
};

describe('AuthProvider no modo cognito', () => {
  it('carrega o usuário e as permissões do servidor (GET /api/me)', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(200, ME_ENFERMAGEM));
    render(
      <AuthProvider mode="cognito">
        <Probe />
      </AuthProvider>
    );
    await waitFor(() => expect(screen.getByTestId('auth')).toHaveTextContent('sim'));
    expect(screen.getByTestId('demo')).toHaveTextContent('real');
    expect(screen.getByTestId('name')).toHaveTextContent('Enfermeira Teste');
    expect(screen.getByTestId('role')).toHaveTextContent('operacional');
    expect(screen.getByTestId('can-create-session')).toHaveTextContent('true');
    expect(screen.getByTestId('can-delete-patient')).toHaveTextContent('false');
    expect(localStorage.getItem('ohb_auth_user_v1')).toBeNull();
  });

  it('não permite trocar de perfil sem login', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(200, ME_ENFERMAGEM));
    render(
      <AuthProvider mode="cognito">
        <Probe />
      </AuthProvider>
    );
    await waitFor(() => expect(screen.getByTestId('auth')).toHaveTextContent('sim'));
    fireEvent.click(screen.getByText('virar admin'));
    expect(screen.getByTestId('role')).toHaveTextContent('operacional');
  });

  it('ignora sessão forjada no localStorage', async () => {
    localStorage.setItem(
      'ohb_auth_user_v1',
      JSON.stringify({ id: 'x', name: 'Forjado', role: 'administrador', permissions: [] })
    );
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(499));
    render(
      <AuthProvider mode="cognito">
        <Probe />
      </AuthProvider>
    );
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    expect(screen.getByTestId('auth')).toHaveTextContent('nao');
  });

  it('sem sessão mostra a tela do Cognito, sem campo de senha, e o botão leva ao login do servidor', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(499));
    render(
      <AuthProvider mode="cognito">
        <LoginPage />
      </AuthProvider>
    );
    const button = await screen.findByRole('button', { name: /Entrar com a conta da clínica/ });
    expect(screen.queryByPlaceholderText('usuario@ohb.med.br')).toBeNull();
    expect(screen.queryByText('Acesso Rápido por Perfil (1 Clique)')).toBeNull();
    fireEvent.click(button);
    expect(assignSpy).toHaveBeenCalledWith('/api/auth/login');
  });

  it('usuário sem grupo no Cognito não entra e recebe orientação', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse(200, { ...ME_ENFERMAGEM, role: null, roles: [], permissions: [] })
    );
    render(
      <AuthProvider mode="cognito">
        <LoginPage />
      </AuthProvider>
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(/ainda não tem perfil/);
  });
});
