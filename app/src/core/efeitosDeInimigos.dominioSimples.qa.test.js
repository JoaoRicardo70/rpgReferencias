import { describe, it, expect } from 'vitest';
import { coletarEfeitosDeInimigos } from './efeitosDeInimigos';

const ficha = (extra = {}) => ({ bio: {}, posicoes: { c1: { x: 5, y: 5 } }, poderes: [], ...extra });
const npc = (extra = {}) => ficha({ isNPC: true, ...extra });
const ef = (extra = {}) => ({ atributo: 'evasiva', propriedade: 'base', valor: '-5', valeParaInimigos: true, quando: '', ...extra });
const expansao = (efeitos, extra = {}) => ({ id: 'e1', nome: 'Dominio', categoria: 'expansao', ativa: true, expansaoAtiva: { cenaId: 'c1', x: 5, y: 5, z: 0, raio: 3, em: 1, atingidos: [] }, efeitos, efeitosPassivos: [], ...extra });
const comum = (efeitos, extra = {}) => ({ id: 'p1', nome: 'Poder', ativa: true, efeitos, efeitosPassivos: [], ...extra });
const dsItem = (extra = {}) => ({ id: 'd1', nome: 'Barreira', categoria: 'habilidade', ativa: true, dominioSimples: { raio: 2 }, ...extra });
const rodar = (personagens, defensor) => coletarEfeitosDeInimigos({ defensor: { dados: defensor, nome: 'Heroi' }, personagens, cenario: { ativa: 'c1' }, cenaId: 'c1', avaliar: () => true });

describe('coletarEfeitosDeInimigos e Dominio Simples', () => {
    it('defensor sem Dominio Simples sofre a Expansao', () => {
        expect(rodar({ Vilao: npc({ poderes: [expansao([ef()])] }) }, ficha())).toHaveLength(1);
    });
    it('defensor com Dominio Simples ligado nao sofre a Expansao', () => {
        expect(rodar({ Vilao: npc({ poderes: [expansao([ef()])] }) }, ficha({ poderes: [dsItem()] }))).toEqual([]);
    });
    it('Dominio Simples desligado nao protege', () => {
        expect(rodar({ Vilao: npc({ poderes: [expansao([ef()])] }) }, ficha({ poderes: [dsItem({ ativa: false })] }))).toHaveLength(1);
    });
    it('protegido ainda sofre penalidade comum valeParaInimigos', () => {
        const r = rodar({ Vilao: npc({ poderes: [expansao([ef()]), comum([ef({ valor: '-3' })])] }) }, ficha({ poderes: [dsItem()] }));
        expect(r).toHaveLength(1);
        expect(r[0].valor).toBe('-3');
    });
    it('protegido de uma Expansao e penalidade comum de outro portador', () => {
        const r = rodar({ Vilao: npc({ poderes: [expansao([ef()])] }), Chefe: npc({ poderes: [comum([ef({ atributo: 'acerto', valor: '-2' })], { id: 'p2', nome: 'Outro' })] }) }, ficha({ poderes: [dsItem()] }));
        expect(r.map(e => e.valor)).toEqual(['-2']);
    });
});
