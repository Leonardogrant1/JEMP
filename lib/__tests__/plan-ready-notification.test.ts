import { isPlanReadyNotification, shouldHidePlanReadyNotification } from '../plan-ready-notification';

describe('shouldHidePlanReadyNotification', () => {
    it('neue Worker (type plan_ready) bei aktiver App: ausblenden', () => {
        expect(shouldHidePlanReadyNotification({ screen: 'plan', type: 'plan_ready' }, 'active')).toBe(true);
        expect(shouldHidePlanReadyNotification({ type: 'plan_ready' }, 'active')).toBe(true);
    });

    it('alte Worker (nur screen plan) bei aktiver App: ausblenden', () => {
        expect(shouldHidePlanReadyNotification({ screen: 'plan' }, 'active')).toBe(true);
    });

    it('Hintergrund / inaktiv: zeigen', () => {
        expect(shouldHidePlanReadyNotification({ type: 'plan_ready' }, 'background')).toBe(false);
        expect(shouldHidePlanReadyNotification({ screen: 'plan' }, 'inactive')).toBe(false);
        expect(shouldHidePlanReadyNotification({ screen: 'plan' }, null)).toBe(false);
    });

    it('andere Nachrichten bleiben unverändert sichtbar', () => {
        expect(shouldHidePlanReadyNotification({ screen: 'session' }, 'active')).toBe(false);
        expect(shouldHidePlanReadyNotification({}, 'active')).toBe(false);
        expect(shouldHidePlanReadyNotification(undefined, 'active')).toBe(false);
        expect(isPlanReadyNotification({ type: 'reminder' })).toBe(false);
    });
});
