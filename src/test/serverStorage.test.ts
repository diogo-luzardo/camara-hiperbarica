import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Força o modo do sistema real para este arquivo
vi.mock('../config/appMode', () => ({
  AUTH_MODE: 'cognito',
  IS_DEMO: false,
  IDLE_TIMEOUT_MS: 30 * 60 * 1000,
}));

import { StorageService } from '../services/storage';
import { HyperbaricSession } from '../types';

const PATIENT_ID = '2b6c8f8e-1a3d-4c55-9f0e-6d7b2a1c9e10';
const SESSION_ID = '7f1e2d3c-4b5a-4968-8776-655443322110';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('StorageService no modo cognito', () => {
  it('lê pacientes só do servidor e não guarda dados de paciente no navegador', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(json(200, [{ id: PATIENT_ID, nome: 'Paciente Único', registroOHB: 'OHB-1', idade: 40 }]));
    const patients = await StorageService.getPatients();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/patients');
    expect(patients).toHaveLength(1);
    expect(patients[0].nome).toBe('Paciente Único');
    expect(localStorage.getItem('ohb_patients_v1')).toBeNull();
  });

  it('não cai em dados fictícios quando o servidor falha', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(500, 'erro'));
    await expect(StorageService.getPatients()).rejects.toThrow();
    expect(localStorage.getItem('ohb_patients_v1')).toBeNull();
  });

  it('edita sessão existente com PUT e cria nova com POST', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => json(200, { id: SESSION_ID, patient: { id: PATIENT_ID }, sessionNumber: 3, ata: 2.4 }));
    const base = { patientId: PATIENT_ID, sessionNumber: 3, ata: 2.4 } as unknown as HyperbaricSession;

    await StorageService.saveSession({ ...base, id: SESSION_ID });
    expect(fetchMock.mock.calls[0][0]).toBe(`/api/sessions/${SESSION_ID}`);
    expect((fetchMock.mock.calls[0][1] as RequestInit).method).toBe('PUT');

    await StorageService.saveSession({ ...base, id: 'ses-local-1' });
    expect(fetchMock.mock.calls[1][0]).toBe('/api/sessions');
    expect((fetchMock.mock.calls[1][1] as RequestInit).method).toBe('POST');
    const body = JSON.parse((fetchMock.mock.calls[1][1] as RequestInit).body as string);
    expect(body.id).toBeUndefined();
    expect(body.patient).toEqual({ id: PATIENT_ID });
  });

  it('resetMockData não injeta pacientes fictícios no sistema real', () => {
    StorageService.resetMockData();
    expect(localStorage.getItem('ohb_patients_v1')).toBeNull();
  });
});
