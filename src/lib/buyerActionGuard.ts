'use client';

import { selectRoleAndConfirm } from '@/lib/api/auth';
import { isApiError } from '@/lib/api/client';
import { getSession, type Session } from '@/lib/api/session';
import { toast } from '@/lib/notify';

export type BuyerActionKind = 'view_number' | 'contact' | 'saved';

export type OwnPropertyActionKind = 'view_number' | 'enquire' | 'visit' | 'saved' | 'general';

export const BUYER_MODE_REQUIRED_CODE = 'BUYER_MODE_REQUIRED';
export const OWN_PROPERTY_ACTION_BLOCKED_CODE = 'OWN_PROPERTY_ACTION_BLOCKED';

export const OWN_PROPERTY_DIALOG_COPY: Record<
  OwnPropertyActionKind,
  { title: string; message: string }
> = {
  view_number: {
    title: 'Own Property',
    message: 'You cannot view the contact number of your own property.',
  },
  enquire: {
    title: 'Own Property',
    message: 'You cannot enquire about your own property.',
  },
  visit: {
    title: 'Own Property',
    message: 'You cannot request a site visit for your own property.',
  },
  saved: {
    title: 'Own Property',
    message: 'You cannot save your own property.',
  },
  general: {
    title: 'Action Not Allowed',
    message: 'Buyer actions are unavailable on your own property.',
  },
};

export const SWITCH_TO_BUYER_TITLES: Record<BuyerActionKind, string> = {
  view_number: 'Go as Buyer to view number',
  contact: 'Switch to Buyer mode',
  saved: 'Switch to Buyer mode',
};

export const SWITCH_TO_BUYER_TITLE = SWITCH_TO_BUYER_TITLES.contact;

export const SWITCH_TO_BUYER_MESSAGES: Record<BuyerActionKind, string> = {
  view_number: 'Switch to Buyer mode to view property owner contact numbers.',
  contact:
    'To contact the property owner, view their number, request a site visit or send an enquiry, please switch to Buyer mode.',
  saved: 'To save or favourite properties, please switch to Buyer mode.',
};

type PromptState = {
  open: boolean;
  kind: BuyerActionKind;
};

type OwnPromptState = {
  open: boolean;
  kind: OwnPropertyActionKind;
};

type Listener = (state: PromptState) => void;
type OwnListener = (state: OwnPromptState) => void;

const listeners = new Set<Listener>();
const ownListeners = new Set<OwnListener>();
let currentPrompt: PromptState = { open: false, kind: 'contact' };
let currentOwnPrompt: OwnPromptState = { open: false, kind: 'general' };
let switchInFlight: Promise<boolean> | null = null;

function emit() {
  for (const listener of listeners) {
    listener(currentPrompt);
  }
}

function emitOwn() {
  for (const listener of ownListeners) {
    listener(currentOwnPrompt);
  }
}

export function subscribeOwnPropertyPrompt(listener: OwnListener): () => void {
  ownListeners.add(listener);
  listener(currentOwnPrompt);
  return () => {
    ownListeners.delete(listener);
  };
}

export function isOwnProperty(property: { ownListing?: boolean } | null | undefined): boolean {
  return Boolean(property?.ownListing);
}

export function isOwnPropertyBlockedError(e: unknown): boolean {
  if (!isApiError(e) || e.status !== 403) return false;
  if (e.code === OWN_PROPERTY_ACTION_BLOCKED_CODE) return true;
  if (typeof e.detail === 'string' && /own property|own listing/i.test(e.detail)) {
    return true;
  }
  return false;
}

export function promptOwnPropertyBlocked(kind: OwnPropertyActionKind = 'general'): void {
  if (typeof window === 'undefined') return;
  currentOwnPrompt = { open: true, kind };
  emitOwn();
}

export function closeOwnPropertyPrompt(): void {
  if (!currentOwnPrompt.open) return;
  currentOwnPrompt = { ...currentOwnPrompt, open: false };
  emitOwn();
}

/**
 * Block Buyer actions targeting a property owned by the authenticated user.
 * Uses only the trusted backend-provided ``ownListing`` boolean — never
 * owner name, phone number, or editable text. Never switches roles.
 */
export function blockIfOwnProperty(
  property: { ownListing?: boolean } | null | undefined,
  kind: OwnPropertyActionKind = 'general',
): boolean {
  if (!isOwnProperty(property)) return false;
  promptOwnPropertyBlocked(kind);
  return true;
}

export function subscribeSwitchToBuyer(listener: Listener): () => void {
  listeners.add(listener);
  listener(currentPrompt);
  return () => {
    listeners.delete(listener);
  };
}

export function isOwnerModeActive(session: Session | null = getSession()): boolean {
  return session?.role === 'OWNER';
}

export function isBuyerModeRequiredError(e: unknown): boolean {
  if (!isApiError(e) || e.status !== 403) return false;
  if (e.code === BUYER_MODE_REQUIRED_CODE) return true;
  if (e.detail === 'BUYER role required') return true;
  if (typeof e.detail === 'string' && /buyer mode required|switch to buyer mode/i.test(e.detail)) {
    return true;
  }
  return false;
}

export function promptSwitchToBuyer(kind: BuyerActionKind = 'contact'): void {
  if (typeof window === 'undefined') return;
  currentPrompt = { open: true, kind };
  emit();
}

export function closeSwitchToBuyerPrompt(): void {
  if (!currentPrompt.open) return;
  currentPrompt = { ...currentPrompt, open: false };
  emit();
}

/**
 * Block Buyer-only actions when the authoritative active session role is OWNER.
 * Returns true if blocked (and opens the Switch-to-Buyer modal); false otherwise.
 * Never silently switches roles.
 */
export function blockIfOwnerMode(
  kind: BuyerActionKind = 'contact',
  session: Session | null = getSession(),
): boolean {
  if (!isOwnerModeActive(session)) return false;
  promptSwitchToBuyer(kind);
  return true;
}

/**
 * Switch the active account role from OWNER to BUYER via the existing
 * role-switch + session-refresh API. Single-flight to prevent duplicate calls.
 * Never auto-retries any previously blocked Buyer request.
 */
export async function switchToBuyerMode(): Promise<boolean> {
  if (switchInFlight) return switchInFlight;
  switchInFlight = (async () => {
    try {
      const updated = await selectRoleAndConfirm('BUYER');
      if (updated?.role !== 'BUYER') {
        throw new Error('Could not confirm Buyer mode. Please try again.');
      }
      toast.success('Switched to Buyer mode.');
      if (typeof window !== 'undefined' && window.location.pathname.startsWith('/owner')) {
        window.location.assign('/');
      }
      return true;
    } catch {
      toast.error('Could not switch to Buyer mode. You are still in Owner mode.');
      return false;
    } finally {
      switchInFlight = null;
    }
  })();
  return switchInFlight;
}
