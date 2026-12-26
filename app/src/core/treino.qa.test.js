import { describe, it, expect } from 'vitest';
import {
    LIMITE_DESBLOQUEIOS, LIMITE_DIAS_TREINO, LIMITE_NOME_TREINO, LIMITE_NOTA_TREINO, LIMITE_TREINOS, MAX_REGISTROS_TREINO,
    adicionarDesbloqueio, alternarDesbloqueio, apagarTreino, avancarTreino, criarTreino, itensParaTreinar, listaDeTreinos,
    marcarPrestigioDado, normalizarTreino, progressoDoTreino, removerDesbloqueio, sincroniaDasFormas, temSincronia, treinoConcluido,
} from './treino';

const forma = (id, maestria, extra = {}) => ({ id, nome: `Forma ${id}`, categoria: 'forma', maestria, ...extra });
const fichaDe = (...poderes) => ({ poderes });
function criar(ficha, opts = {}) {
    const r = criarTreino(ficha, { ids: ficha.poderes.map(p => p.id), meta: 10, agora: 1000, ...opts });
    expect(r.ok).toBe(true);
    return r.id;
}
const t0 = (f) => listaDeTreinos(f)[0];
const m = (f, i = 0) => f.poderes[i].maestria;

describe('itensParaTreinar / criarTreino', () => {
    it('deixa de fora uso direto e item sem id; singularidade entra', () => {
        const f = fichaDe(forma(1, 0), forma(2, 0, { uso: 'direto' }), forma(3, 0, { categoria: 'singularidade' }), { nome: 'sem id' });
        expect(itensParaTreinar(f).map(p => p.id)).toEqual([1, 3]);
    });
    it('cria com nome automático, inicial de cada item e ids repetidos contados uma vez', () => {
        const f = fichaDe(forma(1, 20), forma(2, '35,5'));
        criar(f, { ids: [1, '1', 2] });
        expect(t0(f)).toEqual({
            id: 'tr1000', nome: 'Forma 1 + Forma 2', meta: 10, feito: 0, maestriaFinal: 100, prestigio: 0, desbloqueios: [], registros: [],
            itens: [{ id: '1', nome: 'Forma 1', inicial: 20 }, { id: '2', nome: 'Forma 2', inicial: 35.5 }],
        });
    });
    it.each([[[]], [undefined], [[99]], [[1, 2, 3, 4, 5]]])('recusa a escolha %j', (ids) => {
        const f = fichaDe(...[1, 2, 3, 4, 5].map(i => forma(i, 0)));
        expect(criarTreino(f, { ids, meta: 10 }).ok).toBe(false);
        expect(f.treinos).toBeUndefined();
    });
    it.each([0, -1, 0.5, '', 'abc', undefined, null, NaN, Infinity])('recusa a duração %j', (meta) => {
        expect(criarTreino(fichaDe(forma(1, 0)), { ids: [1], meta }).ok).toBe(false);
    });
    it('limita números e textos', () => {
        const f = fichaDe(forma(1, 500));
        criar(f, { meta: 1e9, maestriaFinal: 999, prestigio: '7,9', nome: 'x'.repeat(200) });
        expect(t0(f)).toMatchObject({ meta: LIMITE_DIAS_TREINO, maestriaFinal: 100, prestigio: 7 });
        expect(t0(f).nome).toHaveLength(LIMITE_NOME_TREINO);
        expect(t0(f).itens[0].inicial).toBe(100);
    });
    it('prestígio negativo ou texto vira zero', () => {
        for (const prestigio of [-5, 'abc']) {
            const f = fichaDe(forma(1, 0));
            criar(f, { prestigio });
            expect(t0(f).prestigio).toBe(0);
        }
    });
    it('no máximo 10 treinos', () => {
        const f = fichaDe(forma(1, 0));
        for (let i = 0; i < LIMITE_TREINOS; i++) expect(criarTreino(f, { ids: [1], meta: 1, agora: i + 1 }).ok).toBe(true);
        expect(criarTreino(f, { ids: [1], meta: 1, agora: 99 }).ok).toBe(false);
        expect(f.treinos).toHaveLength(LIMITE_TREINOS);
    });
});

describe('avancarTreino: contas à mão', () => {
    it('proporcional: inicial 20, final 80, meta 10', () => {
        const f = fichaDe(forma(1, 20), forma(2, 50));
        const id = criar(f, { maestriaFinal: 80 });
        expect(avancarTreino(f, id, 3, { agora: 5 })).toEqual({ dias: 3, concluiu: false });
        expect([m(f), m(f, 1)]).toEqual([38, 59]); // 20+60*0,3 e 50+30*0,3
        avancarTreino(f, id, 2);
        expect([m(f), m(f, 1)]).toEqual([50, 65]);
        expect(progressoDoTreino(t0(f))).toBe(50);
    });
    it('decimais, com vírgula', () => {
        const f = fichaDe(forma(1, 0));
        const id = criar(f, { meta: 8 });
        avancarTreino(f, id, '2,5');
        expect(t0(f).feito).toBe(2.5);
        expect(m(f)).toBe(31.3); // 100*2,5/8 = 31,25
        expect(progressoDoTreino(t0(f))).toBe(31);
    });
    it('ultrapassar a meta para na meta e conclui uma vez', () => {
        const f = fichaDe(forma(1, 10));
        const id = criar(f, { maestriaFinal: 90 });
        expect(avancarTreino(f, id, 1000)).toEqual({ dias: 10, concluiu: true });
        expect(m(f)).toBe(90);
        expect(treinoConcluido(t0(f))).toBe(true);
        expect(avancarTreino(f, id, 1)).toBeNull();
        expect(t0(f).registros).toHaveLength(1);
    });
    it.each([0, '', 'abc', null, undefined, NaN, Infinity, 0.04])('dias %j não muda nada', (dias) => {
        const f = fichaDe(forma(1, 10));
        const id = criar(f);
        expect(avancarTreino(f, id, dias)).toBeNull();
        expect(t0(f).feito).toBe(0);
        expect(m(f)).toBe(10);
    });
    it('negativo antes de começar e treino inexistente não mudam nada', () => {
        const f = fichaDe(forma(1, 10));
        const id = criar(f);
        expect(avancarTreino(f, id, -3)).toBeNull();
        expect(avancarTreino(f, 'nao-existe', 3)).toBeNull();
        expect(avancarTreino({}, id, 3)).toBeNull();
    });
    it('voltar devolve a Maestria e não passa de zero', () => {
        const f = fichaDe(forma(1, 20));
        const id = criar(f);
        avancarTreino(f, id, 5);
        expect(avancarTreino(f, id, -2)).toEqual({ dias: -2, concluiu: false });
        expect(m(f)).toBe(44); // 20+80*0,3
        expect(avancarTreino(f, id, -100).dias).toBe(-3);
        expect(m(f)).toBe(20);
    });
    it('inicial maior que a final nunca baixa', () => {
        const f = fichaDe(forma(1, 90));
        const id = criar(f, { maestriaFinal: 50 });
        avancarTreino(f, id, 5);
        expect(m(f)).toBe(90);
        avancarTreino(f, id, -5);
        expect(m(f)).toBe(90);
    });
    it('subida à mão: avançar não baixa, voltar não mexe, avançar além dela sobe', () => {
        const f = fichaDe(forma(1, 0));
        const id = criar(f);
        avancarTreino(f, id, 2);
        f.poderes[0].maestria = 70;
        avancarTreino(f, id, 1);
        expect(m(f)).toBe(70);
        avancarTreino(f, id, -1);
        expect(m(f)).toBe(70);
        avancarTreino(f, id, 7);
        expect(m(f)).toBe(90);
    });
    it('baixada à mão: avançar sobe para o valor do treino', () => {
        const f = fichaDe(forma(1, 0));
        const id = criar(f);
        avancarTreino(f, id, 5);
        f.poderes[0].maestria = 10;
        avancarTreino(f, id, 1);
        expect(m(f)).toBe(60);
    });
    it('baixada à mão: voltar não mexe', () => {
        const f = fichaDe(forma(1, 0));
        const id = criar(f);
        avancarTreino(f, id, 5); // 50
        f.poderes[0].maestria = 10;
        avancarTreino(f, id, -1);
        expect(m(f)).toBe(10);
    });
    it('item removido da ficha é ignorado e os outros seguem', () => {
        const f = fichaDe(forma(1, 0), forma(2, 0));
        const id = criar(f);
        f.poderes = [f.poderes[1]];
        expect(avancarTreino(f, id, 5)).toEqual({ dias: 5, concluiu: false });
        expect(m(f)).toBe(50);
        expect(t0(f).itens).toHaveLength(2);
    });
    it('registros: nota limpa e cortada, só os 30 últimos', () => {
        const f = fichaDe(forma(1, 0));
        const id = criar(f, { meta: 1000 });
        for (let i = 1; i <= MAX_REGISTROS_TREINO + 5; i++) avancarTreino(f, id, 1, { agora: i, nota: i === 35 ? `  a   b ${'z'.repeat(300)}` : '' });
        const r = t0(f).registros;
        expect(r).toHaveLength(MAX_REGISTROS_TREINO);
        expect(r[0]).toEqual({ ts: 6, dias: 1 });
        expect(r.at(-1).nota.startsWith('a b z')).toBe(true);
        expect(r.at(-1).nota).toHaveLength(LIMITE_NOTA_TREINO);
    });
});

describe('percentual concluído (Sincronia)', () => {
    it.each([[1, 3, 33], [2, 3, 66], [29, 100, 29], [57, 100, 57], [58, 100, 58], [10, 10, 100]])('%s de %s dias: percentual %s', (feito, meta, pct) => {
        expect(progressoDoTreino({ feito, meta })).toBe(pct);
    });
    it('temSincronia só com 2 ou mais itens da categoria Forma', () => {
        const f = fichaDe(forma(1, 0), forma(2, 0, { categoria: 'Forma' }), forma(3, 0, { categoria: 'poder' }));
        const t = (...ids) => ({ itens: ids.map(id => ({ id: String(id) })) });
        expect(temSincronia(t(1), f)).toBe(false);
        expect(temSincronia(t(1, 2), f)).toBe(true);
        expect(temSincronia(t(1, 3), f)).toBe(false);
        expect(temSincronia(t(1, 2, 3), f)).toBe(true);
        expect(temSincronia(t(1, 99), f)).toBe(false);
        expect(temSincronia(t(1, 2), undefined)).toBe(false);
    });
    it('usa o maior entre treinos que cobrem todas as Formas; lixo vale zero', () => {
        const t = (id, ids, feito) => ({ id, itens: ids.map(i => ({ id: i })), meta: 10, feito });
        const f = { treinos: [t('a', [1, 2], 3), t('b', [1, 2, 3], 7), t('c', [1], 10)] };
        const formas = [{ id: 1 }, { id: 2 }];
        expect(sincroniaDasFormas(f, formas)).toBe(70);
        expect(sincroniaDasFormas(f, [...formas, { id: 4 }])).toBe(0);
        expect(sincroniaDasFormas(f, [{ id: 1 }])).toBe(0);
        expect(sincroniaDasFormas(f, null)).toBe(0);
        expect(sincroniaDasFormas(null, formas)).toBe(0);
        expect(sincroniaDasFormas({ treinos: 'x' }, formas)).toBe(0);
    });
});

describe('desbloqueios, Prestígio e apagar', () => {
    it('cria escondido, alterna, remove e respeita o limite', () => {
        const f = fichaDe(forma(1, 0));
        const id = criar(f);
        expect(adicionarDesbloqueio(f, id, '   ', 1)).toBe(false);
        for (let i = 0; i < LIMITE_DESBLOQUEIOS; i++) expect(adicionarDesbloqueio(f, id, `Passo ${i}`, i + 1)).toBe(true);
        expect(adicionarDesbloqueio(f, id, 'sobra', 99)).toBe(false);
        expect(t0(f).desbloqueios[0]).toEqual({ id: 'd1', texto: 'Passo 0', liberado: false });
        alternarDesbloqueio(f, id, 'd1');
        expect(t0(f).desbloqueios[0].liberado).toBe(true);
        expect(t0(f).desbloqueios[1].liberado).toBe(false);
        alternarDesbloqueio(f, id, 'd1');
        expect(t0(f).desbloqueios[0].liberado).toBe(false);
        removerDesbloqueio(f, id, 'd1');
        expect(t0(f).desbloqueios).toHaveLength(LIMITE_DESBLOQUEIOS - 1);
    });
    it('marcar Prestígio e apagar; a Maestria ganha fica', () => {
        const f = fichaDe(forma(1, 0));
        const id = criar(f, { prestigio: 3 });
        avancarTreino(f, id, 10);
        expect(marcarPrestigioDado(f, id)).toBe(true);
        expect(t0(f).prestigioDado).toBe(true);
        expect(marcarPrestigioDado(f, id)).toBe(false);
        expect(marcarPrestigioDado(f, id, false)).toBe(true);
        expect(t0(f)).not.toHaveProperty('prestigioDado');
        expect(marcarPrestigioDado(f, id, false)).toBe(false);
        expect(marcarPrestigioDado(f, 'x')).toBe(false);
        apagarTreino(f, id);
        expect(f.treinos).toEqual([]);
        expect(m(f)).toBe(100);
    });
});

describe('dados malformados', () => {
    it.each([null, undefined, 1, 'x', {}, { id: 'a' }, { id: 'a', itens: [null, { id: '' }] }, { itens: [{ id: 1 }] }])('normalizarTreino(%j) = null', (t) => {
        expect(normalizarTreino(t)).toBeNull();
    });
    it('aceita formato de objeto (Firebase) e corrige valores', () => {
        const f = {
            treinos: { k: {
                id: 'a', itens: { x: { id: 1 }, y: { id: 2 }, z: { id: 3 }, w: { id: 4 }, v: { id: 5 } }, meta: -4, feito: 99, maestriaFinal: -1, prestigio: 2.9, prestigioDado: 'sim',
                desbloqueios: { d: { id: 'd1', texto: 'Oi', liberado: 'true' }, e: { texto: 'sem id' }, f: null }, registros: { r: { ts: 'x', dias: '2,5' }, s: { dias: 0 } },
            }, n: null },
        };
        expect(listaDeTreinos(f)).toEqual([{
            id: 'a', nome: 'Treino', meta: 1, feito: 1, maestriaFinal: 0, prestigio: 2,
            itens: [1, 2, 3, 4].map(i => ({ id: String(i), nome: 'Sem nome', inicial: 0 })),
            desbloqueios: [{ id: 'd1', texto: 'Oi', liberado: false }], registros: [{ ts: 0, dias: 2.5 }],
        }]);
        expect(listaDeTreinos(null)).toEqual([]);
    });
});

describe('progressoDoTreino em treinos longos', () => {
    const t = (feito, meta) => progressoDoTreino({ feito, meta });
    it('só chega a 100% quando termina', () => {
        expect(t(2999, 3000)).toBe(99);
        expect(t(99999.9, 100000)).toBe(99);
        expect(t(3000, 3000)).toBe(100);
    });
    it('não perde 1 ponto por arredondamento', () => {
        expect([29, 57, 58].map(n => t(n, 100))).toEqual([29, 57, 58]);
    });
});
