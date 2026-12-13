import api from "./api";

/** Resultados parciais: provas externas (ex.: CPM 2026) com notas enviadas pelos responsáveis. */

export type PartialExamStatus = "draft" | "open" | "closed";

export type PartialExamSubject = {
  id: number;
  subject_id: number;
  name: string;
  max_score: number;
};

export type PartialExamType = {
  id: number;
  name: string;
  description: string | null;
  /** Envios com este tipo: tipo em uso não pode ser removido. */
  results_count: number;
};

export type PartialExam = {
  id: number;
  title: string;
  slug: string;
  exam_date: string | null;
  notice: string | null;
  status: PartialExamStatus;
  closes_at: string | null;
  accepts_submissions: boolean;
  results_count: number;
  max_total: number;
  public_path: string;
  public_url: string | null;
  subjects: PartialExamSubject[];
  types: PartialExamType[];
};

export type PartialExamPayload = {
  title: string;
  slug?: string | null;
  exam_date?: string | null;
  notice?: string | null;
  status: PartialExamStatus;
  closes_at?: string | null;
  subjects: { subject_id: number; max_score: string }[];
  types: { id?: number; name: string; description?: string | null }[];
};

export type PartialExamResult = {
  id: number;
  position: number | null;
  student_name: string;
  guardian_name: string;
  type_id: number | null;
  type_name: string | null;
  total_score: number;
  /** partial_exam_subject_id => nota */
  scores: Record<string, number>;
  created_at: string | null;
  updated_at: string | null;
};

export type PageMeta = { current_page: number; last_page: number; per_page: number; total: number };

export const PARTIAL_EXAM_STATUS_LABELS: Record<PartialExamStatus, string> = {
  draft: "Rascunho",
  open: "Recebendo notas",
  closed: "Encerrada",
};

export const PARTIAL_EXAM_STATUS_TONES: Record<PartialExamStatus, "neutral" | "success" | "warning"> = {
  draft: "neutral",
  open: "success",
  closed: "warning",
};

export async function listPartialExams(params: { search?: string; status?: string; page?: number }) {
  return api.get("/partial-exams", { params });
}

export async function getPartialExam(id: number) {
  return api.get(`/partial-exams/${id}`);
}

export async function createPartialExam(payload: PartialExamPayload) {
  return api.post("/partial-exams", payload);
}

export async function updatePartialExam(id: number, payload: PartialExamPayload) {
  return api.put(`/partial-exams/${id}`, payload);
}

export async function deletePartialExam(id: number) {
  return api.delete(`/partial-exams/${id}`);
}

export async function listPartialExamResults(id: number, params: { search?: string; type_id?: number; page?: number; per_page?: number }) {
  return api.get(`/partial-exams/${id}/results`, { params });
}

export async function deletePartialExamResult(examId: number, resultId: number) {
  return api.delete(`/partial-exams/${examId}/results/${resultId}`);
}

/**
 * Endereço do app web do aluno, para quando a API não tem PARTIAL_RESULTS_PUBLIC_APP_URL/MOBILE_WEB_URL.
 * Em produção defina EXPO_PUBLIC_STUDENT_APP_URL no build do painel; em desenvolvimento, o Expo web na 8082.
 */
function studentAppBaseUrl(): string {
  const configured = (process.env.EXPO_PUBLIC_STUDENT_APP_URL ?? "").trim();
  if (configured) return configured.replace(/\/+$/, "");
  if (typeof window !== "undefined" && /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) {
    return "http://localhost:8082";
  }
  return "";
}

/** Link completo que a escola envia aos responsáveis. Vazio se nenhum endereço do app estiver configurado. */
export function partialExamPublicLink(exam: Pick<PartialExam, "public_url" | "public_path">): string {
  if (exam.public_url) return exam.public_url;
  const base = studentAppBaseUrl();
  return base ? `${base}${exam.public_path}` : "";
}

export function formatScore(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return value.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}
