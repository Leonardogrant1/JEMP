import { localizeSessionDescription, localizeSessionName } from '@/lib/session-title';
import { useTranslation } from 'react-i18next';

/** Session-Name und -Beschreibung in der App-Sprache (der Worker schreibt Deutsch). */
export function useSessionText() {
    const { i18n } = useTranslation();
    return {
        name: (name: string) => localizeSessionName(name, i18n.language),
        description: (description: string) => localizeSessionDescription(description, i18n.language),
    };
}
