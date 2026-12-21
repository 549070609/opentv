import { Button, type ButtonProps } from 'open-design-ui/button';
import { loginInProgress } from '../../store/login-poll';
import { useAppStore } from '../../store/useAppStore';
import { useI18n } from '../../store/useI18n';

export function LoginButton({ children, loading, ...props }: ButtonProps) {
  const busy = useAppStore(loginInProgress);
  const t = useI18n();
  return (
    <Button {...props} loading={busy || loading} aria-label={busy ? t.login.busy : props['aria-label']}>
      {busy ? t.login.busy : children}
    </Button>
  );
}
