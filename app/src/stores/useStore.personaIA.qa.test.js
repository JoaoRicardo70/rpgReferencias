import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const carregar = async () => { vi.resetModules(); return (await import('./useStore')).default; };

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('useStore - persona da IA', () => {
    it('começa na Sexta sem nada salvo', async () => {
        const s = await carregar();
        expect(s.getState().personaIAEscolhida).toBe('sexta');
    });
    it('lê a BB salva e ignora lixo', async () => {
        localStorage.setItem('rpgPersonaIA', 'bb');
        expect((await carregar()).getState().personaIAEscolhida).toBe('bb');
        localStorage.setItem('rpgPersonaIA', 'hal9000');
        expect((await carregar()).getState().personaIAEscolhida).toBe('sexta');
    });
    it('set persiste e sobrevive a recarregar; id inválido volta à Sexta', async () => {
        const s = await carregar();
        s.getState().setPersonaIAEscolhida('bb');
        expect(s.getState().personaIAEscolhida).toBe('bb');
        expect(localStorage.getItem('rpgPersonaIA')).toBe('bb');
        expect((await carregar()).getState().personaIAEscolhida).toBe('bb');
        s.getState().setPersonaIAEscolhida('xyz');
        expect(s.getState().personaIAEscolhida).toBe('sexta');
        expect(localStorage.getItem('rpgPersonaIA')).toBe('sexta');
    });
    it('falha do localStorage não impede a troca na aba', async () => {
        const s = await carregar();
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('cota'); });
        expect(() => s.getState().setPersonaIAEscolhida('bb')).not.toThrow();
        expect(s.getState().personaIAEscolhida).toBe('bb');
    });
    it('Modo Jogador não apaga a escolha do Mestre', async () => {
        const { personaAtiva } = await import('../core/personasIA');
        const s = await carregar();
        const ativa = () => personaAtiva({ isMestre: s.getState().isMestre, escolhida: s.getState().personaIAEscolhida });
        s.getState().setIsMestre(true);
        s.getState().setPersonaIAEscolhida('bb');
        expect(ativa()).toBe('bb');
        s.getState().setModoJogador(true);
        expect(ativa()).toBe('sexta');
        s.getState().setModoJogador(false);
        expect(ativa()).toBe('bb');
    });
});
