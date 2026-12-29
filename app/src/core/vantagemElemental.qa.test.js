import { describe, it, expect } from 'vitest';
import {
    relacaoElemental, passosDaVantagemElemental, concentracoesDe, lerConfigVantagens, nivelNaInteracao,
    fatorDominioNaInteracao, rotuloElemento, elementoDaArmaImbuida, PADRAO_VANTAGENS, LIMITE_MARCAS,
} from './vantagemElemental';

// QA - Regras das vantagens entre elementos.

const marca = (elemento, onde = 'si', nome = 'Goblin') => ({ id: `${nome}-${elemento}-${onde}`, nome, elemento, onde });
const cena = (marcas, extra = {}) => ({ vantagensElementais: { marcas, ...extra } });
const passos = (elemento, marcas, extra = {}) => passosDaVantagemElemental({ elemento, nomeAlvo: 'Goblin', cenario: cena(marcas), ...extra });
// bonus positivo = causa MAIS dano (o passo guarda percentual negativo).
const bonus = (elemento, marcas, extra) => { const p = passos(elemento, marcas, extra); expect(p.length).toBeLessThanOrEqual(1); return p[0] ? -p[0].percentual : 0; };
const dom = (nome, nivel) => ({ dominios: { [nome]: { nivel } } });
const poder = (extra = {}) => ({ id: 'p1', nome: 'Manto', ativa: true, vertente: 'Elemental', elemento: 'Fogo', ...extra });

const ciclo = (lista) => lista.map((a, i) => [a, lista[(i + 1) % lista.length]]);

describe('ciclos', () => {
    it.each(ciclo(['agua', 'fogo', 'vento', 'terra', 'raio']))('basico: %s vence %s e o inverso é fraqueza', (a, b) => {
        expect(relacaoElemental(a, b)).toBe('forte');
        expect(relacaoElemental(b, a)).toBe('fraco');
    });
    it.each(ciclo(['solar', 'gelo', 'natureza']))('avançado: %s vence %s', (a, b) => {
        expect(relacaoElemental(a, b)).toBe('forte');
        expect(relacaoElemental(b, a)).toBe('fraco');
    });
    it('pares sem ligação e mesmo elemento são neutros', () => {
        expect(relacaoElemental('agua', 'vento')).toBeNull();
        expect(relacaoElemental('fogo', 'gelo')).toBeNull();
        expect(relacaoElemental('fogo', 'fogo')).toBeNull();
        expect(relacaoElemental('fogo', 'fogo verdadeiro')).toBeNull();
    });
    it('normal nunca vence Verdadeiro; Verdadeiro vence normal e Verdadeiro', () => {
        expect(relacaoElemental('agua', 'fogo verdadeiro')).toBeNull();
        expect(relacaoElemental('fogo verdadeiro', 'agua')).toBeNull();
        expect(relacaoElemental('agua verdadeira', 'fogo')).toBe('forte');
        expect(relacaoElemental('agua verdadeira', 'fogo verdadeiro')).toBe('forte');
        expect(relacaoElemental('fogo', 'agua verdadeira')).toBe('fraco');
        expect(relacaoElemental('fogo verdadeiro', 'vento')).toBe('forte');
        expect(relacaoElemental('vento', 'fogo verdadeiro')).toBe('fraco');
    });
    it('aceita nomes com acento, prefixo "Elemento" e maiúsculas', () => {
        expect(relacaoElemental('Água', 'Elemento Fogo')).toBe('forte');
        expect(relacaoElemental('Água Verdadeira', 'Fogo Verdadeiro')).toBe('forte');
        expect(relacaoElemental('Éter', 'Trevas')).toBe('leve');
    });
});

describe('especiais', () => {
    it.each(['solar', 'gelo', 'natureza'])('Vácuo no golpe vence %s e, já no alvo, enfraquece o golpe', (e) => {
        expect(relacaoElemental('vacuo', e)).toBe('forte');
        expect(relacaoElemental(e, 'vacuo')).toBe('fraco');
    });
    it('Vácuo não mexe com Básicos', () => {
        expect(relacaoElemental('vacuo', 'fogo')).toBeNull();
        expect(relacaoElemental('fogo', 'vacuo')).toBeNull();
    });
    it.each(['fogo', 'agua', 'solar', 'gelo', 'natureza', 'luz', 'infernal'])('Energia é neutra contra %s', (e) => {
        expect(relacaoElemental('energia', e)).toBeNull();
        expect(relacaoElemental(e, 'energia')).toBeNull();
    });
    it.each([['luz', 'trevas'], ['celestial', 'infernal'], ['criacao', 'destruicao']])('%s e %s: vantagem dos dois lados', (a, b) => {
        expect(relacaoElemental(a, b)).toBe('forte');
        expect(relacaoElemental(b, a)).toBe('forte');
    });
    it.each([['ether', 'luz'], ['ether', 'trevas'], ['caos', 'celestial'], ['caos', 'infernal'], ['cosmos', 'criacao'], ['cosmos', 'destruicao']])('%s tem leve vantagem sobre %s, sem desvantagem', (a, b) => {
        expect(relacaoElemental(a, b)).toBe('leve');
        expect(relacaoElemental(b, a)).toBeNull();
    });
    it.each(['fisico', 'madeira', 'lava', 'velocidade', 'calor', 'vida', 'morte', 'vazio', 'inventado', '', null, undefined, 42, {}])('sem interação: %s', (e) => {
        ['agua', 'fogo', 'vacuo', 'luz', 'cosmos'].forEach((o) => {
            expect(relacaoElemental(e, o)).toBeNull();
            expect(relacaoElemental(o, e)).toBeNull();
        });
    });
    it('rótulos concordam em gênero', () => {
        expect(rotuloElemento('agua verdadeira')).toBe('Água Verdadeira');
        expect(rotuloElemento('fogo verdadeiro')).toBe('Fogo Verdadeiro');
        expect(rotuloElemento('nada')).toBeNull();
    });
});

describe('porcentagens, acúmulo e teto', () => {
    it('em si ±50, em volta ±25', () => {
        expect(bonus('fogo', [marca('vento')])).toBe(50);
        expect(bonus('fogo', [marca('agua')])).toBe(-50);
        expect(bonus('fogo', [marca('vento', 'volta')])).toBe(25);
        expect(bonus('fogo', [marca('agua', 'volta')])).toBe(-25);
    });
    it('leve vale a metade', () => {
        expect(bonus('ether', [marca('luz')])).toBe(25);
        expect(bonus('ether', [marca('luz', 'volta')])).toBe(12.5);
    });
    it('mesmo elemento de várias fontes não acumula (vale a mais forte)', () => {
        expect(bonus('fogo', [marca('vento'), marca('vento', 'volta')])).toBe(50);
        expect(bonus('fogo', [marca('vento', 'volta'), marca('vento verdadeiro', 'volta')])).toBe(25);
    });
    it('Vento + Água no alvo contra Fogo se cancelam', () => {
        expect(passos('fogo', [marca('vento'), marca('agua')])).toEqual([]);
    });
    it('cancelamento parcial: em si forte menos em volta fraco', () => {
        expect(bonus('fogo', [marca('vento'), marca('agua', 'volta')])).toBe(25);
    });
    it('teto = valor de "em si" mesmo somando elementos diferentes', () => {
        expect(bonus('vacuo', [marca('solar'), marca('gelo'), marca('natureza')])).toBe(50);
        expect(bonus('solar', [marca('vacuo'), marca('natureza', 'volta')])).toBe(-50);
    });
    it('só as marcas do próprio alvo contam; nome sanitizado casa', () => {
        expect(passos('fogo', [marca('vento', 'si', 'Vilao')])).toEqual([]);
        expect(passosDaVantagemElemental({ elemento: 'fogo', nomeAlvo: 'Heroi_1', cenario: cena([marca('vento', 'si', 'Heroi.1')]) })).toHaveLength(1);
        expect(passosDaVantagemElemental({ elemento: 'fogo', nomeAlvo: '', cenario: cena([marca('vento')]) })).toEqual([]);
    });
    it('nome do passo cita o golpe e só os elementos do lado vencedor', () => {
        const [p] = passos('fogo', [marca('vento'), marca('agua', 'volta')]);
        expect(p.nome).toBe('Vantagem: Fogo contra Vento');
        expect(p.origem).toBe('elemental');
        expect(passos('fogo', [marca('agua')])[0].nome).toBe('Desvantagem: Fogo contra Água');
    });
});

describe('Domínio', () => {
    it.each([[0, 50], [1, 37.5], [2, 25], [3, 12.5], [4, 0], [9, 0]])('alvo em fraqueza com %i níveis a mais -> +%f', (n, esperado) => {
        expect(bonus('fogo', [marca('vento')], { nivelAtacante: 1, fichaAlvo: dom('Vento', 1 + n) })).toBe(esperado);
    });
    it('atacante em fraqueza: Domínio maior dele reduz a penalidade e 4 níveis anulam', () => {
        expect(bonus('fogo', [marca('agua')], { nivelAtacante: 2, fichaAlvo: {} })).toBe(-25);
        expect(passos('fogo', [marca('agua')], { nivelAtacante: 4, fichaAlvo: {} })).toEqual([]);
    });
    it('quem já ganha não é prejudicado nem turbinado por ter mais Domínio', () => {
        expect(bonus('fogo', [marca('vento')], { nivelAtacante: 10, fichaAlvo: {} })).toBe(50);
        expect(bonus('fogo', [marca('agua')], { nivelAtacante: 0, fichaAlvo: dom('Água', 10) })).toBe(-50);
    });
    it('fator fica em [0,1] com entradas estranhas', () => {
        expect(fatorDominioNaInteracao(undefined, null)).toBe(1);
        expect(fatorDominioNaInteracao('abc', 3)).toBe(1);
        expect(fatorDominioNaInteracao(100, 0)).toBe(0);
    });
    it('Verdadeiro sem treino próprio usa o Domínio da versão normal', () => {
        expect(nivelNaInteracao(dom('Fogo', 5), 'fogo verdadeiro')).toBe(5);
        expect(nivelNaInteracao(dom('Fogo Verdadeiro', 2), 'fogo verdadeiro')).toBe(2);
        expect(nivelNaInteracao(null, 'fogo')).toBe(0);
        expect(nivelNaInteracao(dom('Fogo', 5), 'fisico')).toBe(0);
    });
});

describe('fontes', () => {
    const els = (ficha) => concentracoesDe(ficha).map(c => c.elemento);
    it('Poder ligado de vertente Elemental conta', () => {
        expect(concentracoesDe({ poderes: [poder()] })).toEqual([{ elemento: 'Fogo', onde: 'si', fonte: 'Manto' }]);
    });
    it.each([['desligado', { ativa: false }], ['de Ataque', { uso: 'ataque' }], ['de Infusão', { uso: 'infusao' }], ['não elemental', { vertente: 'Fisica' }], ['sem vertente', { vertente: undefined }]])('Poder %s não conta', (_n, extra) => {
        expect(els({ poderes: [poder(extra)] })).toEqual([]);
    });
    it('Poder secreto vira "Vantagem elemental" sem citar o elemento', () => {
        const [p] = passosDaVantagemElemental({ elemento: 'agua', fichaAlvo: { poderes: [poder({ secreta: true })] } });
        expect(p.nome).toBe('Vantagem elemental');
        expect(p.percentual).toBe(-50);
    });
    it('arma imbuída conta com o elemento do buff', () => {
        const buff = { id: 'arma_imbuida', nome: 'Arma imbuída', efeitos: [{ atributo: 'dano_dados', propriedade: 'base', valor: '1d6', nome: 'Arma imbuída (Água Verdadeira)' }] };
        expect(elementoDaArmaImbuida(buff)).toBe('Água Verdadeira');
        expect(els({ buffsTemporarios: [buff] })).toEqual(['Água Verdadeira']);
        expect(elementoDaArmaImbuida(null)).toBe('');
        expect(elementoDaArmaImbuida({ efeitos: [] })).toBe('');
    });
    it('efeito elemento_no_corpo: 1 = normal, 2 = Verdadeiro, 0 ou sem elemento = nada', () => {
        const f = (valor, escopo = 'fogo') => ({ poderes: [{ id: 'x', nome: 'Aura', ativa: true, efeitos: [{ atributo: 'elemento_no_corpo', propriedade: 'base', valor, escopo }] }] });
        expect(els(f(1))).toEqual(['fogo']);
        expect(els(f(2))).toEqual(['fogo verdadeiro']);
        expect(els(f(0))).toEqual([]);
        expect(els(f(1, ''))).toEqual([]);
        expect(els(f(1, 'fisico'))).toEqual([]);
    });
    it('marca do Mestre em si ou em volta', () => {
        expect(concentracoesDe({}, 'Goblin', cena([marca('vento', 'volta')]))).toEqual([{ elemento: 'vento', onde: 'volta', fonte: 'Mestre' }]);
    });
});

describe('configuração e robustez', () => {
    it('padrão e limites 0-100', () => {
        expect(lerConfigVantagens(null)).toMatchObject({ ligado: true, ...PADRAO_VANTAGENS, marcas: [] });
        expect(lerConfigVantagens(cena([], { emSi: 500, emVolta: -3 }))).toMatchObject({ emSi: 100, emVolta: 0 });
        expect(lerConfigVantagens(cena([], { emSi: 'x', emVolta: '40' }))).toMatchObject({ emSi: 50, emVolta: 40 });
    });
    it('porcentagens do Mestre valem; zero zera', () => {
        const p = (extra) => passosDaVantagemElemental({ elemento: 'fogo', nomeAlvo: 'Goblin', cenario: cena([marca('vento')], extra) });
        expect(p({ emSi: 80 })[0].percentual).toBe(-80);
        expect(p({ emSi: 0, emVolta: 0 })).toEqual([]);
    });
    it('desligado pelo Mestre ignora', () => {
        expect(passosDaVantagemElemental({ elemento: 'fogo', nomeAlvo: 'Goblin', cenario: cena([marca('vento')], { ligado: false }) })).toEqual([]);
    });
    it('Firebase devolvendo marcas como objeto funciona; marcas inválidas são ignoradas', () => {
        expect(bonus('fogo', { a: marca('vento'), b: null, c: { nome: 'Goblin' }, d: marca('madeira') && { elemento: 'agua' } })).toBe(50);
    });
    it('no máximo LIMITE_MARCAS marcas', () => {
        const muitas = Array.from({ length: LIMITE_MARCAS + 10 }, (_, i) => marca('vento', 'si', `Goblin${i}`));
        expect(lerConfigVantagens(cena(muitas)).marcas).toHaveLength(LIMITE_MARCAS);
    });
    it.each([
        ['ficha null', { fichaAlvo: null }],
        ['ficha texto', { fichaAlvo: 'x' }],
        ['poderes como objeto', { fichaAlvo: { poderes: { a: poder() }, passivas: {}, buffsTemporarios: {}, ataquesElementais: {}, inventario: {} } }],
        ['listas com null', { fichaAlvo: { poderes: [null], buffsTemporarios: [null], dominios: null } }],
        ['cenario null', { cenario: null }],
        ['cenario texto', { cenario: 'x' }],
        ['marcas texto', { cenario: { vantagensElementais: { marcas: 'x' } } }],
        ['vantagens null', { cenario: { vantagensElementais: null } }],
    ])('não quebra com %s', (_n, extra) => {
        expect(passosDaVantagemElemental({ elemento: 'fogo', nomeAlvo: 'Goblin', ...extra })).toEqual([]);
    });
    it('sem argumentos devolve vazio', () => {
        expect(passosDaVantagemElemental()).toEqual([]);
        expect(concentracoesDe(undefined)).toEqual([]);
    });
});
