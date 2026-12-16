import { describe, it, expect } from 'vitest';
import {
    corDoElemento, COR_NEUTRA, COR_CINETICO, nivelDoGolpe, alvosDaEntrada, numeroDoDano, efeitoDaEntrada,
    entradasNovas, juntarEfeitos, LIMITE_DE_EFEITOS, NOVOS_POR_VEZ, IDADE_MAXIMA_DO_EVENTO_MS,
    formaDoTrajeto, duracaoDaChegada, destinoDoErro, pontoNoVoo, explosaoDoImpacto, faiscasDoImpacto,
    opacidadeAoSumir, peitoDe, duracaoTotal, acaso, sementeDoTexto,
} from './efeitosPoder3D';

describe('efeitosPoder3D QA - cor', () => {
    it('"Elemento Fogo Verdadeiro" e variações resolvem para a cor do fogo', () => {
        const fogo = corDoElemento('fogo');
        expect(fogo).not.toBe(COR_NEUTRA);
        expect(corDoElemento('Elemento Fogo Verdadeiro')).toBe(fogo);
        expect(corDoElemento('  FOGO  ')).toBe(fogo);
        expect(corDoElemento('Elemento Fogo')).toBe(fogo);
    });
    it('vazio, null, número e desconhecido caem na cor neutra', () => {
        [undefined, null, '', '   ', 123, {}, 'zzz inexistente'].forEach(v => expect(corDoElemento(v)).toBe(COR_NEUTRA));
    });
    it('físico/cinético vira branco', () => {
        expect(corDoElemento('Cinético')).toBe(COR_CINETICO);
        expect(corDoElemento('Físico')).toBe(COR_CINETICO);
    });
});

describe('efeitosPoder3D QA - nível e alvos', () => {
    it('nivel inválido cai em crítico/normal pela flag', () => {
        expect(nivelDoGolpe({ golpeNivel: 'xyz' })).toBe('normal');
        expect(nivelDoGolpe({ golpeNivel: 'xyz', golpeCritico: true })).toBe('critico');
        expect(nivelDoGolpe(null)).toBe('normal');
        expect(nivelDoGolpe({ golpeNivel: 'fatal', golpeCritico: false })).toBe('fatal');
    });
    it('alvosArea sem alvoId usa personagemNome/nome; string solta aceita; null ignorado', () => {
        const alvos = alvosDaEntrada({ tipo: 'acerto', alvosArea: [{ nome: 'Ana', acertou: true }, { personagemNome: 'Bia' }, 'pj:Caio', null, undefined, {}] });
        expect(alvos).toEqual([{ nome: 'Ana', acertou: true }, { nome: 'Bia', acertou: false }, { nome: 'Caio', acertou: false }]);
    });
    it('alvoId não-pj cai no nome; duplicados saem', () => {
        const alvos = alvosDaEntrada({ tipo: 'acerto', alvosArea: [{ alvoId: 'npc:x', nome: 'Orc', acertou: true }, { alvoId: 'pj:Orc', acertou: false }] });
        expect(alvos).toEqual([{ nome: 'Orc', acertou: true }]);
    });
    it('alvosArea não-array, entrada inválida, tipo outro', () => {
        expect(alvosDaEntrada({ tipo: 'acerto', alvosArea: 'x' })).toEqual([]);
        expect(alvosDaEntrada(null)).toEqual([]);
        expect(alvosDaEntrada('str')).toEqual([]);
        expect(alvosDaEntrada({ tipo: 'sistema', alvoNome: 'A' })).toEqual([]);
    });
    it('dano: alvosAplicados vazio cai no alvoNome', () => {
        expect(alvosDaEntrada({ tipo: 'dano', alvosAplicados: [], alvoNome: 'pj:Bruno' })).toEqual([{ nome: 'Bruno', acertou: true }]);
        expect(alvosDaEntrada({ tipo: 'dano', alvosAplicados: ['A', 'pj:B', 'A', ''] })).toEqual([{ nome: 'A', acertou: true }, { nome: 'B', acertou: true }]);
        expect(alvosDaEntrada({ tipo: 'dano' })).toEqual([]);
    });
});

describe('efeitosPoder3D QA - número do dano', () => {
    const d = (x) => ({ tipo: 'dano', alvoNome: 'B', ...x });
    it('0 vira "0"', () => { expect(numeroDoDano(d({ dano: 0 }))).toBe('0'); });
    it('negativo, NaN, undefined, texto: null', () => {
        [-1, NaN, undefined, 'abc', Infinity].forEach(v => expect(numeroDoDano(d({ dano: v }))).toBeNull());
        // observação: dano null passa por Number(null) = 0 e vira "0" (comportamento atual, inofensivo)
        expect(numeroDoDano(d({ dano: null }))).toBe('0');
    });
    it('string numérica é aceita, decimais truncam', () => {
        expect(numeroDoDano(d({ dano: '42' }))).toBe('42');
        expect(numeroDoDano(d({ dano: 12.9 }))).toBe('12');
    });
    it('enorme formata com separador pt-BR', () => {
        expect(numeroDoDano(d({ dano: 1234567 }))).toBe((1234567).toLocaleString('pt-BR'));
        expect(numeroDoDano(d({ dano: 1e21 }))).toBeTypeOf('string');
    });
    it('Mestre alvo único usa danoAplicado (inclusive 0); jogador usa dano', () => {
        expect(numeroDoDano(d({ dano: 100, danoAplicado: 40 }), { isMestre: true })).toBe('40');
        expect(numeroDoDano(d({ dano: 100, danoAplicado: 0 }), { isMestre: true })).toBe('0');
        expect(numeroDoDano(d({ dano: 100, danoAplicado: 40 }), { isMestre: false })).toBe('100');
        expect(numeroDoDano(d({ dano: 100, danoAplicado: 40 }))).toBe('100');
    });
    it('Mestre com danoAplicado inválido (null, "", true) volta para dano', () => {
        [null, '', true, undefined].forEach(v => expect(numeroDoDano(d({ dano: 7, danoAplicado: v }), { isMestre: true })).toBe('7'));
    });
    it('Mestre com alvosAplicados (área, sem alvoNome) vê o dano do golpe', () => {
        const e = { tipo: 'dano', dano: 100, danoAplicado: 40, alvosAplicados: ['A', 'B'] };
        expect(numeroDoDano(e, { isMestre: true })).toBe('100');
        const ef = efeitoDaEntrada({ ...e, nome: 'Z', ts: 1 }, { isMestre: true });
        expect(ef.numero).toBe('100');
        expect(ef.alvos).toHaveLength(2);
        expect(ef.area).toBeGreaterThanOrEqual(1);
    });
    it('Mestre com alvoNome E alvosAplicados: usa danoAplicado (alvoNome presente)', () => {
        const e = { tipo: 'dano', dano: 100, danoAplicado: 40, alvoNome: 'A', alvosAplicados: ['A'] };
        expect(numeroDoDano(e, { isMestre: true })).toBe('40');
    });
    it('acerto e null não têm número', () => {
        expect(numeroDoDano({ tipo: 'acerto', dano: 5 })).toBeNull();
        expect(numeroDoDano(null)).toBeNull();
    });
});

describe('efeitosPoder3D QA - efeitoDaEntrada', () => {
    it('inválidos: null, sem atacante, só o próprio atacante como alvo', () => {
        expect(efeitoDaEntrada(null)).toBeNull();
        expect(efeitoDaEntrada({ tipo: 'dano', alvoNome: 'B' })).toBeNull();
        expect(efeitoDaEntrada({ tipo: 'dano', nome: 'A', alvoNome: 'A' })).toBeNull();
        expect(efeitoDaEntrada({ tipo: 'acerto', nome: 'A', alvosArea: [] })).toBeNull();
        expect(efeitoDaEntrada({ tipo: 'rolagem', nome: 'A', alvoNome: 'B' })).toBeNull();
    });
    it('id usa _chave quando existe', () => {
        expect(efeitoDaEntrada({ tipo: 'dano', nome: 'A', alvoNome: 'B', _chave: 'k1' }).id).toBe('dano|k1');
        expect(efeitoDaEntrada({ tipo: 'dano', nome: 'A', alvoNome: 'B', ts: 5 }).id).toBe('dano|5|A');
    });
    it('acerto é sempre nível normal, sem número, com cor neutra; areaEf inválida vira 0', () => {
        const ef = efeitoDaEntrada({ tipo: 'acerto', nome: 'A', ts: 1, golpeNivel: 'fatal', elemento: 'fogo', areaEf: 'abc', alvosArea: [{ nome: 'B', acertou: true }] });
        expect(ef).toMatchObject({ nivel: 'normal', numero: null, cor: COR_NEUTRA, area: 0, forma: '' });
    });
    it('morreu só com alvo único e alvoSobreviveu === false', () => {
        expect(efeitoDaEntrada({ tipo: 'dano', nome: 'A', alvoNome: 'B', alvoSobreviveu: false }).morreu).toBe(true);
        expect(efeitoDaEntrada({ tipo: 'dano', nome: 'A', alvoNome: 'B' }).morreu).toBe(false);
        expect(efeitoDaEntrada({ tipo: 'dano', nome: 'A', alvosAplicados: ['B'], alvoSobreviveu: false }).morreu).toBe(false);
    });
    it('elemento Fogo Verdadeiro vira cor no efeito; tipoGolpe inválido vira forma vazia', () => {
        const ef = efeitoDaEntrada({ tipo: 'dano', nome: 'A', alvoNome: 'B', elemento: 'Elemento Fogo Verdadeiro', tipoGolpe: 'xx' });
        expect(ef.cor).toBe(corDoElemento('fogo'));
        expect(ef.forma).toBe('');
    });
    it('áreaEf negativa vira 0; dano em vários alvos garante área >= 1', () => {
        expect(efeitoDaEntrada({ tipo: 'dano', nome: 'A', alvoNome: 'B', areaEf: -3 }).area).toBe(0);
        expect(efeitoDaEntrada({ tipo: 'dano', nome: 'A', alvosAplicados: ['B', 'C'], areaEf: 0 }).area).toBe(1);
        expect(efeitoDaEntrada({ tipo: 'dano', nome: 'A', alvosAplicados: ['B', 'C'], areaEf: 3 }).area).toBe(3);
    });
});

describe('efeitosPoder3D QA - entradasNovas', () => {
    const agora = 1_000_000;
    const f = (n, ts = agora) => Array.from({ length: n }, (_, i) => ({ tipo: 'dano', ts, i }));
    it('totalAntes > totalAgora (feed limpo): nada', () => {
        expect(entradasNovas(f(3), 10, 3, agora)).toEqual([]);
        expect(entradasNovas(f(3), 5, 0, agora)).toEqual([]);
    });
    it('feed inválido ou vazio', () => {
        expect(entradasNovas(null, 0, 3, agora)).toEqual([]);
        expect(entradasNovas(undefined, 0, 3, agora)).toEqual([]);
        expect(entradasNovas([], 0, 3, agora)).toEqual([]);
        expect(entradasNovas('abc', 0, 3, agora)).toEqual([]);
    });
    it('novas > tamanho do feed: usa o que há', () => {
        expect(entradasNovas(f(2), 0, 50, agora)).toHaveLength(2);
    });
    it('limita a NOVOS_POR_VEZ, as mais recentes', () => {
        const r = entradasNovas(f(9), 0, 9, agora);
        expect(r).toHaveLength(NOVOS_POR_VEZ);
        expect(r.map(e => e.i)).toEqual([5, 6, 7, 8]);
    });
    it('ignora mais velhas que 10s, sem ts, ts inválido ou muito no futuro; borda de 10s vale', () => {
        const feed = [
            { ts: agora - IDADE_MAXIMA_DO_EVENTO_MS - 1 }, { ts: agora - IDADE_MAXIMA_DO_EVENTO_MS }, {},
            { ts: 'abc' }, { ts: null }, { ts: agora + IDADE_MAXIMA_DO_EVENTO_MS + 1 }, null, { ts: String(agora) },
        ];
        const r = entradasNovas(feed, 0, feed.length, agora);
        expect(r).toEqual([{ ts: agora - IDADE_MAXIMA_DO_EVENTO_MS }, { ts: String(agora) }]);
    });
    it('totais não numéricos tratados como 0', () => {
        expect(entradasNovas(f(2), 'x', NaN, agora)).toEqual([]);
        expect(entradasNovas(f(2), undefined, 2, agora)).toHaveLength(2);
    });
});

describe('efeitosPoder3D QA - juntarEfeitos', () => {
    it('null/undefined em ambos', () => {
        expect(juntarEfeitos(null, null)).toEqual([]);
        expect(juntarEfeitos(undefined, undefined)).toEqual([]);
        expect(juntarEfeitos(null, [{ id: 'a' }])).toEqual([{ id: 'a' }]);
        expect(juntarEfeitos([{ id: 'a' }], null)).toEqual([{ id: 'a' }]);
    });
    it('ignora itens nulos ou sem id e duplicados', () => {
        expect(juntarEfeitos([{ id: 'a' }], [null, {}, { id: 'a' }, { id: 'b' }, { id: 'b' }])).toEqual([{ id: 'a' }, { id: 'b' }]);
    });
    it('mantém só os LIMITE mais recentes e não muta a entrada', () => {
        const atuais = Array.from({ length: LIMITE_DE_EFEITOS }, (_, i) => ({ id: `e${i}` }));
        const copia = [...atuais];
        const r = juntarEfeitos(atuais, [{ id: 'novo1' }, { id: 'novo2' }]);
        expect(r).toHaveLength(LIMITE_DE_EFEITOS);
        expect(r[r.length - 1].id).toBe('novo2');
        expect(r[0].id).toBe('e2');
        expect(atuais).toEqual(copia);
    });
});

describe('efeitosPoder3D QA - geometria', () => {
    it('formaDoTrajeto sem posições é corpo a corpo; declarado vale', () => {
        expect(formaDoTrajeto('', null, null)).toBe('golpe');
        expect(formaDoTrajeto('projetil', null, null)).toBe('projetil');
        expect(formaDoTrajeto('golpe', [0, 0, 0], [50, 0, 0])).toBe('golpe');
        expect(formaDoTrajeto('', [0, 0, 0], [5, 0, 0])).toBe('projetil');
        expect(formaDoTrajeto('', [0, 0, 0], [1, 0, 1])).toBe('golpe');
    });
    it('duracaoDaChegada: sem atacante 0; limites do voo', () => {
        expect(duracaoDaChegada('projetil', null, [0, 0, 0])).toBe(0);
        expect(duracaoDaChegada('projetil', [0, 0, 0], [0, 0, 0])).toBe(0.22);
        expect(duracaoDaChegada('projetil', [0, 0, 0], [1000, 0, 0])).toBe(0.8);
        expect(duracaoDaChegada('golpe', [0, 0, 0], [1000, 0, 0])).toBe(0.28);
    });
    it('peitoDe e destinoDoErro com nulos / posições coincidentes não geram NaN', () => {
        expect(peitoDe(null)).toBeNull();
        expect(peitoDe([1, 2, 3])).toEqual([1, 2.7, 3]);
        expect(destinoDoErro(null, [1, 1, 1])).toEqual([1, 1, 1]);
        expect(destinoDoErro(null, null)).toBeNull();
        const d = destinoDoErro([0, 1, 0], [0, 1, 0], 'Ana');
        d.forEach(v => expect(Number.isFinite(v)).toBe(true));
        const semNome = destinoDoErro([0, 0, 0], [3, 0, 0]);
        semNome.forEach(v => expect(Number.isFinite(v)).toBe(true));
    });
    it('destinoDoErro é determinístico e o lado muda por nome', () => {
        const a = destinoDoErro([0, 0, 0], [5, 0, 0], 'A');
        expect(destinoDoErro([0, 0, 0], [5, 0, 0], 'A')).toEqual(a);
        const b = destinoDoErro([0, 0, 0], [5, 0, 0], 'B');
        expect(a[2]).toBeCloseTo(-b[2]);
    });
    it('pontoNoVoo: t fora de 0..1 e inválido é limitado; extremos exatos', () => {
        expect(pontoNoVoo([0, 0, 0], [10, 0, 0], -5)).toEqual([0, 0, 0]);
        expect(pontoNoVoo([0, 0, 0], [10, 0, 0], 9)[0]).toBeCloseTo(10);
        expect(pontoNoVoo([0, 0, 0], [10, 0, 0], NaN)).toEqual([0, 0, 0]);
        expect(pontoNoVoo([0, 0, 0], [10, 0, 0], 0.5)[1]).toBeGreaterThan(0);
    });
    it('explosaoDoImpacto: fora da janela invisível; fatal maior que normal', () => {
        expect(explosaoDoImpacto(-0.1).visivel).toBe(false);
        expect(explosaoDoImpacto(5).visivel).toBe(false);
        expect(explosaoDoImpacto(NaN).visivel).toBe(false);
        expect(explosaoDoImpacto(0.3, 'fatal').raio).toBeGreaterThan(explosaoDoImpacto(0.3, 'normal').raio);
        expect(explosaoDoImpacto(0.3, 'inexistente').raio).toBe(explosaoDoImpacto(0.3, 'normal').raio);
    });
    it('faiscas: quantidade inválida e determinismo', () => {
        expect(faiscasDoImpacto(1, -3)).toEqual([]);
        expect(faiscasDoImpacto(1, 'x')).toEqual([]);
        expect(faiscasDoImpacto(1, 5.9)).toHaveLength(5);
        expect(faiscasDoImpacto(7, 4)).toEqual(faiscasDoImpacto(7, 4));
    });
    it('acaso fica em [0,1); semente do texto é estável e aceita null', () => {
        for (let i = 0; i < 50; i++) { const v = acaso(i, i * 3, i % 4); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); }
        expect(sementeDoTexto(null)).toBe(0);
        expect(sementeDoTexto('abc')).toBe(sementeDoTexto('abc'));
    });
    it('opacidadeAoSumir', () => {
        expect(opacidadeAoSumir(-1, 2)).toBe(0);
        expect(opacidadeAoSumir(0, 2)).toBe(1);
        expect(opacidadeAoSumir(2, 2)).toBe(0);
        expect(opacidadeAoSumir(NaN, 2)).toBe(0);
    });
    it('duracaoTotal: dano dura mais que acerto não-nulo; efeito null não quebra', () => {
        expect(duracaoTotal({ tipo: 'dano' })).toBeGreaterThan(duracaoTotal({ tipo: 'acerto' }));
        expect(Number.isFinite(duracaoTotal(null))).toBe(true);
    });
});
