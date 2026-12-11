import { describe, it, expect } from 'vitest';
import {
    obstaculosAutomaticos, obstaculosDaCena, pintarCasa, calcularArremesso, marcasDaRespostaIA, limitarAltura,
    aplicarDestruicao, consertarEscombros, ESCOMBROS, DANO_TOTAL_MAXIMO,
    chaveCasa, SEM_OBSTACULO, DANO_CHAO, DANO_IMPACTO_MAXIMO, ALTURA_MAXIMA,
} from './obstaculos';
import { descreverCenario } from './cenariosGerados';

const CIDADE = { fundo: { bioma: 'cidade', semente: 5, detalhe: 'simples' } };
const umaCasaAutomatica = () => [...obstaculosAutomaticos(CIDADE).keys()][0].split('_').map(Number);
const casaLivre = () => {
    const m = obstaculosAutomaticos(CIDADE);
    for (let x = 0; x < 30; x++) for (let y = 0; y < 30; y++) if (!m.has(chaveCasa(x, y))) return [x, y];
    throw new Error('sem casa livre');
};

describe('obstaculosAutomaticos', () => {
    it('cenario pronto: cada predio marca ao menos a casa do centro, dentro da grade', () => {
        const mapa = obstaculosAutomaticos(CIDADE);
        expect(mapa.size).toBeGreaterThan(0);
        const predios = descreverCenario(CIDADE.fundo).objetos.filter(o => o.tipo === 'predio');
        expect(predios.length).toBeGreaterThan(0);
        predios.forEach(p => expect(mapa.get(chaveCasa(Math.floor(p.x), Math.floor(p.y)))?.classe).toBe('duro'));
        mapa.forEach((o, chave) => {
            const [x, y] = chave.split('_').map(Number);
            expect(x >= 0 && x < 30 && y >= 0 && y < 30).toBe(true);
            expect(o.altura).toBeGreaterThan(0);
            expect(['leve', 'medio', 'duro']).toContain(o.classe);
        });
    });
    it('mesmo fundo da sempre o mesmo resultado', () => {
        expect([...obstaculosAutomaticos({ fundo: { ...CIDADE.fundo } })]).toEqual([...obstaculosAutomaticos(CIDADE)]);
    });
    it.each([[null], [undefined], [{}], [{ img: 'x.png' }], [{ fundo: { bioma: 'inexistente' } }]])('sem cenario pronto (%j) -> vazio', (cena) => {
        expect(obstaculosAutomaticos(cena).size).toBe(0);
    });
});

describe('obstaculosDaCena (marcas manuais)', () => {
    it('marca manual sobrepoe a automatica', () => {
        const [x, y] = umaCasaAutomatica();
        const m = obstaculosDaCena({ ...CIDADE, obstaculos: { [chaveCasa(x, y)]: { t: 'leve', h: 2 } } });
        expect(m.get(chaveCasa(x, y))).toEqual({ classe: 'leve', nome: 'Obstáculo leve', altura: 2 });
    });
    it("'nada' apaga o obstaculo automatico sem mexer no cache", () => {
        const [x, y] = umaCasaAutomatica();
        const m = obstaculosDaCena({ ...CIDADE, obstaculos: { [chaveCasa(x, y)]: { t: SEM_OBSTACULO } } });
        expect(m.has(chaveCasa(x, y))).toBe(false);
        expect(obstaculosAutomaticos(CIDADE).has(chaveCasa(x, y))).toBe(true);
    });
    it('nome da IA e altura padrao; entradas invalidas sao ignoradas', () => {
        const m = obstaculosDaCena({ obstaculos: { '1_1': { t: 'duro', n: 'Muralha' }, '2_2': { t: 'xyz' }, '3_3': null } });
        expect(m.get('1_1')).toEqual({ classe: 'duro', nome: 'Muralha', altura: 20 });
        expect(m.size).toBe(1);
    });
    it('o rascunho `manuais` substitui cena.obstaculos', () => {
        const m = obstaculosDaCena({ obstaculos: { '1_1': { t: 'duro' } } }, { '2_2': { t: 'medio' } });
        expect([...m.keys()]).toEqual(['2_2']);
    });
});

describe('pintarCasa', () => {
    it('pinta com a altura pedida sem mutar o rascunho', () => {
        const antes = {};
        expect(pintarCasa(antes, {}, 3, 4, 'medio', '12')).toEqual({ '3_4': { t: 'medio', h: 12 } });
        expect(antes).toEqual({});
    });
    it('altura invalida cai no padrao da classe e ha teto', () => {
        expect(pintarCasa(null, {}, 0, 0, 'leve', '')['0_0'].h).toBe(6);
        expect(pintarCasa(null, {}, 0, 0, 'duro', -3)['0_0'].h).toBe(20);
        expect(pintarCasa(null, {}, 0, 0, 'duro', 99999)['0_0'].h).toBe(ALTURA_MAXIMA);
        expect(limitarAltura('abc', 7)).toBe(7);
    });
    it("apagar automatico grava 'nada'; apagar marca manual remove a chave", () => {
        const [x, y] = umaCasaAutomatica();
        expect(pintarCasa({}, CIDADE, x, y, SEM_OBSTACULO)).toEqual({ [chaveCasa(x, y)]: { t: SEM_OBSTACULO } });
        const [lx, ly] = casaLivre();
        expect(pintarCasa({ [chaveCasa(lx, ly)]: { t: 'leve', h: 1 } }, CIDADE, lx, ly, SEM_OBSTACULO)).toEqual({});
    });
    it.each([[-1, 0], [0, -1], [30, 0], [0, 30]])('fora da grade (%i,%i) nao muda nada', (x, y) => {
        expect(pintarCasa({}, {}, x, y, 'duro', 5)).toEqual({});
    });
    it('pincel desconhecido nao muda nada', () => {
        expect(pintarCasa({ '1_1': { t: 'leve', h: 1 } }, {}, 2, 2, 'foo', 5)).toEqual({ '1_1': { t: 'leve', h: 1 } });
    });
});

const muro = (x, y, altura = 20, classe = 'duro') => new Map([[chaveCasa(x, y), { classe, nome: 'Muro', altura }]]);

describe('calcularArremesso', () => {
    it('bate de lado e para na casa anterior', () => {
        const r = calcularArremesso({ de: { x: 0, y: 5, z: 0 }, para: { x: 10, y: 5, z: 0 }, obstaculos: muro(5, 5) });
        expect(r.destino).toEqual({ x: 4, y: 5, z: 0 });
        expect(r.impacto).toMatchObject({ tipo: 'obstaculo', nome: 'Muro', classe: 'duro', casa: { x: 5, y: 5 } });
        expect(r.impacto.pct).toBe(15 + r.impacto.sobra);
        expect([5, 6]).toContain(r.impacto.sobra);
        expect(r.casas.at(-1)).toEqual([5, 5]);
    });
    it('obstaculo leve tira menos que o duro', () => {
        const base = { de: { x: 0, y: 5, z: 0 }, para: { x: 10, y: 5, z: 0 } };
        const leve = calcularArremesso({ ...base, obstaculos: muro(5, 5, 20, 'leve') }).impacto.pct;
        const duro = calcularArremesso({ ...base, obstaculos: muro(5, 5) }).impacto.pct;
        expect(duro - leve).toBe(10);
    });
    it('passa por cima quando esta mais alto', () => {
        const r = calcularArremesso({ de: { x: 0, y: 5, z: 30 }, para: { x: 10, y: 5, z: 30 }, obstaculos: muro(5, 5) });
        expect(r.impacto).toBeNull();
        expect(r.destino).toEqual({ x: 10, y: 5, z: 30 });
    });
    it('descendo sobre a casa, cai sobre o topo', () => {
        const r = calcularArremesso({ de: { x: 4, y: 5, z: 30 }, para: { x: 5, y: 5, z: 0 }, obstaculos: muro(5, 5, 6) });
        expect(r.destino).toEqual({ x: 5, y: 5, z: 6 });
        expect(r.impacto).toMatchObject({ tipo: 'obstaculo', casa: { x: 5, y: 5 } });
    });
    it('jogado para baixo bate no chao antes do destino', () => {
        const r = calcularArremesso({ de: { x: 0, y: 0, z: 15 }, para: { x: 6, y: 0, z: -15 }, obstaculos: new Map() });
        expect(r.impacto).toMatchObject({ tipo: 'chao', nome: 'Chão' });
        expect(r.destino.z).toBe(0);
        expect(r.destino.x).toBeLessThan(6);
        expect(r.impacto.pct).toBe(DANO_CHAO + r.impacto.sobra + 10);
    });
    it('z negativo saindo do proprio chao tambem bate no chao', () => {
        const r = calcularArremesso({ de: { x: 3, y: 3, z: 0 }, para: { x: 3, y: 3, z: -15 }, obstaculos: new Map() });
        expect(r.impacto?.tipo).toBe('chao');
        expect(r.destino).toEqual({ x: 3, y: 3, z: 0 });
    });
    it('queda ate z 0 e impacto no chao', () => {
        const r = calcularArremesso({ de: { x: 0, y: 0, z: 9 }, para: { x: 4, y: 0, z: 0 }, obstaculos: new Map() });
        expect(r.impacto?.tipo).toBe('chao');
        expect(r.destino).toEqual({ x: 4, y: 0, z: 0 });
    });
    it('voo livre no chao: chega ao destino sem impacto', () => {
        const r = calcularArremesso({ de: { x: 1, y: 1, z: 0 }, para: { x: 4, y: 4, z: 0 }, obstaculos: new Map() });
        expect(r).toMatchObject({ destino: { x: 4, y: 4, z: 0 }, impacto: null });
    });
    it('borda do mapa so para o voo, sem dano', () => {
        const r = calcularArremesso({ de: { x: 25, y: 0, z: 0 }, para: { x: 40, y: 0, z: 0 }, obstaculos: new Map() });
        expect(r.destino).toEqual({ x: 29, y: 0, z: 0 });
        expect(r.impacto).toBeNull();
    });
    it('estar dentro da casa de saida nao conta como batida', () => {
        const r = calcularArremesso({ de: { x: 5, y: 5, z: 0 }, para: { x: 9, y: 5, z: 0 }, obstaculos: muro(5, 5) });
        expect(r.impacto).toBeNull();
        expect(r.destino.x).toBe(9);
    });
    it('por cima da casa de saida e descendo sobre ela: cai no topo', () => {
        const r = calcularArremesso({ de: { x: 5, y: 5, z: 30 }, para: { x: 5, y: 5, z: 0 }, obstaculos: muro(5, 5, 6) });
        expect(r.destino).toEqual({ x: 5, y: 5, z: 6 });
        expect(r.impacto?.tipo).toBe('obstaculo');
    });
    it('sem movimento: nada acontece', () => {
        const r = calcularArremesso({ de: { x: 2, y: 2, z: 0 }, para: { x: 2, y: 2, z: 0 }, obstaculos: muro(2, 2) });
        expect(r).toEqual({ destino: { x: 2, y: 2, z: 0 }, casas: [], impacto: null, atravessou: [], destruidas: [], pctTotal: 0 });
    });
    it('teto de 60% no chao e no obstaculo', () => {
        const chao = calcularArremesso({ de: { x: 0, y: 0, z: 300 }, para: { x: 0, y: 0, z: 0 }, obstaculos: new Map() });
        expect(chao.impacto.pct).toBe(DANO_IMPACTO_MAXIMO);
        const parede = calcularArremesso({ de: { x: 0, y: 0, z: 0 }, para: { x: 29, y: 29, z: 400 }, obstaculos: muro(1, 1, 1000) });
        expect(parede.impacto.pct).toBe(DANO_IMPACTO_MAXIMO);
        expect(DANO_IMPACTO_MAXIMO).toBe(60);
    });
    it('escala invalida e obstaculos ausentes nao quebram', () => {
        const r = calcularArremesso({ de: { x: 0, y: 0 }, para: { x: 3, y: 0, z: 0 }, escala: 'abc' });
        expect(r.destino).toEqual({ x: 3, y: 0, z: 0 });
    });
});

describe('marcasDaRespostaIA', () => {
    const json = (lista) => JSON.stringify({ obstaculos: lista });
    const predio = { tipo: 'duro', nome: 'Prédio', altura: 15, caixa: [0, 0, 100, 100] }; // 3x3 casas

    it('le JSON com texto em volta', () => {
        const m = marcasDaRespostaIA('Claro! Aqui está:\n```json\n' + json([predio]) + '\n```\nBoa luta.');
        expect(Object.keys(m)).toHaveLength(9);
        expect(m['0_0']).toEqual({ t: 'duro', h: 15, n: 'Prédio' });
    });
    it('caixa e [ymin, xmin, ymax, xmax]', () => {
        const m = marcasDaRespostaIA(json([{ tipo: 'leve', caixa: [0, 500, 34, 600] }]));
        expect(Object.keys(m).sort()).toEqual(['15_0', '16_0', '17_0']);
    });
    it('caixa minuscula ainda marca uma casa', () => {
        expect(Object.keys(marcasDaRespostaIA(json([{ tipo: 'leve', caixa: [500, 500, 505, 505] }])))).toEqual(['15_15']);
    });
    it('"médio" com acento e aceito, altura ausente usa a da classe', () => {
        expect(marcasDaRespostaIA(json([{ tipo: 'Médio', caixa: [0, 0, 34, 34] }]))['0_0']).toEqual({ t: 'medio', h: 8 });
    });
    it('ignora caixa gigante, tipo invalido e caixa malformada, mantendo o resto', () => {
        const m = marcasDaRespostaIA(json([
            { tipo: 'duro', caixa: [0, 0, 1000, 1000] }, { tipo: 'agua', caixa: [200, 200, 300, 300] },
            { tipo: 'duro', caixa: [1, 2, 3] }, { tipo: 'duro', caixa: [300, 300, 200, 200] }, null, predio,
        ]));
        expect(Object.keys(m)).toHaveLength(9);
    });
    it.each([
        ['caixa gigante sozinha', json([{ tipo: 'duro', caixa: [0, 0, 1000, 1000] }])],
        ['tipo invalido sozinho', json([{ tipo: 'lava', caixa: [0, 0, 100, 100] }])],
        ['lista vazia', json([])],
        ['texto vazio', ''],
        ['null', null],
        ['sem JSON', 'não vi nada'],
        ['JSON sem a chave', '{"outra":1}'],
    ])('%s -> Error', (_, texto) => {
        expect(() => marcasDaRespostaIA(texto)).toThrow(Error);
    });
});

// Voo horizontal na linha y=5, saindo de x=0, com `n` casas de força.
const voarReto = (obstaculos, n, quebrar = true) => calcularArremesso({ de: { x: 0, y: 5, z: 0 }, para: { x: n, y: 5, z: 0 }, obstaculos, quebrar });
const estruturas = (...lista) => new Map(lista.map(([x, classe, extra = {}]) => [chaveCasa(x, 5), { classe, nome: `Bloco ${x}`, altura: 20, ...extra }]));

describe('calcularArremesso com destruição (quebrar: true)', () => {
    it.each([['leve', 5, 3, 5], ['medio', 8, 6, 10], ['duro', 12, 10, 15]])('atravessa %s com %i casas de voo; o voo encurta em %i', (classe, n, forca, dano) => {
        const r = voarReto(estruturas([2, classe]), n);
        expect(r.impacto).toBeNull();
        expect(r.atravessou).toEqual([{ nome: 'Bloco 2', classe, pct: dano }]);
        expect(r.destruidas).toEqual([{ x: 2, y: 5 }]);
        expect(r.destino).toEqual({ x: n - forca, y: 5, z: 0 });
        expect(r.pctTotal).toBe(dano);
    });
    it.each([['leve', 4], ['medio', 7], ['duro', 11]])('não atravessa %s com só %i casas de voo: bate e para antes', (classe, n) => {
        const r = voarReto(estruturas([2, classe]), n);
        expect(r.impacto).toMatchObject({ tipo: 'obstaculo', classe, casa: { x: 2, y: 5 } });
        expect(r.atravessou).toEqual([]);
        expect(r.destruidas).toEqual([]);
        expect(r.destino.x).toBe(1);
        expect(r.pctTotal).toBe(r.impacto.pct);
    });
    it('atravessa várias em sequência, na ordem', () => {
        const r = voarReto(estruturas([2, 'leve'], [5, 'medio']), 20);
        expect(r.atravessou.map(a => a.nome)).toEqual(['Bloco 2', 'Bloco 5']);
        expect(r.destruidas).toEqual([{ x: 2, y: 5 }, { x: 5, y: 5 }]);
        expect(r.destino.x).toBe(20 - 3 - 6);
        expect(r.pctTotal).toBe(15);
        expect(r.impacto).toBeNull();
    });
    it('atravessa duas e bate na terceira: pctTotal soma tudo', () => {
        const r = voarReto(estruturas([2, 'leve'], [5, 'medio'], [8, 'duro']), 20);
        expect(r.atravessou).toHaveLength(2);
        expect(r.impacto).toMatchObject({ nome: 'Bloco 8', casa: { x: 8, y: 5 } });
        expect(r.destino.x).toBe(7);
        expect(r.pctTotal).toBe(5 + 10 + r.impacto.pct);
    });
    it('estrutura de várias casas custa força e dano uma vez só, e todas as casas são destruídas', () => {
        const bloco = { classe: 'leve', nome: 'Galpão', altura: 20 };
        const r = voarReto(new Map([2, 3, 4].map(x => [chaveCasa(x, 5), bloco])), 12);
        expect(r.atravessou).toEqual([{ nome: 'Galpão', classe: 'leve', pct: 5 }]);
        expect(r.destruidas).toEqual([{ x: 2, y: 5 }, { x: 3, y: 5 }, { x: 4, y: 5 }]);
        expect(r.destino.x).toBe(9);
    });
    it('duas estruturas iguais separadas por um vão custam duas vezes', () => {
        const bloco = { classe: 'leve', nome: 'Árvore', altura: 20 };
        const r = voarReto(new Map([2, 4].map(x => [chaveCasa(x, 5), bloco])), 12);
        expect(r.atravessou).toHaveLength(2);
        expect(r.destino.x).toBe(6);
    });
    it('sem força para ir além, termina nos escombros', () => {
        const r = voarReto(estruturas([2, 'leve']), 5);
        expect(r.destino).toEqual({ x: 2, y: 5, z: 0 });
        expect(r.destruidas).toContainEqual({ x: 2, y: 5 });
        expect(r.casas.at(-1)).toEqual([2, 5]);
    });
    it('indestrutível bloqueia mesmo com força de sobra', () => {
        const r = voarReto(estruturas([2, 'duro', { indestrutivel: true }]), 25);
        expect(r.impacto?.casa).toEqual({ x: 2, y: 5 });
        expect(r.atravessou).toEqual([]);
        expect(r.destruidas).toEqual([]);
    });
    it('montanha do cenário pronto é marcada como indestrutível', () => {
        const todos = [...obstaculosAutomaticos({ fundo: { bioma: 'montanhas', semente: 5, detalhe: 'simples' } }).values()];
        const montanhas = todos.filter(o => o.nome === 'Montanha');
        expect(montanhas.length).toBeGreaterThan(0);
        montanhas.forEach(m => expect(m.indestrutivel).toBe(true));
        todos.filter(o => o.nome !== 'Montanha').forEach(o => expect(o.indestrutivel).toBeUndefined());
    });
    it('pctTotal tem teto de 80%', () => {
        const obstaculos = estruturas(...[2, 4, 6, 8, 10, 12].map(x => [x, 'duro', { altura: 1000 }]));
        const r = calcularArremesso({ de: { x: 0, y: 5, z: 0 }, para: { x: 29, y: 5, z: 300 }, obstaculos, quebrar: true });
        expect(r.atravessou).toHaveLength(6);
        expect(r.atravessou.reduce((s, a) => s + a.pct, 0)).toBe(90);
        expect(r.pctTotal).toBe(DANO_TOTAL_MAXIMO);
        expect(DANO_TOTAL_MAXIMO).toBe(80);
    });
    it('queda quebra o telhado e termina no chão, entre os escombros', () => {
        const r = calcularArremesso({ de: { x: 5, y: 5, z: 60 }, para: { x: 5, y: 5, z: 0 }, obstaculos: muro(5, 5, 6, 'leve'), quebrar: true });
        expect(r.atravessou).toEqual([{ nome: 'Muro', classe: 'leve', pct: 5 }]);
        expect(r.destruidas).toEqual([{ x: 5, y: 5 }]);
        expect(r.destino).toEqual({ x: 5, y: 5, z: 0 });
        // Depois do telhado ele ainda cai alguns metros: o chão machuca.
        expect(r.impacto?.tipo).toBe('chao');
        expect(r.pctTotal).toBe(5 + r.impacto.pct);
    });
    it('fileira longa de estruturas iguais cobra mais de uma quebra', () => {
        const arvore = { classe: 'leve', nome: 'Árvore', altura: 6 };
        const fileira = new Map(Array.from({ length: 8 }, (_, i) => [chaveCasa(i + 2, 5), arvore]));
        const r = calcularArremesso({ de: { x: 0, y: 5, z: 0 }, para: { x: 25, y: 5, z: 0 }, obstaculos: fileira, quebrar: true });
        expect(r.atravessou).toHaveLength(2);
        expect(r.destruidas).toHaveLength(8);
    });
    it('queda sem força para o telhado: para em cima dele', () => {
        const r = calcularArremesso({ de: { x: 5, y: 5, z: 60 }, para: { x: 5, y: 5, z: 0 }, obstaculos: muro(5, 5, 6, 'medio'), quebrar: true });
        expect(r.destino).toEqual({ x: 5, y: 5, z: 6 });
        expect(r.impacto?.tipo).toBe('obstaculo');
        expect(r.destruidas).toEqual([]);
    });
    it('força que acaba por cima de uma estrutura inteira deixa o personagem no topo dela, não dentro', () => {
        // Quebra a torre no começo e a força acaba quando está a ~3m, sobre um bloco inteiro de 2m.
        const bloco = { classe: 'duro', nome: 'Bloco baixo', altura: 2 };
        const obstaculos = new Map([[chaveCasa(2, 5), { classe: 'leve', nome: 'Torre', altura: 100 }], [chaveCasa(17, 5), bloco], [chaveCasa(18, 5), bloco]]);
        const r = calcularArremesso({ de: { x: 0, y: 5, z: 30 }, para: { x: 20, y: 5, z: 0 }, obstaculos, quebrar: true });
        expect(r.atravessou.map(a => a.nome)).toEqual(['Torre']);
        expect(r.destruidas).toEqual([{ x: 2, y: 5 }]);
        expect([17, 18]).toContain(r.destino.x);
        expect(r.destino.z).toBe(2);
    });
    it.each([[undefined], [false]])('quebrar=%j: bate como antes, nada é destruído', (quebrar) => {
        const r = calcularArremesso({ de: { x: 0, y: 5, z: 0 }, para: { x: 20, y: 5, z: 0 }, obstaculos: estruturas([2, 'leve']), quebrar });
        expect(r.impacto).toMatchObject({ casa: { x: 2, y: 5 } });
        expect(r.destino.x).toBe(1);
        expect(r.atravessou).toEqual([]);
        expect(r.destruidas).toEqual([]);
        expect(r.pctTotal).toBe(r.impacto.pct);
    });
});

describe('aplicarDestruicao / consertarEscombros', () => {
    it('guarda a marca anterior em `antes`, sem mutar a original', () => {
        const marcas = { '1_1': { t: 'duro', h: 15, n: 'Muralha' }, '9_9': { t: 'leve', h: 6 } };
        const copia = JSON.parse(JSON.stringify(marcas));
        const novo = aplicarDestruicao(marcas, [{ x: 1, y: 1 }, { x: 2, y: 2 }]);
        expect(novo).toEqual({ '1_1': { t: ESCOMBROS, antes: copia['1_1'] }, '2_2': { t: ESCOMBROS }, '9_9': copia['9_9'] });
        expect(marcas).toEqual(copia);
    });
    it('destruir de novo preserva o `antes` original', () => {
        const uma = aplicarDestruicao({ '1_1': { t: 'medio', h: 8 } }, [{ x: 1, y: 1 }]);
        expect(aplicarDestruicao(uma, [{ x: 1, y: 1 }])).toEqual(uma);
    });
    it('consertar restaura a marca manual e remove o entulho sem `antes`', () => {
        const marcas = { '1_1': { t: 'duro', h: 15 }, '3_3': { t: SEM_OBSTACULO } };
        const destruido = aplicarDestruicao(marcas, [{ x: 1, y: 1 }, { x: 2, y: 2 }]);
        expect(consertarEscombros(destruido)).toEqual(marcas);
    });
    it('entradas vazias', () => {
        expect(aplicarDestruicao(undefined, undefined)).toEqual({});
        expect(aplicarDestruicao(null, [])).toEqual({});
        expect(consertarEscombros(undefined)).toEqual({});
    });
    it('obstaculosDaCena ignora escombros, inclusive sobre obstáculo automático', () => {
        const [x, y] = umaCasaAutomatica();
        const chave = chaveCasa(x, y);
        const destruida = { ...CIDADE, obstaculos: aplicarDestruicao({ '0_0': { t: 'duro', h: 5 } }, [{ x, y }, { x: 0, y: 0 }]) };
        const m = obstaculosDaCena(destruida);
        expect(m.has(chave)).toBe(false);
        expect(m.has('0_0')).toBe(false);
        expect(obstaculosDaCena({ ...CIDADE, obstaculos: consertarEscombros(destruida.obstaculos) }).has(chave)).toBe(true);
    });
});
