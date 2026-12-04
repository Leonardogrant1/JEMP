import { NumpadSheetView } from '@/components/ui/numpad-sheet';
import { useSessionLoggerUIStore, type DraftKey } from '@/stores/session-logger-ui-store';
import { useTranslation } from 'react-i18next';

/**
 * Ziffernfeld für Gewicht und Wiederholungen im Session-Logger: bindet das
 * geteilte Sheet an den Entwurfs-Store. Schließen schreibt den Wert in den
 * Entwurf und meldet ihn per onCommit.
 */
export function NumpadSheet({ onCommit }: { onCommit: (key: DraftKey, field: 'load' | 'reps') => void }) {
    const { t } = useTranslation();
    const numpad = useSessionLoggerUIStore(s => s.numpad);
    const setDraft = useSessionLoggerUIStore(s => s.setDraft);
    const closeNumpad = useSessionLoggerUIStore(s => s.closeNumpad);
    if (!numpad) return null;

    return (
        <NumpadSheetView
            // key: jedes Öffnen startet mit frischem Eingabe-Zustand
            key={`${numpad.key}|${numpad.field}`}
            mode={numpad.field}
            initial={numpad.initial}
            unit={numpad.field === 'load' ? 'kg' : t('ui.reps').toLowerCase()}
            onClose={value => {
                setDraft(numpad.key, { [numpad.field]: value });
                closeNumpad();
                onCommit(numpad.key, numpad.field);
            }}
        />
    );
}
