import { describe, it, expect } from 'vitest';
import { elementoAparente, elementosDeDefesa, podeDefenderCom, previsaoDaDefesa, temReacaoParaDefender } from './defesaElemental.js';
import { passosDaVantagemElemental, relacaoNaDefesa } from './vantagemElemental.js';
import { resolverPedido, lerPedidos } from './escolhaDefesa.js';

const tecnica = (elemento, extra = {}) => ({ id: elemento, nome: `T ${elemento}`, elemento, equipado: true, ...extra });
const passo = (elemento, defesa, extra = {}) => passosDaVantagemElemental({ elemento, defesa, fichaAlvo: {}, nomeAlvo: 'Heroi', ...extra })[0];

describe('relação na defesa', () => {
    it.each([
        ['fogo', 'agua', 'fraco'], ['agua', 'fogo', 'forte'], ['fogo', 'terra', null],
        ['solar', 'energia', 'fraco'], ['vacuo', 'energia', null], ['vacuo', 'energia verdadeira', null], ['fogo', 'energia', 'fraco'],
        ['fogo verdadeiro', 'energia', null], ['solar verdadeiro', 'energia verdadeira', 'fraco'],
        ['luz', 'energia', null], ['solar', 'vacuo', null], ['vacuo', 'solar', 'forte'],
        ['luz', 'trevas', 'fraco'], ['luz', 'ether', 'fraco_leve'], ['ether', 'luz', 'leve'], ['energia', 'fogo', null],
    ])('%s contra defesa de %s: %s', (golpe, defesa, r) => expect(relacaoNaDefesa(golpe, defesa)).toBe(r));
});

describe('dano com a defesa', () => {
    it('protege, piora, leve, e o Domínio de quem ataca reduz a proteção', () => {
        expect(passo('fogo', 'agua')).toMatchObject({ percentual: 50, nome: 'Desvantagem: Fogo contra Água' });
        expect(passo('agua', 'fogo').percentual).toBe(-50);
        expect(passo('luz', 'ether').percentual).toBe(25);
        expect(passo('fogo', 'agua', { nivelAtacante: 2 }).percentual).toBe(25);
        expect(passo('fogo', 'agua', { nivelAtacante: 4 })).toBeUndefined();
    });
    it('vale no lugar do mesmo elemento já concentrado, e soma com os outros', () => {
        const volta = (elemento) => ({ emVolta: [{ elemento, onde: 'volta', fonte: 'Zona' }] });
        expect(passo('luz', 'trevas', volta('trevas')).percentual).toBe(50);
        expect(passo('fogo', 'agua', volta('vento')).percentual).toBe(25);
    });
    it('desligado não muda nada', () => expect(passo('fogo', 'agua', { cenario: { vantagensElementais: { ligado: false } } })).toBeUndefined());
});

describe('o que dá para usar', () => {
    it('Técnicas equipadas, Poderes ligados e Domínios; sem os que não protegem', () => {
        const ficha = { ataquesElementais: [tecnica('Fogo'), tecnica('Gelo', { equipado: false }), tecnica('Vácuo'), tecnica('Lava')], poderes: [{ id: 'p', ativa: true, vertente: 'Elemental', elemento: 'Raio Verdadeiro' }], dominios: { 'Água': { nivel: 2 }, Terra: { nivel: 0 } } };
        expect([...elementosDeDefesa(ficha)].sort()).toEqual(['agua', 'fogo', 'raio verdadeiro']);
        expect(elementosDeDefesa(null)).toEqual([]);
        expect(podeDefenderCom('vacuo')).toBe(false);
        expect(podeDefenderCom('energia')).toBe(true);
    });
    it('precisa de Reação', () => {
        expect(temReacaoParaDefender({})).toBe(true);
        expect(temReacaoParaDefender({ acoes: { reacao: { atual: 0 } } })).toBe(false);
    });
    it('o elemento de uma Habilidade secreta não é mostrado', () => {
        expect(elementoAparente({ ataquesElementais: [tecnica('Fogo')] })).toBe('fogo');
        expect(elementoAparente({})).toBe('fisico');
        expect(elementoAparente({ poderes: [{ id: 's', ativa: true, uso: 'ataque', vertente: 'Elemental', elemento: 'Fogo', secreta: true }] })).toBe('');
        expect([previsaoDaDefesa('fogo', 'agua'), previsaoDaDefesa('agua', 'fogo'), previsaoDaDefesa('fogo', 'terra'), previsaoDaDefesa('', 'agua')]).toEqual(['protege', 'piora', 'neutro', '']);
    });
});

describe('caminho até o golpe', () => {
    const pendente = { alvos: [{ nome: 'Heroi', escolher: true, automatico: {} }], acertoTotal: 20, poderAtacante: null };
    const resolver = (defesa) => resolverPedido(pendente, { Heroi: { escolha: 'evasiva', elemento: 'agua' } }, () => ({ defesa, poderAlvo: null })).itens[0];
    it('só quem foi atingido leva o elemento', () => {
        expect(resolver(10)).toMatchObject({ acertou: true, defesaElemental: 'agua' });
        expect(resolver(30).defesaElemental).toBeUndefined();
    });
    it('a escolha e o pedido no Feed trazem o elemento; um inválido é ignorado', () => {
        const feed = (elemento) => [{ nome: 'Vilao', ts: 1, defesaPedido: { id: 'd', alvos: ['Heroi'], elemento: 'fogo' } }, { defesaEscolha: { id: 'd', alvo: 'Heroi', escolha: 'evasiva', elemento } }];
        expect(lerPedidos(feed('agua'))[0]).toMatchObject({ elemento: 'fogo', escolhas: { Heroi: { elemento: 'agua' } } });
        expect(lerPedidos(feed('xis'))[0].escolhas.Heroi.elemento).toBeUndefined();
    });
});
