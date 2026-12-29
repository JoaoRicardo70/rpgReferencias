import { describe, it, expect, vi, beforeEach } from 'vitest';
import useStore from '../stores/useStore';
import { aplicarEfeitosDaHabilidade } from './habilidadesEfeitos';
import { aplicarDanoDireto } from './firebase-sync';
import { normalizarHabilidade } from '../core/habilidadesPoder';

// QA - Habilidade própria com custo de energia contra alvo em Modo Logia.
vi.mock('./firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(), salvarCamposPersonagem: vi.fn(),
    aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(), aplicarDanoDireto: vi.fn(),
}));

const stat = (atual) => ({ base: 100000000, atual, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' });
const ficha = (extra = {}) => ({ vida: stat(5000000), mana: stat(100000), poderes: [], inventario: [], passivas: [], combate: {}, ...extra });
const usar = (extra, logias = { Goblin: ['fogo'] }, resto = {}) => {
    const minha = ficha();
    useStore.setState({ meuNome: 'Heroi', isMestre: true, minhaFicha: minha, personagens: { Heroi: minha, Goblin: ficha({ isNPC: true, logiaAtiva: 'fogo' }) }, cenario: { logias } });
    const hab = normalizarHabilidade({ id: 'h', nome: 'Rajada', tipo: 'acao', ...extra });
    return aplicarEfeitosDaHabilidade({ hab, poder: { id: 'p', nome: 'Arsenal' }, alvos: ['Goblin'], usuario: { nome: 'Heroi', souEuMesmo: true, updateFicha: vi.fn(), salvar: vi.fn() }, ...resto });
};

beforeEach(() => vi.clearAllMocks());

describe('Habilidade x Logia', () => {
    it('controle: sem liberação causa dano', () => {
        usar({ dano: { valor: '1000' } }, {});
        expect(aplicarDanoDireto).toHaveBeenCalled();
    });
    it('sem custo, sem elemento e sem tipo: não causa dano', () => {
        usar({ dano: { valor: '1000' } });
        expect(aplicarDanoDireto).not.toHaveBeenCalled();
    });
    it('que CUSTA energia (Mana): causa dano', () => {
        usar({ dano: { valor: '1000' }, custo: { energia: 'mana', valor: 10, modo: 'fixo' } });
        expect(aplicarDanoDireto).toHaveBeenCalled();
    });
});

describe('Habilidade x Logia: energia do Poder e áreas', () => {
    it('sem custo próprio, vale a energia do Poder de onde ela vem', () => {
        usar({ dano: { valor: '1000' } }, undefined, { poder: { id: 'p', nome: 'Arsenal', custoPercentual: 10, energiaCombustao: 'aura' } });
        expect(aplicarDanoDireto).toHaveBeenCalled();
    });
    it('aura por turno sem tipo físico causa dano; com tipo físico, atravessa', () => {
        usar({ dano: { valor: '1000' } }, undefined, { semArremesso: true });
        expect(aplicarDanoDireto).toHaveBeenCalledTimes(1);
        const r = usar({ dano: { valor: '1000', tiposDano: ['cortante'] }, estados: [{ id: 'envenenado', stacks: 1, chance: 100 }] }, undefined, { semArremesso: true });
        expect(aplicarDanoDireto).toHaveBeenCalledTimes(1);
        expect(r.textos.join(' ')).toContain('atravessou o corpo de Goblin');
        expect(r.textos.join(' ')).not.toMatch(/envenenad/i);
    });
});
