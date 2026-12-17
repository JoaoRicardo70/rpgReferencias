import { describe, it, expect } from 'vitest';
import {
    normalizarDominioSimples, ehDominioSimples, dominioSimplesAtivo, temDominioSimples, areaDoDominioSimples, dominioSimplesAlcanca,
    passosSobDominioSimples, RAIO_DOMINIO_SIMPLES_PADRAO, RAIO_DOMINIO_SIMPLES_MAX, RESISTENCIA_NO_LUGAR_DA_IMUNIDADE,
} from './dominioSimples';
import { protegidoPorDominioSimples, acertoGarantidoPorExpansao } from './expansaoDominio';
import { reduzirDanoNoAlvo } from './alvoCombate';
import { calcularDanoRapido } from './danoRapido';
import { opcoesDeReacao } from './reacoes';
import { getPassosReducaoDano } from './reducaoDano';

const pos = (x, y, z = 0, cena = 'c1') => ({ posicoes: { [cena]: { x, y, z } } });
const ds = (extra = {}) => ({ id: 'd1', nome: 'Barreira', categoria: 'habilidade', ativa: true, dominioSimples: { raio: 3 }, ...extra });
const dono = (x, y, extra = {}) => ({ bio: {}, ...pos(x, y), poderes: [ds()], ...extra });
const comum = (x, y, extra = {}) => ({ bio: {}, ...pos(x, y), poderes: [], ...extra });
const cenario = { ativa: 'c1' };
const exp = (extra = {}) => ({ id: 'e1', nome: 'Dominio', categoria: 'expansao', ativa: true, expansaoAtiva: { cenaId: 'c1', x: 5, y: 5, z: 0, raio: 6, em: 1, atingidos: [] }, ...extra });
const defesas = () => ({
    vida: { base: 1000000, atual: 500000 },
    reducoesDano: [{ id: 'a', nome: 'Armadura', percentual: 30, elementos: ['todos'] }],
    afinidades: { imunidades: ['fogo'] },
});

describe('normalizarDominioSimples', () => {
    it('null para ausente, nao objeto e ativo:false', () => {
        [undefined, null, 'x', 5, true, 0, ''].forEach(v => expect(normalizarDominioSimples(v)).toBeNull());
        expect(normalizarDominioSimples({ raio: 3, ativo: false })).toBeNull();
    });
    it('raio padrao 2 para vazio, zero, negativo e invalido', () => {
        [{}, { raio: 0 }, { raio: -4 }, { raio: 'abc' }, { raio: null }, { raio: 0.9 }].forEach(v =>
            expect(normalizarDominioSimples(v)).toEqual({ raio: RAIO_DOMINIO_SIMPLES_PADRAO }));
    });
    it('floor e teto 10', () => {
        expect(normalizarDominioSimples({ raio: 3.9 }).raio).toBe(3);
        expect(normalizarDominioSimples({ raio: '4' }).raio).toBe(4);
        expect(normalizarDominioSimples({ raio: 10 }).raio).toBe(RAIO_DOMINIO_SIMPLES_MAX);
        expect(normalizarDominioSimples({ raio: 999 }).raio).toBe(10);
        expect(normalizarDominioSimples({ raio: Infinity }).raio).toBe(2);
    });
    it('idempotente', () => {
        const a = normalizarDominioSimples({ raio: 5 });
        expect(normalizarDominioSimples(a)).toEqual(a);
    });
});

describe('ehDominioSimples / dominioSimplesAtivo', () => {
    it('ehDominioSimples true para habilidade com config, false sem', () => {
        expect(ehDominioSimples(ds())).toBe(true);
        expect(ehDominioSimples(ds({ dominioSimples: undefined }))).toBe(false);
        expect(ehDominioSimples(null)).toBe(false);
        expect(ehDominioSimples(ds({ dominioSimples: { ativo: false } }))).toBe(false);
    });
    it('nunca para item de Expansao', () => {
        expect(ehDominioSimples(ds({ categoria: 'expansao' }))).toBe(false);
    });
    it('so itens ativa', () => {
        expect(dominioSimplesAtivo({ poderes: [ds({ ativa: false })] })).toBeNull();
        expect(dominioSimplesAtivo({ poderes: [ds({ ativa: undefined })] })).toBeNull();
        const r = dominioSimplesAtivo({ poderes: [ds({ dominioSimples: { raio: 7 } })] });
        expect(r.raio).toBe(7);
        expect(r.poder.id).toBe('d1');
        expect(temDominioSimples({ poderes: [ds()] })).toBe(true);
    });
    it('entradas invalidas', () => {
        [null, undefined, {}, { poderes: 'x' }, { poderes: [null, undefined] }].forEach(f => expect(dominioSimplesAtivo(f)).toBeNull());
    });
    it('Expansao ativa com o campo nao conta', () => {
        expect(dominioSimplesAtivo({ poderes: [ds({ categoria: 'expansao' })] })).toBeNull();
    });
    it('usa o primeiro ativo e ignora desligado antes dele', () => {
        const f = { poderes: [ds({ id: 'a', ativa: false }), ds({ id: 'b', dominioSimples: { raio: 4 } }), ds({ id: 'c' })] };
        expect(dominioSimplesAtivo(f).poder.id).toBe('b');
    });
});

describe('areaDoDominioSimples', () => {
    it('centrada na posicao do dono na cena ativa', () => {
        expect(areaDoDominioSimples(dono(4, 6), cenario)).toMatchObject({ cenaId: 'c1', x: 4, y: 6, z: 0, raio: 3 });
    });
    it('null sem Domínio ligado, sem posicao ou sem ficha', () => {
        expect(areaDoDominioSimples(comum(1, 1), cenario)).toBeNull();
        expect(areaDoDominioSimples({ poderes: [ds()] }, cenario)).toBeNull();
        expect(areaDoDominioSimples(dono(1, 1), { ativa: 'c2' })).toBeNull();
        expect(areaDoDominioSimples(null, cenario)).toBeNull();
    });
    it('acompanha o token ao mover', () => {
        const f = dono(1, 1);
        f.posicoes.c1 = { x: 9, y: 9, z: 0 };
        expect(areaDoDominioSimples(f, cenario)).toMatchObject({ x: 9, y: 9 });
    });
    it('sem cenario cai na posicao legada', () => {
        const f = { poderes: [ds()], posicao: { x: 2, y: 3, cenaId: 'zz' } };
        expect(areaDoDominioSimples(f, null)).toMatchObject({ cenaId: 'zz', x: 2, y: 3 });
    });
});

describe('dominioSimplesAlcanca', () => {
    it('Chebyshev: dentro do raio inclusive diagonal e na borda', () => {
        const d = dono(10, 10);
        expect(dominioSimplesAlcanca(d, comum(13, 13), cenario)).toBe(true);
        expect(dominioSimplesAlcanca(d, comum(13, 10), cenario)).toBe(true);
        expect(dominioSimplesAlcanca(d, comum(14, 10), cenario)).toBe(false);
        expect(dominioSimplesAlcanca(d, comum(14, 14), cenario)).toBe(false);
        expect(dominioSimplesAlcanca(d, comum(10, 10), cenario)).toBe(true);
    });
    it('altura conta (z dividido pela escala)', () => {
        const d = dono(10, 10);
        expect(dominioSimplesAlcanca(d, comum(10, 10, { posicoes: { c1: { x: 10, y: 10, z: 1000 } } }), cenario)).toBe(false);
    });
    it('cena diferente nao alcanca', () => {
        expect(dominioSimplesAlcanca(dono(10, 10), { bio: {}, ...pos(10, 10, 0, 'c2') }, cenario)).toBe(false);
    });
    it('nunca a si mesmo (mesma referencia)', () => {
        const d = dono(10, 10);
        expect(dominioSimplesAlcanca(d, d, cenario)).toBe(false);
    });
    it('sem Domínio ligado, sem alvo ou sem posicao do alvo', () => {
        expect(dominioSimplesAlcanca(comum(1, 1), comum(1, 1), cenario)).toBe(false);
        expect(dominioSimplesAlcanca(dono(1, 1), null, cenario)).toBe(false);
        expect(dominioSimplesAlcanca(null, comum(1, 1), cenario)).toBe(false);
        expect(dominioSimplesAlcanca(dono(1, 1), { poderes: [] }, cenario)).toBe(false);
    });
});

describe('passosSobDominioSimples', () => {
    const P = (nome, percentual) => ({ nome, percentual, origem: 'ficha' });
    it('remove 0 < pct < 100', () => {
        expect(passosSobDominioSimples([P('A', 30), P('B', 99.9), P('C', 1)])).toEqual([]);
    });
    it('>= 100 vira 50 com nome citando Domínio Simples', () => {
        const r = passosSobDominioSimples([P('IMUNE', 100), P('Super', 250)]);
        expect(r).toHaveLength(2);
        r.forEach(p => { expect(p.percentual).toBe(RESISTENCIA_NO_LUGAR_DA_IMUNIDADE); expect(p.nome).toMatch(/Domínio Simples/); });
        expect(r[0].nome).toMatch(/^IMUNE/);
    });
    it('imunidade sem nome usa rotulo padrao', () => {
        expect(passosSobDominioSimples([{ percentual: 100 }])[0].nome).toMatch(/Imunidade.*Domínio Simples/);
    });
    it('mantem negativos (fraquezas) e zero', () => {
        const fr = P('VULNERAVEL', -100);
        const r = passosSobDominioSimples([fr, P('Z', 0)]);
        expect(r).toHaveLength(2);
        expect(r[0]).toBe(fr);
    });
    it('nao muta a entrada', () => {
        const entrada = [P('IMUNE', 100)];
        passosSobDominioSimples(entrada);
        expect(entrada[0]).toEqual(P('IMUNE', 100));
    });
    it('atravessadas preservada e nao enumeravel', () => {
        const l = [P('A', 30)];
        Object.defineProperty(l, 'atravessadas', { value: ['Escudo'], enumerable: false, writable: true });
        const r = passosSobDominioSimples(l);
        expect(r.atravessadas).toEqual(['Escudo']);
        expect(Object.keys(r)).not.toContain('atravessadas');
        r.atravessadas.push('x');
        expect(l.atravessadas).toEqual(['Escudo']);
    });
    it('sem atravessadas devolve lista vazia; entradas invalidas', () => {
        expect(passosSobDominioSimples([P('A', 5)]).atravessadas).toEqual([]);
        [null, undefined, 'x', 5].forEach(v => { const r = passosSobDominioSimples(v); expect(r).toEqual([]); expect(r.atravessadas).toEqual([]); });
        expect(passosSobDominioSimples([null, P('N', -5)])).toHaveLength(1);
    });
    it('percentual invalido vira 0 e e mantido', () => {
        expect(passosSobDominioSimples([P('X', 'abc')])).toHaveLength(1);
    });
});

describe('consistencia protegidoPorDominioSimples x dominioSimplesAtivo', () => {
    const casos = {
        'raio 0': { poderes: [ds({ dominioSimples: { raio: 0 } })] },
        'ativo:false': { poderes: [ds({ dominioSimples: { raio: 3, ativo: false } })] },
        'desligado': { poderes: [ds({ ativa: false })] },
        'Expansao com o campo': { poderes: [ds({ categoria: 'expansao' })] },
        'campo string': { poderes: [ds({ dominioSimples: 'sim' })] },
        'campo true': { poderes: [ds({ dominioSimples: true })] },
        'campo null': { poderes: [ds({ dominioSimples: null })] },
        'campo array': { poderes: [ds({ dominioSimples: [] })] },
        'campo numero': { poderes: [ds({ dominioSimples: 5 })] },
        'normal': { poderes: [ds()] },
        'sem poderes': {},
        'poderes nao array': { poderes: 'x' },
        'item nulo': { poderes: [null, ds()] },
        'null': null,
        'raio negativo': { poderes: [ds({ dominioSimples: { raio: -1 } })] },
        'raio texto': { poderes: [ds({ dominioSimples: { raio: 'a' } })] },
        'ativo undefined explicito': { poderes: [ds({ dominioSimples: { ativo: undefined } })] },
        'ativo 0': { poderes: [ds({ dominioSimples: { ativo: 0 } })] },
        'ativa string': { poderes: [ds({ ativa: 'true' })] },
    };
    Object.entries(casos).forEach(([nome, f]) => {
        it(`concorda: ${nome}`, () => {
            expect(protegidoPorDominioSimples(f)).toBe(!!dominioSimplesAtivo(f));
        });
    });
});

describe('reduzirDanoNoAlvo com dominioSimples', () => {
    const alvo = () => ({ isPersonagem: true, ficha: defesas() });
    it('sem Dominio Simples: imunidade zera o dano', () => {
        expect(reduzirDanoNoAlvo(alvo(), 1000, 'fogo').final).toBe(0);
    });
    it('com Dominio Simples: ignora a Armadura 30% e imunidade vira resistencia 50%', () => {
        expect(reduzirDanoNoAlvo(alvo(), 1000, 'fogo', { dominioSimples: true }).final).toBe(500);
        expect(reduzirDanoNoAlvo(alvo(), 1000, 'vento', { dominioSimples: true }).final).toBe(1000);
        expect(reduzirDanoNoAlvo(alvo(), 1000, 'vento').final).toBe(700);
    });
    it('false explicito igual ao padrao', () => {
        expect(reduzirDanoNoAlvo(alvo(), 1000, 'vento', { dominioSimples: false }).final).toBe(700);
    });
    it('texto cita Dominio Simples', () => {
        expect(reduzirDanoNoAlvo(alvo(), 1000, 'fogo', { dominioSimples: true }).texto).toMatch(/Domínio Simples/);
    });
    it('Dano Verdadeiro nao e afetado', () => {
        expect(reduzirDanoNoAlvo(alvo(), 1000, 'fogo', { dominioSimples: true, verdadeiro: true }).final).toBe(1000);
    });
    it('fraqueza continua valendo', () => {
        const a = { isPersonagem: true, ficha: { vida: { base: 1 }, afinidades: { vulnerabilidades: ['fogo'] }, reducoesDano: defesas().reducoesDano } };
        expect(reduzirDanoNoAlvo(a, 1000, 'fogo', { dominioSimples: true }).final).toBe(2000);
    });
    it('passos do cenario ainda se aplicam', () => {
        const cen = { ativa: 'c1', lista: { c1: { modificadoresDano: [{ nome: 'Chuva', alvo: 'todos', bonus: 50 }] } } };
        const r = reduzirDanoNoAlvo(alvo(), 1000, 'vento', { dominioSimples: true, cenario: cen });
        expect(r.final).toBe(1500);
    });
    it('alvo que nao e personagem ou nulo ignora o flag', () => {
        expect(reduzirDanoNoAlvo(null, 40, 'fogo', { dominioSimples: true }).final).toBe(40);
        expect(reduzirDanoNoAlvo({ isPersonagem: false }, 40, 'fogo', { dominioSimples: true }).final).toBe(40);
    });
    it('ficha sem defesas com flag continua igual', () => {
        expect(reduzirDanoNoAlvo({ isPersonagem: true, ficha: { vida: { base: 1 } } }, 300, 'fogo', { dominioSimples: true }).final).toBe(300);
    });
});

describe('calcularDanoRapido com Dominio Simples do atacante', () => {
    const fichaAlvo = () => ({ ...defesas(), ...pos(11, 11) });
    const run = (atacanteFicha, extra = {}, alvoFicha = fichaAlvo()) => calcularDanoRapido({
        alvo: { nome: 'Vilao', ficha: alvoFicha }, fichaDoAlvo: alvoFicha, dano: 1000, elemento: 'vento',
        atacante: atacanteFicha ? { nome: 'Heroi', ficha: { vida: defesas().vida, ...atacanteFicha } } : null, cenario, pontosVida: 200, ...extra,
    });
    it('atacante com Dominio alcancando o alvo ignora resistencias', () => {
        expect(run(dono(10, 10)).valor).toBe(1000);
    });
    it('sem Dominio no atacante resistencia vale', () => {
        expect(run(comum(10, 10)).valor).toBe(700);
    });
    it('alvo fora da area: resistencia vale', () => {
        expect(run(dono(1, 1)).valor).toBe(700);
    });
    it('Dominio desligado nao conta', () => {
        expect(run({ ...dono(10, 10), poderes: [ds({ ativa: false })] }).valor).toBe(700);
    });
    it('sem atacante nao quebra', () => {
        expect(run(null).valor).toBe(700);
    });
    it('imunidade elemental vira 50%', () => {
        expect(run(dono(10, 10), { elemento: 'fogo' }).valor).toBe(500);
        expect(run(comum(10, 10), { elemento: 'fogo' }).valor).toBe(0);
    });
    it('Dano Verdadeiro continua 1000', () => {
        const r = run(dono(10, 10), { verdadeiro: true });
        expect(r.valor).toBe(1000);
        expect(r.verdadeiro).toBe(true);
    });
    it('cenario continua somando', () => {
        const cen = { ativa: 'c1', lista: { c1: { modificadoresDano: [{ nome: 'Chuva', alvo: 'todos', bonus: 50 }] } } };
        expect(run(dono(10, 10), { cenario: cen }).valor).toBe(1500);
    });
    it('atacante sem ficha ou alvo sem posicao nao quebra', () => {
        expect(run({ ...dono(10, 10) }, {}, { ...defesas() }).valor).toBe(700);
        expect(calcularDanoRapido({ alvo: { nome: 'V', ficha: fichaAlvo() }, fichaDoAlvo: fichaAlvo(), dano: 1000, elemento: 'vento', atacante: { nome: 'H', ficha: { vida: defesas().vida } }, cenario }).valor).toBe(700);
    });
});

describe('opcoesDeReacao com dominioSimples', () => {
    const achar = (l) => l.filter(o => o.origem === 'dominioSimples');
    it('adiciona contra_ataque ao acertar e ao errar', () => {
        [true, false].forEach((acertou) => {
            const r = achar(opcoesDeReacao({ poderes: [] }, { acertou, dominioSimples: 'Barreira' }));
            expect(r).toHaveLength(1);
            expect(r[0]).toMatchObject({ efeito: 'contra_ataque', origem: 'dominioSimples', gatilho: 'sempre' });
            expect(r[0].nome).toMatch(/Barreira/);
        });
    });
    it('nao quando alvo e aliado', () => {
        expect(achar(opcoesDeReacao({ poderes: [] }, { acertou: true, alvoEhAliado: true, dominioSimples: 'Barreira' }))).toHaveLength(0);
    });
    it('sem o contexto nao aparece', () => {
        expect(achar(opcoesDeReacao({ poderes: [] }, { acertou: true }))).toHaveLength(0);
        expect(achar(opcoesDeReacao(null, { acertou: false, dominioSimples: '' }))).toHaveLength(0);
    });
    it('mantem a Reacao universal ao acertar', () => {
        const l = opcoesDeReacao({ poderes: [] }, { acertou: true, dominioSimples: 'B' });
        expect(l.length).toBe(2);
    });
    it('contexto ausente nao quebra', () => {
        expect(opcoesDeReacao({ poderes: [] })).toEqual([]);
    });
});

describe('Expansao x Dominio Simples (nucleo)', () => {
    const atacante = () => ({ bio: {}, ...pos(5, 5), poderes: [exp()] });
    it('Acerto Garantido vale para alvo comum dentro', () => {
        expect(acertoGarantidoPorExpansao(atacante(), comum(6, 6), cenario)).toBe(true);
    });
    it('Acerto Garantido nao vale com Dominio Simples ligado do alvo', () => {
        expect(acertoGarantidoPorExpansao(atacante(), dono(6, 6), cenario)).toBe(false);
    });
    it('Dominio Simples desligado no alvo nao protege', () => {
        expect(acertoGarantidoPorExpansao(atacante(), comum(6, 6, { poderes: [ds({ ativa: false })] }), cenario)).toBe(true);
    });
});

describe('getPassosReducaoDano sanity', () => {
    it('imunidade aparece como passo 100', () => {
        expect(getPassosReducaoDano(defesas(), 'fogo').some(p => p.percentual === 100)).toBe(true);
    });
});
