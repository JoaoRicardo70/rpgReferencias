import { describe, it, expect, afterEach } from 'vitest';
import {
    normalizarMecanica, definirEstadoDaMesa, trocarCatalogoDaMesa, definicaoDaMesa, idDaMesaValido, ehIdDaMesa, CONTA_COMO,
} from './estadosDaMesa.js';
import {
    ESTADOS, registrarEstadosDaMesa, ehEstadoValido, nomeDoEstado, condicoesDaFicha, modificadoresDeEstados, danoDeEstadosNoTurno, danoAoSerAtingido,
} from './condicoes.js';
import { normalizarAplicaEstados } from './estadosGolpe.js';
import { normalizarQuando } from './efeitosCondicionais.js';
import { perderCargasComDano, estenderEstadosNegativos } from './duracaoEstados.js';
import { aplicarDanoNaVida } from './danoVida.js';
import { normalizarAoAcertar, resolverAoAcertarNoAlvo, turnosParaEstender } from './aoAcertar.js';
import { estenderBuffsNegativos } from './suporte.js';

const TAM_BASE = ESTADOS.length;
const IDS_BASE = ESTADOS.map(e => e.id);
const ficha = (extra = {}) => ({ vida: { atual: 100000 }, ...extra });
const rolarMax = (faces) => faces;
const rolar1 = () => 1;

afterEach(() => { registrarEstadosDaMesa({}); });

describe('normalizarMecanica', () => {
    it('happy: mantem tudo que e valido', () => {
        const m = normalizarMecanica({ danoAtingido: '2d6', danoTurno: '1d4', desvAtaque: 2, desvTestes: 1, vantContra: 1, evasiva: 30, resistencia: 20, mov: 50, cura: 10, contaComo: 'lento', perdeTurno: true, perdeCargaComDano: true });
        expect(m).toEqual({ danoAtingido: '2d6', danoTurno: '1d4', desvAtaque: 2, desvTestes: 1, vantContra: 1, evasiva: 30, resistencia: 20, mov: 50, cura: 10, contaComo: 'lento', perdeTurno: true, perdeCargaComDano: true });
    });
    it.each([null, undefined, 'texto', 42, [], true, {}])('lixo %j vira {}', (v) => {
        expect(normalizarMecanica(v)).toEqual({});
    });
    it('limites: desvAtaque/desvTestes 3, vantContra 2, percentuais 100', () => {
        const m = normalizarMecanica({ desvAtaque: 99, desvTestes: 4, vantContra: 7, evasiva: 500, resistencia: 101, mov: 100, cura: 100.9 });
        expect(m).toMatchObject({ desvAtaque: 3, desvTestes: 3, vantContra: 2, evasiva: 100, resistencia: 100, mov: 100, cura: 100 });
    });
    it('zero, negativo, NaN e texto nao gravam', () => {
        expect(normalizarMecanica({ desvAtaque: 0, desvTestes: -1, vantContra: 'abc', evasiva: NaN, mov: Infinity, cura: '' })).toEqual({});
    });
    it('numeros fracionarios sao arredondados para baixo', () => {
        expect(normalizarMecanica({ desvAtaque: 2.9 }).desvAtaque).toBe(2);
        expect(normalizarMecanica({ desvAtaque: 0.9 })).toEqual({});
    });
    it('dados invalidos sao descartados', () => {
        expect(normalizarMecanica({ danoAtingido: 'abc', danoTurno: '' })).toEqual({});
        expect(normalizarMecanica({ danoAtingido: '0d6' })).toEqual({});
    });
    it('contaComo fora da lista e booleanos nao-true sao descartados', () => {
        expect(normalizarMecanica({ contaComo: 'morto', perdeTurno: 'sim', perdeCargaComDano: 1 })).toEqual({});
        CONTA_COMO.forEach(c => expect(normalizarMecanica({ contaComo: c }).contaComo).toBe(c));
    });
    it('chaves desconhecidas sao ignoradas e a entrada nao e mutada', () => {
        const e = { desvAtaque: 1, hack: 'x' };
        const copia = JSON.parse(JSON.stringify(e));
        expect(normalizarMecanica(e)).toEqual({ desvAtaque: 1 });
        expect(e).toEqual(copia);
    });
});

describe('ehIdDaMesa / definirEstadoDaMesa', () => {
    it('ids validos e invalidos', () => {
        ['cond_1', 'custom_abc', 'COND_X', 'cond_a_b_9'].forEach(id => expect(ehIdDaMesa(id)).toBe(true));
        ['lento', 'cond_', 'cond-1', 'cond_' + 'a'.repeat(41), '', null, undefined, 5, 'cond_a b', 'xcond_1'].forEach(id => expect(ehIdDaMesa(id)).toBe(false));
    });
    it('id invalido, bruto invalido ou deletado devolve null', () => {
        expect(definirEstadoDaMesa('lento', { nome: 'x' })).toBeNull();
        expect(definirEstadoDaMesa('cond_1', null)).toBeNull();
        expect(definirEstadoDaMesa('cond_1', 'x')).toBeNull();
        expect(definirEstadoDaMesa('cond_1', { nome: 'x', deletado: true })).toBeNull();
    });
    it('padroes: nome, icone e cor', () => {
        const d = definirEstadoDaMesa('cond_1', {});
        expect(d).toMatchObject({ id: 'cond_1', nome: 'Condição da mesa', icone: '❔', cor: '#ffffff', desc: '', daMesa: true });
        expect(d.efeito(3)).toEqual({});
        expect(d.dano).toBeUndefined();
    });
    it('nome com < > e limpo e cortado em 40; cor invalida vira branco', () => {
        const d = definirEstadoDaMesa('cond_1', { nome: '<b>Veneno</b>' + 'x'.repeat(60), icone: '<i>', cor: 'red' });
        expect(d.nome).not.toMatch(/[<>]/);
        expect(d.nome.length).toBeLessThanOrEqual(40);
        expect(d.icone).not.toMatch(/[<>]/);
        expect(d.cor).toBe('#ffffff');
        expect(definirEstadoDaMesa('cond_1', { cor: '#0af' }).cor).toBe('#0af');
    });
    it('nome so com simbolos < > cai no padrao', () => {
        expect(definirEstadoDaMesa('cond_1', { nome: '<>' }).nome).toBe('Condição da mesa');
    });
    it('cargas: desvantagens fixas, nao dependem das cargas', () => {
        const d = definirEstadoDaMesa('cond_1', { mecanica: { desvAtaque: 2, desvTestes: 1, vantContra: 1 } });
        expect(d.efeito(1)).toEqual({ desvAtaque: 2, desvTestes: 1, vantContra: 1 });
        expect(d.efeito(6)).toEqual({ desvAtaque: 2, desvTestes: 1, vantContra: 1 });
    });
    it('percentuais por carga e pisos (evasiva/resistencia 0.1; mov/cura 0)', () => {
        const d = definirEstadoDaMesa('cond_1', { mecanica: { evasiva: 30, resistencia: 30, mov: 30, cura: 30 } });
        const e1 = d.efeito(1); const e2 = d.efeito(2);
        expect(e1.evasiva).toBeCloseTo(0.7); expect(e1.mov).toBeCloseTo(0.7); expect(e1.cura).toBeCloseTo(0.7); expect(e1.resistencia).toBeCloseTo(0.7);
        expect(e2.evasiva).toBeCloseTo(0.4);
        const e6 = d.efeito(6);
        expect(e6.evasiva).toBe(0.1); expect(e6.resistencia).toBe(0.1);
        expect(e6.mov).toBe(0); expect(e6.cura).toBe(0);
    });
    it('100% por carga: evasiva no piso 0.1 e mov zero', () => {
        const e = definirEstadoDaMesa('cond_1', { mecanica: { evasiva: 100, mov: 100 } }).efeito(1);
        expect(e.evasiva).toBe(0.1); expect(e.mov).toBe(0);
    });
    it('contaComo vira implica; perdeTurno; dano por carga e perdeCargaComDano', () => {
        const d = definirEstadoDaMesa('cond_1', { mecanica: { contaComo: 'incapacitado', perdeTurno: true, danoTurno: '1d6', danoAtingido: '2d4', perdeCargaComDano: true } });
        expect(d.efeito(1)).toEqual({ implica: ['incapacitado'], perdeTurno: true });
        expect(d.dano).toEqual({ qtd: 1, faces: 6 });
        expect(d.danoAtingido).toEqual({ qtd: 2, faces: 4 });
        expect(d.perdeCargaComDano).toBe(true);
    });
});

describe('catalogo da mesa', () => {
    it('trocar devolve as definicoes validas e substitui o catalogo anterior', () => {
        const r = trocarCatalogoDaMesa({ cond_a: { nome: 'A' }, cond_b: { nome: 'B', deletado: true }, lento: { nome: 'x' }, cond_c: null });
        expect(r.map(d => d.id)).toEqual(['cond_a']);
        expect(definicaoDaMesa('cond_a').nome).toBe('A');
        trocarCatalogoDaMesa({ cond_z: { nome: 'Z' } });
        expect(definicaoDaMesa('cond_a')).toBeNull();
        expect(definicaoDaMesa('cond_z')).not.toBeNull();
    });
    it('sem argumento ou null esvazia', () => {
        trocarCatalogoDaMesa({ cond_a: {} });
        expect(trocarCatalogoDaMesa()).toEqual([]);
        expect(trocarCatalogoDaMesa(null)).toEqual([]);
        expect(definicaoDaMesa('cond_a')).toBeNull();
    });
    it('idDaMesaValido: no catalogo, id novo fora do catalogo, removido e id invalido', () => {
        trocarCatalogoDaMesa({ cond_a: { nome: 'A' }, cond_morta: { deletado: true } });
        expect(idDaMesaValido('cond_a')).toBe(true);
        expect(idDaMesaValido('cond_nova')).toBe(true);
        expect(idDaMesaValido('cond_morta')).toBe(false);
        expect(idDaMesaValido('lento')).toBe(false);
        expect(idDaMesaValido(undefined)).toBe(false);
    });
});

describe('registrarEstadosDaMesa (condicoes.js)', () => {
    it('entra no fim de ESTADOS, ids base intactos, e sai ao chamar com {}', () => {
        registrarEstadosDaMesa({ cond_1: { nome: 'Veneno', icone: '☠️' }, custom_2: { nome: 'Fogo' } });
        expect(ESTADOS.length).toBe(TAM_BASE + 2);
        expect(ESTADOS.slice(0, TAM_BASE).map(e => e.id)).toEqual(IDS_BASE);
        expect(ESTADOS.slice(TAM_BASE).map(e => e.id)).toEqual(['cond_1', 'custom_2']);
        expect(ESTADOS[TAM_BASE]).toEqual({ id: 'cond_1', nome: 'Veneno', icone: '☠️' });
        registrarEstadosDaMesa({});
        expect(ESTADOS.length).toBe(TAM_BASE);
        expect(ESTADOS.map(e => e.id)).toEqual(IDS_BASE);
    });
    it('chamar duas vezes nao acumula', () => {
        registrarEstadosDaMesa({ cond_1: {} });
        registrarEstadosDaMesa({ cond_1: {} });
        expect(ESTADOS.length).toBe(TAM_BASE + 1);
        registrarEstadosDaMesa({ cond_9: {} });
        expect(ESTADOS.map(e => e.id)).not.toContain('cond_1');
    });
    it('deletado e ids invalidos nao entram', () => {
        registrarEstadosDaMesa({ cond_1: { deletado: true }, lento: { nome: 'hack' }, cond_ok: {} });
        expect(ESTADOS.slice(TAM_BASE).map(e => e.id)).toEqual(['cond_ok']);
        expect(ESTADOS.find(e => e.id === 'lento').nome).not.toBe('hack');
    });
    it('ehEstadoValido e nomeDoEstado', () => {
        registrarEstadosDaMesa({ cond_1: { nome: 'Veneno' }, cond_x: { deletado: true } });
        expect(ehEstadoValido('cond_1')).toBe(true);
        expect(ehEstadoValido('cond_nova')).toBe(true);
        expect(ehEstadoValido('cond_x')).toBe(false);
        expect(ehEstadoValido('nada')).toBe(false);
        expect(nomeDoEstado('cond_1')).toBe('Veneno');
        expect(nomeDoEstado('cond_nova')).toBe('Condição da mesa');
        expect(nomeDoEstado('nada')).toBe('nada');
    });
    it('depois de limpar, a condicao some das fichas', () => {
        registrarEstadosDaMesa({ cond_1: {} });
        expect(condicoesDaFicha(ficha({ condicoes: [{ id: 'cond_1', stacks: 2 }] }))).toEqual([{ id: 'cond_1', stacks: 2 }]);
        registrarEstadosDaMesa({ cond_1: { deletado: true } });
        expect(condicoesDaFicha(ficha({ condicoes: [{ id: 'cond_1', stacks: 2 }] }))).toEqual([]);
    });
});

describe('condicao da mesa nas contas do motor', () => {
    it('condicoesDaFicha: limita stacks a 6 e ignora 0', () => {
        registrarEstadosDaMesa({ cond_1: {} });
        expect(condicoesDaFicha(ficha({ condicoes: [{ id: 'cond_1', stacks: 99 }] }))[0].stacks).toBe(6);
        expect(condicoesDaFicha(ficha({ condicoes: [{ id: 'cond_1', stacks: 0 }] }))).toEqual([]);
    });
    it('modificadoresDeEstados reflete a mecanica por carga', () => {
        registrarEstadosDaMesa({ cond_1: { mecanica: { desvAtaque: 2, mov: 25, contaComo: 'imobilizado', vantContra: 1 } } });
        const m = modificadoresDeEstados(ficha({ condicoes: [{ id: 'cond_1', stacks: 2 }] }));
        expect(m.imobilizado).toBe(true);
        expect(m.semMovimento).toBe(true);
        expect(m.movimentoMult).toBe(0);
        const sem = modificadoresDeEstados(ficha());
        expect(m.desvAtaque).toBe(sem.desvAtaque + 2);
    });
    it('mov por carga: 25% por carga com 2 cargas = 0.5', () => {
        registrarEstadosDaMesa({ cond_1: { mecanica: { mov: 25 } } });
        const m = modificadoresDeEstados(ficha({ condicoes: [{ id: 'cond_1', stacks: 2 }] }));
        expect(m.movimentoMult).toBeCloseTo(0.5);
    });
    it('condicao sem mecanica nao muda nada (marcador)', () => {
        registrarEstadosDaMesa({ cond_1: { nome: 'Marca' } });
        const a = modificadoresDeEstados(ficha({ condicoes: [{ id: 'cond_1', stacks: 3 }] }));
        const b = modificadoresDeEstados(ficha());
        expect(a).toEqual(b);
    });
    it('danoDeEstadosNoTurno: dado por carga', () => {
        registrarEstadosDaMesa({ cond_1: { mecanica: { danoTurno: '1d6' } } });
        const r = danoDeEstadosNoTurno(ficha({ condicoes: [{ id: 'cond_1', stacks: 3 }] }), rolarMax);
        expect(r.partes).toHaveLength(1);
        expect(r.partes[0]).toMatchObject({ id: 'cond_1', stacks: 3, dado: '3d6', dano: 18 });
        expect(r.total).toBe(18);
    });
    it('danoDeEstadosNoTurno: condicao sem danoTurno nao soma; estados base continuam', () => {
        registrarEstadosDaMesa({ cond_1: { mecanica: { danoAtingido: '1d6' } } });
        expect(danoDeEstadosNoTurno(ficha({ condicoes: [{ id: 'cond_1', stacks: 3 }] }), rolarMax).total).toBe(0);
        const r = danoDeEstadosNoTurno(ficha({ condicoes: [{ id: 'queimado', stacks: 1 }] }), rolarMax);
        expect(r.total).toBeGreaterThan(0);
    });
    it('danoAoSerAtingido: dado por carga; sem estado com danoAtingido devolve 0', () => {
        registrarEstadosDaMesa({ cond_1: { mecanica: { danoAtingido: '2d4' } } });
        const r = danoAoSerAtingido(ficha({ condicoes: [{ id: 'cond_1', stacks: 2 }] }), rolarMax);
        expect(r.total).toBe(4 * 4);
        expect(r.partes[0].dado).toBe('4d4');
        expect(danoAoSerAtingido(ficha(), rolarMax)).toEqual({ total: 0, partes: [] });
        expect(danoAoSerAtingido(null, rolarMax)).toEqual({ total: 0, partes: [] });
        expect(danoAoSerAtingido(ficha({ condicoes: [{ id: 'queimado', stacks: 3 }] }), rolarMax).total).toBe(0);
    });
    it('danoAoSerAtingido: dois estados da mesa somam', () => {
        registrarEstadosDaMesa({ cond_1: { mecanica: { danoAtingido: '1d6' } }, cond_2: { mecanica: { danoAtingido: '1d8' } } });
        const r = danoAoSerAtingido(ficha({ condicoes: [{ id: 'cond_1', stacks: 1 }, { id: 'cond_2', stacks: 1 }] }), rolar1);
        expect(r.total).toBe(2);
        expect(r.partes).toHaveLength(2);
    });
    it('catalogo trocado: condicao removida deixa de dar dano', () => {
        registrarEstadosDaMesa({ cond_1: { mecanica: { danoAtingido: '1d6' } } });
        registrarEstadosDaMesa({});
        expect(danoAoSerAtingido(ficha({ condicoes: [{ id: 'cond_1', stacks: 2 }] }), rolarMax).total).toBe(0);
    });
});

describe('normalizarAplicaEstados / normalizarQuando com condicao da mesa', () => {
    it('aplicaEstados aceita o id registrado e descarta o desconhecido', () => {
        registrarEstadosDaMesa({ cond_1: {} });
        expect(normalizarAplicaEstados([{ id: 'cond_1', stacks: 2 }])).toEqual([{ id: 'cond_1', stacks: 2 }]);
        expect(normalizarAplicaEstados([{ id: 'inexistente', stacks: 1 }])).toEqual([]);
        expect(normalizarAplicaEstados([{ id: 'cond_1', stacks: 99, duracao: 3 }])).toEqual([{ id: 'cond_1', stacks: 6, duracao: 3 }]);
    });
    it('id removido nao e aceito', () => {
        registrarEstadosDaMesa({ cond_1: { deletado: true } });
        expect(normalizarAplicaEstados([{ id: 'cond_1', stacks: 1 }])).toEqual([]);
    });
    it('normalizarQuando alvo_com_estado:cond_1', () => {
        registrarEstadosDaMesa({ cond_1: {} });
        expect(normalizarQuando('alvo_com_estado:cond_1')).toBe('alvo_com_estado:cond_1');
        expect(normalizarQuando('eu_com_estado:cond_1')).toBe('eu_com_estado:cond_1');
        expect(normalizarQuando('estado_em_campo:COND_1')).toBe('estado_em_campo:cond_1');
        expect(normalizarQuando('alvo_com_estado:nada')).toBeNull();
        registrarEstadosDaMesa({ cond_1: { deletado: true } });
        expect(normalizarQuando('alvo_com_estado:cond_1')).toBeNull();
    });
});

describe('Dormindo (estado base)', () => {
    it('existe, e conta como incapacitado e perde turno', () => {
        expect(ehEstadoValido('dormindo')).toBe(true);
        const m = modificadoresDeEstados(ficha({ condicoes: [{ id: 'dormindo', stacks: 1 }] }));
        expect(m.incapacitado).toBe(true);
        expect(m.semMovimento).toBe(true);
        expect(m.acoesPerdidas).toEqual({ padrao: 99, bonus: 99, reacao: 99 });
    });
});

describe('perderCargasComDano', () => {
    it('1 stack: some, texto de acordou, ficha sem condicoes', () => {
        const f = ficha({ condicoes: [{ id: 'dormindo', stacks: 1 }] });
        const r = perderCargasComDano(f, 'Heroi');
        expect(r.mudou).toBe(true);
        expect(r.textos).toEqual(['😴 Heroi acordou']);
        expect(f.condicoes).toBeUndefined();
    });
    it('sem nome usa "O alvo"', () => {
        const f = ficha({ condicoes: [{ id: 'dormindo', stacks: 1 }] });
        expect(perderCargasComDano(f).textos).toEqual(['😴 O alvo acordou']);
    });
    it('3 stacks: perde 1 por vez, sem texto ate o ultimo', () => {
        const f = ficha({ condicoes: [{ id: 'dormindo', stacks: 3 }] });
        let r = perderCargasComDano(f, 'Heroi');
        expect(r).toEqual({ mudou: true, textos: [] });
        expect(f.condicoes).toEqual([{ id: 'dormindo', stacks: 2 }]);
        perderCargasComDano(f, 'Heroi');
        r = perderCargasComDano(f, 'Heroi');
        expect(r.textos).toEqual(['😴 Heroi acordou']);
        expect(f.condicoes).toBeUndefined();
    });
    it('duracao e limpa quando o estado acaba, mantida quando sobra stack', () => {
        const f = ficha({ condicoes: [{ id: 'dormindo', stacks: 2 }, { id: 'lento', stacks: 1 }], duracaoEstados: { dormindo: 5, lento: 2 } });
        perderCargasComDano(f, 'Heroi');
        expect(f.duracaoEstados).toEqual({ dormindo: 5, lento: 2 });
        perderCargasComDano(f, 'Heroi');
        expect(f.duracaoEstados).toEqual({ lento: 2 });
        expect(f.condicoes).toEqual([{ id: 'lento', stacks: 1 }]);
    });
    it('sem o estado nada muda', () => {
        const f = ficha({ condicoes: [{ id: 'lento', stacks: 2 }] });
        const antes = JSON.stringify(f);
        expect(perderCargasComDano(f, 'Heroi')).toEqual({ mudou: false, textos: [] });
        expect(JSON.stringify(f)).toBe(antes);
        expect(perderCargasComDano({}, 'x')).toEqual({ mudou: false, textos: [] });
    });
    it('condicao da mesa com perdeCargaComDano: texto "terminou" e nao toca nos outros estados', () => {
        registrarEstadosDaMesa({ cond_1: { nome: 'Transe', mecanica: { perdeCargaComDano: true } } });
        const f = ficha({ condicoes: [{ id: 'cond_1', stacks: 1 }, { id: 'lento', stacks: 2 }] });
        const r = perderCargasComDano(f, 'Heroi');
        expect(r.textos).toEqual(['❔ Transe terminou']);
        expect(f.condicoes).toEqual([{ id: 'lento', stacks: 2 }]);
    });
    it('condicao da mesa sem perdeCargaComDano nao e afetada', () => {
        registrarEstadosDaMesa({ cond_1: { mecanica: { desvAtaque: 1 } } });
        const f = ficha({ condicoes: [{ id: 'cond_1', stacks: 2 }] });
        expect(perderCargasComDano(f, 'Heroi').mudou).toBe(false);
        expect(f.condicoes).toEqual([{ id: 'cond_1', stacks: 2 }]);
    });
});

describe('aplicarDanoNaVida acorda Dormindo', () => {
    const dormindo = (stacks = 1, extra = {}) => ficha({ condicoes: [{ id: 'dormindo', stacks }], ...extra });
    it('dano tira 1 stack, marca caminhos', () => {
        const f = dormindo(2);
        const r = aplicarDanoNaVida(f, 1, { nome: 'Heroi', fatorVida: 1 });
        expect(f.condicoes).toEqual([{ id: 'dormindo', stacks: 1 }]);
        expect(r.caminhos).toEqual(expect.arrayContaining(['condicoes', 'duracaoEstados', 'vida/atual']));
        expect(r.textos).toEqual([]);
        aplicarDanoNaVida(f, 1, { nome: 'Heroi', fatorVida: 1 });
        expect(f.condicoes).toBeUndefined();
    });
    it('1 stack: texto de acordou', () => {
        const f = dormindo(1);
        const r = aplicarDanoNaVida(f, 5, { nome: 'Heroi', fatorVida: 1 });
        expect(r.textos).toContain('😴 Heroi acordou');
    });
    it('escudo que absorve tudo ainda acorda', () => {
        const f = dormindo(1, { escudos: [{ id: 'e', nome: 'Domo', valor: 1000000, tipo: 'escudo' }] });
        const r = aplicarDanoNaVida(f, 10, { nome: 'Heroi', fatorVida: 1 });
        expect(r.restante).toBe(0);
        expect(f.vida.atual).toBe(100000);
        expect(f.condicoes).toBeUndefined();
        expect(r.caminhos).toContain('condicoes');
    });
    it('autoInfligido nao acorda', () => {
        const f = dormindo(1);
        aplicarDanoNaVida(f, 10, { nome: 'Heroi', fatorVida: 1, autoInfligido: true });
        expect(f.condicoes).toEqual([{ id: 'dormindo', stacks: 1 }]);
    });
    it('semAcordar nao acorda', () => {
        const f = dormindo(1);
        aplicarDanoNaVida(f, 10, { nome: 'Heroi', fatorVida: 1, semAcordar: true });
        expect(f.condicoes).toEqual([{ id: 'dormindo', stacks: 1 }]);
    });
    it('Imunidade total nao acorda', () => {
        const f = dormindo(1, { combate: { imunidadeTotal: { turnosRestantes: 2 } } });
        const r = aplicarDanoNaVida(f, 10, { nome: 'Heroi', fatorVida: 1 });
        expect(r.imune).toBe(true);
        expect(f.condicoes).toEqual([{ id: 'dormindo', stacks: 1 }]);
    });
    it('dano zero nao acorda', () => {
        const f = dormindo(1);
        aplicarDanoNaVida(f, 0, { nome: 'Heroi', fatorVida: 1 });
        expect(f.condicoes).toEqual([{ id: 'dormindo', stacks: 1 }]);
    });
    it('quem nao dorme: caminhos sem condicoes', () => {
        const f = ficha({ condicoes: [{ id: 'lento', stacks: 1 }] });
        const r = aplicarDanoNaVida(f, 10, { nome: 'Heroi', fatorVida: 1 });
        expect(r.caminhos).not.toContain('condicoes');
        expect(f.condicoes).toEqual([{ id: 'lento', stacks: 1 }]);
    });
});

describe('estenderEstadosNegativos', () => {
    it('soma turnos so nos estados com prazo (permanentes ficam)', () => {
        const f = ficha({ condicoes: [{ id: 'lento', stacks: 1 }, { id: 'queimado', stacks: 1 }], duracaoEstados: { lento: 2 } });
        expect(estenderEstadosNegativos(f, 3)).toEqual(['lento']);
        expect(f.duracaoEstados).toEqual({ lento: 5 });
    });
    it('estados nao negativos com prazo nao sao estendidos', () => {
        const f = ficha({ condicoes: [{ id: 'escondido', stacks: 1 }, { id: 'lento', stacks: 1 }], duracaoEstados: { escondido: 2, lento: 2 } });
        expect(estenderEstadosNegativos(f, 1)).toEqual(['lento']);
        expect(f.duracaoEstados).toEqual({ escondido: 2, lento: 3 });
    });
    it('limite 99', () => {
        const f = ficha({ condicoes: [{ id: 'lento', stacks: 1 }, { id: 'queimado', stacks: 1 }], duracaoEstados: { lento: 98, queimado: 50 } });
        estenderEstadosNegativos(f, 20);
        expect(f.duracaoEstados).toEqual({ lento: 99, queimado: 70 });
    });
    it('turnos invalidos ou sem estado com prazo nao mudam nada', () => {
        const f = ficha({ condicoes: [{ id: 'lento', stacks: 1 }], duracaoEstados: { lento: 2 } });
        [0, -1, 'x', null, undefined].forEach(t => expect(estenderEstadosNegativos(f, t)).toEqual([]));
        expect(f.duracaoEstados).toEqual({ lento: 2 });
        expect(estenderEstadosNegativos(ficha(), 3)).toEqual([]);
    });
    it('duracao de estado que nao esta mais ativo e ignorada', () => {
        const f = ficha({ condicoes: [], duracaoEstados: { lento: 2 } });
        expect(estenderEstadosNegativos(f, 3)).toEqual([]);
    });
    it('condicao da mesa com prazo e estendida', () => {
        registrarEstadosDaMesa({ cond_1: {} });
        const f = ficha({ condicoes: [{ id: 'cond_1', stacks: 1 }], duracaoEstados: { cond_1: 1 } });
        expect(estenderEstadosNegativos(f, 2)).toEqual(['cond_1']);
        expect(f.duracaoEstados.cond_1).toBe(3);
    });
});

describe('estenderBuffsNegativos / estenderDebuffAlvo', () => {
    const neg = (extra = {}) => ({ id: 'b1', nome: 'Enfraquecido', fonte: 'Vilao', efeitos: [{ atributo: 'evasiva', propriedade: 'base', valor: -3 }], restantes: 2, ...extra });
    const pos = (extra = {}) => ({ id: 'b2', nome: 'Bencao', fonte: 'Aliado', efeitos: [{ atributo: 'evasiva', propriedade: 'base', valor: 3 }], restantes: 2, ...extra });

    it('buff negativo com prazo e estendido; positivo e permanente nao', () => {
        const r = estenderBuffsNegativos([neg(), pos(), neg({ id: 'b3', nome: 'Perm', restantes: 0 })], 3);
        expect(r.nomes).toEqual(['Enfraquecido']);
        expect(r.lista.find(b => b.id === 'b1').restantes).toBe(5);
        expect(r.lista.find(b => b.id === 'b2').restantes).toBe(2);
        expect(r.lista.find(b => b.id === 'b3').restantes).toBe(0);
    });
    it('limite 99', () => {
        expect(estenderBuffsNegativos([neg({ restantes: 98 })], 20).lista[0].restantes).toBe(99);
    });
    it('lista vazia ou invalida', () => {
        expect(estenderBuffsNegativos([], 3)).toEqual({ lista: [], nomes: [] });
        expect(estenderBuffsNegativos(undefined, 3)).toEqual({ lista: [], nomes: [] });
    });
    it('normalizarAoAcertar: tipo novo, valor 1..20, modo sempre fixo', () => {
        expect(normalizarAoAcertar([{ tipo: 'estenderDebuffAlvo', valor: 3, modo: 'percMax' }])).toEqual([{ tipo: 'estenderDebuffAlvo', modo: 'fixo', valor: 3 }]);
        expect(normalizarAoAcertar([{ tipo: 'estenderDebuffAlvo', valor: 500 }])[0].valor).toBe(20);
        expect(normalizarAoAcertar([{ tipo: 'estenderDebuffAlvo', valor: 0.5 }])[0].valor).toBe(1);
        expect(normalizarAoAcertar([{ tipo: 'estenderDebuffAlvo', valor: 2.9 }])[0].valor).toBe(2);
        expect(normalizarAoAcertar([{ tipo: 'estenderDebuffAlvo', valor: '4' }])[0].valor).toBe(4);
        expect(normalizarAoAcertar([{ tipo: 'estenderDebuffAlvo', valor: 0 }, { tipo: 'estenderDebuffAlvo', valor: -2 }, { tipo: 'estenderDebuffAlvo', valor: 'x' }])).toEqual([]);
        expect(normalizarAoAcertar([{ tipo: 'estenderDebuffAlvo', valor: 2, apenasCritico: true }])[0].apenasCritico).toBe(true);
    });
    it('turnosParaEstender soma, respeita apenasCritico e ignora outros tipos', () => {
        const e = normalizarAoAcertar([{ tipo: 'estenderDebuffAlvo', valor: 2 }, { tipo: 'estenderDebuffAlvo', valor: 3, apenasCritico: true }, { tipo: 'drenarEnergiaAlvo', valor: 5 }]);
        expect(turnosParaEstender(e, false)).toBe(2);
        expect(turnosParaEstender(e, true)).toBe(5);
        expect(turnosParaEstender([], true)).toBe(0);
        expect(turnosParaEstender(null)).toBe(0);
    });
    it('resolverAoAcertarNoAlvo: estende os buffs que ja estavam la e escreve o texto', () => {
        const e = normalizarAoAcertar([{ tipo: 'estenderDebuffAlvo', valor: 3 }]);
        const r = resolverAoAcertarNoAlvo(e, { buffsTemporarios: [neg(), pos()] }, { agora: 1 });
        expect(r.buffs.find(b => b.id === 'b1').restantes).toBe(5);
        expect(r.buffs.find(b => b.id === 'b2').restantes).toBe(2);
        expect(r.textos[0]).toContain('+3 turno(s)');
        expect(r.textos[0]).toContain('Enfraquecido');
    });
    it('apenasCritico: sem critico nao estende; com critico estende', () => {
        const e = normalizarAoAcertar([{ tipo: 'estenderDebuffAlvo', valor: 3, apenasCritico: true }]);
        const f = { buffsTemporarios: [neg()] };
        const sem = resolverAoAcertarNoAlvo(e, f, { agora: 1 });
        expect(sem.buffs).toBeNull();
        expect(sem.textos).toEqual([]);
        const com = resolverAoAcertarNoAlvo(e, f, { agora: 1, critico: true });
        expect(com.buffs[0].restantes).toBe(5);
    });
    it('sem buff negativo: nada a gravar', () => {
        const e = normalizarAoAcertar([{ tipo: 'estenderDebuffAlvo', valor: 3 }]);
        const r = resolverAoAcertarNoAlvo(e, { buffsTemporarios: [pos()] }, { agora: 1 });
        expect(r.buffs).toBeNull();
        expect(r.textos).toEqual([]);
        expect(resolverAoAcertarNoAlvo(e, {}, { agora: 1 }).buffs).toBeNull();
    });
    it('o debuff que o proprio golpe poe junto nao e prolongado', () => {
        const e = normalizarAoAcertar([{ tipo: 'debuffAlvo', valor: 3, atributo: 'evasiva', duracao: 2 }, { tipo: 'estenderDebuffAlvo', valor: 5 }]);
        const r = resolverAoAcertarNoAlvo(e, { buffsTemporarios: [neg({ restantes: 2 })] }, { agora: 1, nomeAtacante: 'Heroi' });
        const novo = r.buffs.find(b => b.fonte === 'Heroi');
        expect(novo).toBeTruthy();
        expect(novo.restantes).toBe(2);
        expect(r.buffs.find(b => b.id === 'b1').restantes).toBe(7);
    });
});
