import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('./firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(),
    aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
    aplicarDanoDireto: vi.fn(), salvarCamposPersonagem: vi.fn(),
}));
vi.mock('./empurrao', () => ({ pedirEmpurrao: vi.fn(() => []) }));

import useStore from '../stores/useStore';
import { salvarCamposPersonagem } from './firebase-sync';
import { pedirEmpurrao } from './empurrao';
import { aplicarEfeitosDaHabilidade, habilidadeAgride } from './habilidadesEfeitos';
import { normalizarHabilidade } from '../core/habilidadesPoder';

const ficha = (extra = {}) => ({ isNPC: true, poderes: [], inventario: [], passivas: [], combate: {}, ...extra });
const montar = (personagens) => {
    const minha = ficha();
    useStore.setState({ meuNome: 'Alice', isMestre: true, minhaFicha: minha, personagens: { Alice: minha, ...personagens }, cenario: {} });
};
const hab = (extra = {}) => normalizarHabilidade({ id: 'h', nome: 'Anular', tipo: 'acao', alvo: 'varios', anula: { habilidade: true, atributo: true }, ...extra });
const aplicar = (h, alvos, anulacao, poder = { id: 'p' }) => aplicarEfeitosDaHabilidade({ hab: h, poder, alvos, anulacao, usuario: { nome: 'Alice', souEuMesmo: true, updateFicha: vi.fn(), salvar: vi.fn() } });
const ref = { campo: 'poderes', id: 1, nome: 'Tsukuyomi' };
const gravado = (nome) => salvarCamposPersonagem.mock.calls.filter(c => c[0] === nome).map(c => c[1].anulacoes);

beforeEach(() => vi.clearAllMocks());
afterEach(() => useStore.setState({ personagens: {}, cenario: {}, isMestre: false }));

describe('Anulação aplicada aos alvos', () => {
    it('é agressão', () => expect(habilidadeAgride(hab())).toBe(true));

    it('alvoRef limita a habilidade a um alvo; o atributo vale para todos', () => {
        montar({ A: ficha(), B: ficha() });
        aplicar(hab(), ['A', 'B'], { ref, alvoRef: 'A', atributo: 'forca' });
        expect(gravado('A')[0][0]).toMatchObject({ fonte: 'Alice', atributo: 'forca', ref: { id: 1 } });
        expect(gravado('B')[0][0].atributo).toBe('forca');
        expect(gravado('B')[0][0].ref).toBeUndefined();
    });
    it('só habilidade escolhida: o outro alvo não é gravado', () => {
        montar({ A: ficha(), B: ficha() });
        aplicar(hab(), ['A', 'B'], { ref, alvoRef: 'A' });
        expect(gravado('A')).toHaveLength(1);
        expect(gravado('B')).toHaveLength(0);
    });
    it('ref secreta: nome só em textosMestre', () => {
        montar({ A: ficha() });
        const r = aplicar(hab(), ['A'], { ref: { ...ref, secreta: true }, alvoRef: 'A' });
        expect(r.textos.join(' ')).not.toContain('Tsukuyomi');
        expect(r.textos.join(' ')).toContain('algo foi anulado');
        expect(r.textosMestre.join(' ')).toContain('Tsukuyomi');
        expect(gravado('A')[0][0].ref.secreta).toBe(true);
    });
    it('ref pública aparece no texto', () => {
        montar({ A: ficha() });
        expect(aplicar(hab(), ['A'], { ref, alvoRef: 'A' }).textos.join(' ')).toContain('Tsukuyomi');
    });
    it('soma às anulações que o alvo já tinha', () => {
        montar({ A: ficha({ anulacoes: [{ id: 'z', atributo: 'destreza' }] }) });
        aplicar(hab(), ['A'], { atributo: 'forca' });
        expect(gravado('A')[0].map(a => a.atributo)).toEqual(['destreza', 'forca']);
    });
    it('não anula a si mesmo nem quem tem Imunidade total', () => {
        montar({ A: ficha({ combate: { imunidadeTotal: { turnosRestantes: 1 } } }) });
        const r = aplicar(hab(), ['Alice', 'A'], { atributo: 'forca' });
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(r.textos.join(' ')).toContain('nada foi anulado');
    });
    it('respeita o que a Habilidade permite', () => {
        montar({ A: ficha() });
        const r = aplicar(hab({ anula: { habilidade: true } }), ['A'], { atributo: 'forca' });
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(r.textos.join(' ')).toContain('Escolha');
    });
});

describe('Imunidade por marca nos efeitos de Habilidade', () => {
    const imune = () => ficha({ combate: { imuneExceto: { marcas: ['selo'] } } });
    it('Poder sem Selo não anula nem empurra o imune', () => {
        montar({ S: imune() });
        const r = aplicar(hab({ empurrao: 2 }), ['S'], { atributo: 'forca' });
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(r.textos.join(' ')).toContain('Selo');
        expect(pedirEmpurrao.mock.calls[0]?.[0].alvos || []).toEqual([]);
    });
    it('Poder com Selo passa e leva a marca ao empurrão', () => {
        montar({ S: imune() });
        aplicar(hab({ empurrao: 2 }), ['S'], { atributo: 'forca' }, { id: 'p', marcas: ['selo'] });
        expect(gravado('S')).toHaveLength(1);
        expect(pedirEmpurrao.mock.calls[0][0]).toMatchObject({ alvos: ['S'], marcas: ['selo'] });
    });
});
