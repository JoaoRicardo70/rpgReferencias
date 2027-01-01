import { describe, it, expect } from 'vitest';
import { desvantagemNaResistencia } from './expansaoPenalidades';

const ficha = (extra = {}) => ({ bio: {}, posicoes: { c1: { x: 5, y: 5 } }, poderes: [], ...extra });
const npc = (extra = {}) => ficha({ isNPC: true, ...extra });
const ef = (valor) => ({ atributo: 'desvantagem_resistencia_inimigos', propriedade: 'base', valor });
const expansao = (valor, extra = {}) => ({ id: 'e1', nome: 'Dominio', categoria: 'expansao', ativa: true, expansaoAtiva: { cenaId: 'c1', x: 5, y: 5, z: 0, raio: 3, em: 1, atingidos: [] }, efeitos: [ef(valor)], efeitosPassivos: [], ...extra });
const vilao = (p, extra = {}) => npc({ poderes: [p], ...extra });
const rodar = (personagens, heroi = ficha(), nome = 'Heroi', cenario = { ativa: 'c1' }) => desvantagemNaResistencia({ ficha: heroi, nome, personagens, cenario });

describe('desvantagemNaResistencia', () => {
    it('hostil dentro recebe N', () => {
        expect(rodar({ Vilao: vilao(expansao(2)) })).toBe(2);
    });
    it('o dono não sofre', () => {
        const dono = vilao(expansao(2));
        expect(rodar({ Vilao: dono }, dono, 'Vilao')).toBe(0);
    });
    it('fora da área ou em outra cena = 0', () => {
        expect(rodar({ Vilao: vilao(expansao(2)) }, ficha({ posicoes: { c1: { x: 40, y: 40 } } }))).toBe(0);
        expect(rodar({ Vilao: vilao(expansao(2)) }, ficha(), 'Heroi', { ativa: 'c2' })).toBe(0);
    });
    it('não hostil (mesmo lado) = 0', () => {
        expect(rodar({ Amigo: ficha({ poderes: [expansao(2)] }) })).toBe(0);
    });
    it('teto de 10', () => {
        expect(rodar({ Vilao: vilao(expansao(99)) })).toBe(10);
    });
    it('vale a maior entre várias Expansões, sem somar', () => {
        expect(rodar({ A: vilao(expansao(2)), B: vilao(expansao(5, { id: 'e2' })), C: vilao(expansao(3, { id: 'e3' })) })).toBe(5);
    });
    it('Domínio Simples protege', () => {
        const heroi = ficha({ poderes: [{ id: 9, nome: 'DS', ativa: true, dominioSimples: { raio: 2 } }] });
        expect(rodar({ Vilao: vilao(expansao(2)) }, heroi)).toBe(0);
    });
    it('poder anulado = 0', () => {
        const v = vilao(expansao(2), { anulacoes: [{ id: 'a', ref: { campo: 'poderes', id: 'e1', nome: 'x' }, em: 1 }] });
        expect(rodar({ Vilao: v })).toBe(0);
    });
    it('Expansão colidindo com a do alvo = 0', () => {
        const minha = expansao(0, { id: 'm1', efeitos: [], expansaoAtiva: { cenaId: 'c1', x: 5, y: 5, z: 0, raio: 3, em: 2, colisao: ['e1|1'] } });
        expect(rodar({ Vilao: vilao(expansao(2)) }, ficha({ poderes: [minha] }))).toBe(0);
    });
    it('Expansão desligada, não aberta ou valor <= 0 / inválido = 0', () => {
        expect(rodar({ V: vilao(expansao(2, { ativa: false })) })).toBe(0);
        expect(rodar({ V: vilao(expansao(2, { expansaoAtiva: undefined })) })).toBe(0);
        [0, -2, 'x', null].forEach(v => expect(rodar({ V: vilao(expansao(v)) })).toBe(0));
    });
    it('argumentos ausentes ou mesa malformada não quebram', () => {
        expect(desvantagemNaResistencia()).toBe(0);
        expect(desvantagemNaResistencia({})).toBe(0);
        expect(rodar({ X: null, Y: { poderes: [null] } })).toBe(0);
    });
});
