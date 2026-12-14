import { planChatRoute } from '@/lib/plan-chat/entry';

describe('planChatRoute', () => {
    it('returning → /plan-chat?mode=returning', () => {
        expect(planChatRoute('returning')).toEqual({ pathname: '/plan-chat', params: { mode: 'returning' } });
    });
    it('incomplete → /plan-chat?mode=incomplete', () => {
        expect(planChatRoute('incomplete')).toEqual({ pathname: '/plan-chat', params: { mode: 'incomplete' } });
    });
});
