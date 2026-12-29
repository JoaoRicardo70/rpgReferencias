import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, cleanup } from '@testing-library/react';
import useStore from '../stores/useStore';
import useExpansoesDeDominio from './useExpansoesDeDominio';
import { enviarParaFeed } from '../services/firebase-sync';
import { aplicarEfeitosDaHabilidade } from '../services/habilidadesEfeitos';

vi.mock('../services/firebase-sync', () => ({
    enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()), salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
}));
vi.mock('../services/habilidadesEfeitos', async (orig) => ({ ...(await orig()), aplicarEfeitosDaHabilidade: vi.fn() }));

// QA - a Expansão repassa avisosEnergia ao Feed.
const item = { id: 'e1', nome: 'Dominio', categoria: 'expansao', ativa: true, expansao: { tipo: 'fechada', areaBase: 10, efeitosInimigos: { dano: { valor: '10' } } } };
const abrir = (retorno) => {
    aplicarEfeitosDaHabilidade.mockReturnValue(retorno);
    useStore.setState({
        meuNome: 'Heroi', minhaFicha: { bio: {}, posicoes: { c1: { x: 5, y: 5, z: 0 } }, poderes: [{ ...item }] },
        personagens: { Vilao: { bio: {}, isNPC: true, posicoes: { c1: { x: 6, y: 6, z: 0 } }, poderes: [] } },
        cenario: { ativa: 'c1' }, isMestre: false, userLogado: 'u1', mesaCriador: 'u1', avisosAcao: [],
    });
    renderHook(() => useExpansoesDeDominio());
    return enviarParaFeed.mock.calls.map(c => c[0]).find(f => /atingiu Vilao/.test(f.texto));
};
beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('Expansão e avisosEnergia', () => {
    const avisosEnergia = [{ texto: 'Vilao: Vantagem de energia: Aura contra Mana (+25%)' }];
    it('repassa no campo próprio', () => {
        const f = abrir({ textos: ['ok'], textosMestre: [], avisosEnergia });
        expect(f.avisosEnergia).toEqual(avisosEnergia);
        expect(f.texto).not.toMatch(/energia/i);
    });
    it('sem aviso, sem o campo', () => {
        expect(abrir({ textos: ['ok'], textosMestre: [] })).not.toHaveProperty('avisosEnergia');
    });
});
