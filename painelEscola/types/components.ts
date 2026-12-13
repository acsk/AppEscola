import type { ComponentProps, ReactNode } from "react";
import type { Ionicons } from "@expo/vector-icons";

export type IoniconName = ComponentProps<typeof Ionicons>["name"];

export type NavItem = {
  id: string;
  label: string;
  icon: IoniconName;
  hasSubmenu?: boolean;
};

export type NavGroup = {
  title: string;
  items: NavItem[];
};

export type SidebarProps = {
  activeItem?: string;
  onSelectItem?: (id: string) => void;
  canManageTenants?: boolean;
  canManageUsers?: boolean;
  /** Configurações → Integração com IA (admin e super admin). */
  canManageAi?: boolean;
  /** Configurações → E-mail (admin e super admin). */
  canManageEmail?: boolean;
  canManageExams?: boolean;
  /** Resultados parciais (admin, coordenação, secretaria). */
  canManagePartialResults?: boolean;
  canSendNotifications?: boolean;
  canViewFinance?: boolean;
  /** Seções liberadas da Inteligência Educacional (vindas de /bi/meta). */
  biSections?: { key: string; label: string }[];
  /** Funcionalidades do plano do tenant (GET /tenant/entitlements); null = mostra tudo. */
  features?: Record<string, boolean> | null;
  /** Super admin fora de uma instituição: mostra só o menu da plataforma. */
  platformMode?: boolean;
  isMobile?: boolean;
  onClose?: () => void;
  apiVersion?: string;
};

export type ConfirmModalProps = {
  visible: boolean;
  title: string;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
  confirmDisabled?: boolean;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Segunda ação, ao lado de confirmar. Usada quando o admin escolhe entre dois desfechos. */
  alternateLabel?: string;
  onAlternate?: () => void;
  iconName?: IoniconName;
  tone?: "danger" | "primary";
  /** Conteúdo extra abaixo da mensagem (ex.: resumo antes de confirmar) */
  children?: ReactNode;
};

export type MessageModalType = "success" | "error" | "info" | "warning";

export type MessageModalProps = {
  visible: boolean;
  type: MessageModalType;
  title: string;
  message: string;
  onClose: () => void;
};
