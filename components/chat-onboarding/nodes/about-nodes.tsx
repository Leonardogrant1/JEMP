// Antwort-Widgets: Tracking (ATT), Name, Beschwerden, Kapitel 3 · Über dich
import { ConstraintChoiceList } from '@/components/injuries/ConstraintChoiceList';
import { ChoiceCards } from '@/components/chat-onboarding/widgets/choice-cards';
import { GradientButton } from '@/components/chat-onboarding/widgets/gradient-button';
import { TextAnswer } from '@/components/chat-onboarding/widgets/text-answer';
import { ATTRIBUTION_SOURCES } from '@/components/onboarding/steps/attribution-step';
import { isValidFirstName } from '@/lib/chat-onboarding/flow-nav';
import { writeAttribution, writeGender, writeInjuries, writeName } from '@/lib/chat-onboarding/writes';
import {
    fetchContraindicationTags, markExtractionFailed, requestExtraction,
    type ConfirmedChoice, type ExtractionResult,
} from '@/lib/injury-constraints';
import { onboardingEvents } from '@/lib/onboarding-events';
import { useOnboardingStore } from '@/stores/onboarding-store';
import type { Gender } from '@/types/database';
import { devError } from '@/utils/dev-log';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { AskCtx } from '../flow-types';
import { trackChat } from './shared';

type Props = { ctx: AskCtx };

// ── tracking (ATT; Event + System-Abfrage wie TrackingStep) ─────────────

export function TrackingAnswer({ ctx }: Props) {
    const { t } = ctx;
    const [pending, setPending] = useState(false);

    // Dock erscheint mit der Erklärung → gleiches View-Event wie der Screen
    useEffect(() => {
        trackChat(ctx.variant, 'onboarding_tracking_step_viewed');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur beim Einblenden
    }, []);

    function confirm() {
        ctx.commit(async () => {
            setPending(true);
            // ATT-Abfrage (iOS) + tracking_permission; blockiert nie
            await onboardingEvents.trackingPermission(ctx.variant).catch((err) => {
                devError('Chat-Onboarding: tracking permission failed', err);
            });
            ctx.answer(t('chat_onboarding.tracking_ok'));
        });
    }

    return <GradientButton label={t('chat_onboarding.tracking_ok')} onPress={confirm} disabled={pending} />;
}

// ── name ─────────────────────────────────────────────────────────────────

export function NameAnswer({ ctx }: Props) {
    const { t } = ctx;
    return (
        <TextAnswer
            placeholder={t('chat_onboarding.name_placeholder')}
            validate={isValidFirstName}
            onSuggestion={() => {}}
            onSubmit={(text) => ctx.commit(() => {
                ctx.set((s) => writeName(s, { firstName: text }));
                ctx.answer(text, [], { sensitive: true });
            })}
        />
    );
}

// ── injuries ─────────────────────────────────────────────────────────────

const NO_INJURIES = 'none';

export function InjuriesAnswer({ ctx }: Props) {
    const { t } = ctx;
    return (
        <TextAnswer
            multiline
            placeholder={t('plan.schedule_notes_placeholder')}
            suggestions={[{ id: NO_INJURIES, label: t('chat_onboarding.injuries_none') }]}
            onSuggestion={() => ctx.commit(() => {
                ctx.set((s) => writeInjuries(s, { text: null }));
                // Notiz neu beantwortet → frühere Bestätigung gilt nicht mehr (Plan-Chat: pending)
                ctx.setLocal({ injuriesConfirmed: false, pendingInjuryConfirm: null });
                ctx.answer(t('chat_onboarding.injuries_none'), [t('chat_onboarding.injuries_none_reaction')]);
            })}
            onSubmit={(text) => ctx.commit(() => {
                ctx.set((s) => writeInjuries(s, { text }));
                ctx.setLocal({ injuriesConfirmed: false, pendingInjuryConfirm: null });
                // Gesundheitsdaten — Blase nicht im Session-Replay
                ctx.answer(text, [], { sensitive: true });
            })}
        />
    );
}

// ── injuries_confirm ─────────────────────────────────────────────────────

type Tag = { id: string; slug: string };

// Extraktion (Tipp-Punkte) → Vorschläge inline bestätigen. Fehler blockiert nie:
// markExtractionFailed, „Ich hab's mir notiert“, weiter.
export function InjuriesConfirmAnswer({ ctx }: Props) {
    const { t } = ctx;
    const [result, setResult] = useState<{ extraction: ExtractionResult; tags: Tag[] } | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const choicesRef = useRef<ConfirmedChoice[]>([]);
    const ctxRef = useRef(ctx);
    useEffect(() => { ctxRef.current = ctx; });

    useEffect(() => {
        const notes = useOnboardingStore.getState().schedule_notes;
        if (!notes?.trim()) return;
        let cancelled = false;
        ctxRef.current.setBusy(true);
        trackChat(ctx.variant, 'injury_extraction_started');
        Promise.all([requestExtraction(notes), fetchContraindicationTags()])
            .then(async ([extraction, tags]) => {
                if (cancelled) return;
                trackChat(ctx.variant, 'injury_extraction_completed', {
                    constraint_count: extraction.constraints.length,
                    unmapped_count: extraction.unmapped.length,
                });
                ctxRef.current.setBusy(false);
                await ctxRef.current.say([t('chat_onboarding.injuries_confirm_question')]);
                if (!cancelled) setResult({ extraction, tags });
            })
            .catch((err) => {
                if (cancelled) return;
                devError('Chat-Onboarding: injury extraction failed', err);
                trackChat(ctx.variant, 'injury_extraction_failed', {
                    error: err instanceof Error ? err.message : String(err),
                });
                // Plan-Chat schreibt erst beim Abschluss: geänderte Notiz ohne Bestätigung → pending
                if (ctx.variant !== 'plan_chat') {
                    markExtractionFailed().catch((markErr) => {
                        devError('Chat-Onboarding: markExtractionFailed failed', markErr);
                    });
                }
                ctxRef.current.setBusy(false);
                ctxRef.current.answer(null, [t('chat_onboarding.injuries_failed')]);
            });
        return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    function confirm() {
        // Anspruch vor dem Speichern: Doppel-Tipp schreibt die Constraints nicht zweimal
        ctx.commit(async () => {
            setSubmitting(true);
            const note = useOnboardingStore.getState().schedule_notes ?? null;
            if (ctx.variant === 'plan_chat') {
                // Plan-Chat: nichts in die DB, bevor der Nutzer abschließt (X verwirft alles) —
                // die Bestätigung wird in app/plan-chat.tsx nach dem Speichern geschrieben
                ctx.setLocal({ injuriesConfirmed: true, pendingInjuryConfirm: { choices: choicesRef.current, note } });
            } else {
                await onboardingEvents.confirmInjuries(ctx.variant, { choices: choicesRef.current, note, extractionFailed: false });
            }
            ctx.answer(t('chat_onboarding.injuries_confirm_button'), [t('chat_onboarding.injuries_confirm_reaction')]);
        });
    }

    if (!result) return null;
    return (
        <View style={styles.stack}>
            <ConstraintChoiceList
                proposals={result.extraction.constraints}
                unmapped={result.extraction.unmapped}
                scheduling={result.extraction.scheduling}
                allTags={result.tags}
                onChange={(choices) => { choicesRef.current = choices; }}
            />
            <GradientButton label={t('chat_onboarding.injuries_confirm_button')} onPress={confirm} disabled={submitting} />
        </View>
    );
}

// ── gender ───────────────────────────────────────────────────────────────

const GENDERS: Gender[] = ['male', 'female'];

export function GenderAnswer({ ctx }: Props) {
    const { t } = ctx;
    return (
        <ChoiceCards
            options={GENDERS.map((g) => ({ id: g, title: t(`onboarding.gender_${g}`) }))}
            value={ctx.state.gender ?? undefined}
            onSelect={(id) => {
                const gender = id as Gender;
                ctx.commit(() => {
                    ctx.set((s) => writeGender(s, { gender }));
                    ctx.answer(t(`onboarding.gender_${gender}`));
                });
            }}
        />
    );
}

// ── attribution (Optionen + Event wie attribution-step) ─────────────────

export function AttributionAnswer({ ctx }: Props) {
    const { t } = ctx;
    const label = (s: (typeof ATTRIBUTION_SOURCES)[number]) => s.label ?? t(s.labelKey ?? '');
    return (
        <ChoiceCards
            options={ATTRIBUTION_SOURCES.map((s) => ({ id: s.value, title: label(s) }))}
            value={ctx.state.attribution_source ?? undefined}
            onSelect={(id) => {
                const source = ATTRIBUTION_SOURCES.find((s) => s.value === id);
                if (!source) return;
                ctx.commit(() => {
                    ctx.set((s) => writeAttribution(s, { source: id }));
                    trackChat(ctx.variant, 'onboarding_attribution_selected', {
                        source: id,
                        $set: { attribution_source: id },
                    });
                    ctx.answer(label(source), [t('chat_onboarding.attribution_reaction')]);
                });
            }}
        />
    );
}

const styles = StyleSheet.create({
    stack: { gap: 14 },
});
