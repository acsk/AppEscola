import { Alert, Platform } from "react-native";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { drawTenantPdfHeader } from "./pdfTenantLetterhead";
import {
  PDF_COLOR,
  PDF_MARGIN,
  PDF_TYPE,
  drawDocumentTitle,
  drawFactsStrip,
  drawPageFooters,
  pdfTableStyles,
  setText,
} from "./pdfTheme";
import {
  formatScore,
  listPartialExamResults,
  type PageMeta,
  type PartialExam,
  type PartialExamResult,
} from "../services/partialExams";
import { getApiResponseBody } from "./apiErrors";

/**
 * PDF das notas recebidas no resultado parcial: um bloco por tipo de prova
 * (na ordem cadastrada) e, dentro de cada um, da maior para a menor nota.
 * Confidencial: só a equipe da escola gera este arquivo.
 */

const PER_PAGE = 100; // máximo aceito pela API

type Group = { title: string; rows: PartialExamResult[] };

/** Posição dentro do grupo (já ordenado): notas iguais dividem a posição. */
function positionsInGroup(rows: PartialExamResult[]): number[] {
  return rows.map((row) => rows.filter((other) => other.total_score > row.total_score).length + 1);
}

/** Busca todas as páginas (a API limita 100 por página). */
async function fetchAllResults(examId: number, typeId?: number): Promise<PartialExamResult[]> {
  const all: PartialExamResult[] = [];
  let page = 1;
  let lastPage = 1;
  do {
    const response = await listPartialExamResults(examId, { type_id: typeId, page, per_page: PER_PAGE });
    const body = getApiResponseBody<{ data: PartialExamResult[]; meta: PageMeta }>(response.data);
    all.push(...(body?.data ?? []));
    lastPage = body?.meta?.last_page ?? 1;
    page += 1;
  } while (page <= lastPage);
  return all;
}

function groupByType(exam: PartialExam, rows: PartialExamResult[]): Group[] {
  const byScore = (a: PartialExamResult, b: PartialExamResult) =>
    b.total_score - a.total_score || a.student_name.localeCompare(b.student_name, "pt-BR");
  const types = exam.types ?? [];

  if (types.length === 0) return [{ title: "Todos os alunos", rows: [...rows].sort(byScore) }];

  const groups: Group[] = types.map((t) => ({
    title: t.name,
    rows: rows.filter((r) => r.type_id === t.id).sort(byScore),
  }));
  const untyped = rows.filter((r) => r.type_id == null || !types.some((t) => t.id === r.type_id));
  if (untyped.length > 0) groups.push({ title: "Sem tipo informado", rows: untyped.sort(byScore) });
  return groups;
}

function fileSlug(title: string): string {
  return (
    title
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase()
      .slice(0, 40) || "resultado-parcial"
  );
}

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("pt-BR");
}

/** Gera e baixa o PDF. typeId: só um tipo (o filtro da tela); sem ele, todos. Devolve quantos alunos saíram. */
export async function exportPartialExamResultsPdf(exam: PartialExam, typeId?: number): Promise<number> {
  if (Platform.OS !== "web" || typeof window === "undefined") {
    Alert.alert("Exportação disponível apenas na versão web.");
    return 0;
  }

  const rows = await fetchAllResults(exam.id, typeId);
  const groups = groupByType(exam, rows).filter((g) => !typeId || g.rows.length > 0);
  const onlyType = typeId ? exam.types?.find((t) => t.id === typeId)?.name : null;

  // Muitas disciplinas: página deitada para caber as colunas.
  const landscape = exam.subjects.length > 3;
  const doc = new jsPDF({ orientation: landscape ? "landscape" : "portrait", unit: "mm", format: "a4" });
  let cursorY = await drawTenantPdfHeader(doc, { marginLeft: PDF_MARGIN, marginRight: PDF_MARGIN, showGeneratedAt: true });

  cursorY = drawDocumentTitle(doc, cursorY, {
    overline: "Resultado parcial · confidencial",
    title: exam.title,
    description: [
      exam.exam_date ? `Prova de ${fmtDate(exam.exam_date)}` : null,
      onlyType ? `Tipo: ${onlyType}` : (exam.types?.length ?? 0) > 0 ? "Agrupado por tipo de prova" : null,
      "Ordenado da maior para a menor nota",
    ]
      .filter(Boolean)
      .join(" · "),
  });

  cursorY = drawFactsStrip(doc, cursorY, [
    { label: "Envios", value: String(rows.length) },
    { label: "Nota máxima", value: formatScore(exam.max_total) },
    ...(onlyType
      ? [{ label: "Tipo", value: onlyType }]
      : (exam.types ?? []).slice(0, 4).map((t) => ({
          label: t.name,
          value: String(rows.filter((r) => r.type_id === t.id).length),
        }))),
  ]);

  const right = (content: string) => ({ content, styles: { halign: "right" as const } });
  const head = [
    [
      "Pos.",
      "Aluno",
      ...exam.subjects.map((s) => right(`${s.name}\n/ ${formatScore(s.max_score)}`)),
      right(`Total\n/ ${formatScore(exam.max_total)}`),
    ],
  ];
  const scoreCols = Object.fromEntries(
    exam.subjects.map((_, i) => [i + 2, { halign: "right" as const, cellWidth: 22 }]),
  );

  groups.forEach((group) => {
    const positions = positionsInGroup(group.rows);
    const pageHeight = doc.internal.pageSize.getHeight();
    if (cursorY > pageHeight - 40) {
      doc.addPage();
      cursorY = PDF_MARGIN + 4;
    }
    cursorY += 4;
    setText(doc, PDF_COLOR.ink, PDF_TYPE.subtitle, "bold");
    doc.text(group.title, PDF_MARGIN, cursorY);
    setText(doc, PDF_COLOR.inkSubtle, PDF_TYPE.caption);
    doc.text(
      `${group.rows.length} aluno${group.rows.length === 1 ? "" : "s"}`,
      doc.internal.pageSize.getWidth() - PDF_MARGIN,
      cursorY,
      { align: "right" },
    );
    cursorY += 2;

    autoTable(doc, {
      ...pdfTableStyles(),
      startY: cursorY,
      margin: { left: PDF_MARGIN, right: PDF_MARGIN, bottom: 16 },
      head,
      body:
        group.rows.length > 0
          ? group.rows.map((r, i) => [
              `${positions[i]}º`,
              `${r.student_name}\nResp.: ${r.guardian_name}`,
              ...exam.subjects.map((s) => formatScore(r.scores[String(s.id)])),
              formatScore(r.total_score),
            ])
          : [[{ content: "Nenhuma nota enviada neste tipo.", colSpan: exam.subjects.length + 3, styles: { textColor: PDF_COLOR.inkSubtle, halign: "center" as const } }]],
      columnStyles: {
        0: { cellWidth: 12, textColor: PDF_COLOR.inkSubtle },
        ...scoreCols,
        [exam.subjects.length + 2]: { halign: "right" as const, cellWidth: 22, fontStyle: "bold" as const },
      },
    });
    cursorY = ((doc as any).lastAutoTable?.finalY ?? cursorY) + 4;
  });

  drawPageFooters(doc, `Resultado parcial · ${exam.title}`);
  doc.save(`resultado-parcial-${fileSlug(exam.title)}${onlyType ? `-${fileSlug(onlyType)}` : ""}.pdf`);
  return rows.length;
}
