
export enum UserRole {
  ADMIN = 'Admin', // App Owner
  PARTNER = 'Partner',
  SECRETARY = 'Secretary',
  CLIENT = 'Client'
}

export interface User {
  id: string;
  name: string;
  firstName?: string;
  lastName?: string;
  email: string;
  role: UserRole;
  avatarUrl: string;
  isOwner?: boolean;
  permissions?: 'read' | 'full'; // For Secretary
  linkedClientId?: string; // For Client role to link to a Client record
}

export type InviteCodeStatus = 'active' | 'used' | 'revoked';

export type InviteableRole = UserRole.CLIENT | UserRole.SECRETARY | UserRole.PARTNER;

export interface InviteCodeRecord {
  emailHash: string;
  email: string;
  code: string;
  codeHash: string;
  role: InviteableRole;
  status: InviteCodeStatus;
  note?: string;
  firstName?: string;
  lastName?: string;
  createdAt: string;
  usedAt?: string;
  revokedAt?: string;
  generationCount?: number;
}

export interface ProfileData {
  id: string;
  email: string;
  name: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  isOwner: boolean;
  canEdit: boolean;
  accessCode: string | null;
  passcodeConfigured?: boolean;
  envPasscodeConfigured?: boolean;
  createdAt?: string;
  usedAt?: string;
  updatedAt?: string;
  note?: string;
}

export interface UpdateInvitePayload {
  firstName?: string;
  lastName?: string;
  email?: string;
  role?: InviteableRole;
  note?: string;
  accessCode?: string;
  autoGenerateCode?: boolean;
}

export interface CustomField {
  id: string;
  label: string;
  value: string;
}

export interface AccountDisplayOptions {
  showAgreedFees: boolean;
  showPayments: boolean;
  showRemaining: boolean;
  showDueItems: boolean;
  showExpenses: boolean;
  showNetFees: boolean;
  showCustomFields: boolean;
  showNotes: boolean;
}

export interface PaymentEntry {
  id: string;
  amount: number;
  date: string;
  note: string;
  customFields?: CustomField[];
}

export interface DueEntry {
  id: string;
  amount: number;
  date: string;
  note: string;
  customFields?: CustomField[];
}

export interface ExpenseEntry {
  id: string;
  amount: number;
  date: string;
  purpose: string;
  customFields?: CustomField[];
}

export interface ClientAccount {
  id: string;
  clientName: string;
  clientEmail: string;
  phone: string;
  caseTitle: string;
  currency: string;
  totalAgreedFees: number;
  payments: PaymentEntry[];
  dueItems: DueEntry[];
  expenses: ExpenseEntry[];
  notes: string;
  isVisibleToClient: boolean;
  clientVisibilitySettings?: AccountDisplayOptions;
  computedTotals?: {
    totalAgreedFees?: number;
    totalPayments?: number;
    totalDueItems?: number;
    remainingBalance?: number;
    totalExpenses?: number;
    netFees?: number;
  };
  createdAt: string;
  updatedAt: string;
  lastSentAt?: string;
}

export interface AccountsSummary {
  totalAccounts: number;
  sharedAccounts: number;
  totalAgreedFees: number;
  totalPayments: number;
  totalRemaining: number;
  totalExpenses: number;
  totalDueItems: number;
  totalNetFees: number;
}

export interface Document {
  id: string;
  name:string;
  caseId: string;
  uploadDate: string;
  url: string;
  type: 'PDF' | 'Word' | 'Other';
}

export enum CaseType {
  CIVIL = 'مدني',
  CRIMINAL = 'جنائي',
  COMMERCIAL = 'تجاري',
  FAMILY = 'أحوال شخصية',
  ADMINISTRATIVE = 'إداري',
  OTHER = 'أخرى'
}

export enum CaseDegree {
  FIRST_DEGREE = 'درجة أولى',
  APPEAL = 'استئناف',
  CASSATION = 'نقض',
  OTHER = 'أخرى'
}

export interface Client {
  id: string;
  name: string;
  phoneNumber: string;
  documents: { name: string; url: string }[];
}

export interface CaseDocument {
  name: string;
  url: string;
}

export interface Session {
  id: string;
  caseId: string;
  caseNumber: string;
  caseYear: string;
  caseType: CaseType;
  caseDegree: CaseDegree;
  caseName?: string;
  courtName: string;
  courtDivision: string;
  dateTime: string;
  notes: string;
  courtLocationLink?: string;
  documents: CaseDocument[];
  plaintiffs: string[]; // Array of Client IDs
  defendants: string[]; // Array of Client IDs
}


export interface Task {
  id: string;
  title: string;
  description?: string;
  deadline: string;
  isDone: boolean;
  caseId: string;
}

export interface Case {
  id: string;
  caseNumber: string;
  courtName: string;
  clientName: string;
  clientId: string;
  details: string;
  documents: Document[];
  sessions: Session[];
  isArchived: boolean;
}

export type NotificationType = 'success' | 'error' | 'info';

export interface Notification {
  id: number;
  message: string;
  type: NotificationType;
}

export interface SessionNotification {
  id: string;
  message: string;
  session?: Session;
  task?: Task;
  timeUntil: string;
}
