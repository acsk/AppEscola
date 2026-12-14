import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { FileDown } from "lucide-react-native";
import Panel from "../ui/Panel";
import Button from "../ui/Button";
import FormInput from "../ui/FormInput";
import FormSelect from "../ui/FormSelect";
import Pagination from "../ui/Pagination";
import DataTableRow from "../ui/DataTableRow";
import DeleteIconButton from "../ui/DeleteIconButton";
import ConfirmModal from "../ui/ConfirmModal";
import {
  TABLE_CELL_MONO,
  TABLE_CELL_SEMIBOLD,
  TABLE_CELL_SUBLINE,
  TABLE_CONTAINER,
  TABLE_HEADER_CELL,
  TABLE_HEADER_ROW,
  TABLE_HEADER_ROW_STYLE,
} from "../ui/dataTableStyles";
import { useResponsiveLayout } from "../../hooks/useResponsiveLayout";
import { getApiErrorMessage, getApiResponseBody, showApiErrorToast, showApiToast } from "../../utils/apiErrors";
import {
  deletePartialExamResult,
  formatScore,
  listPartialExamResults,
  type PageMeta,
  type PartialExam,
  type PartialExamResult,
} from "../../services/partialExams";
import { exportPartialExamResultsPdf } from "../../utils/partialExamResultsPdf";

type Toast = { visible: boolean; type: "success" | "error"; message: string };

type Props = {
  exam: PartialExam;
  /** Recarrega a prova (contagem de notas e trava das disciplinas) após excluir um envio. */
  onChanged: () => void;
  setToast: React.Dispatch<React.SetStateAction<Toast>>;
};

const EMPTY_META: PageMeta = { current_page: 1, last_page: 1, per_page: 20, total: 0 };

/** Notas enviadas pelos responsáveis, com posição pela soma. Confidencial: só no painel. */
export default function PartialExamResultsPanel({ exam, onChanged, setToast }: Props) {
  const { isMobile } = useResponsiveLayout();
  const [rows, setRows] = useState<PartialExamResult[]>([]);
  const [meta, setMeta] = useState<PageMeta>(EMPTY_META);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [typeId, setTypeId] = useState("");
  const types = exam.types ?? [];
  const [toDelete, setToDelete] = useState<PartialExamResult | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await listPartialExamResults(exam.id, {
        search: debouncedSearch || undefined,
        type_id: typeId ? Number(typeId) : undefined,
        page,
      });
      const body = getApiResponseBody<{ data: PartialExamResult[]; meta: PageMeta }>(response.data);
      setRows(body?.data ?? []);
      setMeta(body?.meta ?? EMPTY_META);
    } catch (e) {
      setRows([]);
      setMeta(EMPTY_META);
      setError(getApiErrorMessage(e, "Não foi possível carregar as notas."));
    } finally {
      setLoading(false);
    }
  }, [exam.id, debouncedSearch, typeId, page]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      const response = await deletePartialExamResult(exam.id, toDelete.id);
      showApiToast(setToast, response.data, "Envio excluído.");
      setToDelete(null);
      await load();
      onChanged();
    } catch (e) {
      showApiErrorToast(setToast, e, "Não foi possível excluir o envio.");
    } finally {
      setDeleting(false);
    }
  };

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      const count = await exportPartialExamResultsPdf(exam, typeId ? Number(typeId) : undefined);
      setToast({ visible: true, type: "success", message: `PDF gerado com ${count} ${count === 1 ? "envio" : "envios"}.` });
    } catch (e) {
      showApiErrorToast(setToast, e, "Não foi possível gerar o PDF.");
    } finally {
      setExporting(false);
    }
  };

  const col = {
    pos: { width: 56 },
    name: { flex: 2.4, minWidth: 220 },
    score: { flex: 1, minWidth: 96, alignItems: "flex-end" as const },
    total: { flex: 1, minWidth: 96, alignItems: "flex-end" as const },
    action: { width: 48, alignItems: "flex-end" as const },
  };

  return (
    <Panel
      title="Notas recebidas"
      description={`${exam.results_count} ${exam.results_count === 1 ? "envio" : "envios"}. Visível só para a equipe da escola; os responsáveis não veem esta lista.`}
      actions={
        <Button
          variant="secondary"
          size="sm"
          icon={FileDown}
          label={typeId ? "Exportar PDF do tipo" : "Exportar PDF"}
          onPress={handleExportPdf}
          loading={exporting}
          disabled={exam.results_count === 0}
        />
      }
    >
      <View style={{ gap: 12 }}>
        <View className="flex-row flex-wrap" style={{ gap: 12 }}>
          <View style={{ flex: 2, minWidth: isMobile ? "100%" : 260, maxWidth: isMobile ? undefined : 420 }}>
            <FormInput
              label="Buscar"
              value={search}
              onChangeText={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Nome do aluno ou do responsável"
            />
          </View>
          {types.length > 0 ? (
            <View style={{ flex: 1, minWidth: isMobile ? "100%" : 200, maxWidth: isMobile ? undefined : 280 }}>
              <FormSelect
                label="Tipo de prova"
                value={typeId}
                options={[{ value: "", label: "Todos os tipos" }, ...types.map((t) => ({ value: String(t.id), label: t.name }))]}
                onChange={(v) => {
                  setTypeId(v);
                  setPage(1);
                }}
              />
            </View>
          ) : null}
        </View>
        {types.length > 0 ? (
          <Text className="text-xs text-ink-subtle">
            {typeId
              ? "Posição contada entre alunos deste tipo de prova."
              : "Posição geral, da maior para a menor nota. Escolha um tipo para ver a posição dentro dele."}
          </Text>
        ) : null}

        {loading ? (
          <ActivityIndicator style={{ marginVertical: 24 }} color="var(--ds-brand)" />
        ) : error ? (
          <Text className="text-sm text-danger">{error}</Text>
        ) : rows.length === 0 ? (
          <Text className="text-sm text-ink-muted" style={{ paddingVertical: 16 }}>
            {debouncedSearch ? "Nenhum envio encontrado com esse nome." : "Nenhuma nota enviada ainda."}
          </Text>
        ) : (
          <View className={TABLE_CONTAINER}>
            <ScrollView horizontal={isMobile} contentContainerStyle={{ width: isMobile ? undefined : "100%" }}>
              <View style={{ width: "100%" }}>
                <View className={TABLE_HEADER_ROW} style={TABLE_HEADER_ROW_STYLE}>
                  <Text className={TABLE_HEADER_CELL} style={col.pos}>Posição</Text>
                  <Text className={TABLE_HEADER_CELL} style={col.name}>Aluno</Text>
                  {exam.subjects.map((s) => (
                    <View key={s.id} style={col.score}>
                      <Text className={TABLE_HEADER_CELL} numberOfLines={1}>{s.name}</Text>
                      <Text className="text-xs text-ink-subtle font-mono">/ {formatScore(s.max_score)}</Text>
                    </View>
                  ))}
                  <View style={col.total}>
                    <Text className={TABLE_HEADER_CELL}>Total</Text>
                    <Text className="text-xs text-ink-subtle font-mono">/ {formatScore(exam.max_total)}</Text>
                  </View>
                  <View style={col.action} />
                </View>
                {rows.map((row, index) => (
                  <DataTableRow key={row.id} index={index}>
                    <Text className={TABLE_CELL_MONO} style={col.pos}>{row.position ?? "—"}º</Text>
                    <View style={col.name}>
                      <Text className={TABLE_CELL_SEMIBOLD} numberOfLines={1}>{row.student_name}</Text>
                      <Text className={TABLE_CELL_SUBLINE} numberOfLines={1}>
                        {types.length > 0 ? `${row.type_name ?? "Sem tipo"} · ` : ""}Resp.: {row.guardian_name}
                      </Text>
                    </View>
                    {exam.subjects.map((s) => (
                      <View key={s.id} style={col.score}>
                        <Text className={TABLE_CELL_MONO}>{formatScore(row.scores[String(s.id)])}</Text>
                      </View>
                    ))}
                    <View style={col.total}>
                      <Text className={`${TABLE_CELL_MONO} font-semibold`}>{formatScore(row.total_score)}</Text>
                    </View>
                    <View style={col.action}>
                      <DeleteIconButton label={`Excluir envio de ${row.student_name}`} onPress={() => setToDelete(row)} />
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
      </View>

      <ConfirmModal
        visible={toDelete !== null}
        title="Excluir envio"
        message={`A nota enviada para ${toDelete?.student_name ?? ""} será excluída. O responsável poderá enviar de novo.`}
        onConfirm={handleDelete}
        onCancel={() => setToDelete(null)}
        loading={deleting}
      />
    </Panel>
  );
}
