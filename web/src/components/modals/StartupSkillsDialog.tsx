import { useState } from 'react';
import { setStartupSkillConsent } from '../../api/skills';
import { useAppStore } from '../../store/useAppStore';
import { useI18n } from '../../store/useI18n';
import { ConfirmDialog } from '../common/ConfirmDialog';

export default function StartupSkillsDialog({ hosts }: { hosts: string[] }) {
  const t = useI18n();
  const copy = t.startupSkills;
  const [busy, setBusy] = useState(false);
  const [closed, setClosed] = useState(false);
  const [error, setError] = useState('');
  const refresh = useAppStore(s => s.refreshMcpConfig);
  const pushToast = useAppStore(s => s.pushToast);

  async function decide(allow: boolean) {
    if (busy) return;
    setBusy(true);
    try {
      await setStartupSkillConsent(allow);
      setClosed(true);
      void refresh();
    } catch {
      if (allow) setError(copy.error);
      else {
        setClosed(true);
        pushToast(copy.error);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <ConfirmDialog
      open={!closed}
      title={copy.title}
      description={copy.description(hosts.join(', '))}
      confirmLabel={copy.install}
      confirmVariant="primary"
      cancelLabel={copy.skip}
      closeLabel={t.app.close}
      loading={busy}
      error={error}
      onConfirm={() => void decide(true)}
      onCancel={() => void decide(false)}
      testId="startup-skills"
    />
  );
}
