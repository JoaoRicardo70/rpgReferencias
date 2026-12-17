import { describe, it, expect } from 'vitest';
import { coletarEfeitosDeInimigos, LIMITE_PENALIDADE_INIMIGOS } from './efeitosDeInimigos';
import { LIMITE_PENALIDADE_EXPANSAO } from './expansaoDominio';

const ficha = (extra = {}) => ({ bio: {}, posicoes: { c1: { x: 5, y: 5 } }, poderes: [], ...extra });
const npc = (extra = {}) => ficha({ isNPC: true, ...extra });
const ef = (extra = {}) => ({ atributo: 'evasiva', propriedade: 'base', valor: '-5', valeParaInimigos: true, quando: '', ...extra });
const expansao = (efeitos, extra = {}) => ({ id: 'e1', nome: 'Dominio', categoria: 'expansao', ativa: true, expansaoAtiva: { cenaId: 'c1', x: 5, y: 5, z: 0, raio: 3, em: 1, atingidos: [] }, efeitos, efeitosPassivos: [], ...extra });
const comum = (efeitos, extra = {}) => ({ id: 'p1', nome: 'Poder', ativa: true, efeitos, efeitosPassivos: [], ...extra });
const rodar = (personagens, defensor = ficha()) => coletarEfeitosDeInimigos({ defensor: { dados: defensor, nome: 'Heroi' }, personagens, cenario: { ativa: 'c1' }, cenaId: 'c1', avaliar: () => true });
const soma = (l) => l.reduce((s, e) => s + parseFloat(e.valor), 0);

describe('Expansao de Dominio em coletarEfeitosDeInimigos', () => {
    it('aplica ao inimigo DENTRO da area aberta', () => {
        const r = rodar({ Vilao: npc({ poderes: [expansao([ef()])] }) });
        expect(r).toHaveLength(1);
        expect(r[0].valor).toBe('-5');
    });
    it('nao aplica ao inimigo FORA da area', () => {
        const r = rodar({ Vilao: npc({ poderes: [expansao([ef()])] }) }, ficha({ posicoes: { c1: { x: 40, y: 40 } } }));
        expect(r).toEqual([]);
    });
    it('nao aplica sem expansaoAtiva (ligada mas nao aberta)', () => {
        const p = expansao([ef()]); delete p.expansaoAtiva;
        expect(rodar({ Vilao: npc({ poderes: [p] }) })).toEqual([]);
    });
    it('nao aplica com o item desligado (mesmo com registro), nem via passivos', () => {
        expect(rodar({ Vilao: npc({ poderes: [expansao([ef()], { ativa: false })] }) })).toEqual([]);
        expect(rodar({ Vilao: npc({ poderes: [expansao([], { ativa: false, efeitosPassivos: [ef()] })] }) })).toEqual([]);
    });
    it('nao aplica a aliados do dono (nao hostil)', () => {
        const r = rodar({ Aliado: ficha({ poderes: [expansao([ef()])] }) });
        expect(r).toEqual([]);
    });
    it('nao aplica ao proprio dono', () => {
        const dono = npc({ poderes: [expansao([ef()])] });
        expect(rodar({ Heroi: dono }, dono)).toEqual([]);
    });
    it('area aberta em outra cena nao vale', () => {
        const p = expansao([ef()]); p.expansaoAtiva.cenaId = 'c2';
        expect(rodar({ Vilao: npc({ poderes: [p] }) })).toEqual([]);
    });
    it('efeito sem a marca valeParaInimigos ou positivo e ignorado', () => {
        expect(rodar({ Vilao: npc({ poderes: [expansao([ef({ valeParaInimigos: false }), ef({ valor: '5' })])] }) })).toEqual([]);
    });
    it('teto proprio de 50 para Expansao', () => {
        expect(LIMITE_PENALIDADE_EXPANSAO).toBe(50);
        const r = rodar({ Vilao: npc({ poderes: [expansao([ef({ valor: '-30' }), ef({ valor: '-40' })])] }) });
        expect(soma(r)).toBe(-50);
    });
    it('teto de 20 continua valendo para Poder comum', () => {
        expect(LIMITE_PENALIDADE_INIMIGOS).toBe(20);
        const r = rodar({ Vilao: npc({ poderes: [comum([ef({ valor: '-30' }), ef({ valor: '-40' })])] }) });
        expect(soma(r)).toBe(-20);
    });
    it('tetos sao independentes: Expansao (50) + comum (20) somam -70', () => {
        const r = rodar({ Vilao: npc({ poderes: [expansao([ef({ valor: '-60' })]), comum([ef({ valor: '-60' })])] }) });
        expect(soma(r)).toBe(-70);
    });
    it('atributo nao permitido nao entra', () => {
        expect(rodar({ Vilao: npc({ poderes: [expansao([ef({ atributo: 'forca' })])] }) })).toEqual([]);
    });
    it('Expansao dentro vale para dois defensores dentro; fora so um', () => {
        const personagens = { Vilao: npc({ poderes: [expansao([ef()])] }) };
        expect(rodar(personagens, ficha({ posicoes: { c1: { x: 7, y: 8 } } }))).toHaveLength(1);
        expect(rodar(personagens, ficha({ posicoes: { c1: { x: 9, y: 5 } } }))).toEqual([]);
    });
});
