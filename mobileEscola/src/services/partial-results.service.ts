import axios from 'axios';
import { BASE_URL } from './api';
import { storage } from './storage';
import type { PublicApiResponse } from './public-registration.service';

/**
 * Resultado parcial (ex.: CPM 2026). Rota pública, sem login e confidencial:
 * o responsável envia a nota e só consulta o próprio envio, com o código de edição.
 */

export interface PartialExamSubject {
  id: number;
  name: string;
  max_score: number;
}

/** Tipo de prova da inscrição (ex.: Público). O responsável escolhe um quando a prova tem tipos. */
export interface PartialExamType {
  id: number;
  name: string;
  description: string | null;
}

export interface PartialExamInfo {
  title: string;
  school_name: string | null;
  exam_date: string | null;
  notice: string | null;
  accepts_submissions: boolean;
  closes_at: string | null;
  subjects: PartialExamSubject[];
  /** Vazio: a prova não pede tipo. */
  types: PartialExamType[];
}

export interface OwnPartialResult {
  student_name: string;
  type: { id: number; name: string } | null;
  total_score: number;
  /** id da disciplina da prova => nota */
  scores: Record<string, number>;
  updated_at: string | null;
}

export interface PartialResultSubmit {
  student_name: string;
  guardian_name: string;
  type_id?: number;
  scores: Record<string, string>;
  consent: boolean;
  edit_code?: string;
}

function createApi(tenantSlug: string, examSlug: string) {
  const base = BASE_URL.replace(/\/$/, '');
  return axios.create({
    baseURL: `${base}/api/public/${encodeURIComponent(tenantSlug.trim())}/partial-results/${encodeURIComponent(examSlug)}`,
    timeout: 15000,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  });
}

function unwrap<T>(data: PublicApiResponse<T>, fallback: string): T {
  if (data.type === 'error' || !data.body) throw new Error(data.message || fallback);
  return data.body;
}

export async function getPartialExam(tenantSlug: string, examSlug: string): Promise<PartialExamInfo> {
  const { data } = await createApi(tenantSlug, examSlug).get<PublicApiResponse<PartialExamInfo>>('');
  return unwrap(data, 'Não foi possível carregar a prova.');
}

export async function submitPartialResult(
  tenantSlug: string,
  examSlug: string,
  payload: PartialResultSubmit,
): Promise<{ result: OwnPartialResult; editCode: string | null; message: string }> {
  const { data } = await createApi(tenantSlug, examSlug).post<
    PublicApiResponse<{ result: OwnPartialResult; edit_code: string | null }>
  >('', payload);
  const body = unwrap(data, 'Não foi possível enviar a nota.');
  return { result: body.result, editCode: body.edit_code, message: data.message };
}

export async function findOwnPartialResult(
  tenantSlug: string,
  examSlug: string,
  studentName: string,
  editCode: string,
): Promise<OwnPartialResult> {
  const { data } = await createApi(tenantSlug, examSlug).post<PublicApiResponse<{ result: OwnPartialResult }>>('/mine', {
    student_name: studentName,
    edit_code: editCode,
  });
  return unwrap(data, 'Envio não encontrado.').result;
}

/** Erros de validação por campo (formato Laravel `errors` ou envelope `body.errors`). */
export function extractPartialResultErrors(error: unknown): Record<string, string> {
  if (!axios.isAxiosError(error)) return {};
  const payload = error.response?.data as
    | { errors?: Record<string, string[]>; body?: { errors?: Record<string, string[]> } }
    | undefined;
  const map = payload?.errors ?? payload?.body?.errors ?? {};
  const result: Record<string, string> = {};
  Object.entries(map).forEach(([field, messages]) => {
    if (Array.isArray(messages) && messages[0]) result[field] = messages[0];
  });
  return result;
}

export function apiErrorMessage(error: unknown): string | null {
  if (!axios.isAxiosError(error)) return null;
  return (error.response?.data as { message?: string } | undefined)?.message ?? null;
}

// Códigos de edição ficam só neste aparelho, para o responsável consultar ou corrigir depois.
export type SavedCode = { name: string; code: string };
const codesKey = (tenantSlug: string, examSlug: string) =>
  `partial_result_codes_${`${tenantSlug}_${examSlug}`.replace(/[^a-zA-Z0-9_-]/g, '')}`;

export async function loadSavedEditCodes(tenantSlug: string, examSlug: string): Promise<SavedCode[]> {
  try {
    const raw = await storage.getItem(codesKey(tenantSlug, examSlug));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveEditCode(tenantSlug: string, examSlug: string, name: string, code: string): Promise<void> {
  const current = await loadSavedEditCodes(tenantSlug, examSlug);
  const next = [{ name, code }, ...current.filter((item) => item.name !== name)].slice(0, 10);
  await storage.setItem(codesKey(tenantSlug, examSlug), JSON.stringify(next));
}
