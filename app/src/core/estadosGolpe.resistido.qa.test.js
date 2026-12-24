import { describe, it, expect } from 'vitest';
import { normalizarAplicaEstados, fixarTestesResistidos, resolverEstadosNoAlvo, coletarEstadosDoGolpe, LIMITES_ESTADOS, descreverResolucao } from './estadosGolpe';

const stat = (base) => ({ base, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' });
// Heroi: forca 35 (dezena 35), sabedoria 52, destreza 18; Vilao: forca 20
const heroi = (extra = {}) => ({ forca: stat(35), sabedoria: stat(52), destreza: stat(18), poderes: [], passivas: [], inventario: [], combate: {}, ...extra });
const vilao = (extra = {}) => ({ forca: stat(20), sabedoria: stat(10), destreza: stat(12), poderes: [], passivas: [], inventario: [], combate: {}, ...extra });
const efeito = (atributo, valor, escopo) => ({ nome: 'e', atributo, propriedade: 'base', valor, ...(escopo ? { escopo } : {}) });
const sequencia = (...vals) => { const f = () => { f.n++; return vals[Math.min(f.n - 1, vals.length - 1)]; }; f.n = 0; return f; };
const fixo = (v) => { const f = () => { f.n++; return v; }; f.n = 0; return f; };

describe('normalizarAplicaEstados: teste resistido', () => {
    it('contra válido (atributo e perícia) é mantido, sem cd', () => {
        const r = normalizarAplicaEstados([{ id: 'lento', stacks: 1, teste: { atributo: 'forca', contra: 'atletismo' } }]);
        expect(r[0].teste).toEqual({ atributo: 'forca', contra: 'atletismo' });
        expect('cd' in r[0].teste).toBe(false);
    });
    it('contra + cd: contra vence e o cd é descartado', () => {
        const r = normalizarAplicaEstados([{ id: 'lento', teste: { atributo: 'forca', contra: 'destreza', cd: 15 } }]);
        expect(r[0].teste).toEqual({ atributo: 'forca', contra: 'destreza' });
    });
    it('contra inválido com cd válido cai para a CD fixa', () => {
        const r = normalizarAplicaEstados([{ id: 'lento', teste: { atributo: 'forca', contra: 'xyz', cd: 15 } }]);
        expect(r[0].teste).toEqual({ atributo: 'forca', cd: 15 });
    });
    it('contra inválido sem cd: o estado entra sem teste', () => {
        const r = normalizarAplicaEstados([{ id: 'lento', teste: { atributo: 'forca', contra: 'xyz' } }]);
        expect(r).toEqual([{ id: 'lento', stacks: 1 }]);
    });
    it('atributo inválido com contra válido: sem teste', () => {
        const r = normalizarAplicaEstados([{ id: 'lento', teste: { atributo: 'nada', contra: 'forca' } }]);
        expect(r[0].teste).toBeUndefined();
    });
    it('contra de tipo errado (número, objeto, null) é ignorado', () => {
        [5, {}, null, ['forca'], true].forEach((contra) => {
            const r = normalizarAplicaEstados([{ id: 'lento', teste: { atributo: 'forca', contra } }]);
            expect(r[0].teste).toBeUndefined();
        });
    });
    it('contra com maiúscula/espaço não é aceito (id exato)', () => {
        expect(normalizarAplicaEstados([{ id: 'lento', teste: { atributo: 'forca', contra: 'Forca' } }])[0].teste).toBeUndefined();
        expect(normalizarAplicaEstados([{ id: 'lento', teste: { atributo: 'forca', contra: ' forca' } }])[0].teste).toBeUndefined();
    });
    it('perícia como atributo com CD fixa é aceita', () => {
        expect(normalizarAplicaEstados([{ id: 'lento', teste: { atributo: 'atletismo', cd: 12 } }])[0].teste).toEqual({ atributo: 'atletismo', cd: 12 });
    });
    it('limite cdMax só vale na CD fixa; teste antigo continua igual', () => {
        expect(normalizarAplicaEstados([{ id: 'lento', teste: { atributo: 'forca', cd: 9999 } }])[0].teste.cd).toBe(LIMITES_ESTADOS.cdMax);
        expect(normalizarAplicaEstados([{ id: 'lento', teste: { atributo: 'forca', cd: 0 } }])[0].teste).toBeUndefined();
        expect(normalizarAplicaEstados([{ id: 'lento', teste: { atributo: 'forca', cd: -3 } }])[0].teste).toBeUndefined();
        expect(normalizarAplicaEstados([{ id: 'lento', teste: { atributo: 'forca', cd: 'abc' } }])[0].teste).toBeUndefined();
        expect(normalizarAplicaEstados([{ id: 'lento', teste: { atributo: 'forca', cd: 15.9 } }])[0].teste.cd).toBe(15);
    });
    it('cd que sobra de um resistido já fixado (cd alto) não é cortado por quem já tem contra', () => {
        const r = normalizarAplicaEstados([{ id: 'lento', teste: { atributo: 'forca', contra: 'forca', cd: 200 } }]);
        expect(r[0].teste).toEqual({ atributo: 'forca', contra: 'forca' });
    });
    it('lista inválida e limite por fonte continuam', () => {
        expect(normalizarAplicaEstados(null)).toEqual([]);
        expect(normalizarAplicaEstados('x')).toEqual([]);
        const muitos = Array.from({ length: 20 }, () => ({ id: 'lento' }));
        expect(normalizarAplicaEstados(muitos)).toHaveLength(LIMITES_ESTADOS.porFonte);
    });
    it('não muta a entrada', () => {
        const e = [{ id: 'lento', teste: { atributo: 'forca', contra: 'destreza', cd: 5 } }];
        const copia = JSON.stringify(e);
        normalizarAplicaEstados(e);
        expect(JSON.stringify(e)).toBe(copia);
    });
    it('é idempotente', () => {
        const a = normalizarAplicaEstados([{ id: 'lento', teste: { atributo: 'forca', contra: 'atletismo' }, duracao: '2' }]);
        expect(normalizarAplicaEstados(a)).toEqual(a);
    });
});

describe('fixarTestesResistidos', () => {
    it('uma rolagem só por teste "contra", para vários estados', () => {
        const rolar = fixo(10);
        const lista = [
            { id: 'lento', stacks: 1, teste: { atributo: 'forca', contra: 'atletismo' } },
            { id: 'sangrando', stacks: 1, teste: { atributo: 'destreza', contra: 'atletismo' } },
        ];
        const r = fixarTestesResistidos(lista, heroi(), rolar);
        expect(rolar.n).toBe(1);
        expect(r[0].teste.cd).toBe(10 + 35);
        expect(r[1].teste.cd).toBe(r[0].teste.cd);
    });
    it('contras diferentes rolam separado', () => {
        const rolar = sequencia(5, 20);
        const r = fixarTestesResistidos([
            { id: 'lento', teste: { atributo: 'forca', contra: 'forca' } },
            { id: 'sangrando', teste: { atributo: 'forca', contra: 'sabedoria' } },
            { id: 'queimado', teste: { atributo: 'forca', contra: 'forca' } },
        ], heroi(), rolar);
        expect(rolar.n).toBe(2);
        expect(r[0].teste.cd).toBe(5 + 35);
        expect(r[1].teste.cd).toBe(20 + 52);
        expect(r[2].teste.cd).toBe(r[0].teste.cd);
    });
    it('total acima de 60 não é cortado', () => {
        const r = fixarTestesResistidos([{ id: 'lento', teste: { atributo: 'forca', contra: 'sabedoria' } }], heroi({ proficienciaBase: 10, proficiencias: { sabedoria: 2 } }), fixo(20));
        expect(r[0].teste.cd).toBe(20 + 52 + 20);
        expect(r[0].teste.cd).toBeGreaterThan(LIMITES_ESTADOS.cdMax);
    });
    it('perícia usa proficiência do atacante', () => {
        const r = fixarTestesResistidos([{ id: 'lento', teste: { atributo: 'forca', contra: 'atletismo' } }], heroi({ proficienciaBase: 4, proficiencias: { atletismo: 2 } }), fixo(10));
        expect(r[0].teste.cd).toBe(10 + 35 + 8);
    });
    it('estado sem teste ou com CD fixa passa intacto (mesma referência) e não rola', () => {
        const rolar = fixo(10);
        const a = { id: 'lento', stacks: 1 };
        const b = { id: 'lento', stacks: 1, teste: { atributo: 'forca', cd: 15 } };
        const r = fixarTestesResistidos([a, b], heroi(), rolar);
        expect(r[0]).toBe(a); expect(r[1]).toBe(b);
        expect(rolar.n).toBe(0);
    });
    it('não muta a entrada (nem o teste dentro dela)', () => {
        const lista = [{ id: 'lento', teste: { atributo: 'forca', contra: 'forca' } }];
        const copia = JSON.stringify(lista);
        const r = fixarTestesResistidos(lista, heroi(), fixo(10));
        expect(JSON.stringify(lista)).toBe(copia);
        expect(r[0]).not.toBe(lista[0]);
        expect(r[0].teste).not.toBe(lista[0].teste);
    });
    it('ficha nula: cai para o d20 puro (sem bônus) e rola uma vez', () => {
        const rolar = fixo(13);
        const r = fixarTestesResistidos([
            { id: 'lento', teste: { atributo: 'forca', contra: 'forca' } },
            { id: 'sangrando', teste: { atributo: 'forca', contra: 'forca' } },
        ], null, rolar);
        expect(r[0].teste.cd).toBe(13);
        expect(r[1].teste.cd).toBe(13);
        expect(rolar.n).toBe(1);
    });
    it('entradas inválidas: lista nula/undefined, itens null', () => {
        expect(fixarTestesResistidos(null, heroi())).toEqual([]);
        expect(fixarTestesResistidos(undefined, heroi())).toEqual([]);
        expect(fixarTestesResistidos([null, undefined, 5], heroi())).toEqual([null, undefined, 5]);
    });
    it('sobrescreve um cd antigo que já viesse junto de contra', () => {
        const r = fixarTestesResistidos([{ id: 'lento', teste: { atributo: 'forca', contra: 'forca', cd: 1 } }], heroi(), fixo(10));
        expect(r[0].teste.cd).toBe(45);
    });
    it('vantagem e desvantagem do atacante entram na rolagem do contra', () => {
        const comVant = heroi({ passivas: [{ id: 'p', nome: 'P', efeitos: [efeito('vantagem', 1, 'teste:forca')] }] });
        const r = sequencia(4, 18);
        const out = fixarTestesResistidos([{ id: 'lento', teste: { atributo: 'forca', contra: 'forca' } }], comVant, r);
        expect(r.n).toBe(2);
        expect(out[0].teste.cd).toBe(18 + 35);
    });
    it('piso do d20 do atacante entra', () => {
        const f = heroi({ passivas: [{ id: 'p', nome: 'P', efeitos: [efeito('piso_d20', 15)] }] });
        const out = fixarTestesResistidos([{ id: 'lento', teste: { atributo: 'forca', contra: 'forca' } }], f, fixo(2));
        expect(out[0].teste.cd).toBe(15 + 35);
    });
});

describe('resolverEstadosNoAlvo: teste resistido', () => {
    const resistido = (extra = {}) => ({ id: 'lento', stacks: 1, origem: 'Golpe', teste: { atributo: 'forca', contra: 'forca', cd: 40 }, ...extra });
    it('empate é de quem resiste', () => {
        // alvo forca 20: total = 20 + dado; dado 20 => 40 == cd 40
        const r = resolverEstadosNoAlvo([resistido()], vilao(), { rolar: fixo(20) });
        expect(r.aplicados).toHaveLength(0);
        expect(r.resistidos).toHaveLength(1);
        expect(r.resistidos[0]).toMatchObject({ total: 40, cd: 40, atributo: 'forca', contra: 'forca' });
    });
    it('um ponto abaixo do cd: o estado entra', () => {
        const r = resolverEstadosNoAlvo([resistido()], vilao(), { rolar: fixo(19) });
        expect(r.aplicados).toHaveLength(1);
        expect(r.resistidos).toHaveLength(0);
    });
    it('perícia do alvo contra CD fixa usa proficiência do alvo', () => {
        const alvo = vilao({ proficienciaBase: 6, proficiencias: { atletismo: 2 } });
        const e = { id: 'lento', stacks: 1, teste: { atributo: 'atletismo', cd: 40 } };
        // 10 + 20 + 12 = 42 >= 40 resiste
        expect(resolverEstadosNoAlvo([e], alvo, { rolar: fixo(10) }).resistidos).toHaveLength(1);
        // sem proficiência: 10 + 20 = 30 < 40
        expect(resolverEstadosNoAlvo([e], vilao(), { rolar: fixo(10) }).aplicados).toHaveLength(1);
    });
    it('contra sem cd (não fixado) não dá sempre falha: usa d20 puro como CD', () => {
        const e = { id: 'lento', stacks: 1, teste: { atributo: 'forca', contra: 'forca' } };
        // rolar sempre 10: cd = 10, total do alvo = 30 => resiste
        const r = resolverEstadosNoAlvo([e], vilao(), { rolar: fixo(10) });
        expect(r.resistidos).toHaveLength(1);
        expect(r.resistidos[0].cd).toBe(10);
    });
    it('contra sem cd em alvo fraco ainda pode aplicar (não é sempre resistido)', () => {
        const e = { id: 'lento', stacks: 1, teste: { atributo: 'forca', contra: 'forca' } };
        const alvo = vilao({ forca: stat(0) });
        // cd=20 (1º rolar), alvo 1 + 0
        const r = resolverEstadosNoAlvo([e], alvo, { rolar: sequencia(20, 1) });
        expect(r.aplicados).toHaveLength(1);
    });
    it('vantagem do alvo (resiste_estado) rola 2 dados no teste resistido e fica com o maior', () => {
        const alvo = vilao({ passivas: [{ id: 'p', nome: 'P', efeitos: [{ nome: 'r', atributo: 'resiste_estado', propriedade: 'base', valor: 1, escopo: 'lento' }] }] });
        const rolar = sequencia(1, 20);
        const r = resolverEstadosNoAlvo([resistido()], alvo, { rolar });
        expect(rolar.n).toBe(2);
        expect(r.resistidos).toHaveLength(1);
        expect(r.resistidos[0].total).toBe(40);
    });
    it('regressão: atributo contra CD fixa = d20 + dezena, 1 rolagem sem vantagem', () => {
        const rolar = fixo(10);
        const e = { id: 'lento', stacks: 1, teste: { atributo: 'forca', cd: 30 } };
        const r = resolverEstadosNoAlvo([e], vilao(), { rolar });
        expect(rolar.n).toBe(1);
        expect(r.resistidos[0]).toMatchObject({ total: 30, cd: 30, atributo: 'forca' });
        expect(r.resistidos[0].contra).toBeUndefined();
    });
    it('regressão: atributo contra CD fixa não ganha proficiência/vantagem/piso da ficha', () => {
        const alvo = vilao({ proficienciaBase: 50, proficiencias: { forca: 2 }, passivas: [{ id: 'p', nome: 'P', efeitos: [efeito('piso_d20', 20, 'teste'), efeito('vantagem', 3, 'teste')] }] });
        const rolar = fixo(1);
        const r = resolverEstadosNoAlvo([{ id: 'lento', stacks: 1, teste: { atributo: 'forca', cd: 30 } }], alvo, { rolar });
        expect(rolar.n).toBe(1);
        expect(r.aplicados).toHaveLength(1); // 1 + 20 = 21 < 30
    });
    it('regressão: com resiste_estado em atributo/CD fixa rolam 2 dados (maior)', () => {
        const alvo = vilao({ passivas: [{ id: 'p', nome: 'P', efeitos: [{ nome: 'r', atributo: 'resiste_estado', propriedade: 'base', valor: 1, escopo: 'lento' }] }] });
        const rolar = sequencia(2, 15);
        const r = resolverEstadosNoAlvo([{ id: 'lento', stacks: 1, teste: { atributo: 'forca', cd: 35 } }], alvo, { rolar });
        expect(rolar.n).toBe(2);
        expect(r.resistidos[0].total).toBe(35);
    });
    it('não rola nada para o estado sem teste, nem sem ficha do alvo', () => {
        const rolar = fixo(10);
        const r1 = resolverEstadosNoAlvo([{ id: 'lento', stacks: 1 }], vilao(), { rolar });
        const r2 = resolverEstadosNoAlvo([resistido()], null, { rolar });
        expect(rolar.n).toBe(0);
        expect(r1.aplicados).toHaveLength(1);
        expect(r2.aplicados).toHaveLength(1);
    });
    it('apenasCritico continua pulando sem crítico, sem rolar', () => {
        const rolar = fixo(10);
        const r = resolverEstadosNoAlvo([resistido({ apenasCritico: true })], vilao(), { rolar });
        expect(r.pulados).toBe(1);
        expect(rolar.n).toBe(0);
    });
    it('entradas nulas / estado inválido', () => {
        expect(resolverEstadosNoAlvo(null, vilao())).toMatchObject({ aplicados: [], resistidos: [], pulados: 0 });
        expect(resolverEstadosNoAlvo([null, { id: 'inexistente' }], vilao()).aplicados).toEqual([]);
    });
    it('o mesmo cd fixado vale para vários alvos', () => {
        const fixados = fixarTestesResistidos([{ id: 'lento', stacks: 1, teste: { atributo: 'forca', contra: 'forca' } }], heroi(), fixo(10));
        const a = resolverEstadosNoAlvo(fixados, vilao(), { rolar: fixo(20) }); // 40 < 45 => aplica
        const b = resolverEstadosNoAlvo(fixados, vilao({ forca: stat(30) }), { rolar: fixo(20) }); // 50 >= 45 => resiste
        expect(a.aplicados).toHaveLength(1);
        expect(b.resistidos).toHaveLength(1);
        expect(fixados[0].teste.cd).toBe(45);
    });
    it('descreverResolucao fala de "quem golpeou" no resistido e CD no antigo', () => {
        const r = resolverEstadosNoAlvo([resistido(), { id: 'sangrando', stacks: 1, teste: { atributo: 'forca', cd: 10 } }], vilao(), { rolar: fixo(20) });
        const t = descreverResolucao(r, 'Vilao');
        expect(t).toContain('de quem golpeou');
        expect(t).toContain('CD 10');
    });
});

describe('coletarEstadosDoGolpe com fichaAtacante', () => {
    it('fixa o cd uma vez para fontes, armas e ataque livre', () => {
        const rolar = fixo(10);
        void rolar; // coletar usa o d20 interno; confira a coerência entre as fontes
        const teste = { atributo: 'forca', contra: 'forca' };
        const r = coletarEstadosDoGolpe({
            fichaAtacante: heroi(),
            fontes: [{ nome: 'Poder', aplicaEstados: [{ id: 'lento', teste }] }],
            armas: [{ nome: 'Espada', aplicaEstados: [{ id: 'sangrando', teste }] }],
            extras: [{ id: 'queimado', teste }],
        });
        expect(r).toHaveLength(3);
        const cds = new Set(r.map(e => e.teste.cd));
        expect(cds.size).toBe(1);
        const cd = [...cds][0];
        expect(cd).toBeGreaterThanOrEqual(1 + 35);
        expect(cd).toBeLessThanOrEqual(20 + 35);
        expect(r.map(e => e.origem)).toEqual(['Poder', 'Espada', 'Ataque livre']);
    });
    it('sem fichaAtacante usa o d20 puro (1..20) em vez de falhar', () => {
        const r = coletarEstadosDoGolpe({ fontes: [{ nome: 'P', aplicaEstados: [{ id: 'lento', teste: { atributo: 'forca', contra: 'forca' } }] }] });
        expect(r[0].teste.cd).toBeGreaterThanOrEqual(1);
        expect(r[0].teste.cd).toBeLessThanOrEqual(20);
    });
    it('golpe sem estados/sem argumentos devolve lista vazia', () => {
        expect(coletarEstadosDoGolpe()).toEqual([]);
        expect(coletarEstadosDoGolpe({ fontes: [null], armas: [null] })).toEqual([]);
    });
    it('CD fixa passa direto e arma do tipo ainda aplica o estado do tipo', () => {
        const r = coletarEstadosDoGolpe({ fichaAtacante: heroi(), armas: [{ nome: 'Espada', armaTipo: 'espada' }], fontes: [{ nome: 'P', aplicaEstados: [{ id: 'lento', teste: { atributo: 'forca', cd: 12 } }] }] });
        expect(r.find(e => e.id === 'lento').teste).toEqual({ atributo: 'forca', cd: 12 });
        expect(r.find(e => e.id === 'sangrando').apenasCritico).toBe(true);
    });
});
