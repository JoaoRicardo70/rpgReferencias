import { describe, it, expect } from 'vitest';
import { elementosEmVolta } from './elementosEmVolta.js';
import { passosDaVantagemElemental } from './vantagemElemental.js';

const pos = (x) => ({ posicao: { x, y: 0, z: 0, cenaId: 'c1' }, vida: { atual: 100 } });
const cenario = (extra = {}) => ({ ativa: 'c1', lista: { c1: { escala: 1.5 } }, ...extra });
const aura = (extra = {}) => ({ id: 'a', nome: 'Manto', ativa: true, vertente: 'Elemental', elemento: 'fogo', auraTurno: { raio: 5, alvos: 'inimigos', efeitos: { dano: { valor: '10' } } }, ...extra });
const expansao = (ativa = {}, extra = {}) => ({ id: 'e', nome: 'Jardim', ativa: true, categoria: 'expansao', vertente: 'Elemental', elemento: 'fogo', expansaoAtiva: { cenaId: 'c1', x: 0, y: 0, z: 0, raio: 10, em: 1, ...ativa }, ...extra });
const alma = { combate: { planoExpansao: { chave: 'k1' } } };
const donoDaAlma = { ...pos(50), ...alma, poderes: [expansao({ plano: 'k1' }, { id: 'al', nome: 'Alma', elemento: 'luz' })] };
const nomesDe = (l) => l.map(e => e.fonte);

describe('elementos em volta: planos', () => {
    it('no plano da Alma só ela e as auras de quem também está lá', () => {
        const heroi = { ...pos(0), ...alma };
        const cen = cenario({ lista: { c1: { escala: 1.5, elementos: ['agua'] } }, zonas: [{ x: 0, y: 0, z: 0, raio: 5, cenaId: 'c1', elemento: 'gelo', nome: 'Zona' }] });
        const fichas = { Heroi: heroi, Vilao: { ...pos(1), poderes: [expansao()] }, Mago: donoDaAlma, Aliado: { ...pos(1), ...alma, poderes: [aura({ nome: 'Dentro' })] }, Goblin: { ...pos(1), poderes: [aura({ nome: 'Fora' })] } };
        expect(nomesDe(elementosEmVolta(heroi, cen, fichas))).toEqual(['Alma', 'Dentro']);
    });
    it('a Expansão comum de quem está na Alma não alcança quem ficou fora', () => {
        const heroi = pos(0);
        const fichas = { Heroi: heroi, Mago: donoDaAlma, Vilao: { ...pos(1), ...alma, poderes: [expansao()] } };
        expect(elementosEmVolta(heroi, cenario(), fichas)).toEqual([]);
    });
});

describe('elementos em volta: segredo e fontes que não valem', () => {
    it.each([['aura', aura()], ['Expansão', expansao()]])('%s de token escondido vale, mas não é citada', (_, poder) => {
        const heroi = pos(0);
        const emVolta = elementosEmVolta(heroi, cenario({ tokensOcultos: ['Vilao'] }), { Heroi: heroi, Vilao: { ...pos(1), poderes: [poder] } });
        expect(emVolta).toMatchObject([{ elemento: 'fogo', dono: 'Vilao', oculto: true }]);
        const [passo] = passosDaVantagemElemental({ elemento: 'agua', fichaAlvo: heroi, nomeAlvo: 'Heroi', emVolta });
        expect(passo).toMatchObject({ nome: 'Vantagem elemental', percentual: -25 });
    });
    it('derrotado não emana aura', () => {
        const heroi = pos(0);
        expect(elementosEmVolta(heroi, cenario(), { Heroi: heroi, Vilao: { ...pos(1), vida: { atual: 0 }, poderes: [aura()] } })).toEqual([]);
    });
});
