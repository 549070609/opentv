import { Dialog } from '@base-ui/react/dialog';
import { use, type CSSProperties, type ReactNode } from 'react';
import { PortalContainer } from '../../productRoot';
import './modal-dialog.css';

export const ModalTitle = Dialog.Title;

export function ModalDialog({ children, onDismiss, testId, className, style, busy }: {
  children: ReactNode;
  onDismiss: () => void;
  testId?: string;
  className?: string;
  style?: CSSProperties;
  busy?: boolean;
}) {
  return (
    <Dialog.Root open disablePointerDismissal={busy} onOpenChange={open => { if (!open && !busy) onDismiss(); }}>
      <Dialog.Portal container={use(PortalContainer)}>
        <Dialog.Viewport className="otv-modal-backdrop" data-testid={testId}>
          <Dialog.Popup
            className={className ?? 'otv-modal'}
            style={style}
            aria-modal="true"
            finalFocus
            onKeyDown={event => { if (event.key !== 'Escape' || event.nativeEvent.isComposing) event.stopPropagation(); }}
          >
            {children}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
