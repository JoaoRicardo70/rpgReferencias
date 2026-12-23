// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { limitarPercCusto, getMargemCusto } from './custoPoder';
import { normalizarDadoPorCusto, dadosPorCustoExtra, resumirFormulaDeDano, LIMITES_DANO_DADOS, dadosExtraDaFonte } from './danoDados';
import { custoDoGolpe, montarHabilidadesDoGolpe } from './configGolpe';
import { calcularDano } from './engine';
import { montarAtaqueSalvo, resolverAtaqueSalvo } from './ataquesSalvos';
import { aplicarConfigNaTecnica } from './opcoesGolpe';
import { blocosDaTecnica } from './fichaTecnica';
import { normalizarPoder, normalizarMagia } from './sextaFeiraCriacao';
import { prepararTecnicaImportada } from './importadorTecnicas';
import { prepararItemImportado } from './importadorIA';

const poder = (extra = {}) => ({ id: 'p1', nome: 'Golpe', ativa: true, dadosQtd: 2, dadosFaces: 6, custoPercentual: 10, custoPercentualMax: 30, ...extra });
const tecnica = (extra = {}) => ({ id: 'm1', nome: 'Bola', equipado: true, elemento: 'Neutro', custoValor: 10, custoValorMax: 30, ...extra });
const FICHA = { mana: { atual: 1000 } };
const POR_ENERGIA = { dado: '1d10', cada: 1 };

describe('limitarPercCusto', () => {
    const h = { custoPercentual: 10, custoPercentualMax: 30 };
    it.each([[20, 20], [10, 10], [30, 30], [5, 10], [-4, 10], [99, 30], ['25', 25], ['25,5', 25], [' 15 ', 15], [12.5, 12.5]])('%j -> %j', (v, esp) => expect(limitarPercCusto(h, v)).toBe(esp));
    it.each([[undefined], [null], [''], ['abc'], [NaN], [Infinity], [-Infinity], [{}], [[]], ['1e999']])('invalido %j -> minimo', (v) => expect(limitarPercCusto(h, v)).toBe(10));
    it('sem Custo maximo vale sempre o minimo; fonte nula vale 0; custoValor das Tecnicas', () => {
        expect(limitarPercCusto({ custoPercentual: 10 }, 50)).toBe(10);
        expect(limitarPercCusto(null, 50)).toBe(0);
        expect(limitarPercCusto({ custoValor: 5, custoValorMax: 9 }, 7)).toBe(7);
        expect(getMargemCusto({ custoValor: 5, custoValorMax: 9 })).toEqual({ min: 5, max: 9 });
    });
    it('maximo menor que o minimo e ignorado', () => expect(limitarPercCusto({ custoPercentual: 10, custoPercentualMax: 4 }, 8)).toBe(10));
});

describe('normalizarDadoPorCusto', () => {
    it('aceita {dado, cada}, texto NdM e {qtd, faces, cada}', () => {
        expect(normalizarDadoPorCusto({ dado: '1d10', cada: 2 })).toEqual({ qtd: 1, faces: 10, cada: 2 });
        expect(normalizarDadoPorCusto({ qtd: 2, faces: 6, cada: '0,5' })).toEqual({ qtd: 2, faces: 6, cada: 0.5 });
        expect(normalizarDadoPorCusto({ dado: ' 3 d 4 ' })).toEqual({ qtd: 3, faces: 4, cada: 1 });
        expect(normalizarDadoPorCusto({ dado: '1d10', cada: '' })).toEqual({ qtd: 1, faces: 10, cada: 1 });
        expect(normalizarDadoPorCusto({ dado: '1d10', cada: null })).toEqual({ qtd: 1, faces: 10, cada: 1 });
    });
    it.each([[undefined], [null], [''], ['1d10'], [5], [true], [[]], [{}], [{ dado: 'lixo' }], [{ dado: '0d6' }], [{ dado: '1d0' }], [{ dado: '1d10', cada: 0 }], [{ dado: '1d10', cada: -1 }],
        [{ dado: '1d10', cada: 0.05 }], [{ dado: '1d10', cada: 101 }], [{ dado: '1d10', cada: 'x' }], [{ dado: '1d10', cada: NaN }], [{ dado: '1d10', cada: Infinity }], [{ dado: { qtd: 1.5, faces: 6 } }]])('invalido %j -> null', (v) => {
        expect(normalizarDadoPorCusto(v)).toBeNull();
    });
    it('limites de cada: 0.1 e 100 valem', () => {
        expect(normalizarDadoPorCusto({ dado: '1d6', cada: 0.1 }).cada).toBe(0.1);
        expect(normalizarDadoPorCusto({ dado: '1d6', cada: 100 }).cada).toBe(100);
    });
});

describe('dadosPorCustoExtra', () => {
    const f = (cada = 1, dado = '1d10') => ({ dadoPorCusto: { dado, cada } });
    it.each([[0, null], [0.9, null], [1, { qtd: 1, faces: 10 }], [1.99, { qtd: 1, faces: 10 }], [15, { qtd: 15, faces: 10 }]])('cada 1, extra %s', (extra, esp) => expect(dadosPorCustoExtra(f(), extra)).toEqual(esp));
    it('passos = floor(extra/cada)', () => {
        expect(dadosPorCustoExtra(f(2), 15)).toEqual({ qtd: 7, faces: 10 });
        expect(dadosPorCustoExtra(f(5, '2d6'), 14)).toEqual({ qtd: 4, faces: 6 });
        expect(dadosPorCustoExtra(f(5, '2d6'), 4.9)).toBeNull();
    });
    it('ponto flutuante: 0.3/0.1 vale 3 passos e 0.7/0.1 vale 7', () => {
        expect(dadosPorCustoExtra(f(0.1), 0.3).qtd).toBe(3);
        expect(dadosPorCustoExtra(f(0.1), 0.7).qtd).toBe(7);
    });
    it('teto de 1000 dados e de dano maximo', () => {
        expect(dadosPorCustoExtra(f(0.1, '20d6'), 100).qtd).toBe(LIMITES_DANO_DADOS.qtdMax);
        expect(dadosPorCustoExtra(f(), 50, 25)).toEqual({ qtd: 2, faces: 10 });
        expect(dadosPorCustoExtra(f(), 50, 9)).toBeNull();
        expect(dadosPorCustoExtra(f(), 50, 0)).toBeNull();
        expect(dadosPorCustoExtra(f(), 50, -10)).toBeNull();
        expect(dadosPorCustoExtra(f(), 50, Infinity).qtd).toBe(50);
    });
    it.each([[undefined], [null], ['x'], [NaN], [-5], [Infinity]])('extra invalido %j nao gera NaN/Infinity', (e) => {
        const r = dadosPorCustoExtra(f(), e);
        if (r) { expect(Number.isFinite(r.qtd)).toBe(true); expect(r.qtd).toBeLessThanOrEqual(1000); } else expect(r).toBeNull();
    });
    it('fonte sem o campo / invalida -> null', () => {
        expect(dadosPorCustoExtra({}, 10)).toBeNull();
        expect(dadosPorCustoExtra(null, 10)).toBeNull();
        expect(dadosPorCustoExtra({ dadoPorCusto: 'lixo' }, 10)).toBeNull();
    });
});

describe('resumirFormulaDeDano com dadoPorCusto', () => {
    it('acrescenta "a cada N% extra" e mantem o resto', () => {
        expect(resumirFormulaDeDano({ dadosQtd: 3, dadosFaces: 8, dadoPorAlvo: '2d6', dadoPorCusto: { dado: '1d10', cada: 2 } })).toBe('3d8 + 2d6 por alvo extra + 1d10 a cada 2% extra');
        expect(resumirFormulaDeDano({ dadoPorCusto: { dado: '1d10' } })).toBe('1d10 a cada 1% extra');
    });
    it('sem o campo o texto e identico ao de antes; invalido e ignorado', () => {
        expect(resumirFormulaDeDano({ dadosQtd: 3, dadosFaces: 8, dadosExtra: [{ qtd: 1, faces: 4 }] })).toBe('3d8 + 1d4');
        expect(resumirFormulaDeDano({ dadosQtd: 1, dadosFaces: 6, dadoPorCusto: 'lixo' })).toBe('1d6');
        expect(resumirFormulaDeDano()).toBe('');
    });
});

describe('custoDoGolpe', () => {
    const p = poder({ dadoPorCusto: POR_ENERGIA });
    it('percCusto dentro da margem: extra, pago e dado', () => {
        expect(custoDoGolpe(FICHA, p, { percCusto: 25 })).toEqual({ extra: 15, pago: 15, dado: { qtd: 15, faces: 10 } });
    });
    it('acima do maximo limita ao maximo; abaixo do minimo vale o minimo', () => {
        expect(custoDoGolpe(FICHA, p, { percCusto: 500 }).extra).toBe(20);
        expect(custoDoGolpe(FICHA, p, { percCusto: 3 })).toEqual({ extra: 0, pago: 0, dado: null });
    });
    it.each([[undefined], [null], [''], ['abc'], [NaN], [Infinity]])('percCusto %j = minimo, sem extra', (v) => {
        expect(custoDoGolpe(FICHA, p, { percCusto: v })).toEqual({ extra: 0, pago: 0, dado: null });
    });
    it('sem cfg, sem ficha e sem campos novos: tudo zero', () => {
        expect(custoDoGolpe(FICHA, poder())).toEqual({ extra: 0, pago: 0, dado: null });
        expect(custoDoGolpe(null, poder(), undefined)).toEqual({ extra: 0, pago: 0, dado: null });
        expect(custoDoGolpe(FICHA, poder({ custoPercentualMax: undefined }), { percCusto: 80 })).toEqual({ extra: 0, pago: 0, dado: null });
    });
    it('energia que a ficha nao tem = sem gasto e sem extra', () => {
        expect(custoDoGolpe({ aura: { atual: 5 } }, p, { percCusto: 30 })).toEqual({ extra: 0, pago: 0, dado: null });
        expect(custoDoGolpe(FICHA, p, { percCusto: 30, energiaCombustao: 'aura' }).extra).toBe(0);
        expect(custoDoGolpe({ aura: { atual: 5 } }, p, { percCusto: 30, energiaCombustao: 'aura' }).extra).toBe(20);
        expect(custoDoGolpe(FICHA, poder({ energiaCombustao: 'livre' }), { percCusto: 30 }).extra).toBe(0);
    });
    it('energia da fonte e usada quando o cfg nao traz', () => {
        expect(custoDoGolpe({ aura: { atual: 5 } }, poder({ energiaCombustao: 'aura' }), { percCusto: 30 }).extra).toBe(20);
    });
    describe('como Poder', () => {
        const fichaPoder = { ...FICHA, combate: { conjuraComoPoder: true } };
        it('nao paga nada, mas o dado rola pelo % do beneficio', () => {
            expect(custoDoGolpe(fichaPoder, p, { comoPoder: true, percComoPoder: 25, percCusto: 12 })).toEqual({ extra: 15, pago: 0, dado: { qtd: 15, faces: 10 } });
        });
        it('percComoPoder vazio vale o maximo da margem', () => {
            expect(custoDoGolpe(fichaPoder, p, { comoPoder: true })).toEqual({ extra: 20, pago: 0, dado: { qtd: 20, faces: 10 } });
        });
        it('sem a capacidade na ficha ou vetada pela habilidade, paga normalmente', () => {
            expect(custoDoGolpe(FICHA, p, { comoPoder: true, percComoPoder: 25, percCusto: 12 }).pago).toBe(2);
            expect(custoDoGolpe(fichaPoder, poder({ ...p, semComoPoder: true }), { comoPoder: true, percCusto: 12 }).pago).toBe(2);
        });
        it('como Poder sem margem (max 0) cai no pagamento normal', () => {
            expect(custoDoGolpe(fichaPoder, poder({ custoPercentual: 0, custoPercentualMax: 0 }), { comoPoder: true })).toEqual({ extra: 0, pago: 0, dado: null });
        });
        it('como Poder rola o dado mesmo se a ficha nao tem a energia', () => {
            expect(custoDoGolpe({ combate: { conjuraComoPoder: true } }, p, { comoPoder: true, percComoPoder: 30 }).dado).toEqual({ qtd: 20, faces: 10 });
        });
    });
    describe('Tecnica respeita o limite de dados do elemento', () => {
        it('Fogo (limite 50): 3d10 ja usa 30, sobram 2 dados de 1d10', () => {
            const t = tecnica({ elemento: 'Fogo', dadosExtraQtd: 3, dadosExtraFaces: 10, dadoPorCusto: POR_ENERGIA });
            expect(custoDoGolpe(FICHA, t, { percCusto: 30 }, { tecnica: true })).toEqual({ extra: 20, pago: 20, dado: { qtd: 2, faces: 10 } });
        });
        it('ja no limite (ou acima): nenhum dado extra, mas a energia continua paga', () => {
            const t = tecnica({ elemento: 'Fogo', dadosExtraQtd: 10, dadosExtraFaces: 10, dadoPorCusto: POR_ENERGIA });
            expect(custoDoGolpe(FICHA, t, { percCusto: 30 }, { tecnica: true })).toEqual({ extra: 20, pago: 20, dado: null });
        });
        it('limiteDados proprio da tecnica vale', () => {
            const t = tecnica({ elemento: 'Fogo', limiteDados: 100, dadosExtraQtd: 3, dadosExtraFaces: 10, dadoPorCusto: POR_ENERGIA });
            expect(custoDoGolpe(FICHA, t, { percCusto: 30 }, { tecnica: true }).dado.qtd).toBe(7);
        });
        it('elemento sem limite nao corta; sem a flag tecnica tambem nao corta', () => {
            const t = tecnica({ elemento: 'Neutro', dadosExtraQtd: 3, dadosExtraFaces: 10, dadoPorCusto: POR_ENERGIA });
            expect(custoDoGolpe(FICHA, t, { percCusto: 30 }, { tecnica: true }).dado.qtd).toBe(20);
            const f = tecnica({ elemento: 'Fogo', dadosExtraQtd: 3, dadosExtraFaces: 10, dadoPorCusto: POR_ENERGIA });
            expect(custoDoGolpe(FICHA, f, { percCusto: 30 }).dado.qtd).toBe(20);
        });
        it('faces do dado por energia maiores que o que sobra: nenhum dado', () => {
            const t = tecnica({ elemento: 'Fogo', dadosExtraQtd: 4, dadosExtraFaces: 12, dadoPorCusto: { dado: '1d4', cada: 1 } });
            expect(custoDoGolpe(FICHA, t, { percCusto: 30 }, { tecnica: true }).dado).toBeNull();
        });
    });
});

describe('montarHabilidadesDoGolpe: fichas SEM os campos novos ficam identicas', () => {
    it('Poder legado: formato exato de antes, sem custoExtra nem dadosExtra', () => {
        const [h] = montarHabilidadesDoGolpe({ ficha: FICHA, poderes: [poder({ custoPercentualMax: undefined })] });
        expect(h).toEqual({
            id: 'p1', nome: 'Golpe', dadosQtd: 2, dadosFaces: 6, custoPercentual: 10, custoPercentualMax: undefined, semComoPoder: false, comoPoder: false, percComoPoder: undefined,
            armaVinculada: '', statusUsados: ['forca'], energiaCombustao: 'mana', efeitos: [], vertente: '', elemento: '',
        });
        expect('custoExtra' in h).toBe(false);
        expect('dadosExtra' in h).toBe(false);
    });
    it('Tecnica legada: formato exato de antes', () => {
        const [h] = montarHabilidadesDoGolpe({ ficha: FICHA, magias: [tecnica({ custoValorMax: undefined, dadosExtraQtd: 3, dadosExtraFaces: 6 })] });
        expect(h).toEqual({
            id: 'm1', nome: 'Bola', dadosQtd: 3, dadosFaces: 6, custoPercentual: 10, custoPercentualMax: undefined, semComoPoder: false, comoPoder: false, percComoPoder: undefined,
            armaVinculada: '', statusUsados: ['inteligencia'], energiaCombustao: 'mana', efeitos: [], vertente: 'magia', elemento: 'Neutro',
        });
        expect('custoExtra' in h).toBe(false);
        expect('dadosExtra' in h).toBe(false);
    });
    it('com margem de Custo mas sem percCusto nem dadoPorCusto: nada muda (paga o minimo)', () => {
        const [h] = montarHabilidadesDoGolpe({ ficha: FICHA, poderes: [poder()] });
        expect('custoExtra' in h).toBe(false);
        expect('dadosExtra' in h).toBe(false);
        expect(h.custoPercentual).toBe(10);
        expect(h.custoPercentualMax).toBe(30);
    });
    it('dadoPorAlvo sozinho continua igual (so dado por alvo, sem Status padrao em fonte sem dano)', () => {
        const [h] = montarHabilidadesDoGolpe({ ficha: FICHA, poderes: [poder({ dadosQtd: 0, dadoPorAlvo: '2d6' })], atingidos: 3 });
        expect(h.dadosExtra).toEqual([{ qtd: 4, faces: 6 }]);
        expect(h.statusUsados).toEqual([]);
    });
    it('Poder sem dano, sem dado por alvo/custo mantem Forca padrao', () => {
        const [h] = montarHabilidadesDoGolpe({ ficha: FICHA, poderes: [poder({ dadosQtd: 0 })] });
        expect(h.statusUsados).toEqual(['forca']);
    });
    it('ficha vazia ou sem energias nao quebra', () => {
        expect(() => montarHabilidadesDoGolpe({ ficha: {}, poderes: [poder({ dadoPorCusto: POR_ENERGIA })], magias: [tecnica({ dadoPorCusto: POR_ENERGIA })], skillCfg: { p1: { percCusto: 30 }, m1: { percCusto: 30 } } })).not.toThrow();
    });
});

describe('montarHabilidadesDoGolpe: custoExtra e dadosExtra', () => {
    const cfg = (id, percCusto) => ({ [id]: { percCusto } });
    it('Poder: custoExtra = pago e o dado entra em dadosExtra', () => {
        const [h] = montarHabilidadesDoGolpe({ ficha: FICHA, poderes: [poder({ dadoPorCusto: POR_ENERGIA })], skillCfg: cfg('p1', 25) });
        expect(h.custoExtra).toBe(15);
        expect(h.dadosExtra).toEqual([{ qtd: 15, faces: 10 }]);
        expect(h.dadosQtd).toBe(2);
        expect(h.statusUsados).toEqual(['forca']);
        expect(h.custoPercentual).toBe(10);
    });
    it('Poder com % maior que o maximo: custoExtra no maximo', () => {
        const [h] = montarHabilidadesDoGolpe({ ficha: FICHA, poderes: [poder()], skillCfg: cfg('p1', 999) });
        expect(h.custoExtra).toBe(20);
        expect('dadosExtra' in h).toBe(false);
    });
    it('Poder: ordem dos dados = por alvo, por energia, proprios, reutilizacao', () => {
        const p = poder({ dadoPorAlvo: '1d4', dadoPorCusto: POR_ENERGIA, dadosExtra: [{ qtd: 5, faces: 8 }] });
        const [h] = montarHabilidadesDoGolpe({ ficha: FICHA, poderes: [p], skillCfg: cfg('p1', 20), atingidos: 3,
            dadosExtraDoPoder: (x) => [...x.dadosExtra, { qtd: 9, faces: 12 }] });
        expect(h.dadosExtra).toEqual([{ qtd: 2, faces: 4 }, { qtd: 10, faces: 10 }, { qtd: 5, faces: 8 }, { qtd: 9, faces: 12 }]);
    });
    it('os 8 tipos proprios + por alvo + por energia + reuso cabem inteiros (nenhum e descartado)', () => {
        const proprios = [2, 3, 4, 5, 6, 7, 8, 9].map(f => ({ qtd: 1, faces: f }));
        const p = poder({ dadoPorAlvo: '1d4', dadoPorCusto: POR_ENERGIA, dadosExtra: proprios });
        const [h] = montarHabilidadesDoGolpe({ ficha: FICHA, poderes: [p], skillCfg: cfg('p1', 20), atingidos: 2, dadosExtraDoPoder: (x) => [...x.dadosExtra, { qtd: 1, faces: 100 }] });
        expect(h.dadosExtra.length).toBe(11);
        expect(dadosExtraDaFonte(h).length).toBe(11);
        proprios.forEach(d => expect(dadosExtraDaFonte(h)).toContainEqual(d));
        expect(dadosExtraDaFonte(h)).toContainEqual({ qtd: 1, faces: 100 });
    });
    it('Poder sem dano proprio: so o dado por energia rola, sem Status padrao', () => {
        const [h] = montarHabilidadesDoGolpe({ ficha: FICHA, poderes: [poder({ dadosQtd: 0, dadoPorCusto: POR_ENERGIA })], skillCfg: cfg('p1', 14) });
        expect(h.dadosExtra).toEqual([{ qtd: 4, faces: 10 }]);
        expect(h.statusUsados).toEqual([]);
    });
    it('Poder sem dano proprio mas com Status escolhido na cfg: ainda sem Status (so dado condicional)', () => {
        const [h] = montarHabilidadesDoGolpe({ ficha: FICHA, poderes: [poder({ dadosQtd: 0, dadoPorCusto: POR_ENERGIA })], skillCfg: { p1: { percCusto: 14, statusUsados: ['carisma'] } } });
        expect(h.statusUsados).toEqual([]);
    });
    it('fonte sem dano proprio mas COM fatores: sem Forca implicita, fatores e dado mantidos', () => {
        const [h] = montarHabilidadesDoGolpe({ ficha: FICHA, poderes: [poder({ dadosQtd: 0, statusFatores: { destreza: 3 }, dadoPorCusto: POR_ENERGIA })], skillCfg: cfg('p1', 14) });
        expect(h.statusFatores).toEqual({ destreza: 3 });
        expect(h.statusUsados).toEqual([]);
        expect(h.dadosExtra).toEqual([{ qtd: 4, faces: 10 }]);
    });
    it('fonte sem dano proprio COM dados extras proprios nao perde o Status padrao', () => {
        const [h] = montarHabilidadesDoGolpe({ ficha: FICHA, poderes: [poder({ dadosQtd: 0, dadosExtra: [{ qtd: 2, faces: 6 }], dadoPorCusto: POR_ENERGIA })], skillCfg: cfg('p1', 14) });
        expect(h.statusUsados).toEqual(['forca']);
    });
    it('sem energia extra (percCusto no minimo) o dado nao entra', () => {
        const [h] = montarHabilidadesDoGolpe({ ficha: FICHA, poderes: [poder({ dadosQtd: 0, dadoPorCusto: POR_ENERGIA })], skillCfg: cfg('p1', 10) });
        expect('dadosExtra' in h).toBe(false);
        expect('custoExtra' in h).toBe(false);
        expect(h.statusUsados).toEqual(['forca']);
    });
    it('Tecnica: custoExtra e dado; respeita o limite do elemento; Status padrao so some sem dano proprio', () => {
        const t = tecnica({ elemento: 'Fogo', dadosExtraQtd: 3, dadosExtraFaces: 10, dadoPorCusto: POR_ENERGIA });
        const [h] = montarHabilidadesDoGolpe({ ficha: FICHA, magias: [t], skillCfg: cfg('m1', 30) });
        expect(h.custoExtra).toBe(20);
        expect(h.dadosExtra).toEqual([{ qtd: 2, faces: 10 }]);
        expect(h.dadosQtd).toBe(3);
        expect(h.statusUsados).toEqual(['inteligencia']);
        const [s] = montarHabilidadesDoGolpe({ ficha: FICHA, magias: [tecnica({ dadoPorCusto: POR_ENERGIA })], skillCfg: cfg('m1', 30) });
        expect(s.dadosQtd).toBe(0);
        expect(s.statusUsados).toEqual([]);
        expect(s.dadosExtra).toEqual([{ qtd: 20, faces: 10 }]);
    });
    it('Tecnica no limite: sem dado extra, mas o custo extra e pago', () => {
        const t = tecnica({ elemento: 'Fogo', dadosExtraQtd: 5, dadosExtraFaces: 10, dadoPorCusto: POR_ENERGIA });
        const [h] = montarHabilidadesDoGolpe({ ficha: FICHA, magias: [t], skillCfg: cfg('m1', 30) });
        expect(h.custoExtra).toBe(20);
        expect('dadosExtra' in h).toBe(false);
    });
    it('energia que a ficha nao tem: sem custoExtra e sem dado', () => {
        const [h] = montarHabilidadesDoGolpe({ ficha: { aura: { atual: 1 } }, poderes: [poder({ dadoPorCusto: POR_ENERGIA })], skillCfg: cfg('p1', 30) });
        expect('custoExtra' in h).toBe(false);
        expect('dadosExtra' in h).toBe(false);
    });
    it('como Poder: nao paga (sem custoExtra) mas rola o dado', () => {
        const ficha = { ...FICHA, combate: { conjuraComoPoder: true } };
        const [h] = montarHabilidadesDoGolpe({ ficha, poderes: [poder({ dadoPorCusto: POR_ENERGIA })], skillCfg: { p1: { comoPoder: true, percComoPoder: 18 } } });
        expect('custoExtra' in h).toBe(false);
        expect(h.dadosExtra).toEqual([{ qtd: 8, faces: 10 }]);
        expect(h.comoPoder).toBe(true);
    });
    it('Area: o custoExtra e o dado por energia nao dependem do numero de atingidos (sem cobranca dupla)', () => {
        const p = poder({ dadoPorCusto: POR_ENERGIA });
        const ref = montarHabilidadesDoGolpe({ ficha: FICHA, poderes: [p], skillCfg: cfg('p1', 25), atingidos: 0 })[0];
        [1, 2, 7, 1000].forEach((n) => {
            const h = montarHabilidadesDoGolpe({ ficha: FICHA, poderes: [p], skillCfg: cfg('p1', 25), atingidos: n })[0];
            expect(h.custoExtra).toBe(ref.custoExtra);
            expect(h.dadosExtra).toContainEqual({ qtd: 15, faces: 10 });
        });
    });
    it('nenhum campo sai undefined/NaN/Infinity com entradas ruins', () => {
        const entradas = [undefined, null, '', 'x', NaN, Infinity, -Infinity, -5, 1e9, {}, []];
        entradas.forEach((v) => {
            const p = poder({ dadoPorCusto: POR_ENERGIA, custoPercentualMax: 30 });
            const [h] = montarHabilidadesDoGolpe({ ficha: FICHA, poderes: [p], skillCfg: cfg('p1', v) });
            if ('custoExtra' in h) expect(Number.isFinite(h.custoExtra)).toBe(true);
            (h.dadosExtra || []).forEach(d => { expect(Number.isFinite(d.qtd)).toBe(true); expect(Number.isFinite(d.faces)).toBe(true); });
        });
    });
    it('Poder e Tecnica juntos: cada um cobra o seu', () => {
        const r = montarHabilidadesDoGolpe({ ficha: FICHA, poderes: [poder({ dadoPorCusto: POR_ENERGIA })], magias: [tecnica({ dadoPorCusto: POR_ENERGIA })], skillCfg: { p1: { percCusto: 20 }, m1: { percCusto: 15 } } });
        expect(r.map(x => x.custoExtra)).toEqual([10, 5]);
    });
});

describe('calcularDano com custoExtra', () => {
    let rnd;
    beforeEach(() => { rnd = vi.spyOn(Math, 'random').mockReturnValue(0.5); });
    afterEach(() => { rnd.mockRestore(); });
    const atributo = (nome, base) => ({ base, nome, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', reducaoCusto: 0, regeneracao: 0 });
    const ficha = (extra = {}) => ({
        forca: atributo('Forca', 100000), inteligencia: atributo('Inteligencia', 50000),
        mana: { ...atributo('Mana', 100), atual: 100000 }, aura: { ...atributo('Aura', 100), atual: 100000 }, chakra: { ...atributo('Chakra', 100), atual: 100000 },
        dano: { base: 0, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mPotencial: 1, mUnico: '1.0' },
        poderes: [], inventario: [], ataquesElementais: [], ...extra,
    });
    const hab = (extra = {}) => ({ id: 'p1', nome: 'Golpe', dadosQtd: 4, dadosFaces: 10, custoPercentual: 10, armaVinculada: '', statusUsados: ['forca'], energiaCombustao: 'mana', efeitos: [], vertente: '', elemento: '', ...extra });
    const calc = (habs, f = ficha()) => calcularDano({ minhaFicha: f, configArma: { statusUsados: ['forca'], energiaCombustao: 'mana', percEnergia: 0 }, configHabilidades: habs, itensEquipados: [], isCriticoNormal: false, isCriticoFatal: false });
    const dreno = (r, k = 'mana') => ((r.drenos || []).find(d => d.key === k) || { valor: 0 }).valor;

    it('custoExtra soma ao custo base: 10% + 20% drena igual a 30%', () => {
        const base = dreno(calc([hab({ custoPercentual: 30 })]));
        const dez = dreno(calc([hab()]));
        const extra = dreno(calc([hab({ custoExtra: 20 })]));
        expect(base).toBeGreaterThan(0);
        expect(dez).toBeLessThan(base);
        expect(extra).toBe(base);
    });
    it('sem custoExtra o resultado e IDENTICO ao de antes (campo ausente, 0, undefined, NaN, negativo, null, vazio)', () => {
        const ref = calc([hab()]);
        [{}, { custoExtra: 0 }, { custoExtra: undefined }, { custoExtra: NaN }, { custoExtra: -5 }, { custoExtra: null }, { custoExtra: '' }].forEach((e) => {
            const r = calc([hab(e)]);
            expect(r.drenos).toEqual(ref.drenos);
            expect(r.dano).toBe(ref.dano);
            expect(r.custoPoderBruto).toBe(ref.custoPoderBruto);
            expect(r.detalheEnergia).toBe(ref.detalheEnergia);
        });
    });
    it('custoExtra entra no Poder do golpe (custoPoderBruto) igual a pagar o total', () => {
        const a = calc([hab()]);
        const b = calc([hab({ custoExtra: 20 })]);
        expect(b.custoPoderBruto).toBeGreaterThan(a.custoPoderBruto);
        expect(b.custoPoderBruto).toBe(calc([hab({ custoPercentual: 30 })]).custoPoderBruto);
    });
    it('custoExtra nao altera o dano rolado (so os dados extras alteram)', () => {
        expect(calc([hab({ custoExtra: 20 })]).dano).toBe(calc([hab()]).dano);
        const comDado = calc([hab({ custoExtra: 20, dadosExtra: [{ qtd: 20, faces: 10 }] })]);
        expect(comDado.dano).toBe(calc([hab()]).dano + 20 * 6);
    });
    it('o dado por energia aparece na rolagem do resultado', () => {
        const r = calc([hab({ custoExtra: 3, dadosExtra: [{ qtd: 3, faces: 12 }] })]);
        const texto = JSON.stringify(r);
        expect(texto).toMatch(/3d12/);
        expect(texto).toMatch(/4d10/);
    });
    it('erro "Sem MANA suficiente" considera o extra', () => {
        const f = ficha();
        const total = dreno(calc([hab({ custoExtra: 20 })]));
        const cabeBase = dreno(calc([hab()]));
        f.mana.atual = cabeBase;
        const r = calc([hab({ custoExtra: 20 })], f);
        expect(r.erro).toMatch(/Sem MANA suficiente/);
        expect(r.erro).toContain(total.toLocaleString('pt-BR'));
        expect(calc([hab()], f).erro).toBeUndefined();
        f.mana.atual = total;
        expect(calc([hab({ custoExtra: 20 })], f).erro).toBeUndefined();
    });
    it('custoExtra com custoPercentual 0 (sem Custo base) tambem cobra', () => {
        const r = calc([hab({ custoPercentual: 0, custoExtra: 15 })]);
        expect(dreno(r)).toBe(dreno(calc([hab({ custoPercentual: 15 })])));
    });
    it('Elemental Inato: o minimo e gratis, o extra e pago', () => {
        const inato = calc([hab({ vertente: 'elemental', elemento: 'Fogo' })]);
        expect(inato.drenos).toEqual([]);
        const r = calc([hab({ vertente: 'elemental', elemento: 'Fogo', custoExtra: 20 })]);
        expect(dreno(r)).toBe(dreno(calc([hab({ custoPercentual: 20 })])));
        expect(JSON.stringify(r)).toMatch(/Inato/);
    });
    it('Como Poder (hab.comoPoder) sem custoExtra: nada drenado', () => {
        const f = ficha({ combate: { conjuraComoPoder: true } });
        const r = calc([hab({ custoPercentualMax: 30, comoPoder: true, percComoPoder: 25 })], f);
        expect(r.drenos).toEqual([]);
    });
    it('energia extra em outra energia (aura) drena aura e nao mana', () => {
        const r = calc([hab({ energiaCombustao: 'aura', custoPercentual: 0, custoExtra: 10 })]);
        expect(dreno(r, 'aura')).toBeGreaterThan(0);
        expect(dreno(r, 'mana')).toBe(0);
    });
    it('Reducao de Custo da ficha se aplica ao extra', () => {
        const f = ficha(); f.mana.reducaoCusto = 50;
        const sem = dreno(calc([hab({ custoPercentual: 0, custoExtra: 20 })]));
        const com = dreno(calc([hab({ custoPercentual: 0, custoExtra: 20 })], f));
        expect(com).toBe(Math.floor(sem / 2));
    });
    it('Area com varios alvos: mais atingidos nao mudam o dreno nem o Poder do golpe, so o dano', () => {
        const p = poder({ dadosQtd: 4, dadosFaces: 10, dadoPorAlvo: '1d4', dadoPorCusto: POR_ENERGIA });
        const dos = (n) => calc(montarHabilidadesDoGolpe({ ficha: ficha(), poderes: [p], skillCfg: { p1: { percCusto: 25 } }, atingidos: n }));
        const um = dos(1); const cinco = dos(5);
        expect(cinco.drenos).toEqual(um.drenos);
        expect(cinco.custoPoderBruto).toBe(um.custoPoderBruto);
        expect(cinco.dano).toBeGreaterThan(um.dano);
    });
    it('golpe completo ponta a ponta: percCusto 25 de margem 10..30 drena como 25%', () => {
        const p = poder({ dadoPorCusto: POR_ENERGIA });
        const r = calc(montarHabilidadesDoGolpe({ ficha: ficha(), poderes: [p], skillCfg: { p1: { percCusto: 25 } } }));
        expect(dreno(r)).toBe(dreno(calc([hab({ custoPercentual: 25 })])));
        expect(JSON.stringify(r)).toMatch(/15d10/);
        expect(Number.isFinite(r.dano)).toBe(true);
        expect(Number.isFinite(r.custoPoderBruto)).toBe(true);
    });
    it('golpe legado ponta a ponta (sem campos novos) drena so o Custo cadastrado', () => {
        const p = poder({ custoPercentualMax: undefined });
        const r = calc(montarHabilidadesDoGolpe({ ficha: ficha(), poderes: [p], skillCfg: {} }));
        expect(r.drenos).toEqual(calc([hab()]).drenos);
    });
    it('Tecnica ponta a ponta: custo extra, dado e limite do elemento', () => {
        const t = tecnica({ elemento: 'Fogo', dadosExtraQtd: 3, dadosExtraFaces: 10, dadoPorCusto: POR_ENERGIA, custoValor: 5, custoValorMax: 25 });
        const r = calc(montarHabilidadesDoGolpe({ ficha: ficha(), magias: [t], skillCfg: { m1: { percCusto: 25 } } }));
        const txt = JSON.stringify(r);
        expect(txt).toMatch(/3d10/);
        expect(txt).toMatch(/2d10/);
        expect(dreno(r)).toBe(dreno(calc([hab({ custoPercentual: 25 })])));
    });
});

describe('ataques salvos, opcoes do Mapa preservam percCusto', () => {
    it('montarAtaqueSalvo guarda percCusto so quando definido', () => {
        const s = montarAtaqueSalvo({ nome: 'X', poderesAtivos: [{ id: 'p1' }], magiasOfensivas: [{ id: 'm1' }], skillConfigs: { p1: { percCusto: 20 }, m1: {} }, agora: 1 });
        expect(s.config.skillConfigs.p1.percCusto).toBe(20);
        expect('percCusto' in s.config.skillConfigs.m1).toBe(false);
        expect(Object.keys(s.config.skillConfigs.m1).sort()).toEqual(['comoPoder', 'energiaCombustao', 'percComoPoder', 'statusUsados']);
        const r = resolverAtaqueSalvo(s, { poderesAtivos: [{ id: 'p1' }], magiasOfensivas: [{ id: 'm1' }] });
        expect(r.skillConfigs.p1.percCusto).toBe(20);
        expect(JSON.parse(JSON.stringify(s)).config.skillConfigs.p1.percCusto).toBe(20);
    });
    it('percCusto 0 tambem e guardado (nao e confundido com vazio)', () => {
        const s = montarAtaqueSalvo({ nome: 'X', poderesAtivos: [{ id: 'p1' }], skillConfigs: { p1: { percCusto: 0 } }, agora: 1 });
        expect(s.config.skillConfigs.p1.percCusto).toBe(0);
    });
    it('ataque salvo sem percCusto roda como antes (paga o minimo)', () => {
        const s = montarAtaqueSalvo({ nome: 'X', poderesAtivos: [{ id: 'p1' }], skillConfigs: { p1: {} }, agora: 1 });
        const [h] = montarHabilidadesDoGolpe({ ficha: FICHA, poderes: [poder()], skillCfg: s.config.skillConfigs });
        expect('custoExtra' in h).toBe(false);
    });
    it('aplicarConfigNaTecnica: percCusto fica na margem e ausente nao mexe', () => {
        const t = tecnica();
        aplicarConfigNaTecnica({}, t, { percCusto: 20 });
        expect(t.percCusto).toBe(20);
        aplicarConfigNaTecnica({}, t, { percCusto: 999 });
        expect(t.percCusto).toBe(30);
        aplicarConfigNaTecnica({}, t, { percCusto: 1 });
        expect(t.percCusto).toBe(10);
        aplicarConfigNaTecnica({}, t, { percCusto: '' });
        expect(t.percCusto).toBe(10);
        const t2 = tecnica({ percCusto: 22 });
        aplicarConfigNaTecnica({}, t2, { energiaCombustao: 'aura' });
        expect(t2.percCusto).toBe(22);
        const t3 = tecnica();
        aplicarConfigNaTecnica({}, t3, { energiaCombustao: 'aura' });
        expect('percCusto' in t3).toBe(false);
        expect(aplicarConfigNaTecnica({}, null, { percCusto: 3 })).toBe(false);
    });
    it('aplicarConfigNaTecnica nunca grava NaN/Infinity', () => {
        [undefined, NaN, Infinity, 'x', null].forEach((v) => {
            const t = tecnica();
            aplicarConfigNaTecnica({}, t, { percCusto: v });
            if ('percCusto' in t) expect(Number.isFinite(t.percCusto)).toBe(true);
        });
    });
});

describe('fichaTecnica, importadores e Sexta-Feira', () => {
    it('blocosDaTecnica: bloco "Por energia" so com o campo valido', () => {
        const com = blocosDaTecnica(tecnica({ dadoPorCusto: { dado: '1d10', cada: 2 } }));
        const b = com.find(x => x && /energia/i.test(JSON.stringify(x)));
        expect(JSON.stringify(b)).toMatch(/1d10/);
        expect(JSON.stringify(b)).toMatch(/2%/);
        expect(JSON.stringify(blocosDaTecnica(tecnica()))).not.toMatch(/Por energia/);
        expect(JSON.stringify(blocosDaTecnica(tecnica({ dadoPorCusto: 'lixo' })))).not.toMatch(/Por energia/);
        expect(JSON.stringify(blocosDaTecnica(tecnica({ dadoPorCusto: { dado: '1d10', cada: 0 } })))).not.toMatch(/Por energia/);
    });
    describe('importadorTecnicas', () => {
        const base = { nome: 'Bola', danoQtd: 3, danoFaces: 6, custoPercentual: 10, custoPercentualMax: 30 };
        it('grava dadoPorCusto normalizado quando ha Custo maximo', () => {
            const { objeto, avisos } = prepararTecnicaImportada({ ...base, dadoPorCusto: { dado: '1d10', cada: 2 } });
            expect(objeto.dadoPorCusto).toEqual({ qtd: 1, faces: 10, cada: 2 });
            expect(objeto.custoValorMax).toBe(30);
            expect(avisos.join(' ')).not.toMatch(/energia/i);
        });
        it('sem Custo maximo: grava e avisa', () => {
            const { objeto, avisos } = prepararTecnicaImportada({ ...base, custoPercentualMax: 0, dadoPorCusto: { dado: '1d10' } });
            expect(objeto.dadoPorCusto).toBeTruthy();
            expect(avisos.join(' ')).toMatch(/Custo máximo/);
        });
        it('invalido e ignorado com aviso; ausente nao gera aviso nem campo', () => {
            const r = prepararTecnicaImportada({ ...base, dadoPorCusto: { dado: 'lixo' } });
            expect('dadoPorCusto' in r.objeto).toBe(false);
            expect(r.avisos.join(' ')).toMatch(/inválido/);
            const s = prepararTecnicaImportada(base);
            expect('dadoPorCusto' in s.objeto).toBe(false);
            expect(s.avisos.join(' ')).not.toMatch(/energia/i);
        });
    });
    describe('importadorIA (Habilidade)', () => {
        const base = { nome: 'Golpe', danoQtd: 2, danoFaces: 6, custoPercentual: 10 };
        it('custoPercentualMax valido vira o maximo; menor/igual ao Custo vira 0', () => {
            expect(prepararItemImportado({ ...base, custoPercentualMax: 30 }).objeto.custoPercentualMax).toBe(30);
            expect(prepararItemImportado({ ...base, custoPercentualMax: 10 }).objeto.custoPercentualMax).toBe(0);
            expect(prepararItemImportado({ ...base, custoPercentualMax: 5 }).objeto.custoPercentualMax).toBe(0);
            expect(prepararItemImportado(base).objeto.custoPercentualMax).toBe(0);
        });
        it('custoPercentualMax acima de 100 e limitado a 100; lixo vira 0', () => {
            expect(prepararItemImportado({ ...base, custoPercentualMax: 5000 }).objeto.custoPercentualMax).toBe(100);
            expect(prepararItemImportado({ ...base, custoPercentualMax: 'abc' }).objeto.custoPercentualMax).toBe(0);
            expect(prepararItemImportado({ ...base, custoPercentualMax: -3 }).objeto.custoPercentualMax).toBe(0);
        });
        it('sempre um numero finito (nada de undefined/NaN)', () => {
            [undefined, null, NaN, Infinity, '', {}, []].forEach((v) => {
                const m = prepararItemImportado({ ...base, custoPercentualMax: v }).objeto.custoPercentualMax;
                expect(Number.isFinite(m)).toBe(true);
            });
        });
        it('dadoPorCusto passa para a previa', () => {
            const r = prepararItemImportado({ ...base, custoPercentualMax: 30, dadoPorCusto: { dado: '1d10', cada: 1 } });
            expect(r.objeto.dadoPorCusto).toEqual({ qtd: 1, faces: 10, cada: 1 });
        });
    });
    describe('sextaFeiraCriacao', () => {
        const dadosPoder = { nome: 'Golpe', dadosQtd: 2, dadosFaces: 6, custoPercentual: 10 };
        const dadosMagia = { nome: 'Bola', elemento: 'Neutro', custoValor: 10, tipoMecanica: 'ataque' };
        const obj = (r) => r.objeto || r;
        it('Poder: custo maximo e dadoPorCusto gravados', () => {
            const r = normalizarPoder({ ...dadosPoder, custoPercentualMax: 30, dadoPorCusto: { dado: '1d10', cada: 1 } });
            expect(obj(r).custoPercentualMax).toBe(30);
            expect(obj(r).dadoPorCusto).toEqual({ qtd: 1, faces: 10, cada: 1 });
        });
        it('Poder: maximo menor ou igual ao Custo nao e gravado e o dado avisa', () => {
            const r = normalizarPoder({ ...dadosPoder, custoPercentualMax: 10, dadoPorCusto: { dado: '1d10' } });
            expect(obj(r).custoPercentualMax).toBeUndefined();
            expect(JSON.stringify(r.avisos)).toMatch(/Custo máximo/);
        });
        it('Poder: dadoPorCusto invalido e ignorado com aviso', () => {
            const r = normalizarPoder({ ...dadosPoder, custoPercentualMax: 30, dadoPorCusto: { dado: 'x' } });
            expect(obj(r).dadoPorCusto).toBeUndefined();
            expect(JSON.stringify(r.avisos)).toMatch(/inválido/);
        });
        it('Poder legado (sem os campos) nao ganha chaves novas nem avisos', () => {
            const r = normalizarPoder(dadosPoder);
            expect('dadoPorCusto' in obj(r)).toBe(false);
            expect(JSON.stringify(r.avisos || [])).not.toMatch(/energia/);
        });
        it('Tecnica: custoValorMax e dadoPorCusto', () => {
            const r = normalizarMagia({ ...dadosMagia, custoValorMax: 40, dadoPorCusto: { dado: '2d6', cada: 5 } });
            expect(obj(r).custoValorMax).toBe(40);
            expect(obj(r).dadoPorCusto).toEqual({ qtd: 2, faces: 6, cada: 5 });
        });
        it('Tecnica legada nao ganha chaves novas', () => {
            const r = normalizarMagia(dadosMagia);
            expect('dadoPorCusto' in obj(r)).toBe(false);
            expect('custoValorMax' in obj(r)).toBe(false);
        });
        it('custo maximo acima de 100 e limitado; lixo ignorado', () => {
            expect(obj(normalizarPoder({ ...dadosPoder, custoPercentualMax: 900 })).custoPercentualMax).toBe(100);
            expect(obj(normalizarPoder({ ...dadosPoder, custoPercentualMax: 'x' })).custoPercentualMax).toBeUndefined();
        });
    });
});
