import { describe, it, expect } from 'vitest';
import {
    getPassosReducaoDano, aplicarReducoesSequenciais, descreverReducoes, limitarReducaoFixa, listarReducoesDeEfeitos,
    naturezaDaReducaoDeEfeito, rotuloValorReducao, alternarAlvoReducao, textoAtravessadas, MAX_REDUCAO_FIXA,
} from './reducaoDano.js';
import {
    normalizarAlvoDano, rotuloAlvoDano, elementoNaCategoria, campoEscopoDaReducao, textoContraDoEfeito, alvoDaCategoria,
    CATEGORIAS_ALVO, GRUPOS_ALVO_DANO,
} from './alvoDano.js';
import { passosSobDominioSimples } from './dominioSimples.js';
import { reduzirDanoNoAlvo } from './alvoCombate.js';
import { calcularDanoRapido } from './danoRapido.js';
import { resumirEfeitoParaCartao } from './efeitoResumo.js';
import { normalizarEscopo } from './efeitosCondicionais.js';
import { descreverValorReducao, rotuloAlvoReducao } from './reducaoRotulos.js';
import { NATUREZA_ENERGETICA, NATUREZA_FISICA, NATUREZA_OUTRA } from './tiposDano.js';

const efeito = (atributo, valor, escopo, nome = 'Escudo') => ({ nome, atributo, propriedade: 'base', valor, ...(escopo !== undefined ? { escopo } : {}) });
const poder = (efeitos, ativa = true) => ({ id: 'p1', nome: 'Poder', ativa, efeitos });
const final = (ficha, dano, el, extra = {}) => {
    const passos = getPassosReducaoDano(ficha, el, undefined, extra.tipoGolpe || '', extra.tiposDano || []);
    return aplicarReducoesSequenciais(dano, passos);
};

describe('limitarReducaoFixa', () => {
    it('so aceita numero positivo; resto vira 0', () => {
        expect(limitarReducaoFixa(10)).toBe(10);
        expect(limitarReducaoFixa('7.5')).toBe(7.5);
        [0, -3, 'abc', null, undefined, NaN].forEach(v => expect(limitarReducaoFixa(v)).toBe(0));
        expect(limitarReducaoFixa(1e20)).toBe(MAX_REDUCAO_FIXA);
    });
});

describe('aplicarReducoesSequenciais com fixo', () => {
    it('fixo entra depois de todas as porcentagens, mesmo listado antes', () => {
        const r = aplicarReducoesSequenciais(100, [{ nome: 'F', fixo: 10 }, { nome: 'P', percentual: 50 }]);
        expect(r.final).toBe(40);
        expect(r.detalhe.map(d => d.nome)).toEqual(['P', 'F']);
    });
    it('minimo 0 e nao registra passo quando o dano ja zerou', () => {
        const r = aplicarReducoesSequenciais(5, [{ nome: 'F', fixo: 50 }, { nome: 'G', fixo: 3 }]);
        expect(r.final).toBe(0);
        expect(r.detalhe).toHaveLength(1);
    });
    it('Cenario/Dominio (percentual no fim da lista) ainda vem antes do fixo', () => {
        const r = aplicarReducoesSequenciais(200, [{ nome: 'F', fixo: 10, origem: 'ficha' }, { nome: 'Dominio', percentual: 50, origem: 'dominio' }, { nome: 'Cenario', percentual: -50, origem: 'cenario' }]);
        expect(r.final).toBe(140);
    });
    it('dano 0 continua 0 e fixo invalido e ignorado', () => {
        expect(aplicarReducoesSequenciais(0, [{ fixo: 5 }]).final).toBe(0);
        expect(aplicarReducoesSequenciais(50, [{ fixo: -5 }, { fixo: 'x' }]).final).toBe(50);
    });
    it('texto do feed mostra o fixo como "-N"', () => {
        const r = aplicarReducoesSequenciais(100, [{ nome: 'Pele', percentual: 20 }, { nome: 'Placa', fixo: 10 }]);
        expect(descreverReducoes(r)).toBe('100 → −20% Pele → 80 → −10 Placa → 70');
        expect(rotuloValorReducao({ fixo: 1500 })).toMatch(/^−1[.\s\u00a0]?500$/);
        expect(rotuloValorReducao({ percentual: -50 })).toBe('+50%');
    });
});

describe('compatibilidade com o comportamento antigo', () => {
    const ficha = {
        reducoesDano: [{ id: 'a', nome: 'Armadura', percentual: 20, elemento: 'todos' }, { id: 'b', nome: 'Pele', percentual: 30, elemento: 'fogo' }],
        poderes: [poder([efeito('reducao_dano', 10)])],
        afinidades: { resistencias: ['gelo'], vulnerabilidades: [], imunidades: [] },
    };
    it('passos sem fixo nem escopo mantem a forma antiga (sem chave fixo)', () => {
        const passos = getPassosReducaoDano(ficha, 'fogo');
        expect(passos.map(p => p.nome)).toEqual(['Armadura', 'Pele', 'Escudo']);
        passos.forEach(p => expect('fixo' in p).toBe(false));
        expect(passos.map(p => p.percentual)).toEqual([20, 30, 10]);
        expect(final(ficha, 1000, 'fogo').final).toBe(504);
    });
    it('texto antigo do feed nao muda', () => {
        const r = final(ficha, 100, 'fogo');
        expect(descreverReducoes(r)).toBe('100 → −20% Armadura → 80 → −30% Pele → 56 → −10% Escudo → 50');
    });
    it('efeito sem escopo vale contra qualquer elemento, inclusive sem elemento', () => {
        const f = { poderes: [poder([efeito('reducao_dano', 50)])] };
        ['fogo', 'gelo', '', null, 'fisico'].forEach(el => expect(final(f, 100, el).final).toBe(50));
    });
    it('escopo "todos" = todo dano', () => {
        const f = { poderes: [poder([efeito('reducao_dano', 50, 'todos')])] };
        expect(final(f, 100, 'fogo').final).toBe(50);
        expect(final(f, 100, null).final).toBe(50);
    });
    it('escopo invalido gravado nao vale (falha fechada), mesmo com 100%', () => {
        const f = { poderes: [poder([efeito('reducao_dano', 100, 'ataque'), efeito('reducao_dano_fixa', 50, 'teste:intuicao'), efeito('reducao_dano', 100, 'cat:inexistente')])] };
        expect(getPassosReducaoDano(f, 'fogo')).toHaveLength(0);
        expect(final(f, 100, 'fogo').final).toBe(100);
        expect(listarReducoesDeEfeitos(f)).toEqual([]);
    });
    it('reducoes sem fixo na ficha dao o mesmo que com fixo 0/vazio/negativo/invalido', () => {
        [0, '', -5, 'abc', null].forEach(fx => {
            const f = { reducoesDano: [{ id: 'a', nome: 'A', percentual: 40, elemento: 'todos', fixo: fx }] };
            expect(final(f, 100, 'fogo').final).toBe(60);
            expect(getPassosReducaoDano(f, 'fogo')).toHaveLength(1);
        });
    });
});

describe('Reducao fixa (ficha e efeito)', () => {
    it('habilidade so com fixo: nega N por golpe, minimo 0', () => {
        const f = { reducoesDano: [{ id: 'a', nome: 'Placa', percentual: 0, fixo: 10, elemento: 'todos' }] };
        expect(final(f, 100, 'fogo').final).toBe(90);
        expect(final(f, 4, 'fogo').final).toBe(0);
    });
    it('habilidade com % e fixo: % primeiro, fixo no fim', () => {
        const f = { reducoesDano: [{ id: 'a', nome: 'Placa', percentual: 50, fixo: 10, elemento: 'todos' }] };
        const r = final(f, 100, null);
        expect(r.final).toBe(40);
        expect(r.detalhe.map(d => [d.percentual, d.fixo || 0])).toEqual([[50, 0], [0, 10]]);
    });
    it('duas fixas se somam e nunca ficam abaixo de 0', () => {
        const f = { reducoesDano: [{ id: 'a', nome: 'A', fixo: 30, elemento: 'todos' }, { id: 'b', nome: 'B', fixo: 30, elemento: 'todos' }] };
        expect(final(f, 100, null).final).toBe(40);
        expect(final(f, 50, null).final).toBe(0);
    });
    it('fixo de habilidade desligada nao vale; passiva sempre vale', () => {
        const f = { reducoesDano: [{ id: 'a', nome: 'A', fixo: 10, elemento: 'todos', ativa: false }, { id: 'b', nome: 'B', fixo: 5, elemento: 'todos', tipo: 'passiva', ativa: false }] };
        expect(final(f, 100, null).final).toBe(95);
    });
    it('fixo respeita o alvo da habilidade (so contra fogo)', () => {
        const f = { reducoesDano: [{ id: 'a', nome: 'A', fixo: 10, elemento: 'fogo' }] };
        expect(final(f, 100, 'fogo').final).toBe(90);
        expect(final(f, 100, 'gelo').final).toBe(100);
    });
    it('efeito reducao_dano_fixa: Poder ligado vale, desligado nao, passivo de Poder desligado vale', () => {
        const ligado = { poderes: [poder([efeito('reducao_dano_fixa', 15)])] };
        const desligado = { poderes: [poder([efeito('reducao_dano_fixa', 15)], false)] };
        const passivo = { poderes: [{ ...poder([], false), efeitosPassivos: [efeito('reducao_dano_fixa', 15)] }] };
        expect(final(ligado, 100, 'fogo').final).toBe(85);
        expect(final(desligado, 100, 'fogo').final).toBe(100);
        expect(final(passivo, 100, 'fogo').final).toBe(85);
    });
    it('efeito fixo com valor <= 0 e ignorado', () => {
        const f = { poderes: [poder([efeito('reducao_dano_fixa', 0), efeito('reducao_dano_fixa', -10)])] };
        expect(final(f, 100, null).final).toBe(100);
    });
    it('na cadeia de reduzirDanoNoAlvo o fixo vem depois do Cenario', () => {
        const f = { poderes: [poder([efeito('reducao_dano_fixa', 10)])] };
        const cenario = { ativa: 'default', lista: { default: { modificadoresDano: [{ id: 'm', nome: 'Chuva', alvo: 'todos', bonus: 100 }] } } };
        const r = reduzirDanoNoAlvo({ isPersonagem: true, ficha: f }, 100, null, { cenario });
        expect(r.final).toBe(190);
        expect(r.detalhe.map(d => d.nome)).toEqual(['Chuva', 'Escudo']);
    });
});

describe('Dano Verdadeiro e Dominio Simples', () => {
    const ficha = { reducoesDano: [{ id: 'a', nome: 'Placa', fixo: 10, elemento: 'todos' }], poderes: [poder([efeito('reducao_dano_fixa', 5), efeito('reducao_dano', 100, 'cat:elementos-avancados')])] };
    it('Dano Verdadeiro ignora fixo e escopo', () => {
        expect(getPassosReducaoDano(ficha, true)).toEqual([]);
        expect(reduzirDanoNoAlvo({ isPersonagem: true, ficha }, 100, 'gelo', { verdadeiro: true }).final).toBe(100);
        const rr = calcularDanoRapido({ alvo: { nome: 'Heroi', ficha }, fichaDoAlvo: ficha, dano: 100, elemento: 'gelo', verdadeiro: true });
        expect(rr.valor).toBe(100);
    });
    it('a string "verdadeiro" e elemento comum (nao ignora fixo)', () => {
        expect(final(ficha, 100, 'verdadeiro').final).toBe(85);
    });
    it('passosSobDominioSimples remove fixo e transforma 100% em 50%', () => {
        const passos = [{ nome: 'F', fixo: 10 }, { nome: 'Imune', percentual: 100 }, { nome: 'Res', percentual: 30 }, { nome: 'Fraq', percentual: -50 }];
        const r = passosSobDominioSimples(passos);
        expect(r.some(p => p.fixo)).toBe(false);
        expect(r.find(p => /Imune/.test(p.nome)).percentual).toBe(50);
        expect(r.find(p => p.nome === 'Res')).toBeUndefined();
        expect(r.find(p => p.nome === 'Fraq').percentual).toBe(-50);
    });
    it('reduzirDanoNoAlvo com dominioSimples: fixo some e imunidade por categoria vira 50%', () => {
        expect(reduzirDanoNoAlvo({ isPersonagem: true, ficha }, 100, 'gelo', { dominioSimples: true }).final).toBe(50);
        expect(reduzirDanoNoAlvo({ isPersonagem: true, ficha }, 100, 'gelo').final).toBe(0);
    });
});

describe('Lacerante (fisica) e Necrotico (energetica)', () => {
    it('Lacerante atravessa fixo de natureza fisica sem repetir o nome', () => {
        const f = { reducoesDano: [{ id: 'a', nome: 'Couraca', percentual: 30, fixo: 10, elemento: 'fisico', natureza: 'fisica' }] };
        const passos = getPassosReducaoDano(f, null, undefined, '', ['lacerante']);
        expect(passos).toHaveLength(0);
        expect(passos.atravessadas).toEqual(['Couraca']);
        expect(textoAtravessadas(passos, ['lacerante'])).toMatch(/Lacerante atravessou: Couraca$/);
    });
    it('Lacerante NAO atravessa fixo energetico; Necrotico atravessa', () => {
        const f = { reducoesDano: [{ id: 'a', nome: 'Aura', fixo: 10, elemento: 'fogo' }] };
        expect(getPassosReducaoDano(f, 'fogo', undefined, '', ['lacerante'])).toHaveLength(1);
        const n = getPassosReducaoDano(f, 'fogo', undefined, '', ['necrotico']);
        expect(n).toHaveLength(0);
        expect(n.atravessadas).toEqual(['Aura']);
    });
    it('efeito fixo com escopo de elemento e deduzido como energetico', () => {
        const f = { poderes: [poder([efeito('reducao_dano_fixa', 10, 'fogo', 'Barreira')])] };
        expect(getPassosReducaoDano(f, 'fogo', undefined, '', ['necrotico']).atravessadas).toEqual(['Barreira']);
        expect(getPassosReducaoDano(f, 'fogo', undefined, '', ['lacerante'])).toHaveLength(1);
    });
    it('Lacerante atravessa escopo cat:cinetico (fisico), Necrotico atravessa categoria de elementos', () => {
        const f = { poderes: [poder([efeito('reducao_dano', 50, 'cat:cinetico', 'Casco'), efeito('reducao_dano', 50, 'cat:elementos-basicos', 'Aura')])] };
        expect(getPassosReducaoDano(f, null, undefined, '', ['lacerante']).atravessadas).toEqual(['Casco']);
        expect(getPassosReducaoDano(f, 'fogo', undefined, '', ['necrotico']).atravessadas).toEqual(['Aura']);
    });
    it('fixo + % da mesma habilidade atravessada: nome so uma vez', () => {
        const f = { reducoesDano: [{ id: 'a', nome: 'Placa', percentual: 20, fixo: 5, elemento: 'todos', natureza: 'fisica' }] };
        const p = getPassosReducaoDano(f, null, undefined, '', ['lacerante']);
        expect(p.atravessadas.filter(n => n === 'Placa')).toHaveLength(1);
    });
    it('naturezaDaReducaoDeEfeito', () => {
        expect(naturezaDaReducaoDeEfeito({}, { nome: 'X', alvo: '' })).toBe(NATUREZA_OUTRA);
        expect(naturezaDaReducaoDeEfeito({}, { nome: 'X', alvo: 'fogo' })).toBe(NATUREZA_ENERGETICA);
        expect(naturezaDaReducaoDeEfeito({}, { nome: 'X', alvo: 'fisico' })).toBe(NATUREZA_FISICA);
        expect(naturezaDaReducaoDeEfeito({}, { nome: 'X', alvo: 'cat:cinetico' })).toBe(NATUREZA_FISICA);
        expect(naturezaDaReducaoDeEfeito({}, { nome: 'X', alvo: 'cat:elementos-avancados' })).toBe(NATUREZA_ENERGETICA);
    });
});

describe('alvoDano: normalizacao e rotulos', () => {
    it('normalizarAlvoDano', () => {
        expect(normalizarAlvoDano('')).toBe('');
        expect(normalizarAlvoDano(undefined)).toBe('');
        expect(normalizarAlvoDano('todos')).toBe('');
        expect(normalizarAlvoDano('TODOS')).toBe('');
        expect(normalizarAlvoDano('fogo')).toBe('fogo');
        expect(normalizarAlvoDano('Fogo')).toBe('fogo');
        expect(normalizarAlvoDano('cat:elementos-avancados')).toBe('cat:elementos-avancados');
        expect(normalizarAlvoDano('CAT:Elementos-Avançados')).toBe('cat:elementos-avancados');
        expect(normalizarAlvoDano('cat:cinetico')).toBe('cat:cinetico');
        expect(normalizarAlvoDano('cat:nao-existe')).toBeNull();
        expect(normalizarAlvoDano('pol:yin')).toBe('pol:yin');
        expect(normalizarAlvoDano('pol:xyz')).toBeNull();
        expect(normalizarAlvoDano('dano:cortante')).toBe('dano:cortante');
        expect(normalizarAlvoDano('dano:xyz')).toBeNull();
        expect(normalizarAlvoDano('tipo:projetil')).toBe('tipo:projetil');
        expect(normalizarAlvoDano('tipo:golpe')).toBe('tipo:golpe');
        expect(normalizarAlvoDano('tipo:outro')).toBeNull();
        expect(normalizarAlvoDano('ataque')).toBeNull();
        expect(normalizarAlvoDano('teste:intuicao')).toBeNull();
        expect(normalizarAlvoDano('xyzzy')).toBeNull();
        expect(normalizarAlvoDano(42)).toBeNull();
    });
    it('toda categoria do sistema tem alvo que normaliza para si mesmo', () => {
        expect(CATEGORIAS_ALVO.length).toBeGreaterThanOrEqual(9);
        CATEGORIAS_ALVO.forEach(c => expect(normalizarAlvoDano(c.id)).toBe(c.id));
        expect(alvoDaCategoria('Elementos Avançados')).toBe('cat:elementos-avancados');
        expect(alvoDaCategoria('Kekkei Genkai')).toBe('cat:kekkei-genkai');
    });
    it('rotuloAlvoDano', () => {
        expect(rotuloAlvoDano('')).toBe('Todo dano');
        expect(rotuloAlvoDano('todos')).toBe('Todo dano');
        expect(rotuloAlvoDano(undefined)).toBe('Todo dano');
        expect(rotuloAlvoDano('cat:elementos-avancados')).toBe('Elementos Avançados');
        expect(rotuloAlvoDano('fogo')).toBe('Fogo');
        expect(rotuloAlvoDano('dano:cortante')).toBe('Cortante');
        expect(rotuloAlvoDano('tipo:projetil')).toBe('Projéteis');
        expect(rotuloAlvoDano('tipo:golpe')).toBe('Golpes');
        expect(rotuloAlvoDano('pol:yin')).toMatch(/Yin/);
        expect(rotuloAlvoDano('cat:zzz')).toBe('cat:zzz');
        expect(rotuloAlvoReducao('')).toBe('');
        expect(rotuloAlvoReducao('cat:cinetico')).toBe('Cinético');
    });
    it('campoEscopoDaReducao so devolve escopo canonico para reducoes', () => {
        expect(campoEscopoDaReducao('reducao_dano', 'cat:elementos-basicos')).toEqual({ escopo: 'cat:elementos-basicos' });
        expect(campoEscopoDaReducao('reducao_dano_fixa', 'Fogo')).toEqual({ escopo: 'fogo' });
        expect(campoEscopoDaReducao('reducao_dano', '')).toEqual({});
        expect(campoEscopoDaReducao('reducao_dano', 'todos')).toEqual({});
        expect(campoEscopoDaReducao('reducao_dano', 'ataque')).toEqual({});
        expect(campoEscopoDaReducao('vantagem', 'fogo')).toEqual({});
        expect(campoEscopoDaReducao('vantagem', 'ataque')).toEqual({});
        expect(campoEscopoDaReducao(undefined, 'fogo')).toEqual({});
    });
    it('textoContraDoEfeito', () => {
        expect(textoContraDoEfeito({ atributo: 'reducao_dano', escopo: 'cat:elementos-avancados' })).toBe(' contra Elementos Avançados');
        expect(textoContraDoEfeito({ atributo: 'reducao_dano_fixa', escopo: 'fogo' })).toBe(' contra Fogo');
        expect(textoContraDoEfeito({ atributo: 'reducao_dano' })).toBe('');
        expect(textoContraDoEfeito({ atributo: 'vantagem', escopo: 'ataque' })).toBe('');
        expect(textoContraDoEfeito(null)).toBe('');
        expect(textoContraDoEfeito(undefined)).toBe('');
    });
    it('resumo do cartao inclui "contra ..." so quando ha escopo', () => {
        expect(resumirEfeitoParaCartao(efeito('reducao_dano', 100, 'cat:elementos-avancados'))).toMatch(/contra Elementos Avançados/);
        expect(resumirEfeitoParaCartao(efeito('reducao_dano', 100))).not.toMatch(/contra/);
    });
    it('normalizarEscopo delega ao alvo de dano nas reducoes e nao muda os outros atributos', () => {
        expect(normalizarEscopo('cat:elementos-basicos', 'reducao_dano')).toBe('cat:elementos-basicos');
        expect(normalizarEscopo('ataque', 'reducao_dano_fixa')).toBeNull();
        expect(normalizarEscopo('ataque', 'vantagem')).toBe('ataque');
        expect(normalizarEscopo('fogo', 'vantagem')).toBeNull();
        expect(normalizarEscopo('', 'reducao_dano')).toBe('');
    });
    it('GRUPOS_ALVO_DANO sem ids repetidos e todos normalizam', () => {
        const ids = GRUPOS_ALVO_DANO.flatMap(g => g.itens.map(i => i.id));
        expect(new Set(ids).size).toBe(ids.length);
        ids.forEach(id => expect(normalizarAlvoDano(id)).toBe(id));
    });
    it('descreverValorReducao', () => {
        expect(descreverValorReducao({ percentual: 30 })).toBe('30%');
        expect(descreverValorReducao({ percentual: 30, fixo: 10 })).toBe('30% e −10 por golpe');
        expect(descreverValorReducao({ percentual: 0, fixo: 10 })).toBe('−10 por golpe');
        expect(descreverValorReducao(null)).toBe('0%');
    });
    it('alternarAlvoReducao: categoria convive com elemento e tira o "todos"', () => {
        expect(alternarAlvoReducao(['todos'], 'cat:elementos-basicos', true)).toEqual(['cat:elementos-basicos']);
        expect(alternarAlvoReducao(['fogo'], 'cat:elementos-basicos', true)).toEqual(['fogo', 'cat:elementos-basicos']);
        expect(alternarAlvoReducao(['cat:elementos-basicos', 'fogo'], 'cat:elementos-basicos', false)).toEqual(['fogo']);
        expect(alternarAlvoReducao(['cat:elementos-basicos'], 'cat:elementos-avancados', true)).toEqual(['cat:elementos-basicos', 'cat:elementos-avancados']);
    });
});

describe('categorias contra elementos', () => {
    const cats = [['cat:elementos-basicos', 'fogo'], ['cat:elementos-avancados', 'gelo'], ['cat:elementos-primordiais', 'luz'], ['cat:primordiais-verdadeiros', 'caos'],
        ['cat:elementos-absolutos', 'cosmos'], ['cat:elementos-astrais', 'vazio'], ['cat:kekkei-genkai', 'lava'], ['cat:kekkei-touta', 'som'], ['cat:cinetico', 'fisico']];
    it.each(cats)('%s contra %s vale; contra elemento de outra categoria nao', (cat, el) => {
        expect(elementoNaCategoria(el, cat)).toBe(true);
        const f = { poderes: [poder([efeito('reducao_dano', 100, cat)])] };
        expect(final(f, 100, el).final).toBe(0);
        const outro = cats.find(([c]) => c !== cat)[1];
        expect(final(f, 100, outro).final).toBe(100);
    });
    it('elemento por nome com acento/maiusculas e sufixo "Verdadeiro"', () => {
        expect(elementoNaCategoria('Gelo', 'cat:elementos-avancados')).toBe(true);
        expect(elementoNaCategoria('Gelo Verdadeiro', 'cat:elementos-avancados')).toBe(true);
        expect(elementoNaCategoria('Vácuo', 'cat:elementos-avancados')).toBe(true);
        expect(elementoNaCategoria('Elemento Fogo', 'cat:elementos-basicos')).toBe(true);
        const f = { poderes: [poder([efeito('reducao_dano', 100, 'cat:elementos-avancados')])] };
        expect(final(f, 100, 'Gelo Verdadeiro').final).toBe(0);
    });
    it('elemento desconhecido nao pertence a nenhuma categoria', () => {
        expect(elementoNaCategoria('bananao', 'cat:elementos-basicos')).toBe(false);
        const f = { poderes: [poder([efeito('reducao_dano', 100, 'cat:elementos-basicos')])] };
        expect(final(f, 100, 'bananao').final).toBe(100);
    });
    it('golpe sem elemento (Cinetico): so a categoria Cinetico vale', () => {
        const cin = { poderes: [poder([efeito('reducao_dano', 100, 'cat:cinetico')])] };
        const bas = { poderes: [poder([efeito('reducao_dano', 100, 'cat:elementos-basicos')])] };
        [null, '', undefined, 'fisico'].forEach(el => {
            expect(final(cin, 100, el).final).toBe(0);
            expect(final(bas, 100, el).final).toBe(100);
        });
    });
    it('golpe Magico/Psiquico sem elemento nao e Cinetico', () => {
        const cin = { poderes: [poder([efeito('reducao_dano', 100, 'cat:cinetico')])] };
        expect(final(cin, 100, null, { tiposDano: ['magico'] }).final).toBe(100);
        expect(final(cin, 100, null, { tiposDano: ['psiquico'] }).final).toBe(100);
        expect(final(cin, 100, null, { tiposDano: ['cortante'] }).final).toBe(0);
        const todos = { poderes: [poder([efeito('reducao_dano', 50)])] };
        expect(final(todos, 100, null, { tiposDano: ['psiquico'] }).final).toBe(50);
        const tipo = { poderes: [poder([efeito('reducao_dano', 50, 'dano:psiquico')])] };
        expect(final(tipo, 100, null, { tiposDano: ['psiquico'] }).final).toBe(50);
    });
    it('Psiquico sem elemento ignora categoria da Habilidade de Reducao da ficha', () => {
        const f = { reducoesDano: [{ id: 'a', nome: 'A', percentual: 100, elemento: 'cat:cinetico' }] };
        expect(final(f, 100, null, { tiposDano: ['psiquico'] }).final).toBe(100);
        expect(final(f, 100, null).final).toBe(0);
    });
    it('Habilidade de Reducao com lista mista de categoria e elemento', () => {
        const f = { reducoesDano: [{ id: 'a', nome: 'Pele', percentual: 100, elementos: ['cat:elementos-avancados', 'fogo'] }] };
        expect(final(f, 100, 'gelo').final).toBe(0);
        expect(final(f, 100, 'fogo').final).toBe(0);
        expect(final(f, 100, 'raio').final).toBe(100);
        expect(final(f, 100, null).final).toBe(100);
    });
    it('escopo de efeito por tipo de golpe e tipo de dano', () => {
        const f = { poderes: [poder([efeito('reducao_dano', 50, 'tipo:projetil'), efeito('reducao_dano_fixa', 10, 'dano:cortante', 'Malha')])] };
        expect(final(f, 100, null, { tipoGolpe: 'projetil' }).final).toBe(50);
        expect(final(f, 100, null, { tipoGolpe: 'golpe' }).final).toBe(100);
        expect(final(f, 100, null, { tiposDano: ['cortante'] }).final).toBe(90);
    });
});

describe('listarReducoesDeEfeitos', () => {
    it('devolve alvo canonico, percentuais antes dos fixos', () => {
        const f = { poderes: [poder([efeito('reducao_dano_fixa', 5, 'Fogo', 'A'), efeito('reducao_dano', 20, 'cat:elementos-basicos', 'B'), efeito('reducao_dano', 10, undefined, 'C')])] };
        expect(listarReducoesDeEfeitos(f)).toEqual([
            { nome: 'B', alvo: 'cat:elementos-basicos', percentual: 20 },
            { nome: 'C', alvo: '', percentual: 10 },
            { nome: 'A', alvo: 'fogo', fixo: 5 },
        ]);
    });
    it('sem ficha/efeitos devolve vazio; sem nome ganha nome padrao', () => {
        expect(listarReducoesDeEfeitos(null)).toEqual([]);
        expect(listarReducoesDeEfeitos({})).toEqual([]);
        expect(listarReducoesDeEfeitos({ poderes: [poder([{ atributo: 'reducao_dano', valor: 10 }])] })[0].nome).toBe('Redução (efeito)');
    });
    it('percentual acima de 100 e fixo enorme sao limitados', () => {
        const r = listarReducoesDeEfeitos({ poderes: [poder([efeito('reducao_dano', 500), efeito('reducao_dano_fixa', 1e20)])] });
        expect(r.find(x => x.percentual).percentual).toBeLessThanOrEqual(100);
        expect(r.find(x => x.fixo).fixo).toBe(MAX_REDUCAO_FIXA);
    });
});

describe('100% com escopo = imune so aquilo, so com a fonte ligada (ponta a ponta)', () => {
    const imune = (ativa) => ({ poderes: [poder([efeito('reducao_dano', 100, 'cat:elementos-avancados')], ativa)] });
    const alvo = (ficha) => ({ isPersonagem: true, ficha });
    it('reduzirDanoNoAlvo: Poder ligado imune ao Gelo; Fogo e sem elemento levam dano cheio', () => {
        expect(reduzirDanoNoAlvo(alvo(imune(true)), 100, 'gelo').final).toBe(0);
        expect(reduzirDanoNoAlvo(alvo(imune(true)), 100, 'fogo').final).toBe(100);
        expect(reduzirDanoNoAlvo(alvo(imune(true)), 100, null).final).toBe(100);
    });
    it('reduzirDanoNoAlvo: Poder desligado nao protege', () => {
        expect(reduzirDanoNoAlvo(alvo(imune(false)), 100, 'gelo').final).toBe(100);
    });
    it('texto do feed do efeito sem escopo continua o antigo', () => {
        const f = { poderes: [poder([efeito('reducao_dano', 50)])] };
        expect(reduzirDanoNoAlvo(alvo(f), 100, 'fogo').texto).toBe('100 → −50% Escudo → 50');
    });
    it('Item equipado vale, nao equipado nao', () => {
        const item = (equipado) => ({ inventario: [{ id: 'i', nome: 'Manto', equipado, efeitos: [efeito('reducao_dano', 100, 'cat:elementos-avancados', 'Manto')] }] });
        expect(reduzirDanoNoAlvo(alvo(item(true)), 100, 'gelo').final).toBe(0);
        expect(reduzirDanoNoAlvo(alvo(item(false)), 100, 'gelo').final).toBe(100);
    });
    it('Forma ativa de item vale; sem forma ativa nao', () => {
        const mk = (formaAtivaId) => ({ inventario: [{ id: 'i', nome: 'Manto', equipado: true, formaAtivaId, formas: [{ id: 'f1', nome: 'Gelida', efeitos: [efeito('reducao_dano', 100, 'gelo', 'Forma')] }] }] });
        expect(reduzirDanoNoAlvo(alvo(mk('f1')), 100, 'gelo').final).toBe(0);
        expect(reduzirDanoNoAlvo(alvo(mk('f1')), 100, 'fogo').final).toBe(100);
        expect(reduzirDanoNoAlvo(alvo(mk(null)), 100, 'gelo').final).toBe(100);
    });
    it('calcularDanoRapido: ligado/desligado, fixo e texto', () => {
        const rap = (ficha, el = 'gelo', dano = 100) => calcularDanoRapido({ alvo: { nome: 'Vilao', ficha }, fichaDoAlvo: ficha, dano, elemento: el });
        expect(rap(imune(true)).valor).toBe(0);
        expect(rap(imune(false)).valor).toBe(100);
        expect(rap(imune(true), 'fogo').valor).toBe(100);
        const fx = { poderes: [poder([efeito('reducao_dano_fixa', 30, 'cat:elementos-avancados')])] };
        const r = rap(fx);
        expect(r.valor).toBe(70);
        expect(r.textoReducao).toBe(' (100 → −30 Escudo → 70)');
        expect(rap(fx, 'fogo').textoReducao).toBe('');
        expect(rap({ reducoesDano: [{ id: 'a', nome: 'Placa', fixo: 500, elemento: 'todos' }] }, 'fogo', 100).valor).toBe(0);
    });
});
