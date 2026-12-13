import "./global.css";
import { color } from "./constants/theme";
import { useState, useEffect } from "react";
import { loadAsync } from "expo-font";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { View, ActivityIndicator, Text, TouchableOpacity, useWindowDimensions, Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import Sidebar from "./components/Sidebar";
import Header from "./components/Header";
import api from "./services/api";
import buildInfo from "./buildInfo.json";
import LoginScreen from "./screens/LoginScreen";
import DashboardScreen from "./screens/DashboardScreen";
import StudentsScreen from "./screens/alunos";
import StudentFormScreen from "./screens/alunos/StudentFormScreen";
import StudentPerformanceScreen from "./screens/alunos/StudentPerformanceScreen";
import StudentReportCardScreen from "./screens/alunos/StudentReportCardScreen";
import StudentAcademicHistoryScreen from "./screens/alunos/StudentAcademicHistoryScreen";
import GuardiansScreen from "./screens/GuardiansScreen";
import CoursesScreen from "./screens/cursos";
import CourseFormScreen from "./screens/cursos/CourseFormScreen";
import BundlesScreen from "./screens/cursos/BundlesScreen";
import BundleFormScreen from "./screens/cursos/BundleFormScreen";
import SubjectsScreen from "./screens/SubjectsScreen";
import SchoolClassesScreen from "./screens/turmas";
import SchoolClassFormScreen from "./screens/turmas/SchoolClassFormScreen";
import SchoolClassAttendanceScreen from "./screens/turmas/SchoolClassAttendanceScreen";
import EnrollmentsScreen from "./screens/matriculas";
import EnrollmentFormScreen from "./screens/matriculas/EnrollmentFormScreen";
import EnrollmentDetailScreen from "./screens/matriculas/EnrollmentDetailScreen";
import InvoicesScreen from "./screens/InvoicesScreen";
import PaymentProvidersScreen from "./screens/payments/PaymentProvidersScreen";
import PaymentProvidersCrudScreen from "./screens/payments/PaymentProvidersCrudScreen";
import { ExamsScreen, ExamFormScreen, ExamAttemptsScreen } from "./screens/simulados";
import {
  OfficialAssessmentsScreen,
  OfficialAssessmentFormScreen,
} from "./screens/avaliacoes-oficiais";
import { PastExamsScreen } from "./screens/provas-anteriores";
import { PartialExamsScreen, PartialExamFormScreen } from "./screens/resultados-parciais";
import TenantsScreen from "./screens/tenants/TenantsScreen";
import ExamTypesScreen from "./screens/admin/ExamTypesScreen";
import { QuestionBankScreen, QuestionClassifyScreen, QuestionEditScreen, QuestionTaxonomyScreen } from "./screens/banco-questoes";
import TenantFormScreen from "./screens/tenants/TenantFormScreen";
import SaasDashboardScreen from "./screens/saas/SaasDashboardScreen";
import TenantDetailScreen from "./screens/saas/TenantDetailScreen";
import SaasPlansScreen from "./screens/saas/SaasPlansScreen";
import SaasBillingPreviewScreen from "./screens/saas/SaasBillingPreviewScreen";
import SaasYearCloseScreen from "./screens/saas/SaasYearCloseScreen";
import SaasSubscriptionsScreen from "./screens/saas/SaasSubscriptionsScreen";
import SaasFeaturesScreen from "./screens/saas/SaasFeaturesScreen";
import GlobalAdminsScreen from "./screens/saas/GlobalAdminsScreen";
import SaasMonitoringScreen from "./screens/saas/SaasMonitoringScreen";
import SaasUsageScreen from "./screens/saas/SaasUsageScreen";
import SaasReportsScreen from "./screens/saas/SaasReportsScreen";
import SaasAuditScreen from "./screens/saas/SaasAuditScreen";
import SaasAiUsageScreen from "./screens/saas/SaasAiUsageScreen";
import SaasInsightsScreen from "./screens/saas/SaasInsightsScreen";
import SaasHealthScreen from "./screens/saas/SaasHealthScreen";
import SaasAlertsScreen from "./screens/saas/SaasAlertsScreen";
import EmailSettingsScreen from "./screens/configuracoes/EmailSettingsScreen";
import TenantStatusBanner from "./components/saas/TenantStatusBanner";
import { fetchTenantEntitlements, type TenantEntitlements } from "./services/saas";
import { UsersScreen, UserFormScreen } from "./screens/users";
import { AiSettingsScreen, BillingSettingsScreen, MobileThemeSettingsScreen } from "./screens/configuracoes";
import { NotificationsScreen } from "./screens/notificacoes";
import { CalendarScreen } from "./screens/calendario";
import FirstAccessPasswordScreen from "./screens/FirstAccessPasswordScreen";
import { ClassStudentsReportScreen, FinanceReportScreen } from "./screens/relatorios";
import FinanceOverviewScreen from "./screens/financeiro/FinanceOverviewScreen";
import CoraIntegrationScreen from "./screens/financeiro/CoraIntegrationScreen";
import BankReconciliationScreen from "./screens/financeiro/BankReconciliationScreen";
import PayablesScreen from "./screens/financeiro/PayablesScreen";
import CashFlowScreen from "./screens/financeiro/CashFlowScreen";
import FinanceSettingsScreen from "./screens/financeiro/FinanceSettingsScreen";
import FinanceReportsScreen from "./screens/financeiro/FinanceReportsScreen";
import {
  BiAssessmentDetailScreen,
  BiAssessmentsScreen,
  BiClassDetailScreen,
  BiClassesScreen,
  BiDiagnosisScreen,
  BiEffectivenessScreen,
  BiEngagementScreen,
  BiFollowUpScreen,
  BiInsightsScreen,
  BiOutcomesScreen,
  BiOverviewScreen,
  BiPerformanceScreen,
  BiPrioritiesScreen,
  BiProfilesScreen,
  BiReportsScreen,
  BiStudentEvolutionScreen,
  BiStudentsScreen,
  BiSubjectsScreen,
} from "./screens/inteligencia";
import { fetchBiMeta, type BiSection } from "./services/biService";

import type { NavState } from "./types/navigation";
import { canManageExams as roleCanManageExams, canViewFinance as roleCanViewFinance } from "./utils/permissions";

const CURRENT_BUILD_VERSION = String((buildInfo as any)?.version ?? "-");

const compareBuildVersions = (left: string, right: string) => {
  const normalize = (value: string) =>
    String(value || "")
      .trim()
      .replace(/^v/i, "")
      .split(".")
      .map((part) => Number.parseInt(part, 10) || 0);

  const leftParts = normalize(left);
  const rightParts = normalize(right);
  const max = Math.max(leftParts.length, rightParts.length);

  for (let i = 0; i < max; i++) {
    const a = leftParts[i] ?? 0;
    const b = rightParts[i] ?? 0;
    if (a > b) return 1;
    if (a < b) return -1;
  }

  return 0;
};

let iconFontsPromise: Promise<void> | null = null;

function ensureIconFontsLoaded() {
  if (typeof window === "undefined") {
    return Promise.resolve();
  }

  if (!iconFontsPromise) {
    iconFontsPromise = loadAsync({
      ionicons: require("./assets/fonts/Ionicons.ttf"),
      feather: require("./assets/fonts/Feather.ttf"),
    }).then(() => undefined);
  }

  return iconFontsPromise;
}

// ── Hash routing helpers ───────────────────────────────────────────────────────

const SCREEN_SLUGS = [
  "responsaveis",
  "cursos",
  "disciplinas",
  "turmas",
  "matriculas",
  "cobrancas",
  "bancos",
  "bancos_crud",
  "pagamentos",
  "configuracao-provedores",
  "dashboard",
  "pacotes",
  "simulados",
  "simulados-tentativas",
  "avaliacoes-oficiais",
  "avaliacoes-oficiais-form",
  "resultados-parciais",
  "resultados-parciais-form",
  "provas-anteriores",
  "tenants",
  "tipos-prova",
  "users",
  "matriculas-detail",
  "configuracoes-cobranca",
  "configuracoes-tema-mobile",
  "configuracoes-ia",
  "configuracoes-email",
  "notificacoes",
  "calendario",
  "relatorios-turmas",
];

/** Telas do super admin fora de uma instituição (o resto é do tenant). */
const isPlatformScreen = (screen: string) =>
  screen.startsWith("saas-") || screen.startsWith("tenants") || screen.startsWith("users") || screen === "tipos-prova";

function hashToNav(hash: string): NavState {
  const [path, query = ""] = hash.replace(/^#\/?/, "").split("?");
  const [seg0, seg1] = path.split("/").filter(Boolean);

  // Banco de questões: o estado da listagem (filtros, aba, ordem, página) fica na query do hash.
  if (seg0 === "questoes") {
    if (seg1 === "nova") return { screen: "questoes-nova", params: { query } };
    const id = seg1 ? parseInt(seg1, 10) : NaN;
    const seg2 = path.split("/").filter(Boolean)[2];
    if (!isNaN(id) && id > 0 && seg2 === "editar") return { screen: "questoes-editar", params: { questionId: id, query } };
    if (!isNaN(id) && id > 0) return { screen: "questoes-classificar", params: { questionId: id, query } };
    return { screen: "questoes", params: { query } };
  }
  if (seg0 === "questoes-taxonomia") return { screen: "questoes-taxonomia" };

  if (seg0 === "bancos") {
    return { screen: "bancos_crud" };
  }

  if (seg0 === "configuracao-provedores") {
    return { screen: "pagamentos" };
  }

  // URL legada (#/alunos-performance) — redireciona para lista ou desempenho com id
  if (seg0 === "alunos-performance") {
    const legacyId = seg1 ? parseInt(seg1, 10) : NaN;
    if (!isNaN(legacyId) && legacyId > 0) {
      return { screen: "alunos-performance", params: { studentId: legacyId } };
    }
    return { screen: "alunos" };
  }

  if (seg0 === "alunos") {
    if (!seg1) return { screen: "alunos" };
    if (seg1 === "novo") return { screen: "alunos-form", params: { studentId: null } };
    const id = parseInt(seg1, 10);
    if (!isNaN(id)) {
      const [, , seg2] = path.split("/").filter(Boolean);
      if (seg2 === "desempenho") {
        return { screen: "alunos-performance", params: { studentId: id } };
      }
      if (seg2 === "boletim") {
        return { screen: "alunos-boletim", params: { studentId: id } };
      }
      if (seg2 === "historico") {
        return { screen: "alunos-historico", params: { studentId: id } };
      }
      return { screen: "alunos-form", params: { studentId: id } };
    }
    return { screen: "alunos" };
  }

  if (seg0 === "cursos") {
    if (!seg1) return { screen: "cursos" };
    if (seg1 === "novo") return { screen: "cursos-form", params: { courseId: null } };
    const id = parseInt(seg1, 10);
    if (!isNaN(id)) return { screen: "cursos-form", params: { courseId: id } };
    return { screen: "cursos" };
  }

  if (seg0 === "pacotes") {
    if (!seg1) return { screen: "pacotes" };
    if (seg1 === "novo") return { screen: "pacotes-form", params: { bundleId: null } };
    const id = parseInt(seg1, 10);
    if (!isNaN(id)) return { screen: "pacotes-form", params: { bundleId: id } };
    return { screen: "pacotes" };
  }

  if (seg0 === "matriculas") {
    if (!seg1) return { screen: "matriculas" };
    if (seg1 === "nova") return { screen: "matriculas-form" };
    const id = parseInt(seg1, 10);
    if (!isNaN(id)) return { screen: "matriculas-detail", params: { enrollmentId: id } };
    return { screen: "matriculas" };
  }

  if (seg0 === "turmas") {
    if (!seg1) return { screen: "turmas" };
    if (seg1 === "nova") return { screen: "turmas-form", params: { classId: null } };
    const id = parseInt(seg1, 10);
    if (!isNaN(id)) {
      const [,, seg2] = path.split("/").filter(Boolean);
      if (seg2 === "frequencia") return { screen: "turmas-frequencia", params: { classId: id } };
      return { screen: "turmas-form", params: { classId: id } };
    }
    return { screen: "turmas" };
  }

  if (seg0 === "simulados") {
    const listQuery = query ? { query } : {};
    if (!seg1) return { screen: "simulados", params: query ? { query } : undefined };
    if (seg1 === "tentativas") {
      const [,, seg2] = path.split("/").filter(Boolean);
      return {
        screen: "simulados-tentativas",
        params: { ...(seg2 ? { status: seg2 } : {}), ...listQuery },
      };
    }
    if (seg1 === "novo") return { screen: "simulados-form", params: { examId: null, ...listQuery } };
    const id = parseInt(seg1, 10);
    if (!isNaN(id)) return { screen: "simulados-form", params: { examId: id, ...listQuery } };
    return { screen: "simulados", params: query ? { query } : undefined };
  }

  if (seg0 === "resultados-parciais") {
    if (!seg1) return { screen: "resultados-parciais" };
    if (seg1 === "nova") return { screen: "resultados-parciais-form", params: { examId: null } };
    const id = parseInt(seg1, 10);
    if (!isNaN(id)) return { screen: "resultados-parciais-form", params: { examId: id } };
    return { screen: "resultados-parciais" };
  }

  if (seg0 === "avaliacoes-oficiais") {
    if (!seg1) return { screen: "avaliacoes-oficiais" };
    if (seg1 === "nova") return { screen: "avaliacoes-oficiais-form", params: { assessmentId: null } };
    const id = parseInt(seg1, 10);
    if (!isNaN(id)) return { screen: "avaliacoes-oficiais-form", params: { assessmentId: id } };
    return { screen: "avaliacoes-oficiais" };
  }

  if (seg0 === "plataforma") {
    if (seg1 === "planos") return { screen: "saas-plans" };
    if (seg1 === "assinaturas") return { screen: "saas-subscriptions" };
    if (seg1 === "cobranca") return { screen: "saas-billing" };
    if (seg1 === "fechamento") return { screen: "saas-year-close" };
    if (seg1 === "funcionalidades") return { screen: "saas-features" };
    if (seg1 === "monitoramento") return { screen: "saas-monitoring" };
    if (seg1 === "consumo") return { screen: "saas-usage" };
    if (seg1 === "ia") return { screen: "saas-ai" };
    if (seg1 === "indicadores") return { screen: "saas-insights" };
    if (seg1 === "saude") return { screen: "saas-health" };
    if (seg1 === "alertas") return { screen: "saas-alerts" };
    if (seg1 === "relatorios") return { screen: "saas-reports" };
    if (seg1 === "administradores") return { screen: "saas-admins" };
    if (seg1 === "auditoria") return { screen: "saas-audit" };
    return { screen: "saas-dashboard" };
  }

  if (seg0 === "tenants") {
    if (!seg1) return { screen: "tenants" };
    if (seg1 === "novo") return { screen: "tenants-form", params: { tenantId: null } };
    const id = parseInt(seg1, 10);
    if (!isNaN(id) && path.split("/").filter(Boolean)[2] === "detalhes") {
      const tab = path.split("/").filter(Boolean)[3];
      return { screen: "tenants-detail", params: { tenantId: id, ...(tab ? { tab } : {}) } };
    }
    if (!isNaN(id)) return { screen: "tenants-form", params: { tenantId: id } };
    return { screen: "tenants" };
  }

  if (seg0 === "users") {
    if (!seg1) return { screen: "users" };
    if (seg1 === "novo") return { screen: "users-form", params: { userId: null } };
    const id = parseInt(seg1, 10);
    if (!isNaN(id)) return { screen: "users-form", params: { userId: id } };
    return { screen: "users" };
  }

  if (seg0 === "configuracoes") {
    if (seg1 === "tema-mobile") return { screen: "configuracoes-tema-mobile" };
    if (seg1 === "ia") return { screen: "configuracoes-ia" };
    if (seg1 === "email") return { screen: "configuracoes-email" };
    if (seg1 === "cobranca") return { screen: "configuracoes-cobranca" };
    return { screen: "configuracoes-cobranca" };
  }

  if (seg0 === "inteligencia") {
    if (seg1 === "alunos") {
      const id = parseInt(path.split("/").filter(Boolean)[2] ?? "", 10);
      return isNaN(id) ? { screen: "bi-students" } : { screen: "bi-student", params: { studentId: id } };
    }
    if (seg1 === "diagnostico") {
      const id = parseInt(path.split("/").filter(Boolean)[2] ?? "", 10);
      return { screen: "bi-diagnosis", params: isNaN(id) ? undefined : { studentId: id } };
    }
    if (seg1 === "perfis") return { screen: "bi-profiles" };
    if (seg1 === "acompanhamento") return { screen: "bi-follow-up" };
    if (seg1 === "engajamento") return { screen: "bi-engagement" };
    if (seg1 === "efetividade") return { screen: "bi-effectiveness" };
    if (seg1 === "relatorios") return { screen: "bi-reports" };
    if (seg1 === "insights") return { screen: "bi-insights" };
    if (seg1 === "aprovacoes") return { screen: "bi-outcomes" };
    if (seg1 === "desempenho") return { screen: "bi-performance" };
    if (seg1 === "prioritarios") return { screen: "bi-priorities" };
    if (seg1 === "turmas") {
      const id = parseInt(path.split("/").filter(Boolean)[2] ?? "", 10);
      return isNaN(id) ? { screen: "bi-classes" } : { screen: "bi-class", params: { schoolClassId: id } };
    }
    if (seg1 === "simulados") {
      const [, , modality, rawId] = path.split("/").filter(Boolean);
      const id = parseInt(rawId ?? "", 10);
      if ((modality === "online" || modality === "presencial") && !isNaN(id)) {
        return { screen: "bi-assessment", params: { modality, assessmentId: id } };
      }
      return { screen: "bi-assessments" };
    }
    if (seg1 === "disciplinas") {
      const id = parseInt(path.split("/").filter(Boolean)[2] ?? "", 10);
      return { screen: "bi-subjects", params: isNaN(id) ? undefined : { subjectId: id } };
    }
    return { screen: "bi-overview" };
  }

  if (seg0 === "financeiro") {
    if (seg1 === "integracao-cora") return { screen: "financeiro-cora" };
    if (seg1 === "conciliacao") return { screen: "financeiro-conciliacao" };
    if (seg1 === "contas-a-pagar") return { screen: "financeiro-contas-a-pagar" };
    if (seg1 === "fluxo-de-caixa") return { screen: "financeiro-fluxo-de-caixa" };
    if (seg1 === "configuracoes") return { screen: "financeiro-configuracoes" };
    if (seg1 === "relatorios") return { screen: "financeiro-relatorios" };
    return { screen: "financeiro-visao-geral" };
  }

  if (seg0 === "relatorios") {
    if (seg1 === "financeiro") return { screen: "relatorios-financeiro" };
    if (seg1 === "turmas") return { screen: "relatorios-turmas" };
    return { screen: "relatorios-turmas" };
  }

  if (seg0 && SCREEN_SLUGS.includes(seg0)) return { screen: seg0 };
  return { screen: "dashboard" };
}

function navToHash(nav: NavState): string {
  if (nav.screen === "questoes") {
    const query = nav.params?.query;
    return query ? `#/questoes?${query}` : "#/questoes";
  }
  if (nav.screen === "questoes-nova" || nav.screen === "questoes-editar") {
    const query = nav.params?.query;
    const base = nav.screen === "questoes-nova" ? "#/questoes/nova" : `#/questoes/${nav.params?.questionId}/editar`;
    return `${base}${query ? `?${query}` : ""}`;
  }
  if (nav.screen === "questoes-classificar") {
    const query = nav.params?.query;
    return `#/questoes/${nav.params?.questionId}${query ? `?${query}` : ""}`;
  }
  if (nav.screen === "bancos_crud") return "#/bancos";
  if (nav.screen === "pagamentos") return "#/configuracao-provedores";
  if (nav.screen === "alunos-form") {
    const id = nav.params?.studentId;
    return id != null ? `#/alunos/${id}` : "#/alunos/novo";
  }
  if (nav.screen === "alunos-performance") {
    const id = nav.params?.studentId;
    return id != null ? `#/alunos/${id}/desempenho` : "#/alunos";
  }
  if (nav.screen === "alunos-boletim") {
    const id = nav.params?.studentId;
    return id != null ? `#/alunos/${id}/boletim` : "#/alunos";
  }
  if (nav.screen === "alunos-historico") {
    const id = nav.params?.studentId;
    return id != null ? `#/alunos/${id}/historico` : "#/alunos";
  }
  if (nav.screen === "cursos-form") {
    const id = nav.params?.courseId;
    return id != null ? `#/cursos/${id}` : "#/cursos/novo";
  }
  if (nav.screen === "pacotes-form") {
    const id = nav.params?.bundleId;
    return id != null ? `#/pacotes/${id}` : "#/pacotes/novo";
  }
  if (nav.screen === "matriculas-form") return "#/matriculas/nova";
  if (nav.screen === "matriculas-detail") {
    const id = nav.params?.enrollmentId;
    return id != null ? `#/matriculas/${id}` : "#/matriculas";
  }
  if (nav.screen === "simulados") {
    const query = nav.params?.query;
    return query ? `#/simulados?${query}` : "#/simulados";
  }
  if (nav.screen === "simulados-form") {
    const id = nav.params?.examId;
    const query = nav.params?.query;
    const base = id != null ? `#/simulados/${id}` : "#/simulados/novo";
    return query ? `${base}?${query}` : base;
  }
  if (nav.screen === "simulados-tentativas") {
    const status = nav.params?.status;
    const query = nav.params?.query;
    const base = status ? `#/simulados/tentativas/${status}` : "#/simulados/tentativas";
    return query ? `${base}?${query}` : base;
  }
  if (nav.screen === "resultados-parciais-form") {
    const id = nav.params?.examId as number | null | undefined;
    return id != null ? `#/resultados-parciais/${id}` : "#/resultados-parciais/nova";
  }
  if (nav.screen === "avaliacoes-oficiais-form") {
    const id = nav.params?.assessmentId as number | null | undefined;
    return id != null ? `#/avaliacoes-oficiais/${id}` : "#/avaliacoes-oficiais/nova";
  }
  if (nav.screen === "turmas-form") {
    const id = nav.params?.classId;
    return id != null ? `#/turmas/${id}` : "#/turmas/nova";
  }
  if (nav.screen === "turmas-frequencia") {
    const id = nav.params?.classId;
    return id != null ? `#/turmas/${id}/frequencia` : "#/turmas";
  }
  if (nav.screen === "saas-dashboard") return "#/plataforma";
  if (nav.screen === "tenants-detail") return `#/tenants/${nav.params?.tenantId}/detalhes${nav.params?.tab ? `/${nav.params.tab}` : ""}`;
  if (nav.screen === "saas-plans") return "#/plataforma/planos";
  if (nav.screen === "saas-subscriptions") return "#/plataforma/assinaturas";
  if (nav.screen === "saas-billing") return "#/plataforma/cobranca";
  if (nav.screen === "saas-year-close") return "#/plataforma/fechamento";
  if (nav.screen === "saas-features") return "#/plataforma/funcionalidades";
  if (nav.screen === "saas-monitoring") return "#/plataforma/monitoramento";
  if (nav.screen === "saas-usage") return "#/plataforma/consumo";
  if (nav.screen === "saas-ai") return "#/plataforma/ia";
  if (nav.screen === "saas-insights") return "#/plataforma/indicadores";
  if (nav.screen === "saas-health") return "#/plataforma/saude";
  if (nav.screen === "saas-alerts") return "#/plataforma/alertas";
  if (nav.screen === "saas-reports") return "#/plataforma/relatorios";
  if (nav.screen === "saas-admins") return "#/plataforma/administradores";
  if (nav.screen === "saas-audit") return "#/plataforma/auditoria";
  if (nav.screen === "tenants-form") {
    const id = nav.params?.tenantId;
    return id != null ? `#/tenants/${id}` : "#/tenants/novo";
  }
  if (nav.screen === "users-form") {
    const id = nav.params?.userId;
    return id != null ? `#/users/${id}` : "#/users/novo";
  }
  if (nav.screen === "configuracoes-tema-mobile") return "#/configuracoes/tema-mobile";
  if (nav.screen === "configuracoes-ia") return "#/configuracoes/ia";
  if (nav.screen === "configuracoes-email") return "#/configuracoes/email";
  if (nav.screen === "configuracoes-cobranca") return "#/configuracoes/cobranca";
  if (nav.screen === "bi-overview") return "#/inteligencia/visao-geral";
  if (nav.screen === "bi-students") return "#/inteligencia/alunos";
  if (nav.screen === "bi-student") return `#/inteligencia/alunos/${nav.params?.studentId}`;
  if (nav.screen === "bi-performance") return "#/inteligencia/desempenho";
  if (nav.screen === "bi-profiles") return "#/inteligencia/perfis";
  if (nav.screen === "bi-follow-up") return "#/inteligencia/acompanhamento";
  if (nav.screen === "bi-engagement") return "#/inteligencia/engajamento";
  if (nav.screen === "bi-effectiveness") return "#/inteligencia/efetividade";
  if (nav.screen === "bi-reports") return "#/inteligencia/relatorios";
  if (nav.screen === "bi-insights") return "#/inteligencia/insights";
  if (nav.screen === "bi-outcomes") return "#/inteligencia/aprovacoes";
  if (nav.screen === "bi-diagnosis") {
    const id = nav.params?.studentId;
    return id ? `#/inteligencia/diagnostico/${id}` : "#/inteligencia/diagnostico";
  }
  if (nav.screen === "bi-priorities") return "#/inteligencia/prioritarios";
  if (nav.screen === "bi-classes") return "#/inteligencia/turmas";
  if (nav.screen === "bi-class") return `#/inteligencia/turmas/${nav.params?.schoolClassId}`;
  if (nav.screen === "bi-assessments") return "#/inteligencia/simulados";
  if (nav.screen === "bi-assessment") return `#/inteligencia/simulados/${nav.params?.modality}/${nav.params?.assessmentId}`;
  if (nav.screen === "bi-subjects") {
    const id = nav.params?.subjectId;
    return id ? `#/inteligencia/disciplinas/${id}` : "#/inteligencia/disciplinas";
  }
  if (nav.screen === "financeiro-visao-geral") return "#/financeiro/visao-geral";
  if (nav.screen === "financeiro-cora") return "#/financeiro/integracao-cora";
  if (nav.screen === "financeiro-conciliacao") return "#/financeiro/conciliacao";
  if (nav.screen === "financeiro-contas-a-pagar") return "#/financeiro/contas-a-pagar";
  if (nav.screen === "financeiro-fluxo-de-caixa") return "#/financeiro/fluxo-de-caixa";
  if (nav.screen === "financeiro-configuracoes") return "#/financeiro/configuracoes";
  if (nav.screen === "financeiro-relatorios") return "#/financeiro/relatorios";
  if (nav.screen === "relatorios-turmas") return "#/relatorios/turmas";
  if (nav.screen === "relatorios-financeiro") return "#/relatorios/financeiro";
  return `#/${nav.screen}`;
}

// ── App ────────────────────────────────────────────────────────────────────────

function AppContent() {
  const { user, isLoading, mustChangePassword } = useAuth();
  const { width } = useWindowDimensions();
  const [apiVersion, setApiVersion] = useState<string>("-");
  const [reloadRequiredDialog, setReloadRequiredDialog] = useState<{
    visible: boolean;
    message: string;
  }>({
    visible: false,
    message: "Uma nova versão do painel está disponível. Recarregue para continuar.",
  });
  const [fontsReady, setFontsReady] = useState(typeof window === "undefined");
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [sessionExpiredDialog, setSessionExpiredDialog] = useState<{
    visible: boolean;
    message: string;
  }>({
    visible: false,
    message: "Sua sessão expirou. Faça login novamente.",
  });
  const [networkIssueDialog, setNetworkIssueDialog] = useState<{
    visible: boolean;
    message: string;
  }>({
    visible: false,
    message: "Sem comunicação com o servidor no momento.",
  });
  const isMobile = width < 768;
  const [biSections, setBiSections] = useState<BiSection[]>([]);

  // Menu "Inteligência Educacional": só as seções que a API libera para o papel e o plano do tenant.
  useEffect(() => {
    // Secretaria não acessa o BI: vê só o Acompanhamento (intervenções atribuídas a ela).
    if (user?.role === "secretaria") {
      setBiSections([{ key: "follow_up", label: "Acompanhamento pedagógico", plan: "advanced", available: true }]);
      return;
    }
    if (!user || !["super_admin", "admin", "coordenador", "professor"].includes(user.role) || (user.role === "super_admin" && !user.selected_tenant_id)) {
      setBiSections([]);
      return;
    }
    fetchBiMeta()
      .then((meta) => setBiSections(meta.sections.filter((section) => section.available)))
      .catch(() => setBiSections([]));
  }, [user?.id, user?.role, user?.selected_tenant_id]);

  // Status da instituição, módulos do plano e alertas de limite (aviso no topo e menu). O backend valida tudo.
  const [entitlements, setEntitlements] = useState<TenantEntitlements | null>(null);
  useEffect(() => {
    if (!user || (user.role === "super_admin" && !user.selected_tenant_id)) {
      setEntitlements(null);
      return;
    }
    let active = true;
    const load = () =>
      fetchTenantEntitlements()
        .then((data) => active && setEntitlements(data))
        .catch(() => undefined);
    load();
    const timer = setInterval(load, 5 * 60 * 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [user?.id, user?.role, user?.selected_tenant_id]);

  const [nav, setNav] = useState<NavState>(() => {
    if (typeof window !== "undefined" && window.location.hash) {
      return hashToNav(window.location.hash);
    }
    return { screen: "dashboard" };
  });

  const navigate = (screen: string, params?: Record<string, any>) => {
    const next: NavState = { screen, params };
    setNav(next);
    setIsSidebarOpen(false);
    if (typeof window !== "undefined") {
      window.location.hash = navToHash(next);
    }
  };

  // Super admin sem tenant em acesso começa pela lista de tenants (o dashboard depende de um tenant).
  useEffect(() => {
    // Telas de instituição precisam de um tenant: fora do acesso assistido, o super admin fica na plataforma.
    if (user?.role === "super_admin" && !user.selected_tenant_id && !isPlatformScreen(nav.screen)) {
      navigate("saas-dashboard");
    }
  }, [user?.role, user?.selected_tenant_id, nav.screen]);

  // Sync nav when user presses browser back/forward
  useEffect(() => {
    if (typeof window === "undefined") return;
    // Se o hash veio do próprio navigate(), mantém o estado atual: ele pode ter
    // parâmetros que não vão para a URL (ex.: mensagem de sucesso).
    const onHashChange = () =>
      setNav((prev) => (navToHash(prev) === window.location.hash ? prev : hashToNav(window.location.hash)));
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const cachedApiVersion = localStorage.getItem("api_version_seen");
    if (cachedApiVersion) {
      setApiVersion(cachedApiVersion);
    }

    let active = true;
    const loadApiMeta = async () => {
      try {
        const metaUrl = `${String(api.defaults.baseURL ?? "").replace(/\/$/, "")}/meta`;
        const response = await fetch(metaUrl, {
          method: "GET",
          headers: { Accept: "application/json" },
        });

        const rawData = await response.json().catch(() => ({}));
        const body = rawData?.body ?? rawData ?? {};
        const nextApiVersion =
          body?.api_version ?? response.headers.get("x-api-version") ?? "-";

        if (!active) return;
        setApiVersion(String(nextApiVersion));
        localStorage.setItem("api_version_seen", String(nextApiVersion));
      } catch {
        // mantém valor em cache quando falhar
      }
    };

    loadApiMeta();
    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    let active = true;
    const checkPanelBuildVersion = async () => {
      try {
        const panelVersionUrl = `${String(api.defaults.baseURL ?? "").replace(/\/$/, "")}/version/panel`;
        const response = await fetch(panelVersionUrl, {
          method: "GET",
          headers: { Accept: "application/json" },
        });

        const rawData = await response.json().catch(() => ({}));
        const body = rawData?.body ?? rawData ?? {};
        const latestVersion = String(body?.version ?? "-");

        if (!active || !latestVersion || latestVersion === "-") return;

        localStorage.setItem("panel_version_latest", latestVersion);

        if (compareBuildVersions(latestVersion, CURRENT_BUILD_VERSION) > 0) {
          setReloadRequiredDialog({
            visible: true,
            message: `Nova versão do painel detectada (${latestVersion}). Versão atual no navegador: ${CURRENT_BUILD_VERSION}. Recarregue para atualizar.`,
          });
        }
      } catch {
        // Sem bloquear a experiência se não conseguir consultar versão remota.
      }
    };

    checkPanelBuildVersion();
    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    let mounted = true;

    if (typeof document !== "undefined") {
      Array.from(document.body.children).forEach((node) => {
        const element = node as HTMLElement;
        if (element.id !== "root") {
          element.remove();
        }
      });
      document.body.style.overflow = "";
      document.documentElement.style.overflow = "";
    }

    ensureIconFontsLoaded()
      .then(() => {
        if (mounted) setFontsReady(true);
      })
      .catch(() => {
        if (mounted) setFontsReady(true);
      });

    return () => {
      mounted = false;
    };
  }, []);

  // Evita overlay escuro preso ao alternar mobile/desktop.
  useEffect(() => {
    if (!isMobile && isSidebarOpen) {
      setIsSidebarOpen(false);
    }
  }, [isMobile, isSidebarOpen]);

  // Garante estado limpo do menu ao trocar autenticação.
  useEffect(() => {
    setIsSidebarOpen(false);
  }, [user?.id]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const onAuthExpired = (event: Event) => {
      const custom = event as CustomEvent<{ message?: string }>;
      const rawMessage = custom?.detail?.message;
      const message =
        typeof rawMessage === "string" && rawMessage.trim() !== ""
          ? rawMessage.trim()
          : "Para sua segurança, sua sessão foi encerrada. Entre novamente com seu login e senha.";

      setSessionExpiredDialog({
        visible: true,
        message,
      });
    };

    window.addEventListener("auth:expired", onAuthExpired as EventListener);
    return () => window.removeEventListener("auth:expired", onAuthExpired as EventListener);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const onNetworkIssue = (event: Event) => {
      const custom = event as CustomEvent<{ message?: string }>;
      const message =
        custom?.detail?.message ||
        "Sem comunicação com o servidor no momento. Verifique sua conexão e tente novamente.";

      setNetworkIssueDialog({ visible: true, message });
    };

    window.addEventListener("api:network-issue", onNetworkIssue as EventListener);
    return () =>
      window.removeEventListener("api:network-issue", onNetworkIssue as EventListener);
  }, []);

  const forceBackToLogin = () => {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem("auth_token");
      localStorage.removeItem("auth_user");
    }
    setSessionExpiredDialog((prev) => ({ ...prev, visible: false }));
    if (typeof window !== "undefined") {
      window.location.hash = "#/login";
    }
  };

  const closeNetworkIssueDialog = () => {
    setNetworkIssueDialog((prev) => ({ ...prev, visible: false }));
  };

  const retryNetworkConnection = () => {
    setNetworkIssueDialog((prev) => ({ ...prev, visible: false }));
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  const closeReloadRequiredDialog = () => {
    setReloadRequiredDialog((prev) => ({ ...prev, visible: false }));
  };

  const reloadAppNow = () => {
    setReloadRequiredDialog((prev) => ({ ...prev, visible: false }));
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  const renderGlobalDialogs = () => {
    if (sessionExpiredDialog.visible) {
      return (
        <View
          className="absolute inset-0 items-center justify-center px-4"
          style={{ backgroundColor: "rgba(17, 24, 39, 0.55)", zIndex: 9999 }}
        >
          <View className="w-full max-w-md rounded-2xl bg-white px-6 py-5 border border-gray-100">
            <View className="flex-row items-center gap-2 mb-3">
              <Ionicons name="warning-outline" size={18} color="var(--ds-warning)" />
              <Text className="text-base font-bold text-gray-800">Hora de entrar de novo</Text>
            </View>
            <Text className="text-sm text-gray-600 mb-2">{sessionExpiredDialog.message}</Text>
            <Text className="text-xs text-gray-500 mb-5">
              Use o mesmo login de sempre para continuar.
            </Text>
            <TouchableOpacity
              onPress={forceBackToLogin}
              className="w-full rounded-xl bg-violet-600 py-3 items-center justify-center min-h-[48px]"
              activeOpacity={0.85}
              accessibilityRole="button"
            >
              <Text className="text-sm font-medium text-on-brand">Entrar com minha conta</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    if (networkIssueDialog.visible) {
      return (
        <View
          className="absolute inset-0 items-center justify-center px-4"
          style={{ backgroundColor: "rgba(17, 24, 39, 0.45)", zIndex: 9998 }}
        >
          <View className="w-full max-w-md rounded-2xl bg-white px-6 py-5 border border-gray-100">
            <View className="flex-row items-center gap-2 mb-3">
              <Ionicons name="cloud-offline-outline" size={18} color="var(--ds-warning)" />
              <Text className="text-base font-bold text-gray-800">Falha de comunicação</Text>
            </View>
            <Text className="text-sm text-gray-600 mb-5">{networkIssueDialog.message}</Text>
            <View className="flex-row gap-2">
              <TouchableOpacity
                onPress={closeNetworkIssueDialog}
                className="flex-1 rounded-xl border border-gray-200 py-3 items-center"
                activeOpacity={0.85}
              >
                <Text className="text-sm font-semibold text-gray-700">Fechar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={retryNetworkConnection}
                className="flex-1 rounded-xl bg-violet-600 py-3 items-center"
                activeOpacity={0.85}
              >
                <Text className="text-sm font-medium text-on-brand">Tentar novamente</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      );
    }

    if (reloadRequiredDialog.visible) {
      return (
        <View
          className="absolute inset-0 items-center justify-center px-4"
          style={{ backgroundColor: "rgba(17, 24, 39, 0.45)", zIndex: 9997 }}
        >
          <View className="w-full max-w-md rounded-2xl bg-white px-6 py-5 border border-gray-100">
            <View className="flex-row items-center gap-2 mb-3">
              <Ionicons name="refresh-outline" size={18} color="var(--ds-brand)" />
              <Text className="text-base font-bold text-gray-800">Atualização disponível</Text>
            </View>
            <Text className="text-sm text-gray-600 mb-5">{reloadRequiredDialog.message}</Text>
            <View className="flex-row gap-2">
              <TouchableOpacity
                onPress={closeReloadRequiredDialog}
                className="flex-1 rounded-xl border border-gray-200 py-3 items-center"
                activeOpacity={0.85}
              >
                <Text className="text-sm font-semibold text-gray-700">Depois</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={reloadAppNow}
                className="flex-1 rounded-xl bg-violet-600 py-3 items-center"
                activeOpacity={0.85}
              >
                <Text className="text-sm font-medium text-on-brand">Recarregar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      );
    }

    return null;
  };

  const canManageTenants = user?.role === "super_admin";
  const canManageUsers = user?.role === "super_admin" || user?.role === "admin" || user?.role === "coordenador";
  // E-mail de envio da escola: só admin (e super admin em acesso assistido); a API valida.
  const canManageEmail = user?.role === "super_admin" || user?.role === "admin";
  const canManageExams = roleCanManageExams(user?.role);
  // Mesmos papéis que a API aceita em /partial-exams.
  const canManagePartialResults = ["admin", "coordenador", "secretaria", "super_admin"].includes(user?.role ?? "");
  const canViewFinance = roleCanViewFinance(user?.role);
  const canSendNotifications =
    user?.role === "super_admin" ||
    user?.role === "admin" ||
    user?.role === "coordenador" ||
    user?.role === "professor";

  // determina item ativo na sidebar (sem sub-rota)
  const activeItem = nav.screen.startsWith("alunos")
    ? "alunos"
    : nav.screen.startsWith("cursos") || nav.screen.startsWith("pacotes")
    ? "cursos"
    : nav.screen.startsWith("matriculas")
    ? "matriculas"
    : nav.screen.startsWith("turmas")
    ? "turmas"
    : nav.screen.startsWith("configuracoes")
    ? nav.screen
    : nav.screen.startsWith("notificacoes")
    ? "notificacoes"
    : nav.screen.startsWith("calendario")
    ? "calendario"
    : nav.screen === "bi-assessment"
    ? "bi-assessments"
    : nav.screen === "bi-class"
    ? "bi-classes"
    : nav.screen === "bi-student"
    ? "bi-students"
    : nav.screen === "bi-priorities"
    ? "bi-overview"
    : nav.screen === "bi-profiles"
    ? "bi-diagnosis"
    : nav.screen === "bi-outcomes"
    ? "bi-reports"
    : nav.screen.startsWith("bi-")
    ? nav.screen
    : nav.screen === "relatorios-financeiro"
    ? "relatorios-financeiro"
    : nav.screen.startsWith("relatorios")
    ? "relatorios-turmas"
    : nav.screen.startsWith("simulados")
    ? "simulados"
    : nav.screen.startsWith("questoes")
    ? "questoes"
    : nav.screen.startsWith("avaliacoes-oficiais")
    ? "avaliacoes-oficiais"
    : nav.screen.startsWith("resultados-parciais")
    ? "resultados-parciais"
    : nav.screen.startsWith("tipos-prova")
    ? "tipos-prova"
    : nav.screen.startsWith("tenants")
    ? "tenants"
    : nav.screen.startsWith("users")
    ? "users"
    : nav.screen;

  if (isLoading || !fontsReady) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: color.bg }}>
        <ActivityIndicator size="large" color="var(--ds-brand)" />
      </View>
    );
  }

  if (!user) {
    if (typeof window !== "undefined" && window.location.hash !== "#/login") {
      window.location.hash = "#/login";
    }
    return (
      <>
        <LoginScreen />
        {renderGlobalDialogs()}
      </>
    );
  }

  if (mustChangePassword) {
    return (
      <>
        <FirstAccessPasswordScreen />
        {renderGlobalDialogs()}
      </>
    );
  }

  const renderScreen = () => {
    if (!canManageTenants && (nav.screen.startsWith("tenants") || nav.screen.startsWith("saas-") || nav.screen === "tipos-prova")) {
      return (
        <View className="flex-1 items-center justify-center px-6">
          <View className="bg-amber-50 border border-amber-200 rounded-2xl px-6 py-5 max-w-xl w-full">
            <View className="flex-row items-center mb-2">
              <Ionicons name="shield-outline" size={18} color="var(--ds-warning)" />
              <View style={{ width: 8 }} />
              <Text className="text-base font-semibold text-amber-800">Acesso negado</Text>
            </View>
            <Text className="text-sm text-amber-700 mb-4">
              {nav.screen === "tipos-prova"
                ? "Somente usuários com perfil super admin podem gerenciar os tipos de prova (classificações globais)."
                : "Somente usuários com perfil super admin podem acessar a gestão de tenants."}
            </Text>
            <TouchableOpacity
              onPress={() => navigate("dashboard")}
              className="self-start px-4 py-2 rounded-xl bg-amber-600"
              activeOpacity={0.85}
            >
              <Text className="text-sm font-medium text-on-brand">Voltar ao dashboard</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    if (!canManageUsers && (nav.screen === "users" || nav.screen === "users-form")) {
      return (
        <View className="flex-1 items-center justify-center px-6">
          <View className="bg-amber-50 border border-amber-200 rounded-2xl px-6 py-5 max-w-xl w-full">
            <View className="flex-row items-center mb-2">
              <Ionicons name="shield-outline" size={18} color="var(--ds-warning)" />
              <View style={{ width: 8 }} />
              <Text className="text-base font-semibold text-amber-800">Acesso negado</Text>
            </View>
            <Text className="text-sm text-amber-700 mb-4">
              Seu perfil não possui permissão para acessar a gestão de usuários.
            </Text>
            <TouchableOpacity
              onPress={() => navigate("dashboard")}
              className="self-start px-4 py-2 rounded-xl bg-amber-600"
              activeOpacity={0.85}
            >
              <Text className="text-sm font-medium text-on-brand">Voltar ao dashboard</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    if (
      !canManageExams &&
      (nav.screen === "simulados" ||
        nav.screen === "simulados-form" ||
        nav.screen === "simulados-tentativas" ||
        nav.screen.startsWith("questoes"))
    ) {
      return (
        <View className="flex-1 items-center justify-center px-6">
          <View className="bg-amber-50 border border-amber-200 rounded-2xl px-6 py-5 max-w-xl w-full">
            <View className="flex-row items-center mb-2">
              <Ionicons name="shield-outline" size={18} color="var(--ds-warning)" />
              <View style={{ width: 8 }} />
              <Text className="text-base font-semibold text-amber-800">Acesso negado</Text>
            </View>
            <Text className="text-sm text-amber-700 mb-4">
              Seu perfil não possui permissão para gerenciar simulados. Professores, secretaria e administradores podem criar e editar.
            </Text>
            <TouchableOpacity
              onPress={() => navigate("dashboard")}
              className="self-start px-4 py-2 rounded-xl bg-amber-600"
              activeOpacity={0.85}
            >
              <Text className="text-sm font-medium text-on-brand">Voltar ao dashboard</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    switch (nav.screen) {
      case "alunos": return <StudentsScreen navigate={navigate} />;
      case "alunos-form": return <StudentFormScreen navigate={navigate} studentId={nav.params?.studentId ?? null} />;
      case "alunos-performance": {
        const studentId = Number(nav.params?.studentId);
        if (!Number.isFinite(studentId) || studentId <= 0) {
          return (
            <View className="flex-1 items-center justify-center px-6">
              <Text className="text-sm text-gray-600 mb-4">Aluno inválido ou não informado.</Text>
              <TouchableOpacity
                onPress={() => navigate("alunos")}
                className="px-4 py-2 rounded-xl bg-violet-600"
              >
                <Text className="text-sm font-medium text-on-brand">Voltar à lista</Text>
              </TouchableOpacity>
            </View>
          );
        }
        return (
          <StudentPerformanceScreen
            navigate={navigate}
            studentId={studentId}
            studentName={
              typeof nav.params?.studentName === "string"
                ? nav.params.studentName
                : undefined
            }
          />
        );
      }
      case "alunos-boletim": {
        const studentId = Number(nav.params?.studentId);
        if (!Number.isFinite(studentId) || studentId <= 0) {
          return (
            <View className="flex-1 items-center justify-center px-6">
              <Text className="text-sm text-gray-600 mb-4">Aluno inválido ou não informado.</Text>
              <TouchableOpacity
                onPress={() => navigate("alunos")}
                className="px-4 py-2 rounded-xl bg-violet-600"
              >
                <Text className="text-sm font-medium text-on-brand">Voltar à lista</Text>
              </TouchableOpacity>
            </View>
          );
        }
        return (
          <StudentReportCardScreen
            navigate={navigate}
            studentId={studentId}
            studentName={
              typeof nav.params?.studentName === "string"
                ? nav.params.studentName
                : undefined
            }
          />
        );
      }
      case "alunos-historico": {
        const studentId = Number(nav.params?.studentId);
        if (!Number.isFinite(studentId) || studentId <= 0) {
          return (
            <View className="flex-1 items-center justify-center px-6">
              <Text className="text-sm text-gray-600 mb-4">Aluno inválido ou não informado.</Text>
              <TouchableOpacity
                onPress={() => navigate("alunos")}
                className="px-4 py-2 rounded-xl bg-violet-600"
              >
                <Text className="text-sm font-medium text-on-brand">Voltar à lista</Text>
              </TouchableOpacity>
            </View>
          );
        }
        return (
          <StudentAcademicHistoryScreen
            navigate={navigate}
            studentId={studentId}
            studentName={
              typeof nav.params?.studentName === "string"
                ? nav.params.studentName
                : undefined
            }
          />
        );
      }
      case "responsaveis": return <GuardiansScreen />;
      case "cursos": return <CoursesScreen navigate={navigate} />;
      case "cursos-form": return <CourseFormScreen navigate={navigate} courseId={nav.params?.courseId ?? null} />;
      case "pacotes": return <BundlesScreen navigate={navigate} />;
      case "pacotes-form": return <BundleFormScreen navigate={navigate} bundleId={nav.params?.bundleId ?? null} />;
      case "disciplinas": return <SubjectsScreen />;
      case "turmas": return <SchoolClassesScreen navigate={navigate} />;
      case "turmas-form": return <SchoolClassFormScreen navigate={navigate} classId={nav.params?.classId ?? null} />;
      case "turmas-frequencia": return <SchoolClassAttendanceScreen navigate={navigate} classId={nav.params?.classId ?? null} />;
      case "matriculas": return <EnrollmentsScreen navigate={navigate} />;
      case "matriculas-form": return <EnrollmentFormScreen navigate={navigate} />;
      case "matriculas-detail": return <EnrollmentDetailScreen navigate={navigate} enrollmentId={nav.params?.enrollmentId} />;
      case "financeiro-visao-geral": return <FinanceOverviewScreen navigate={navigate} />;
      case "financeiro-cora": return <CoraIntegrationScreen navigate={navigate} />;
      case "financeiro-conciliacao": return <BankReconciliationScreen navigate={navigate} />;
      case "financeiro-contas-a-pagar": return <PayablesScreen navigate={navigate} />;
      case "financeiro-fluxo-de-caixa": return <CashFlowScreen navigate={navigate} />;
      case "financeiro-configuracoes": return <FinanceSettingsScreen navigate={navigate} />;
      case "financeiro-relatorios": return <FinanceReportsScreen navigate={navigate} />;
      case "cobrancas": return <InvoicesScreen />;
      case "bancos_crud": return <PaymentProvidersCrudScreen />;
      case "pagamentos": return <PaymentProvidersScreen />;
      case "simulados": return <ExamsScreen navigate={navigate} />;
      case "avaliacoes-oficiais": return <OfficialAssessmentsScreen navigate={navigate} />;
      case "resultados-parciais":
        return canManagePartialResults ? <PartialExamsScreen navigate={navigate} /> : <DashboardScreen navigate={navigate} />;
      case "resultados-parciais-form":
        return canManagePartialResults ? (
          <PartialExamFormScreen
            key={String(nav.params?.examId ?? "nova")}
            navigate={navigate}
            examId={(nav.params?.examId as number | null) ?? null}
            flashMessage={(nav.params?.success as string | undefined) ?? ""}
          />
        ) : (
          <DashboardScreen navigate={navigate} />
        );
      case "provas-anteriores": return <PastExamsScreen navigate={navigate} />;
      case "configuracoes-cobranca": return <BillingSettingsScreen />;
      case "configuracoes-tema-mobile": return <MobileThemeSettingsScreen />;
      case "configuracoes-ia": return <AiSettingsScreen />;
      case "configuracoes-email": return canManageEmail ? <EmailSettingsScreen /> : <DashboardScreen navigate={navigate} />;
      case "notificacoes":
        if (!canSendNotifications) {
          return (
            <View className="flex-1 items-center justify-center px-6">
              <Text className="text-sm text-amber-700">Sem permissão para notificações.</Text>
            </View>
          );
        }
        return <NotificationsScreen navigate={navigate} />;
      case "calendario":
        if (!canSendNotifications) {
          return (
            <View className="flex-1 items-center justify-center px-6">
              <Text className="text-sm text-amber-700">Sem permissão para o calendário.</Text>
            </View>
          );
        }
        return <CalendarScreen navigate={navigate} />;
      case "simulados-form":
        return (
          <ExamFormScreen
            navigate={navigate}
            examId={nav.params?.examId ?? null}
            listQuery={String(nav.params?.query ?? "")}
          />
        );
      case "simulados-tentativas":
        return (
          <ExamAttemptsScreen
            navigate={navigate}
            initialStatusFilter={nav.params?.status ?? ""}
            listQuery={String(nav.params?.query ?? "")}
          />
        );
      case "avaliacoes-oficiais-form":
        return (
          <OfficialAssessmentFormScreen
            navigate={navigate}
            assessmentId={(nav.params?.assessmentId as number | null) ?? null}
          />
        );
      case "tipos-prova": return <ExamTypesScreen />;
      case "questoes": return <QuestionBankScreen navigate={navigate} />;
      case "questoes-classificar":
        return (
          <QuestionClassifyScreen
            key={String(nav.params?.questionId)}
            navigate={navigate}
            questionId={Number(nav.params?.questionId)}
            listQuery={String(nav.params?.query ?? "")}
          />
        );
      case "questoes-taxonomia": return <QuestionTaxonomyScreen navigate={navigate} />;
      case "questoes-nova":
      case "questoes-editar":
        return (
          <QuestionEditScreen
            key={nav.screen === "questoes-nova" ? "nova" : String(nav.params?.questionId)}
            navigate={navigate}
            questionId={nav.screen === "questoes-nova" ? null : Number(nav.params?.questionId)}
            listQuery={String(nav.params?.query ?? "")}
          />
        );
      case "tenants": return <TenantsScreen navigate={navigate} flashMessage={nav.params?.success ?? ""} />;
      case "tenants-form": return <TenantFormScreen navigate={navigate} tenantId={nav.params?.tenantId ?? null} />;
      case "tenants-detail": return <TenantDetailScreen key={String(nav.params?.tenantId)} navigate={navigate} tenantId={Number(nav.params?.tenantId)} initialTab={nav.params?.tab ? String(nav.params.tab) : undefined} />;
      case "saas-plans": return <SaasPlansScreen />;
      case "saas-subscriptions": return <SaasSubscriptionsScreen navigate={navigate} />;
      case "saas-billing": return <SaasBillingPreviewScreen navigate={navigate} />;
      case "saas-year-close": return <SaasYearCloseScreen navigate={navigate} />;
      case "saas-features": return <SaasFeaturesScreen />;
      case "saas-monitoring": return <SaasMonitoringScreen />;
      case "saas-usage": return <SaasUsageScreen navigate={navigate} />;
      case "saas-ai": return <SaasAiUsageScreen navigate={navigate} />;
      case "saas-insights": return <SaasInsightsScreen />;
      case "saas-health": return <SaasHealthScreen navigate={navigate} />;
      case "saas-alerts": return <SaasAlertsScreen navigate={navigate} />;
      case "saas-reports": return <SaasReportsScreen />;
      case "saas-admins": return <GlobalAdminsScreen />;
      case "saas-audit": return <SaasAuditScreen navigate={navigate} />;
      case "saas-dashboard": return <SaasDashboardScreen navigate={navigate} />;
      case "users": return <UsersScreen navigate={navigate} flashMessage={nav.params?.success ?? ""} />;
      case "users-form": return <UserFormScreen navigate={navigate} userId={nav.params?.userId ?? null} />;
      case "bi-overview": return <BiOverviewScreen navigate={navigate} />;
      case "bi-students": return <BiStudentsScreen navigate={navigate} />;
      case "bi-student":
        return (
          <BiStudentEvolutionScreen
            key={String(nav.params?.studentId)}
            navigate={navigate}
            studentId={Number(nav.params?.studentId)}
            filters={nav.params?.filters as any}
          />
        );
      case "bi-performance": return <BiPerformanceScreen navigate={navigate} />;
      case "bi-diagnosis":
        return (
          <BiDiagnosisScreen
            key={String(nav.params?.studentId ?? "")}
            navigate={navigate}
            studentId={nav.params?.studentId ? Number(nav.params.studentId) : null}
            filters={nav.params?.filters as any}
          />
        );
      case "bi-priorities": return <BiPrioritiesScreen navigate={navigate} />;
      case "bi-profiles": return <BiProfilesScreen navigate={navigate} />;
      case "bi-follow-up": return <BiFollowUpScreen navigate={navigate} />;
      case "bi-engagement": return <BiEngagementScreen navigate={navigate} />;
      case "bi-effectiveness": return <BiEffectivenessScreen navigate={navigate} />;
      case "bi-reports": return <BiReportsScreen navigate={navigate} />;
      case "bi-insights": return <BiInsightsScreen navigate={navigate} />;
      case "bi-outcomes": return <BiOutcomesScreen navigate={navigate} />;
      case "bi-classes": return <BiClassesScreen navigate={navigate} />;
      case "bi-class":
        return (
          <BiClassDetailScreen
            key={String(nav.params?.schoolClassId)}
            navigate={navigate}
            schoolClassId={Number(nav.params?.schoolClassId)}
            filters={nav.params?.filters as any}
          />
        );
      case "bi-assessments": return <BiAssessmentsScreen navigate={navigate} />;
      case "bi-assessment":
        return (
          <BiAssessmentDetailScreen
            key={`${nav.params?.modality}:${nav.params?.assessmentId}`}
            navigate={navigate}
            modality={nav.params?.modality === "presencial" ? "presencial" : "online"}
            assessmentId={Number(nav.params?.assessmentId)}
            filters={nav.params?.filters as any}
          />
        );
      case "bi-subjects":
        return <BiSubjectsScreen navigate={navigate} subjectId={nav.params?.subjectId ? Number(nav.params.subjectId) : null} />;
      case "relatorios-turmas": return <ClassStudentsReportScreen navigate={navigate} />;
      case "relatorios-financeiro": return <FinanceReportScreen navigate={navigate} />;
      default: return <DashboardScreen navigate={navigate} />;
    }
  };

  return (
    <SafeAreaProvider>
      <View className="flex-1 flex-row" style={{ backgroundColor: color.bg }}>
        {!isMobile && (
          <Sidebar
            activeItem={activeItem}
            onSelectItem={(s) => navigate(s)}
            canManageTenants={canManageTenants}
            canManageUsers={canManageUsers}
            canManageAi={canManageUsers}
            canManageEmail={canManageEmail}
            canManageExams={canManageExams}
            canManagePartialResults={canManagePartialResults}
            canSendNotifications={canSendNotifications}
            canViewFinance={canViewFinance}
            biSections={biSections}
            features={entitlements?.features ?? null}
            platformMode={user?.role === "super_admin" && !user.selected_tenant_id}
            apiVersion={apiVersion}
          />
        )}
        {isMobile && isSidebarOpen && (
          <View
            className="absolute inset-0"
            style={{ zIndex: 30, backgroundColor: "rgba(17, 24, 39, 0.42)" }}
          >
            <TouchableOpacity
              activeOpacity={1}
              onPress={() => setIsSidebarOpen(false)}
              className="absolute inset-0"
            />
            <Sidebar
              activeItem={activeItem}
              onSelectItem={(s) => navigate(s)}
              canManageTenants={canManageTenants}
              canManageUsers={canManageUsers}
              canManageAi={canManageUsers}
              canManageEmail={canManageEmail}
              canManageExams={canManageExams}
              canManagePartialResults={canManagePartialResults}
              canSendNotifications={canSendNotifications}
              canViewFinance={canViewFinance}
              biSections={biSections}
              features={entitlements?.features ?? null}
              platformMode={user?.role === "super_admin" && !user.selected_tenant_id}
              apiVersion={apiVersion}
              isMobile
              onClose={() => setIsSidebarOpen(false)}
            />
          </View>
        )}
        <View className="flex-1 flex-col overflow-hidden">
          <Header onOpenMenu={isMobile ? () => setIsSidebarOpen(true) : undefined} isMobile={isMobile} />
          <TenantStatusBanner entitlements={entitlements} />
          {renderScreen()}
        </View>
      </View>
      {renderGlobalDialogs()}
      <StatusBar style="dark" />
    </SafeAreaProvider>
  );
}

export default function App() {
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    // Página em pt-BR: evita Chrome Translate transformar "Sex" (sexta) em "Sexo".
    document.documentElement.lang = "pt-BR";
    document.documentElement.setAttribute("translate", "no");

    // Fontes do design system (IBM Plex Sans e Mono).
    if (!document.getElementById("ds-fonts")) {
      const link = document.createElement("link");
      link.id = "ds-fonts";
      link.rel = "stylesheet";
      link.href =
        "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&display=swap";
      document.head.appendChild(link);
    }
  }, []);

  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
