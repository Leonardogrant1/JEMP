import { chatOnlyProfileFields } from '@/lib/chat-onboarding/profile-fields';

describe('chatOnlyProfileFields', () => {
    it('classic (all null) adds no columns — works without the new migration', () => {
        expect(chatOnlyProfileFields({
            season_phase: null, competition_date: null, training_experience: null, sport_free_text: null,
        })).toEqual({});
    });

    it('chat: only the set fields are persisted', () => {
        expect(chatOnlyProfileFields({
            season_phase: null, competition_date: '2027-02-01', training_experience: 'experienced', sport_free_text: 'Muay Thai',
        })).toEqual({ competition_date: '2027-02-01', training_experience: 'experienced', sport_free_text: 'Muay Thai' });
    });
});
