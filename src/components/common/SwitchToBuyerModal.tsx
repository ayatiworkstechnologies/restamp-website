'use client';

import { useEffect, useState } from 'react';
import { ConfirmCard } from '@/components/common/confirm-dialog';
import {
  closeSwitchToBuyerPrompt,
  subscribeSwitchToBuyer,
  SWITCH_TO_BUYER_MESSAGES,
  SWITCH_TO_BUYER_TITLES,
  switchToBuyerMode,
  type BuyerActionKind,
} from '@/lib/buyerActionGuard';

export function SwitchToBuyerModal() {
  const [prompt, setPrompt] = useState<{ open: boolean; kind: BuyerActionKind }>({
    open: false,
    kind: 'contact',
  });
  const [busy, setBusy] = useState(false);

  useEffect(() => subscribeSwitchToBuyer(setPrompt), []);

  const handleCancel = () => {
    if (busy) return;
    closeSwitchToBuyerPrompt();
  };

  const handleConfirm = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const ok = await switchToBuyerMode();
      if (ok) {
        closeSwitchToBuyerPrompt();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <ConfirmCard
      open={prompt.open}
      title={SWITCH_TO_BUYER_TITLES[prompt.kind]}
      body={SWITCH_TO_BUYER_MESSAGES[prompt.kind]}
      confirmLabel="Switch to Buyer"
      cancelLabel="Cancel"
      busy={busy}
      onConfirm={() => void handleConfirm()}
      onCancel={handleCancel}
    />
  );
}
