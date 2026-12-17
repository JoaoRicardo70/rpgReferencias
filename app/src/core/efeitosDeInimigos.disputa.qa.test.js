import { describe, it, expect } from 'vitest';
import { coletarEfeitosDeInimigos } from './efeitosDeInimigos';

const ficha = (extra = {}) => ({ bio: {}, posicoes: { c1: { x: 5, y: 5 } }, poderes: [], ...extra });
const npc = (extra = {}) => ficha({ isNPC: true, ...extra });
const ef = (extra = {}) => ({ atributo: 'evasiva', propriedade: 'base', valor: '-5', valeParaInimigos: true, quando: '', ...extra });
const expansao = (id, em, efeitos, colisao) => ({ id, nome: id, categoria: 'expansao', ativa: true, expansaoAtiva: { cenaId: 'c1', x: 5, y: 5, z: 0, raio: 3, em, atingidos: [], ...(colisao ? { colisao } : {}) }, efeitos, efeitosPassivos: [] });
const rodar = (personagens, defensor, nome = 'Heroi') => coletarEfeitosDeInimigos({ defensor: { dados: defensor, nome }, personagens, cenario: { ativa: 'c1' }, cenaId: 'c1', avaliar: () => true });

describe('Disputa de Expansoes em coletarEfeitosDeInimigos', () => {
    it('dono colidente dentro nao sofre a penalidade (registrada no lado do atacante)', () => {
        const heroi = ficha({ poderes: [expansao('h', 2, [])] });
        const r = rodar({ Vilao: npc({ poderes: [expansao('v', 1, [ef()], ['h|2'])] }) }, heroi);
        expect(r).toEqual([]);
    });
    it('dono colidente dentro nao sofre a penalidade (registrada so no lado do defensor)', () => {
        const heroi = ficha({ poderes: [expansao('h', 2, [], ['v|1'])] });
        const r = rodar({ Vilao: npc({ poderes: [expansao('v', 1, [ef()])] }) }, heroi);
        expect(r).toEqual([]);
    });
    it('sem colisao registrada o dono de outra Expansao sofre normalmente', () => {
        const heroi = ficha({ poderes: [expansao('h', 2, [])] });
        const r = rodar({ Vilao: npc({ poderes: [expansao('v', 1, [ef()])] }) }, heroi);
        expect(r).toHaveLength(1);
    });
    it('hostil sem Expansao dentro continua sofrendo mesmo havendo colisao', () => {
        const r = rodar({ Vilao: npc({ poderes: [expansao('v', 1, [ef()], ['h|2'])] }) }, ficha());
        expect(r).toHaveLength(1);
    });
    it('colisao com outra abertura (em diferente) nao protege', () => {
        const heroi = ficha({ poderes: [expansao('h', 2, [])] });
        const r = rodar({ Vilao: npc({ poderes: [expansao('v', 1, [ef()], ['h|99'])] }) }, heroi);
        expect(r).toHaveLength(1);
    });
    it('efeitos de Poder comum nao sao afetados pela colisao', () => {
        const heroi = ficha({ poderes: [expansao('h', 2, [])] });
        const comum = { id: 'p1', nome: 'Poder', ativa: true, efeitos: [ef()], efeitosPassivos: [] };
        const r = rodar({ Vilao: npc({ poderes: [expansao('v', 1, [ef()], ['h|2']), comum] }) }, heroi);
        expect(r).toHaveLength(1);
    });
});
