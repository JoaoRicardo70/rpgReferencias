import { describe, it, expect } from 'vitest';
import { alternarPresencaNaTaverna, naCallNesteAparelho, naCallEmOutroAparelho, transferirPresencaNaTaverna, aparelhoNaCall } from './chats';

describe('📱💻 call por aparelho (PC e celular da mesma conta)', () => {
    it('entrar pelo PC registra o PC: o celular NÃO conta como na call', () => {
        const c = alternarPresencaNaTaverna({}, 'Natsu', 'pc');
        expect(c.tavernaAtivos).toEqual(['Natsu']);
        expect(naCallNesteAparelho(c, 'Natsu', 'pc')).toBe(true);
        expect(naCallNesteAparelho(c, 'Natsu', 'cel')).toBe(false);
        expect(naCallEmOutroAparelho(c, 'Natsu', 'cel')).toBe(true);
        expect(naCallEmOutroAparelho(c, 'Natsu', 'pc')).toBe(false);
    });
    it('"Entrar por aqui" no celular passa a call para ele, sem sair da sala', () => {
        const pc = alternarPresencaNaTaverna({}, 'Natsu', 'pc');
        const cel = alternarPresencaNaTaverna(pc, 'Natsu', 'cel');
        expect(cel.tavernaAtivos).toEqual(['Natsu']);
        expect(naCallNesteAparelho(cel, 'Natsu', 'cel')).toBe(true);
        expect(naCallNesteAparelho(cel, 'Natsu', 'pc')).toBe(false);
    });
    it('sair pelo aparelho da call tira o nome e o registro', () => {
        const c = alternarPresencaNaTaverna(alternarPresencaNaTaverna({}, 'Natsu', 'pc'), 'Natsu', 'pc');
        expect(c.tavernaAtivos).toEqual([]);
        expect(c.tavernaAparelhos).toBeUndefined();
    });
    it('presença antiga (sem aparelho registrado) vale em qualquer aparelho, como antes', () => {
        const c = { tavernaAtivos: ['Natsu'] };
        expect(naCallNesteAparelho(c, 'Natsu', 'cel')).toBe(true);
        expect(naCallEmOutroAparelho(c, 'Natsu', 'cel')).toBe(false);
        expect(alternarPresencaNaTaverna(c, 'Natsu', 'cel').tavernaAtivos).toEqual([]);
    });
    it('não mexe nos outros jogadores e não muda o cenário original', () => {
        const base = { tavernaAtivos: ['Ana'], tavernaAparelhos: { Ana: 'x' } };
        const c = alternarPresencaNaTaverna(base, 'Natsu', 'pc');
        expect(c.tavernaAtivos).toEqual(['Ana', 'Natsu']);
        expect(c.tavernaAparelhos).toEqual({ Ana: 'x', Natsu: 'pc' });
        expect(base.tavernaAparelhos).toEqual({ Ana: 'x' });
    });
    it('nome com caractere inválido para o banco vira chave segura', () => {
        const c = alternarPresencaNaTaverna({}, 'Dr. X', 'pc');
        expect(Object.keys(c.tavernaAparelhos)).toEqual(['Dr_ X']);
        expect(aparelhoNaCall(c, 'Dr. X')).toBe('pc');
    });
    it('trocar de personagem leva junto o aparelho da call', () => {
        const c = transferirPresencaNaTaverna(alternarPresencaNaTaverna({}, 'Natsu', 'pc'), 'Natsu', 'Kael');
        expect(c.tavernaAtivos).toEqual(['Kael']);
        expect(aparelhoNaCall(c, 'Kael')).toBe('pc');
        expect(aparelhoNaCall(c, 'Natsu')).toBe('');
    });
});
