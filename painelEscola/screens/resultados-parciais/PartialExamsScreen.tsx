import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { Plus } from "lucide-react-native";
import PageHeader from "../../components/ui/PageHeader";
import Button from "../../components/ui/Button";
import FormInput from "../../components/ui/FormInput";
import FormSelect from "../../components/ui/FormSelect";
import Badge from "../../components/ui/Badge";
import Pagination from "../../components/ui/Pagination";
import DataTableRow from "../../components/ui/DataTableRow";
import {
  TABLE_CELL,
  TABLE_CELL_MONO,
  TABLE_CELL_SEMIBOLD,
  TABLE_CELL_SUBLINE,
  TABLE_CONTAINER,
  TABLE_HEADER_CELL,
  TABLE_HEADER_ROW,
  TABLE_HEADER_ROW_STYLE,
} from "../../components/ui/dataTableStyles";
import { useResponsiveLayout } from "../../hooks/useResponsiveLayout";
import { getApiErrorMessage, getApiResponseBody } from "../../utils/apiErrors";
import { isoToDisplay } from "../../utils/masks";
import {
  formatScore,
  listPartialExams,
  PARTIAL_EXAM_STATUS_LABELS,
  PARTIAL_EXAM_STATUS_TONES,
  type PageMeta,
  type PartialExam,
} from "../../services/partialExams";
import type { NavigateFn } from "../../types/navigation";

const STATUS_OPTIONS = [
  { value: "", label: "Todas" },
  { value: "open", label: PARTIAL_EXAM_STATUS_LABELS.open },
  { value: "draft", label: PARTIAL_EXAM_STATUS_LABELS.draft },
  { value: "closed", label: PARTIAL_EXAM_STATUS_LABELS.closed },
];

const EMPTY_META: PageMeta = { current_page: 1, last_page: 1, per_page: 20, total: 0 };

export default function PartialExamsScreen({ navigate }: { navigate: NavigateFn }) {
  const { isMobile, contentPadding } = useResponsiveLayout();
  const [rows, setRows] = useState<PartialExam[]>([]);
  const [meta, setMeta] = useState<PageMeta>(EMPTY_META);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await listPartialExams({ search: debouncedSearch || undefined, status: status || undefined, page });
      const body = getApiResponseBody<{ data: PartialExam[]; meta: PageMeta }>(response.data);
      setRows(body?.data ?? []);
      setMeta(body?.meta ?? EMPTY_META);
    } catch (e) {
      setRows([]);
      setMeta(EMPTY_META);
      setError(getApiErrorMessage(e, "Não foi possível carregar os resultados parciais."));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, status, page]);

  useEffect(() => {
    load();
  }, [load]);

  const columns = {
    title: { flex: 2.2, minWidth: 220 },
    subjects: { flex: 2.4, minWidth: 220 },
    count: { flex: 0.9, minWidth: 110 },
    status: { flex: 1.1, minWidth: 150 },
  };

  return (
    <ScrollView className="flex-1" contentContainerStyle={{ padding: contentPadding, paddingBottom: 40, gap: 16 }}>
      <PageHeader
        title="Resultados parciais"
        description="Provas externas em que os responsáveis informam as notas antes do resultado oficial. Só a equipe da escola vê as notas."
        actions={
          <Button variant="primary" icon={Plus} label="Nova prova" onPress={() => navigate("resultados-parciais-form", { examId: null })} />
        }
      />

      <View className="bg-surface border border-border rounded-ds-md" style={{ padding: 16 }}>
        <View className="flex-row flex-wrap" style={{ gap: 12 }}>
          <View style={{ flex: 2, minWidth: isMobile ? "100%" : 260 }}>
            <FormInput
              label="Buscar"
              value={search}
              onChangeText={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Título ou link da prova"
            />
          </View>
          <View style={{ flex: 1, minWidth: isMobile ? "100%" : 180 }}>
            <FormSelect
              label="Situação"
              value={status}
              options={STATUS_OPTIONS}
              onChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
            />
          </View>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginVertical: 32 }} color="var(--ds-brand)" />
      ) : error ? (
        <Text className="text-sm text-danger">{error}</Text>
      ) : rows.length === 0 ? (
        <View className="bg-surface border border-border rounded-ds-md items-center" style={{ padding: 32, gap: 8 }}>
          <Text className="text-base font-medium text-ink">
            {debouncedSearch || status ? "Nenhuma prova encontrada." : "Nenhuma prova cadastrada."}
          </Text>
          <Text className="text-sm text-ink-muted text-center">
            Cadastre a prova, escolha as disciplinas e a nota máxima de cada uma, e envie o link aos responsáveis.
          </Text>
        </View>
      ) : (
        <View className={TABLE_CONTAINER}>
          <ScrollView horizontal={isMobile} contentContainerStyle={{ width: isMobile ? undefined : "100%" }}>
            <View style={{ width: "100%" }}>
              <View className={TABLE_HEADER_ROW} style={TABLE_HEADER_ROW_STYLE}>
                <Text className={TABLE_HEADER_CELL} style={columns.title}>Prova</Text>
                <Text className={TABLE_HEADER_CELL} style={columns.subjects}>Disciplinas (nota máxima)</Text>
                <Text className={TABLE_HEADER_CELL} style={columns.count}>Notas recebidas</Text>
                <Text className={TABLE_HEADER_CELL} style={columns.status}>Situação</Text>
              </View>
              {rows.map((exam, index) => (
                <DataTableRow key={exam.id} index={index} onPress={() => navigate("resultados-parciais-form", { examId: exam.id })}>
                  <View style={columns.title}>
                    <Text className={TABLE_CELL_SEMIBOLD} numberOfLines={1}>{exam.title}</Text>
                    <Text className={`${TABLE_CELL_SUBLINE} font-mono`} numberOfLines={1}>
                      {exam.exam_date ? isoToDisplay(exam.exam_date) : "Sem data"}
                    </Text>
                  </View>
                  <Text className={TABLE_CELL} style={columns.subjects} numberOfLines={2}>
                    {exam.subjects.map((s) => `${s.name} (${formatScore(s.max_score)})`).join(", ")}
                  </Text>
                  <Text className={TABLE_CELL_MONO} style={columns.count}>{exam.results_count}</Text>
                  <View style={columns.status}>
                    <Badge label={PARTIAL_EXAM_STATUS_LABELS[exam.status]} tone={PARTIAL_EXAM_STATUS_TONES[exam.status]} />
                  </View>
                </DataTableRow>
              ))}
            </View>
          </ScrollView>
          {meta.last_page > 1 ? (
            <Pagination
              currentPage={meta.current_page}
              lastPage={meta.last_page}
              total={meta.total}
              perPage={meta.per_page}
              onPageChange={setPage}
            />
          ) : null}
        </View>
      )}
    </ScrollView>
  );
}
