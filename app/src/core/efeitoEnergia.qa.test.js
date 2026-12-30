import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import {
    relacaoDoEfeito, energiasPrejudicadas, estadoTemNumero, ajustarEstadosPelaEnergia,
    ajustarAoAcertarPelaEnergia, ajustarPenalidadesPelaEnergia, enfraquece,
} from './efeitoEnergia';
import { lerConfigVantagens, PADRAO_VANTAGENS } from './vantagemElemental';
import {
    registrarEstadosDaMesa, normalizarForca, combinarForca, somarEstado, condicoesDaFicha, fatorCustoDosEstados,
    danoDeEstadosNoTurno, danoAoSerAtingido, resumoDosEstados, modificadoresDeEstados, FORCA_MIN, FORCA_MAX,
} from './condicoes';
import { normalizarMecanica, definirEstadoDaMesa, LIMITE_CUSTO_MAIS } from './estadosDaMesa';
import { juntarAplicados } from './estadosGolpe';
import { fatorDosEstadosNoGolpe } from './poderDoGolpe';

// QA - força dos efeitos pela energia (lógica pura).
beforeAll(() => registrarEstadosDaMesa({
    cond_circuito: { nome: 'Circuito Elétrico', mecanica: { golpeFraco: 20, golpeFracoEnergia: 'mana', custoMais: 40, custoMaisEnergia: 'mana', danoTurno: '2d6', danoAtingido: '1d6' } },
    cond_geral: { nome: 'Peso', mecanica: { custoMais: 10 } },
}));
afterAll(() => registrarEstadosDaMesa({}));

const escudo = (energia) => ({ combate: { escudoEnergia: { energia, ts: Date.now() } } });
const usa = (energia, extra = {}) => ({ poderes: [], ...escudo(energia), ...extra });
const ctx = (ataque, alvo = 'mana', extra = {}) => ({ energias: [ataque], fichaAlvo: usa(alvo), nomeAlvo: 'Vilao', ...extra });
const cen = (vantagensElementais) => ({ vantagensElementais });
const um = (id, extra = {}) => [{ id, stacks: 1, ...extra }];

describe('config', () => {
    it('padrão: 50% e 1 turno', () => {
        expect(lerConfigVantagens(null)).toMatchObject({ energiaEfeito: 50, energiaTurnos: 1 });
        expect(PADRAO_VANTAGENS).toMatchObject({ energiaEfeito: 50, energiaTurnos: 1 });
    });
    it('limita e ignora lixo', () => {
        expect(lerConfigVantagens(cen({ energiaEfeito: 900, energiaTurnos: 99 }))).toMatchObject({ energiaEfeito: 100, energiaTurnos: 5 });
        expect(lerConfigVantagens(cen({ energiaEfeito: -4, energiaTurnos: 2.9 }))).toMatchObject({ energiaEfeito: 0, energiaTurnos: 2 });
        expect(lerConfigVantagens(cen({ energiaEfeito: 'x', energiaTurnos: null }))).toMatchObject({ energiaEfeito: 50, energiaTurnos: 1 });
    });
});

describe('relacaoDoEfeito', () => {
    it.each([['aura', 'mana', 1], ['mana', 'chakra', 1], ['chakra', 'aura', 1], ['mana', 'aura', -1], ['chakra', 'mana', -1], ['aura', 'chakra', -1], ['mana', 'mana', 0], ['corpo', 'mana', 0]])(
        '%s contra %s = %i', (a, b, lado) => expect(relacaoDoEfeito([], ctx(a, b)).lado).toBe(lado));
    it('força 1,5 na vantagem e 0,5 na desvantagem; com 100% a perdedora para no piso', () => {
        expect(relacaoDoEfeito([], ctx('aura')).forca).toBe(1.5);
        expect(relacaoDoEfeito([], ctx('chakra')).forca).toBe(0.5);
        expect(relacaoDoEfeito([], ctx('chakra', 'mana', { cenario: cen({ energiaEfeito: 100 }) })).forca).toBe(FORCA_MIN);
    });
    it('a energia prejudicada vale mesmo que o alvo use outra ou nenhuma', () => {
        expect(relacaoDoEfeito(['mana'], ctx('aura', 'aura')).lado).toBe(1);
        expect(relacaoDoEfeito(['mana'], { energias: ['aura'], fichaAlvo: {} }).lado).toBe(1);
        expect(relacaoDoEfeito(['corpo'], ctx('aura', 'mana')).lado).toBe(0);
    });
    it('as três juntas são neutras', () => {
        expect(relacaoDoEfeito(['mana'], { energias: ['aura', 'mana', 'chakra'], fichaAlvo: {} }).lado).toBe(0);
        expect(relacaoDoEfeito([], ctx('aura', 'poder')).lado).toBe(0);
    });
    it('neutro sem ficha, sem energias, desligado ou com tudo em 0', () => {
        expect(relacaoDoEfeito(['mana'], { energias: ['aura'] })).toEqual({ lado: 0, forca: 1 });
        expect(relacaoDoEfeito(['mana'])).toEqual({ lado: 0, forca: 1 });
        expect(relacaoDoEfeito(null, { fichaAlvo: {}, energias: null }).lado).toBe(0);
        expect(relacaoDoEfeito(['mana'], ctx('aura', 'mana', { cenario: cen({ ligado: false }) })).lado).toBe(0);
        expect(relacaoDoEfeito(['mana'], ctx('aura', 'mana', { cenario: cen({ energiaEfeito: 0, energiaTurnos: 0 }) })).lado).toBe(0);
    });
    it('oculta: golpe escondido marca; energia usada pelo alvo e escondida marca; a prejudicada não', () => {
        const escondido = usa('mana', { poderes: [{ id: 's', nome: 'S', ativa: true, secreta: true, custoPercentual: 5, energiaCombustao: 'mana' }] });
        delete escondido.combate;
        expect(relacaoDoEfeito([], { energias: ['aura'], fichaAlvo: escondido }).oculta).toBe(true);
        expect(relacaoDoEfeito(['mana'], { energias: ['aura'], fichaAlvo: escondido }).oculta).toBeUndefined();
        expect(relacaoDoEfeito(['mana'], ctx('aura', 'mana', { oculta: true })).oculta).toBe(true);
    });
});

describe('energiasPrejudicadas e estadoTemNumero', () => {
    it('lê golpeFraco e custoMais sem repetir', () => {
        expect(energiasPrejudicadas('cond_circuito')).toEqual(['mana']);
        expect(energiasPrejudicadas('cond_geral')).toEqual([]);
        expect(energiasPrejudicadas('imobilizado')).toEqual([]);
        expect(energiasPrejudicadas(undefined)).toEqual([]);
    });
    it('com número / sem número', () => {
        ['queimado', 'eletrizado', 'dolorido', 'caido', 'cond_circuito', 'cond_geral'].forEach(id => expect(estadoTemNumero(id), id).toBe(true));
        ['imobilizado', 'lento', 'paralisado', 'presa', 'nao_existe'].forEach(id => expect(estadoTemNumero(id), id).toBe(false));
    });
    it('Surdo com 2 cargas tem Evasiva a 75%, então a vantagem deveria fortalecer esse número', () => {
        const r = ajustarEstadosPelaEnergia([{ id: 'surdo', stacks: 2, duracao: 4 }], ctx('aura'));
        expect(r.aplicados[0].forca).toBe(1.5);
    });
});

describe('ajustarEstadosPelaEnergia', () => {
    it('vantagem: força 1,5 e +1 turno', () => {
        const r = ajustarEstadosPelaEnergia(um('cond_circuito', { duracao: 3 }), ctx('aura'));
        expect(r.aplicados[0]).toMatchObject({ forca: 1.5, duracao: 4 });
        expect(r.avisos).toHaveLength(1);
        expect(r.avisos[0].texto).toBe('Vilao: efeito mais forte pela energia, Aura contra Mana (❔ Circuito Elétrico)');
    });
    it('desvantagem: estado com número fica com metade da força e a mesma duração', () => {
        const r = ajustarEstadosPelaEnergia(um('cond_circuito', { duracao: 3 }), ctx('chakra'));
        expect(r.aplicados[0]).toMatchObject({ forca: 0.5, duracao: 3 });
        expect(r.avisos[0].texto).toContain('mais fraco');
    });
    it.each([[5, 3], [4, 2], [1, 1]])('desvantagem sem número: %i turnos vira %i, sem campo forca', (antes, depois) => {
        const r = ajustarEstadosPelaEnergia(um('imobilizado', { duracao: antes }), ctx('chakra'));
        expect(r.aplicados[0].duracao).toBe(depois);
        expect(r.aplicados[0]).not.toHaveProperty('forca');
    });
    it('permanente continua permanente (e sem número não muda nem avisa)', () => {
        const a = ajustarEstadosPelaEnergia(um('imobilizado'), ctx('aura'));
        expect(a.aplicados[0]).toEqual({ id: 'imobilizado', stacks: 1 });
        expect(a.avisos).toEqual([]);
        const b = ajustarEstadosPelaEnergia(um('queimado'), ctx('aura'));
        expect(b.aplicados[0]).not.toHaveProperty('duracao');
        expect(b.aplicados[0].forca).toBe(1.5);
    });
    it('a duração não passa do teto', () => {
        const alto = ajustarEstadosPelaEnergia(um('imobilizado', { duracao: 1000000 }), ctx('aura')).aplicados[0].duracao;
        expect(alto).toBeLessThanOrEqual(1000000);
    });
    it('flags não negativas e entradas inválidas passam intactas', () => {
        const entrada = [null, { id: 'escondido', stacks: 1, duracao: 3 }];
        expect(ajustarEstadosPelaEnergia(entrada, ctx('aura'))).toEqual({ aplicados: entrada, avisos: [] });
        expect(ajustarEstadosPelaEnergia(undefined, ctx('aura'))).toEqual({ aplicados: [], avisos: [] });
        expect(ajustarEstadosPelaEnergia(um('queimado'))).toEqual({ aplicados: um('queimado'), avisos: [] });
    });
    it('config: só turnos (efeito 0) e só força (turnos 0)', () => {
        const soTurnos = ajustarEstadosPelaEnergia(um('queimado', { duracao: 2 }), ctx('aura', 'mana', { cenario: cen({ energiaEfeito: 0, energiaTurnos: 2 }) }));
        expect(soTurnos.aplicados[0]).toEqual({ id: 'queimado', stacks: 1, duracao: 4 });
        const soForca = ajustarEstadosPelaEnergia(um('queimado', { duracao: 2 }), ctx('aura', 'mana', { cenario: cen({ energiaTurnos: 0 }) }));
        expect(soForca.aplicados[0]).toMatchObject({ forca: 1.5, duracao: 2 });
    });
    it('avisos juntam por lado e energia; o oculto fica marcado', () => {
        const r = ajustarEstadosPelaEnergia([{ id: 'queimado', stacks: 1 }, { id: 'sangrando', stacks: 1 }, { id: 'cond_circuito', stacks: 1 }], ctx('aura', 'mana', { oculta: true }));
        expect(r.avisos).toHaveLength(1);
        expect(r.avisos[0].oculta).toBe(true);
        expect(r.avisos[0].texto).toContain('Queimado');
        expect(r.avisos[0].texto).toContain('Circuito Elétrico');
    });
});

describe('ajustarAoAcertarPelaEnergia', () => {
    const dreno = (extra) => ({ tipo: 'drenarEnergiaAlvo', modo: 'fixo', valor: 10, energia: 'mana', ...extra });
    const debuff = (extra) => ({ tipo: 'debuffAlvo', modo: 'fixo', valor: 3, atributo: 'evasiva', duracao: 3, ...extra });
    const cura = (extra) => ({ tipo: 'reduzirCuraAlvo', fator: 0.5, valor: 0.5, duracao: 2, ...extra });
    const ajustar = (e, a, alvo = 'mana') => ajustarAoAcertarPelaEnergia([e], ctx(a, alvo)).entradas[0];
    it('dreno compara com a energia drenada, não com a usada pelo alvo', () => {
        expect(ajustar(dreno(), 'aura', 'aura').valor).toBe(15);
        expect(ajustar(dreno(), 'chakra').valor).toBe(5);
        expect(ajustar(dreno({ energia: 'corpo' }), 'aura').valor).toBe(10);
    });
    it('dreno percentual não passa de 100', () => expect(ajustar(dreno({ modo: 'percMax', valor: 90 }), 'aura').valor).toBe(100));
    it('debuff: inteiro continua inteiro, nunca some; duração +1 só na vantagem', () => {
        expect(ajustar(debuff(), 'aura')).toMatchObject({ valor: 5, duracao: 4 });
        expect(ajustar(debuff({ valor: 1 }), 'chakra')).toMatchObject({ valor: 1, duracao: 3 });
    });
    it('cura reduzida: o corte muda, não o fator; nunca abaixo de 0,01', () => {
        expect(ajustar(cura(), 'aura')).toMatchObject({ fator: 0.25, duracao: 3 });
        expect(ajustar(cura(), 'chakra')).toMatchObject({ fator: 0.75, duracao: 2 });
        expect(ajustar(cura({ fator: 0.1 }), 'aura').fator).toBe(0.01);
    });
    it('cura com fator inválido, outros tipos e nulos ficam como vieram', () => {
        const entradas = [null, { tipo: 'curarAtacante', valor: 5 }, cura({ fator: 'abc' })];
        const r = ajustarAoAcertarPelaEnergia(entradas, ctx('aura'));
        expect(r.entradas).toEqual(entradas);
        expect(r.avisos).toEqual([]);
        expect(ajustarAoAcertarPelaEnergia(undefined, ctx('aura'))).toEqual({ entradas: [], avisos: [] });
    });
    it('não muta a entrada original', () => {
        const e = debuff();
        ajustar(e, 'aura');
        expect(e).toEqual(debuff());
    });
});

describe('ajustarPenalidadesPelaEnergia', () => {
    const pen = { atributo: 'forca', propriedade: 'base', valor: -4 };
    const bom = { atributo: 'forca', propriedade: 'base', valor: 4 };
    const mult = { atributo: 'forca', propriedade: 'mgeral', valor: 0.5 };
    it('enfraquece', () => {
        expect([pen, mult, bom, { propriedade: 'mbase', valor: 2 }, null].map(enfraquece)).toEqual([true, true, false, false, false]);
    });
    it('penalidade e multiplicador crescem na vantagem e caem na desvantagem; o bom não muda', () => {
        const a = ajustarPenalidadesPelaEnergia([pen, mult, bom], 2, ctx('aura'));
        expect(a.buffs.map(b => b.valor)).toEqual([-6, 0.25, 4]);
        expect(a.duracao).toBe(2); // com um bônus bom junto, o prazo (um só para todos) não muda
        expect(ajustarPenalidadesPelaEnergia([pen, mult], 2, ctx('aura')).duracao).toBe(3);
        const d = ajustarPenalidadesPelaEnergia([pen, mult], 2, ctx('chakra'));
        expect(d.buffs.map(b => b.valor)).toEqual([-2, 0.75]);
        expect(d.duracao).toBe(2);
    });
    it('só buffs bons ou neutro devolve o mesmo objeto', () => {
        const l = [bom];
        expect(ajustarPenalidadesPelaEnergia(l, 2, ctx('aura'))).toEqual({ buffs: l, duracao: 2, avisos: [] });
        const p = [pen];
        expect(ajustarPenalidadesPelaEnergia(p, 2, ctx('mana')).buffs).toBe(p);
        expect(ajustarPenalidadesPelaEnergia(undefined, 0, ctx('aura')).avisos).toEqual([]);
    });
});

describe('força nas condições', () => {
    it.each([[undefined, 1], [null, 1], ['x', 1], [0, 1], [-2, 1], [Infinity, 1], ['1.5', 1.5], [0.01, FORCA_MIN], [99, FORCA_MAX], [1.234, 1.23]])(
        'normalizarForca(%s) = %s', (v, r) => expect(normalizarForca(v)).toBe(r));
    it('combinarForca: média pelas cargas, sem passar da mais forte', () => {
        expect(combinarForca('sangrando', 1, 1, 1, 1.5)).toBe(1.25);
        expect(combinarForca('sangrando', 3, 0.5, 1, 1.5)).toBe(0.75);
        expect(combinarForca('sangrando', 6, 1.5, 6, 1.5)).toBe(1.5);
        expect(combinarForca('sangrando', 6, 1, 6, 0.5)).toBe(1);
        expect(combinarForca('sangrando', 0, 1, 0, 1)).toBe(1);
        // Número igual com qualquer carga: vale a aplicação mais forte.
        expect(combinarForca('caido', 1, 1.5, 1, 0.5)).toBe(1.5);
        expect(combinarForca('caido', 1, 0.5, 1, 1)).toBe(1);
        // Surdo para de crescer na 2ª carga: dali em diante também vale a mais forte.
        expect(combinarForca('surdo', 2, 1.5, 1, 0.5)).toBe(1.5);
    });
    it('somarEstado junta forças e respeita o teto de 6', () => {
        let l = somarEstado([], 'cond_circuito', 4, 'Heroi', 1.5);
        expect(l[0]).toEqual({ id: 'cond_circuito', stacks: 4, forca: 1.5, fonte: 'Heroi' });
        l = somarEstado(l, 'cond_circuito', 4, '', 1.5);
        expect(l[0]).toMatchObject({ stacks: 6, forca: 1.5 });
        l = somarEstado(l, 'cond_circuito', 1);
        expect(l[0].stacks).toBe(6);
        expect(l[0].forca).toBe(1.5);
    });
    it('força 1 não grava o campo; somar 1 + 1 não cria forca', () => {
        const l = somarEstado(somarEstado([], 'queimado', 1), 'queimado', 1);
        expect(l).toEqual([{ id: 'queimado', stacks: 2 }]);
        expect(condicoesDaFicha({ condicoes: [{ id: 'queimado', stacks: 1, forca: 'x' }] })).toEqual([{ id: 'queimado', stacks: 1 }]);
    });
    it('aplicação fraca não deveria aliviar um número que não depende das cargas (Caído)', () => {
        const antes = [{ id: 'caido', stacks: 1, forca: 1.5 }];
        const depois = somarEstado(antes, 'caido', 1, '', 0.5);
        expect(modificadoresDeEstados({ condicoes: depois }).movimentoMult).toBeLessThanOrEqual(modificadoresDeEstados({ condicoes: antes }).movimentoMult);
    });
    it('juntarAplicados combina a força', () => {
        expect(juntarAplicados([{ id: 'queimado', stacks: 1, forca: 1.5 }, { id: 'queimado', stacks: 1 }])).toEqual([{ id: 'queimado', stacks: 2, forca: 1.25 }]);
        expect(juntarAplicados([{ id: 'queimado', stacks: 2 }, { id: 'queimado', stacks: 1 }])).toEqual([{ id: 'queimado', stacks: 3 }]);
    });
    it('fatorCustoDosEstados: energia certa, "qualquer", cargas e força', () => {
        const f = { condicoes: [{ id: 'cond_circuito', stacks: 2, forca: 1.5 }, { id: 'cond_geral', stacks: 1 }] };
        expect(fatorCustoDosEstados(f, 'mana')).toBeCloseTo(1 + 1.2 + 0.1);
        expect(fatorCustoDosEstados(f, 'aura')).toBeCloseTo(1.1);
        expect(fatorCustoDosEstados(null, 'mana')).toBe(1);
        expect(fatorCustoDosEstados({ condicoes: [{ id: 'queimado', stacks: 6 }] }, 'mana')).toBe(1);
    });
    it('dados por turno e ao ser atingido escalam (mínimo 1 dado)', () => {
        const f = (forca) => ({ condicoes: [{ id: 'cond_circuito', stacks: 2, ...(forca ? { forca } : {}) }] });
        expect(danoDeEstadosNoTurno(f(), () => 1).partes[0].dado).toBe('4d6');
        expect(danoDeEstadosNoTurno(f(1.5), () => 1).partes[0].dado).toBe('6d6');
        expect(danoDeEstadosNoTurno(f(0.5), () => 1).partes[0].dado).toBe('2d6');
        expect(danoAoSerAtingido(f(1.5), () => 1).partes[0].dado).toBe('3d6');
        expect(danoAoSerAtingido({ condicoes: [{ id: 'cond_circuito', stacks: 1, forca: 0.1 }] }, () => 1).total).toBe(1);
    });
    it('golpe enfraquecido e resumo usam a força', () => {
        const f = { condicoes: [{ id: 'cond_circuito', stacks: 1, forca: 1.5 }] };
        expect(fatorDosEstadosNoGolpe(f, ['mana'])).toBeCloseTo(0.7);
        const t = resumoDosEstados(f).join(' | ');
        expect(t).toContain('3d6 de dano no começo do turno');
        expect(t).toContain('30% menos Poder');
        expect(t).toContain('gastar mana custa +60%');
    });
    it('ficha sem forca é idêntica à com forca 1', () => {
        const lista = [{ id: 'queimado', stacks: 2 }, { id: 'debilitado', stacks: 2 }, { id: 'cond_circuito', stacks: 1 }, { id: 'envenenado', stacks: 1 }];
        const a = { condicoes: lista };
        const b = { condicoes: lista.map(c => ({ ...c, forca: 1 })) };
        expect(modificadoresDeEstados(a)).toEqual(modificadoresDeEstados(b));
        expect(resumoDosEstados(a)).toEqual(resumoDosEstados(b));
        expect(danoDeEstadosNoTurno(a, () => 2)).toEqual(danoDeEstadosNoTurno(b, () => 2));
        expect(condicoesDaFicha(b)).toEqual(lista);
    });
    it('porcentagem e custo de defesa escalam com a força', () => {
        const m = (forca) => modificadoresDeEstados({ condicoes: [{ id: 'debilitado', stacks: 2, forca }, { id: 'queimado', stacks: 1, forca }] });
        expect(m(1.5).resistenciaMult).toBeCloseTo(0.55);
        expect(m(1.5).custoDefesaMult).toBeCloseTo(1.15);
        expect(m(0.5).custoDefesaMult).toBeCloseTo(1.05);
    });
    it('o corte de cura do Sangrando (porcentagem) deveria seguir a força', () => {
        const forte = modificadoresDeEstados({ condicoes: [{ id: 'sangrando', stacks: 1, forca: 1.5 }] }).curaMult;
        const fraco = modificadoresDeEstados({ condicoes: [{ id: 'sangrando', stacks: 1, forca: 0.5 }] }).curaMult;
        expect(fraco).toBeGreaterThan(forte);
    });
});

describe('normalizarMecanica: custoMais', () => {
    it('grava, limita a 500 e só aceita energia conhecida', () => {
        expect(normalizarMecanica({ custoMais: '40', custoMaisEnergia: 'mana' })).toEqual({ custoMais: 40, custoMaisEnergia: 'mana' });
        expect(LIMITE_CUSTO_MAIS).toBe(500);
        expect(normalizarMecanica({ custoMais: 9999, custoMaisEnergia: 'ki' })).toEqual({ custoMais: 500 });
    });
    it.each([0, -5, '', 'abc', null, undefined, NaN, 0.4])('custoMais %s some junto com a energia', (v) => {
        expect(normalizarMecanica({ custoMais: v, custoMaisEnergia: 'mana' })).toEqual({});
    });
    it('a definição só leva custoMais quando há número', () => {
        expect(definirEstadoDaMesa('cond_a', { mecanica: { custoMais: 10 } }).custoMais).toEqual({ pct: 10, energia: '' });
        expect(definirEstadoDaMesa('cond_a', { mecanica: {} }).custoMais).toBeUndefined();
    });
});
