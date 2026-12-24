import { describe, it, expect, vi, afterEach } from 'vitest';
import { alternarPresencaNaTaverna, naCallNesteAparelho, naCallEmOutroAparelho, transferirPresencaNaTaverna, aparelhoNaCall, chaveAparelhoTaverna } from './chats';
import { calcularDiffFirebase } from './utils';

describe('call por aparelho - bordas', () => {
    afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); });

    it('cenario/nome vazios nao contam como na call', () => {
        [null, undefined, {}, { tavernaAtivos: 'x' }].forEach(c => {
            expect(naCallNesteAparelho(c, 'A', 'pc')).toBe(false);
            expect(naCallEmOutroAparelho(c, 'A', 'pc')).toBe(false);
        });
        expect(naCallNesteAparelho({ tavernaAtivos: [''] }, '', 'pc')).toBe(false);
    });

    it('registro orfao (nome fora da lista) nao conta e e sobrescrito ao entrar', () => {
        const c = { tavernaAtivos: [], tavernaAparelhos: { A: 'velho' } };
        expect(naCallNesteAparelho(c, 'A', 'velho')).toBe(false);
        expect(aparelhoNaCall(alternarPresencaNaTaverna(c, 'A', 'novo'), 'A')).toBe('novo');
    });

    it('todos os caracteres proibidos viram _', () => {
        expect(chaveAparelhoTaverna(' a.b#c$d[e]f/g ')).toBe('a_b_c_d_e_f_g');
    });

    it('sair remove o registro do banco (diff com null)', () => {
        const dentro = alternarPresencaNaTaverna({ modoRP: true }, 'A', 'pc');
        const fora = alternarPresencaNaTaverna(dentro, 'A', 'pc');
        expect(calcularDiffFirebase(dentro, fora).tavernaAparelhos).toBeNull();
    });

    it('mover a call so altera o registro do proprio jogador', () => {
        const antes = alternarPresencaNaTaverna(alternarPresencaNaTaverna({}, 'A', 'pc'), 'B', 'x');
        const depois = alternarPresencaNaTaverna(antes, 'A', 'cel');
        expect(calcularDiffFirebase(antes, depois)).toEqual({ 'tavernaAparelhos/A': 'cel' });
    });

    it('transferir sem registro nao cria registro', () => {
        const c = transferirPresencaNaTaverna({ tavernaAtivos: ['A'], tavernaAparelhos: {} }, 'A', 'B');
        expect(aparelhoNaCall(c, 'B')).toBe('');
    });

    it('idDesteAparelho persiste em rpgAparelhoId e sobrevive a recarregar', async () => {
        vi.resetModules();
        const a = (await import('../services/aparelho')).idDesteAparelho();
        expect(localStorage.getItem('rpgAparelhoId')).toBe(a);
        vi.resetModules();
        expect((await import('../services/aparelho')).idDesteAparelho()).toBe(a);
    });

    it('sem localStorage o id continua estavel na pagina', async () => {
        vi.resetModules();
        vi.stubGlobal('localStorage', { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, clear() {} });
        const { idDesteAparelho } = await import('../services/aparelho');
        const a = idDesteAparelho();
        expect(a).toMatch(/^ap_/);
        expect(idDesteAparelho()).toBe(a);
    });
});
