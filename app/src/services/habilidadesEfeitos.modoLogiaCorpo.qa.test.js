import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('./firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(),
    aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
    aplicarDanoDireto: vi.fn(), salvarCamposPersonagem: vi.fn(),
}));
vi.mock('./empurrao', async (original) => ({ ...(await original()), pedirEmpurrao: vi.fn(() => []) }));

import useStore from '../stores/useStore';
import * as sync from './firebase-sync';
import { aplicarEfeitosDaHabilidade } from './habilidadesEfeitos';
import { normalizarHabilidade } from '../core/habilidadesPoder';

// QA - Habilidade (uso direto) com custo de Corpo contra Modo Logia.
const stat = (atual) => ({ base: 100000000, atual, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1 });
const ficha = (extra = {}) => ({ vida: stat(100000000), mana: stat(100000), corpo: stat(100000), poderes: [], inventario: [], passivas: [], combate: {}, iniciativa: 1, ...extra });

const usar = (energia, { verdadeiro = false, logia = true } = {}) => {
    const minha = ficha();
    useStore.setState({ meuNome: 'Heroi', minhaFicha: minha, personagens: { Heroi: minha, Goblin: ficha({ logiaAtiva: 'fogo' }) }, cenario: logia ? { logias: { Goblin: ['fogo'] } } : {}, divisorPoderMesa: undefined });
    const hab = normalizarHabilidade({ id: 'h', nome: 'Soco', tipo: 'acao', dano: { valor: '1000', verdadeiro }, estados: [{ id: 'envenenado', chance: 100 }], ...(energia ? { custo: { energia, valor: 10, modo: 'fixo' } } : {}) });
    return aplicarEfeitosDaHabilidade({ hab, poder: { id: 'p', nome: 'Punho' }, alvos: ['Goblin'], usuario: { nome: 'Heroi', souEuMesmo: true, updateFicha: vi.fn(), salvar: vi.fn() } });
};
const gravado = () => JSON.stringify([sync.aplicarDanoDireto.mock.calls, sync.salvarCamposPersonagem.mock.calls]);
beforeEach(() => { vi.clearAllMocks(); window.confirm = vi.fn(() => true); });
afterEach(() => useStore.setState({ personagens: {}, cenario: {}, meuNome: '' }));

describe('Habilidade de Corpo contra Logia', () => {
    it('controle: sem liberação de Logia, fere e envenena', () => {
        const r = usar('corpo', { logia: false });
        expect(r.textos.join(' ')).toContain('Goblin sofreu');
        expect(sync.aplicarDanoDireto).toHaveBeenCalled();
        expect(gravado()).toContain('envenenado');
    });
    it.each([[false], [true]])('custo de Corpo (verdadeiro=%s): não fere nem envenena', (verdadeiro) => {
        const r = usar('corpo', { verdadeiro });
        expect(r.textos.join(' ')).toContain('atravessou o corpo de Goblin');
        expect(r.textos.join(' ')).not.toMatch(/sofreu|envenen/i);
        expect(sync.aplicarDanoDireto).not.toHaveBeenCalled();
        expect(gravado()).not.toContain('envenenado');
        expect(r.avisosEnergia).toBeUndefined();
    });
    it('custo de Mana: fere', () => {
        expect(usar('mana').textos.join(' ')).toContain('Goblin sofreu');
        expect(sync.aplicarDanoDireto).toHaveBeenCalled();
    });
});
