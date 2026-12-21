import { describe, it, expect } from 'vitest';
import { blocosDoPoder, blocosDaTecnica, blocosDoItem, etiquetasDeEstados } from './fichaTecnica.js';

const rot = (bs) => bs.map(b => b.rotulo);
const val = (bs, r) => (bs.find(b => b.rotulo === r) || {}).valor;

describe('blocosDoPoder', () => {
    it('monta Dano, Custo, Alcance, Área e Ação', () => {
        const bs = blocosDoPoder({ dadosQtd: 6, dadosFaces: 8, custoPercentual: 15, alcance: 3, area: 2, tipoAcao: 'bonus' });
        expect(val(bs, 'Dano')).toBe('6d8');
        expect(val(bs, 'Custo')).toBe('15%');
        expect(val(bs, 'Alcance')).toBe('3Q');
        expect(val(bs, 'Área')).toBe('2Q');
        expect(val(bs, 'Ação')).toBe('Ação Bônus');
        expect(bs.find(b => b.rotulo === 'Custo').dica).toBeTruthy();
    });
    it('sem dados: só Alcance padrão 1Q', () => {
        expect(blocosDoPoder({})).toEqual([{ rotulo: 'Alcance', valor: '1Q' }]);
    });
    it('tipoAcao automático/desconhecido não gera bloco Ação', () => {
        expect(rot(blocosDoPoder({ tipoAcao: '' }))).not.toContain('Ação');
        expect(rot(blocosDoPoder({ tipoAcao: 'xyz' }))).not.toContain('Ação');
    });
    it('valores zero/negativos/NaN são ignorados', () => {
        const bs = blocosDoPoder({ custoPercentual: 0, alcance: -2, area: 'abc' });
        expect(rot(bs)).toEqual(['Alcance']);
        expect(val(bs, 'Alcance')).toBe('1Q');
    });
    it('entradas inválidas devolvem []', () => {
        expect(blocosDoPoder(null)).toEqual([]);
        expect(blocosDoPoder(undefined)).toEqual([]);
        expect(blocosDoPoder('x')).toEqual([]);
    });
    it('inclui fatores de status na fórmula de dano', () => {
        const bs = blocosDoPoder({ dadosQtd: 2, dadosFaces: 6 });
        expect(val(bs, 'Dano')).toBe('2d6');
    });
});

describe('blocosDaTecnica', () => {
    it('monta Dados, Custo, Alcance, Área, Zona e Ação', () => {
        const bs = blocosDaTecnica({ dadosExtraQtd: 2, dadosExtraFaces: 10, custoValor: 20, alcanceQuad: 4, areaQuad: 1, duracaoZona: 3, tipoAcao: 'reacao' });
        expect(val(bs, 'Dados')).toBe('+2d10');
        expect(val(bs, 'Custo')).toBe('20%');
        expect(val(bs, 'Alcance')).toBe('4Q');
        expect(val(bs, 'Área')).toBe('1Q');
        expect(val(bs, 'Zona')).toBe('3 turnos');
        expect(val(bs, 'Ação')).toBe('Reação');
    });
    it('faces ausentes caem em d20', () => {
        expect(val(blocosDaTecnica({ dadosExtraQtd: 1 }), 'Dados')).toBe('+1d20');
    });
    it('custoTexto tem prioridade sobre custoValor', () => {
        expect(val(blocosDaTecnica({ custoValor: 20 }, { custoTexto: '10% (Domínio)' }), 'Custo')).toBe('10% (Domínio)');
    });
    it('sem custo: "Livre"', () => {
        expect(val(blocosDaTecnica({}), 'Custo')).toBe('Livre');
        expect(val(blocosDaTecnica({}), 'Alcance')).toBe('1Q');
    });
    it('entradas inválidas devolvem []', () => {
        expect(blocosDaTecnica(null)).toEqual([]);
        expect(blocosDaTecnica(7)).toEqual([]);
    });
});

describe('blocosDoItem', () => {
    it('arma: Dano, Alcance, Bônus e Raridade capitalizada', () => {
        const bs = blocosDoItem({ tipo: 'arma', dadosQtd: 6, dadosFaces: 8, alcance: 2, bonusTipo: 'forca', bonusValor: 5, raridade: 'lendario' });
        expect(val(bs, 'Dano')).toBe('6d8');
        expect(val(bs, 'Alcance')).toBe('2Q');
        expect(val(bs, 'Bônus')).toBe('+5');
        expect(val(bs, 'Raridade')).toBe('Lendario');
    });
    it('bônus mult_ usa "x" e dica sem underscore', () => {
        const b = blocosDoItem({ tipo: 'armadura', bonusTipo: 'mult_forca', bonusValor: 2 }).find(x => x.rotulo === 'Bônus');
        expect(b.valor).toBe('x2');
        expect(b.dica).toBe('mult forca');
    });
    it('não-arma não tem Dano nem Alcance', () => {
        const bs = blocosDoItem({ tipo: 'acessorio', dadosQtd: 3, raridade: 'comum' });
        expect(rot(bs)).toEqual(['Raridade']);
    });
    it('bônus nenhum, vazio ou zero é omitido', () => {
        expect(rot(blocosDoItem({ tipo: 'arma', bonusTipo: 'nenhum', bonusValor: 5 }))).not.toContain('Bônus');
        expect(rot(blocosDoItem({ tipo: 'arma', bonusTipo: 'forca', bonusValor: '' }))).not.toContain('Bônus');
        expect(rot(blocosDoItem({ tipo: 'arma', bonusTipo: 'forca', bonusValor: 0 }))).not.toContain('Bônus');
        expect(rot(blocosDoItem({ tipo: 'arma', bonusTipo: 'forca', bonusValor: '0' }))).not.toContain('Bônus');
    });
    it('arma sem dados: só Alcance 1Q', () => {
        expect(blocosDoItem({ tipo: 'arma' })).toEqual([{ rotulo: 'Alcance', valor: '1Q' }]);
    });
    it('entradas inválidas devolvem []', () => {
        expect(blocosDoItem(null)).toEqual([]);
        expect(blocosDoItem('arma')).toEqual([]);
    });
});

describe('etiquetasDeEstados', () => {
    it('formata id, stacks, duração numérica, teste e crítico', () => {
        const [t] = etiquetasDeEstados([{ id: 'sangrando', stacks: 2, teste: { atributo: 'constituicao', cd: 15 }, apenasCritico: true, duracao: '2' }]);
        expect(t).toBe('🩸 Sangrando x2 · 2t · CD 15 CON · só crítico');
    });
    it('duração em dados fica como está; stacks 1 sem "x"', () => {
        const [t] = etiquetasDeEstados([{ id: 'queimado', stacks: 1, duracao: '1d12+1' }]);
        expect(t).toBe('🔥 Queimado · 1d12+1');
    });
    it('aceita a chave legada "estado"', () => {
        expect(etiquetasDeEstados([{ estado: 'lento' }])).toEqual(['🐢 Lento']);
    });
    it('id desconhecido aparece cru', () => {
        expect(etiquetasDeEstados([{ id: 'zumbi' }])).toEqual(['zumbi']);
    });
    it('CD sem atributo / CD zero', () => {
        expect(etiquetasDeEstados([{ id: 'lento', teste: { cd: 12 } }])).toEqual(['🐢 Lento · CD 12']);
        expect(etiquetasDeEstados([{ id: 'lento', teste: { cd: 0, atributo: 'forca' } }])).toEqual(['🐢 Lento']);
    });
    it('duração vazia/espaços é omitida', () => {
        expect(etiquetasDeEstados([{ id: 'lento', duracao: '  ' }])).toEqual(['🐢 Lento']);
    });
    it('filtra nulos e itens sem id; não-array vira []', () => {
        expect(etiquetasDeEstados([null, {}, undefined, { id: 'lento' }])).toEqual(['🐢 Lento']);
        expect(etiquetasDeEstados(null)).toEqual([]);
        expect(etiquetasDeEstados('x')).toEqual([]);
        expect(etiquetasDeEstados()).toEqual([]);
    });
});
