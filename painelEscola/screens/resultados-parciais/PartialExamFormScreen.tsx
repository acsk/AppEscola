import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { Copy, Plus } from "lucide-react-native";
import api from "../../services/api";
import PageHeader from "../../components/ui/PageHeader";
import Panel from "../../components/ui/Panel";
import Button from "../../components/ui/Button";
import Badge from "../../components/ui/Badge";
import FormInput from "../../components/ui/FormInput";
import FormSelect from "../../components/ui/FormSelect";
import SearchableSelect from "../../components/ui/SearchableSelect";
import DatePickerInput from "../../components/ui/DatePickerInput";
import DateTimePickerInput from "../../components/ui/DateTimePickerInput";
import DeleteIconButton from "../../components/ui/DeleteIconButton";
import ConfirmModal from "../../components/ui/ConfirmModal";
import ToastBanner from "../../components/ui/ToastBanner";
import PartialExamResultsPanel from "../../components/resultados-parciais/PartialExamResultsPanel";
import { useResponsiveLayout } from "../../hooks/useResponsiveLayout";
import {
  getApiErrorMessage,
  getApiResponseBody,
  getApiResponseMessage,
  getApiValidationErrors,
  showApiErrorToast,
  showApiToast,
} from "../../utils/apiErrors";
import { displayDateTimeToISO, displayToISO, isoToDisplay, isoToDisplayDateTime } from "../../utils/masks";
import {
  createPartialExam,
  deletePartialExam,
  formatScore,
  getPartialExam,
  partialExamPublicLink,
  PARTIAL_EXAM_STATUS_LABELS,
  PARTIAL_EXAM_STATUS_TONES,
  updatePartialExam,
  type PartialExam,
  type PartialExamStatus,
} from "../../services/partialExams";
import type { NavigateFn } from "../../types/navigation";

type SubjectRow = { key: string; subject_id: string; max_score: string };

/** Tipo de prova (ex.: Público). id existe só nos tipos já gravados; resultsCount trava a remoção. */
type TypeRow = { key: string; id?: number; name: string; description: string; resultsCount: number };

type FormState = {
  title: string;
  slug: string;
  exam_date: string; // DD/MM/AAAA
  status: PartialExamStatus;
  closes_at: string; // DD/MM/AAAA HH:MM
  notice: string;
  subjects: SubjectRow[];
  types: TypeRow[];
};

const DEFAULT_NOTICE =
  "Notas informadas pelos responsáveis antes do resultado oficial. Os dados são confidenciais: só a escola tem acesso.";

const newRow = (subjectId = "", maxScore = ""): SubjectRow => ({
  key: `${Date.now()}-${Math.random()}`,
  subject_id: subjectId,
  max_score: maxScore,
});

const newTypeRow = (name = "", description = "", id?: number, resultsCount = 0): TypeRow => ({
  key: `${Date.now()}-${Math.random()}`,
  id,
  name,
  description,
  resultsCount,
});

const EMPTY_FORM: FormState = {
  title: "",
  slug: "",
  exam_date: "",
  status: "draft",
  closes_at: "",
  notice: DEFAULT_NOTICE,
  subjects: [newRow()],
  types: [],
};

const STATUS_OPTIONS = (Object.keys(PARTIAL_EXAM_STATUS_LABELS) as PartialExamStatus[]).map((value) => ({
  value,
  label: PARTIAL_EXAM_STATUS_LABELS[value],
}));

function toForm(exam: PartialExam): FormState {
  return {
    title: exam.title,
    slug: exam.slug,
    exam_date: exam.exam_date ? isoToDisplay(exam.exam_date) : "",
    status: exam.status,
    closes_at: exam.closes_at ? isoToDisplayDateTime(exam.closes_at) : "",
    notice: exam.notice ?? "",
    subjects: exam.subjects.map((s) => newRow(String(s.subject_id), formatScore(s.max_score))),
    types: (exam.types ?? []).map((t) => newTypeRow(t.name, t.description ?? "", t.id, t.results_count)),
  };
}

function extractList(raw: any): any[] {
  if (Array.isArray(raw?.data)) return raw.data;
  if (Array.isArray(raw?.body?.data)) return raw.body.data;
  if (Array.isArray(raw?.body)) return raw.body;
  return [];
}

function parseScore(value: string): number {
  const n = Number(value.replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

export default function PartialExamFormScreen({
  navigate,
  examId,
  flashMessage = "",
}: {
  navigate: NavigateFn;
  examId: number | null;
  /** Mensagem a exibir ao abrir (ex.: "Prova cadastrada." depois de criar). */
  flashMessage?: string;
}) {
  const { isMobile, contentPadding } = useResponsiveLayout();
  const [exam, setExam] = useState<PartialExam | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [subjectOptions, setSubjectOptions] = useState<{ value: string; label: string }[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(examId != null);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState({ visible: !!flashMessage, type: "success" as "success" | "error", message: flashMessage });

  const locked = (exam?.results_count ?? 0) > 0;
  const pageTitle = exam ? exam.title : "Nova prova";

  const load = useCallback(async () => {
    try {
      const subjectsRes = await api.get("/subjects", { params: { status: "active", per_page: 200 } });
      setSubjectOptions(
        extractList(subjectsRes.data)
          .filter((s: any) => s?.id && s?.name)
          .map((s: any) => ({ value: String(s.id), label: String(s.name) })),
      );
    } catch {
      setSubjectOptions([]);
    }

    if (examId == null) return;
    setLoading(true);
    setLoadError("");
    try {
      const response = await getPartialExam(examId);
      const body = getApiResponseBody<PartialExam>(response.data);
      if (body) {
        setExam(body);
        setForm(toForm(body));
      }
    } catch (e) {
      setLoadError(getApiErrorMessage(e, "Não foi possível carregar a prova."));
    } finally {
      setLoading(false);
    }
  }, [examId]);

  useEffect(() => {
    load();
  }, [load]);

  // Após excluir um envio: atualiza contagem e trava das disciplinas sem perder o que está sendo editado.
  const refreshExam = useCallback(async () => {
    if (examId == null) return;
    try {
      const body = getApiResponseBody<PartialExam>((await getPartialExam(examId)).data);
      if (body) setExam(body);
    } catch {
      // Mantém os dados atuais; o próximo carregamento corrige.
    }
  }, [examId]);

  // Disciplinas já usadas por outra linha não aparecem de novo no seletor.
  const optionsFor = (row: SubjectRow) => {
    const used = new Set(form.subjects.filter((r) => r.key !== row.key).map((r) => r.subject_id));
    const options = subjectOptions.filter((o) => !used.has(o.value));
    // Mantém a disciplina gravada visível mesmo se estiver inativa.
    if (row.subject_id && !options.some((o) => o.value === row.subject_id)) {
      const saved = exam?.subjects.find((s) => String(s.subject_id) === row.subject_id);
      if (saved) options.push({ value: row.subject_id, label: saved.name });
    }
    return options;
  };

  const maxTotal = useMemo(
    () => form.subjects.reduce((sum, row) => sum + parseScore(row.max_score), 0),
    [form.subjects],
  );

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: "" }));
  };

  const updateRow = (key: string, patch: Partial<SubjectRow>) => {
    setForm((prev) => ({ ...prev, subjects: prev.subjects.map((r) => (r.key === key ? { ...r, ...patch } : r)) }));
    setErrors((prev) => ({ ...prev, subjects: "" }));
  };

  const removeRow = (key: string) => {
    setForm((prev) => ({ ...prev, subjects: prev.subjects.filter((r) => r.key !== key) }));
  };

  const rowError = (index: number, field: "subject_id" | "max_score") => errors[`subjects.${index}.${field}`];

  const updateType = (key: string, patch: Partial<TypeRow>) => {
    setForm((prev) => ({ ...prev, types: prev.types.map((r) => (r.key === key ? { ...r, ...patch } : r)) }));
    setErrors((prev) => ({ ...prev, types: "" }));
  };

  const removeType = (key: string) => {
    setForm((prev) => ({ ...prev, types: prev.types.filter((r) => r.key !== key) }));
  };

  const typeError = (index: number, field: "name" | "description") => errors[`types.${index}.${field}`];

  const handleSave = async () => {
    setSaving(true);
    setErrors({});
    const payload = {
      title: form.title.trim(),
      slug: form.slug.trim() || null,
      exam_date: form.exam_date ? displayToISO(form.exam_date) || null : null,
      notice: form.notice.trim() || null,
      status: form.status,
      closes_at: form.closes_at ? displayDateTimeToISO(form.closes_at) || null : null,
      subjects: form.subjects.map((r) => ({ subject_id: Number(r.subject_id), max_score: r.max_score })),
      types: form.types.map((t) => ({
        ...(t.id ? { id: t.id } : {}),
        name: t.name.trim(),
        description: t.description.trim() || null,
      })),
    };
    try {
      const response = exam ? await updatePartialExam(exam.id, payload) : await createPartialExam(payload);
      const body = getApiResponseBody<PartialExam>(response.data);
      if (!exam && body) {
        // A tela é remontada com o novo id: a mensagem vai junto para não sumir.
        navigate("resultados-parciais-form", { examId: body.id, success: getApiResponseMessage(response.data, "Prova cadastrada.") });
        return;
      }
      showApiToast(setToast, response.data, "Prova salva.");
      if (body) {
        setExam(body);
        setForm(toForm(body));
      }
    } catch (e) {
      setErrors(getApiValidationErrors(e));
      showApiErrorToast(setToast, e, "Não foi possível salvar a prova.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!exam) return;
    setDeleting(true);
    try {
      await deletePartialExam(exam.id);
      setConfirmDelete(false);
      navigate("resultados-parciais");
    } catch (e) {
      showApiErrorToast(setToast, e, "Não foi possível excluir a prova.");
      setDeleting(false);
    }
  };

  const copyLink = async () => {
    if (!exam || !publicLink) return;
    try {
      await navigator.clipboard.writeText(publicLink);
      setToast({ visible: true, type: "success", message: "Link copiado." });
    } catch {
      setToast({ visible: true, type: "error", message: "Não foi possível copiar. Selecione o link e copie manualmente." });
    }
  };

  const publicLink = exam ? partialExamPublicLink(exam) : "";

  const breadcrumb = [{ label: "Resultados parciais", onPress: () => navigate("resultados-parciais") }, { label: pageTitle }];

  if (loading) {
    return <ActivityIndicator style={{ marginTop: 48 }} color="var(--ds-brand)" />;
  }

  if (loadError) {
    return (
      <ScrollView className="flex-1" contentContainerStyle={{ padding: contentPadding, gap: 16 }}>
        <PageHeader title="Resultados parciais" breadcrumb={breadcrumb} />
        <Panel>
          <Text className="text-sm text-ink">{loadError}</Text>
          <View style={{ marginTop: 12, alignItems: "flex-start" }}>
            <Button variant="secondary" label="Voltar para a lista" onPress={() => navigate("resultados-parciais")} />
          </View>
        </Panel>
      </ScrollView>
    );
  }

  const twoCols = { flex: 1, minWidth: isMobile ? "100%" : 220 } as const;

  return (
    <>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: contentPadding, paddingBottom: 48, gap: 16 }}
        keyboardShouldPersistTaps="handled"
      >
        <PageHeader
          title={pageTitle}
          breadcrumb={breadcrumb}
          description="Escolha as disciplinas e a nota máxima de cada uma. Os responsáveis enviam as notas pelo link; só a equipe da escola vê a lista."
          titleAddon={
            exam ? <Badge label={PARTIAL_EXAM_STATUS_LABELS[exam.status]} tone={PARTIAL_EXAM_STATUS_TONES[exam.status]} /> : null
          }
        />

        {exam && exam.status !== "draft" ? (
          <Panel title="Link para os responsáveis" description="Envie este link aos responsáveis. Cada um vê só a nota que enviou.">
            <View className="flex-row flex-wrap items-center" style={{ gap: 12 }}>
              {publicLink ? (
                <>
                  <Text selectable className="text-sm font-mono text-ink" style={{ flexShrink: 1 }}>
                    {publicLink}
                  </Text>
                  <Button variant="secondary" size="sm" icon={Copy} label="Copiar link" onPress={copyLink} />
                </>
              ) : (
                <Text className="text-sm text-danger" style={{ flexShrink: 1 }}>
                  O endereço do app do aluno não está configurado. Defina PARTIAL_RESULTS_PUBLIC_APP_URL (ou MOBILE_WEB_URL)
                  na API para gerar o link completo.
                </Text>
              )}
            </View>
          </Panel>
        ) : null}

        <Panel title="Dados da prova">
          <View style={{ gap: 4 }}>
            <View className="flex-row flex-wrap" style={{ gap: 12 }}>
              <View style={{ flex: 2, minWidth: isMobile ? "100%" : 280 }}>
                <FormInput
                  label="Título"
                  required
                  value={form.title}
                  onChangeText={(v) => setField("title", v)}
                  placeholder="Ex.: CPM 2026"
                  error={errors.title}
                />
              </View>
              <View style={twoCols}>
                <DatePickerInput
                  label="Data da prova"
                  value={form.exam_date}
                  onChangeText={(v) => setField("exam_date", v)}
                  error={errors.exam_date}
                />
              </View>
            </View>

            <View className="flex-row flex-wrap" style={{ gap: 12 }}>
              <View style={twoCols}>
                <FormSelect
                  label="Situação"
                  value={form.status}
                  options={STATUS_OPTIONS}
                  onChange={(v) => setField("status", v as PartialExamStatus)}
                  error={errors.status}
                />
              </View>
              <View style={twoCols}>
                <DateTimePickerInput
                  label="Receber notas até (opcional)"
                  value={form.closes_at}
                  onChangeText={(v) => setField("closes_at", v)}
                  error={errors.closes_at}
                />
              </View>
              <View style={twoCols}>
                <FormInput
                  label="Link da prova (opcional)"
                  value={form.slug}
                  onChangeText={(v) => setField("slug", v.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                  placeholder="Gerado pelo título (ex.: cpm-2026)"
                  error={errors.slug}
                />
              </View>
            </View>

            <FormInput
              label="Aviso para os responsáveis"
              value={form.notice}
              onChangeText={(v) => setField("notice", v)}
              multiline
              numberOfLines={3}
              error={errors.notice}
            />
          </View>
        </Panel>

        <Panel
          title="Disciplinas e nota máxima"
          description={
            locked
              ? "Já há notas enviadas: as disciplinas e as notas máximas não podem mais mudar."
              : "Adicione quantas disciplinas a prova tiver, com a nota máxima de cada uma (ex.: Matemática, 20)."
          }
          footer={
            <Text className="text-sm text-ink-muted">
              Nota máxima total: <Text className="font-mono text-ink">{formatScore(maxTotal)}</Text>
            </Text>
          }
        >
          <View style={{ gap: 8 }}>
            {form.subjects.map((row, index) => (
              <View key={row.key} className="flex-row flex-wrap" style={{ gap: 12, alignItems: "flex-start" }}>
                <View style={{ flex: 3, minWidth: isMobile ? "100%" : 240 }}>
                  <SearchableSelect
                    label={index === 0 ? "Disciplina" : undefined}
                    required={index === 0}
                    value={row.subject_id}
                    options={optionsFor(row)}
                    onChange={(v) => updateRow(row.key, { subject_id: v })}
                    placeholder="Selecione a disciplina..."
                    modalTitle="Selecionar disciplina"
                    disabled={locked}
                    showSelectedPreview={false}
                    dense
                    error={rowError(index, "subject_id")}
                  />
                </View>
                <View style={{ flex: 1, minWidth: isMobile ? 120 : 140 }}>
                  <FormInput
                    label={index === 0 ? "Nota máxima" : ""}
                    required={index === 0}
                    value={row.max_score}
                    onChangeText={(v) => updateRow(row.key, { max_score: v.replace(/[^\d,.]/g, "") })}
                    placeholder="Ex.: 20"
                    keyboardType="decimal-pad"
                    editable={!locked}
                    dense
                    error={rowError(index, "max_score")}
                  />
                </View>
                <View style={{ paddingTop: index === 0 ? 26 : 2 }}>
                  <DeleteIconButton
                    label="Remover disciplina"
                    onPress={() => removeRow(row.key)}
                    disabled={locked || form.subjects.length === 1}
                  />
                </View>
              </View>
            ))}
            {errors.subjects ? <Text className="text-xs text-danger">{errors.subjects}</Text> : null}
            {!locked ? (
              <View style={{ alignItems: "flex-start" }}>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Plus}
                  label="Adicionar disciplina"
                  onPress={() => setForm((prev) => ({ ...prev, subjects: [...prev.subjects, newRow()] }))}
                />
              </View>
            ) : null}
          </View>
        </Panel>

        <Panel
          title="Tipos de prova"
          description="Opcional. Cadastre os tipos de inscrição (ex.: Público, Particular, Filho de militar). O responsável escolhe um só, e a posição na lista é contada entre alunos do mesmo tipo."
        >
          <View style={{ gap: 8 }}>
            {form.types.length === 0 ? (
              <Text className="text-sm text-ink-muted">Sem tipos: o responsável não precisa escolher.</Text>
            ) : null}
            {form.types.map((row, index) => (
              <View key={row.key} className="flex-row flex-wrap" style={{ gap: 12, alignItems: "flex-start" }}>
                <View style={{ flex: 1, minWidth: isMobile ? "100%" : 200 }}>
                  <FormInput
                    label={index === 0 ? "Tipo" : ""}
                    required={index === 0}
                    value={row.name}
                    onChangeText={(v) => updateType(row.key, { name: v })}
                    placeholder="Ex.: Público"
                    maxLength={60}
                    dense
                    error={typeError(index, "name")}
                  />
                </View>
                <View style={{ flex: 2, minWidth: isMobile ? "100%" : 260 }}>
                  <FormInput
                    label={index === 0 ? "Explicação para o responsável (opcional)" : ""}
                    value={row.description}
                    onChangeText={(v) => updateType(row.key, { description: v })}
                    placeholder="Ex.: Estudou o ano todo em escola pública."
                    maxLength={160}
                    dense
                    error={typeError(index, "description")}
                  />
                </View>
                <View style={{ paddingTop: index === 0 ? 26 : 2 }}>
                  <DeleteIconButton
                    label={row.resultsCount > 0 ? `${row.name} já tem notas enviadas` : "Remover tipo"}
                    onPress={() => removeType(row.key)}
                    disabled={row.resultsCount > 0}
                  />
                </View>
              </View>
            ))}
            {errors.types ? <Text className="text-xs text-danger">{errors.types}</Text> : null}
            <View style={{ alignItems: "flex-start" }}>
              <Button
                variant="secondary"
                size="sm"
                icon={Plus}
                label="Adicionar tipo"
                onPress={() => setForm((prev) => ({ ...prev, types: [...prev.types, newTypeRow()] }))}
              />
            </View>
          </View>
        </Panel>

        <View className="flex-row flex-wrap" style={{ gap: 8, justifyContent: "flex-end" }}>
          <Button variant="secondary" label="Cancelar" onPress={() => navigate("resultados-parciais")} />
          {exam ? <Button variant="danger" label="Excluir prova" onPress={() => setConfirmDelete(true)} /> : null}
          <Button variant="primary" label={exam ? "Salvar alterações" : "Cadastrar prova"} onPress={handleSave} loading={saving} />
        </View>

        {exam ? <PartialExamResultsPanel exam={exam} onChanged={refreshExam} setToast={setToast} /> : null}
      </ScrollView>

      <ConfirmModal
        visible={confirmDelete}
        title="Excluir prova"
        message={
          exam?.results_count
            ? `A prova e as ${exam.results_count} notas enviadas serão excluídas. Esta ação não pode ser desfeita.`
            : "A prova será excluída. Esta ação não pode ser desfeita."
        }
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
        loading={deleting}
      />
      <ToastBanner
        visible={toast.visible}
        type={toast.type}
        message={toast.message}
        onClose={() => setToast((t) => ({ ...t, visible: false }))}
      />
    </>
  );
}
