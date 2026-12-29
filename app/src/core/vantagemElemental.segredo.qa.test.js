import { describe, it, expect } from 'vitest';
import { concentracoesDe, nivelNaInteracao, passosDaVantagemElemental, relacaoElemental } from './vantagemElemental.js';
import { classificarAtaque } from './identificacao.js';

const corpo = (escopo, valor = 1) => ({ atributo: 'elemento_no_corpo', propriedade: 'base', valor, escopo, nome: 'Manto' });
const poder = (extra) => ({ id: 'p1', nome: 'Manto', ativa: true, efeitos: [], ...extra });

describe('vantagem elemental - fontes secretas e correções da revisão', () => {
    it('elemento que só vem de Habilidade secreta pesa no dano, mas não é citado', () => {
        const ficha = { poderes: [poder({ secreta: true, vertente: 'Elemental', elemento: 'Fogo', efeitos: [corpo('fogo')] })] };
        const [passo] = passosDaVantagemElemental({ elemento: 'agua', fichaAlvo: ficha });
        expect(passo.percentual).toBe(-50);
        expect(passo.nome).toBe('Vantagem elemental');
    });
    it('com uma fonte pública do mesmo elemento, ele pode ser citado', () => {
        const ficha = { poderes: [poder({ secreta: true, efeitos: [corpo('fogo')] }), poder({ id: 'p2', nome: 'Aura', efeitos: [corpo('fogo')] })] };
        expect(passosDaVantagemElemental({ elemento: 'agua', fichaAlvo: ficha })[0].nome).toBe('Vantagem: Água contra Fogo');
    });
    it('secreta com a versão Verdadeira não se esconde atrás da pública normal', () => {
        const ficha = { poderes: [poder({ secreta: true, efeitos: [corpo('fogo', 2)] }), poder({ id: 'p2', nome: 'Aura', efeitos: [corpo('fogo')] })] };
        expect(concentracoesDe(ficha).filter(c => c.oculto).map(c => c.elemento)).toEqual(['fogo verdadeiro']);
    });
    it('Vácuo e Energia são neutros entre si', () => {
        expect(relacaoElemental('Vácuo', 'Energia')).toBe(null);
        expect(relacaoElemental('Energia', 'Vácuo')).toBe(null);
        expect(relacaoElemental('Vácuo', 'Solar')).toBe('forte');
    });
    it('Domínio: elemento da mesa vale pelo nome; Verdadeiro sem treino usa o normal', () => {
        const ficha = { dominios: { Fogo: { nivel: 6 }, Miasma: { nivel: 3 } } };
        expect(nivelNaInteracao(ficha, 'Miasma')).toBe(3);
        expect(nivelNaInteracao(ficha, 'fogo verdadeiro')).toBe(6);
    });
    it('Habilidade de Raça bloqueada não conta', () => {
        const raca = poder({ vertente: 'Elemental', elemento: 'Vento', categoria: 'habilidadeRaca', bloqueio: { ativo: true } });
        expect(concentracoesDe({ poderes: [{ ...raca, categoria: 'poder' }] })).toHaveLength(1);
        expect(concentracoesDe({ poderes: [raca] })).toEqual([]);
    });
    it('Feed escreve o nome Verdadeiro com maiúsculas', () => {
        expect(classificarAtaque({ elemento: 'fogo verdadeiro' }).rotulo).toBe('Elemental (Fogo Verdadeiro)');
    });
});
