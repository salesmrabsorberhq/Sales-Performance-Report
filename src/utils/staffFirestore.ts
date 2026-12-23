import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { DashboardTab } from '../types/sales';
import type {
  StaffGmailMapping,
  StaffPermissionConfig,
  UserAppRole,
} from '../types/staffAuth';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  ALL_NON_ADMIN_TABS,
  DEFAULT_STAFF_PERMISSION_CONFIG,
} from './staffAnalytics';

// Exact schema patterns & bounds synchronized with firebase-blueprint.json & firestore.rules
const EMAIL_PATTERN = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/;
const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;

const VALID_TAB_SET = new Set<string>(ALL_NON_ADMIN_TABS);

export const DEFAULT_RECOMMENDED_WIDGETS =
  DEFAULT_STAFF_PERMISSION_CONFIG.recommendedWidgetIds;

function sanitizeTabList(input: unknown, fallback: DashboardTab[]): DashboardTab[] {
  if (!Array.isArray(input)) return fallback;
  const cleaned = input
    .filter((t): t is DashboardTab => typeof t === 'string' && VALID_TAB_SET.has(t))
    .map((t) => t.slice(0, 32) as DashboardTab);
  return Array.from(new Set(cleaned)).slice(0, 10);
}

export function emailToDocId(email: string): string {
  const normalized = email
    .trim()
    .toLowerCase()
    .replace(/@/g, '_at_')
    .replace(/[^a-z0-9_\-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);
  return normalized || 'staff_entry';
}

function validateStaffDirectoryInputs(
  email: string,
  staffName: string,
  role: UserAppRole,
  allowedTabs?: DashboardTab[]
): {
  cleanEmail: string;
  cleanName: string;
  cleanRole: UserAppRole;
  cleanAllowedTabs: DashboardTab[] | undefined;
  entryId: string;
} {
  const cleanEmail = email.trim().toLowerCase();
  if (cleanEmail.length < 5 || cleanEmail.length > 120 || !EMAIL_PATTERN.test(cleanEmail)) {
    throw new Error('Alamat Gmail tidak sah (mesti format Gmail yang betul, 5–120 aksara).');
  }
  const cleanName = staffName.trim().slice(0, 100);
  if (cleanName.length < 2) {
    throw new Error('Nama staf mesti sekurang-kurangnya 2 aksara.');
  }
  const cleanRole: UserAppRole = role === 'head_of_sales' ? 'head_of_sales' : 'staff';
  const entryId = emailToDocId(cleanEmail);
  if (!ID_PATTERN.test(entryId) || entryId.length > 128) {
    throw new Error('ID dokumen e-mel tidak sah.');
  }
  const cleanAllowedTabs = Array.isArray(allowedTabs)
    ? sanitizeTabList(allowedTabs, [])
    : undefined;
  return { cleanEmail, cleanName, cleanRole, cleanAllowedTabs, entryId };
}

function formatFirestoreTimestamp(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val) return val;
  return new Date().toISOString();
}

export async function fetchStaffDirectoryFromFirestore(
  isAdminUser: boolean
): Promise<StaffGmailMapping[]> {
  const user = auth.currentUser;
  if (!user || !user.email || !user.emailVerified) return [];

  const path = 'staffDirectory';
  try {
    const q = isAdminUser
      ? query(collection(db, path), limit(100))
      : query(
          collection(db, path),
          where('email', '==', user.email.trim().toLowerCase()),
          limit(1)
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const rawAllowedTabs = Array.isArray(data.allowedTabs)
        ? sanitizeTabList(data.allowedTabs, [])
        : undefined;
      return {
        email: String(data.email ?? '').toLowerCase(),
        staffName: String(data.staffName ?? ''),
        role: data.role === 'head_of_sales' ? 'head_of_sales' : 'staff',
        ...(rawAllowedTabs ? { allowedTabs: rawAllowedTabs } : {}),
        updatedAt: formatFirestoreTimestamp(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertStaffDirectoryInFirestore(
  mapping: {
    email: string;
    staffName: string;
    role: UserAppRole;
    allowedTabs?: DashboardTab[];
  },
  isAdminUser: boolean
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email || !user.emailVerified) {
    throw new Error('Pengesahan Gmail diperlukan untuk menyimpan rekod ke Firestore.');
  }
  if (!ID_PATTERN.test(user.uid)) {
    throw new Error('User UID tidak sah.');
  }

  const effectiveRole: UserAppRole = isAdminUser ? mapping.role : 'staff';
  const { cleanEmail, cleanName, cleanRole, cleanAllowedTabs, entryId } =
    validateStaffDirectoryInputs(
      mapping.email,
      mapping.staffName,
      effectiveRole,
      isAdminUser ? mapping.allowedTabs : undefined
    );

  if (!isAdminUser && cleanEmail !== user.email.trim().toLowerCase()) {
    throw new Error('Anda hanya dibenarkan memautkan Gmail anda sendiri.');
  }

  const docPath = `staffDirectory/${entryId}`;
  const ref = doc(db, 'staffDirectory', entryId);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      if (isAdminUser) {
        await updateDoc(ref, {
          email: cleanEmail,
          staffName: cleanName,
          role: cleanRole,
          allowedTabs: cleanAllowedTabs ? cleanAllowedTabs : deleteField(),
          updatedByUid: user.uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          staffName: cleanName,
          updatedByUid: user.uid,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      const createPayload: Record<string, unknown> = {
        email: cleanEmail,
        staffName: cleanName,
        role: cleanRole,
        updatedByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (isAdminUser && cleanAllowedTabs) {
        createPayload.allowedTabs = cleanAllowedTabs;
      }
      await setDoc(ref, createPayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteStaffDirectoryInFirestore(email: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const cleanEmail = email.trim().toLowerCase();
  const entryId = emailToDocId(cleanEmail);
  const docPath = `staffDirectory/${entryId}`;
  try {
    await deleteDoc(doc(db, 'staffDirectory', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function fetchStaffDashboardConfig(): Promise<StaffPermissionConfig | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;

  const docPath = 'appSettings/staffDashboardConfig';
  try {
    const snap = await getDoc(doc(db, 'appSettings', 'staffDashboardConfig'));
    if (!snap.exists()) return null;
    const data = snap.data();
    const rawWidgets = Array.isArray(data.recommendedWidgetIds)
      ? data.recommendedWidgetIds
      : DEFAULT_RECOMMENDED_WIDGETS;
    const allowedStaffTabs = Array.isArray(data.allowedStaffTabs)
      ? sanitizeTabList(data.allowedStaffTabs, DEFAULT_STAFF_PERMISSION_CONFIG.allowedStaffTabs)
      : DEFAULT_STAFF_PERMISSION_CONFIG.allowedStaffTabs;

    return {
      restrictStaffToPersonalView: Boolean(data.restrictStaffToPersonalView),
      allowedStaffTabs,
      lockSalesTargetToLoggedInStaff:
        typeof data.lockSalesTargetToLoggedInStaff === 'boolean'
          ? data.lockSalesTargetToLoggedInStaff
          : true,
      allowStaffViewCompanyTargets:
        typeof data.allowStaffViewCompanyTargets === 'boolean'
          ? data.allowStaffViewCompanyTargets
          : false,
      recommendedWidgetIds: rawWidgets
        .filter((w): w is string => typeof w === 'string' && w.length > 0 && w.length <= 64)
        .slice(0, 12),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function saveStaffDashboardConfig(
  config: StaffPermissionConfig
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !ID_PATTERN.test(user.uid)) return;

  const boundedWidgets = config.recommendedWidgetIds
    .map((w) => w.trim().slice(0, 64))
    .filter(Boolean)
    .slice(0, 12);

  const boundedTabs = sanitizeTabList(
    config.allowedStaffTabs,
    DEFAULT_STAFF_PERMISSION_CONFIG.allowedStaffTabs
  );

  const docPath = 'appSettings/staffDashboardConfig';
  const ref = doc(db, 'appSettings', 'staffDashboardConfig');
  try {
    const existing = await getDoc(ref);
    const payload = {
      restrictStaffToPersonalView: Boolean(config.restrictStaffToPersonalView),
      allowedStaffTabs: boundedTabs,
      lockSalesTargetToLoggedInStaff: Boolean(config.lockSalesTargetToLoggedInStaff),
      allowStaffViewCompanyTargets: Boolean(config.allowStaffViewCompanyTargets),
      recommendedWidgetIds:
        boundedWidgets.length > 0 ? boundedWidgets : ['personal_target_kpi'],
      updatedByUid: user.uid,
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}
