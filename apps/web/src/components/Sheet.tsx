import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { useI18n } from '../i18n';

interface Props {
  label: string;
  onClose: () => void;
  children: ReactNode;
}

/** Modal dialog: slides up from the bottom on phones, centred on larger screens. */
export function Sheet({ label, onClose, children }: Props) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
  }, []);

  return (
    <dialog ref={ref} className="sheet" aria-label={label} onClose={onClose}>
      <button type="button" className="icon-button sheet-close" onClick={onClose}>
        <X size={22} aria-hidden="true" />
        <span className="sr-only">{t('close')}</span>
      </button>
      {children}
    </dialog>
  );
}
