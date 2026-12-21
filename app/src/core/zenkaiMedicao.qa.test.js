import { describe, it, expect, vi, beforeEach } from 'vitest';
import { tetosDeEnergia, fracaoDeGastoDeEnergia, registrarGastoDeEnergia, temFormaAtiva, medirTurnoZenkai, zenkaiAposGasto } from './zenkaiMedicao';
import { novaTelemetriaZenkai } from './zenkai';

// Tetos controlados pela propria ficha ({ teto }); `explode` simula falha do calculo de vitais.
vi.mock('./vitals.js', async (importOriginal) => {
    const orig = await importOriginal();
    return {
        ...orig,
        getTetoExibidoComFator: (k, f) => {
            if (f && f[k] && f[k].explode) throw new Error('falha de vitais');
            return f && f[k] && f[k].teto !== undefined ? f[k].teto : orig.getTetoExibidoComFator(k, f);
        },
    };
});

const tele = (o = {}) => ({ ...novaTelemetriaZenkai(), vidaMax: 100000, ...o });
// chakra 1000, mana 3000, aura 0, corpo 6000 -> total 10.000
const fichaZ = (o = {}, raiz = {}) => ({
    vida: { atual: 100000 },
    chakra: { atual: 1000, teto: 1000 }, mana: { atual: 3000, teto: 3000 }, aura: { atual: 0, teto: 0 }, corpo: { atual: 6000, teto: 6000 },
    combate: { zenkaiLigado: true, zenkai: tele(o) },
    ...raiz,
});

beforeEach(() => { vi.restoreAllMocks(); });

describe('tetosDeEnergia', () => {
    it('devolve o teto de cada energia e a soma', () => {
        expect(tetosDeEnergia(fichaZ())).toEqual({ tetos: { chakra: 1000, mana: 3000, aura: 0, corpo: 6000 }, total: 10000 });
    });
    it('ficha nula ou vazia: tudo 0', () => {
        const zero = { tetos: { chakra: 0, mana: 0, aura: 0, corpo: 0 }, total: 0 };
        expect(tetosDeEnergia(null)).toEqual(zero);
        expect(tetosDeEnergia(undefined)).toEqual(zero);
        expect(tetosDeEnergia({})).toEqual(zero);
    });
    it('energia ausente na ficha conta 0 sem afetar as outras', () => {
        const f = fichaZ(); delete f.mana;
        expect(tetosDeEnergia(f).total).toBe(7000);
    });
    it('teto negativo vira 0; NaN/texto viram 0', () => {
        const f = fichaZ(); f.chakra.teto = -50; f.mana.teto = 'abc'; f.corpo.teto = NaN;
        expect(tetosDeEnergia(f)).toEqual({ tetos: { chakra: 0, mana: 0, aura: 0, corpo: 0 }, total: 0 });
    });
    it('teto em string numerica e aceito', () => {
        const f = fichaZ(); f.chakra.teto = '250';
        expect(tetosDeEnergia(f).tetos.chakra).toBe(250);
    });
    it('falha no calculo de uma energia vira 0 e nao lanca', () => {
        const f = fichaZ(); f.mana.explode = true;
        expect(() => tetosDeEnergia(f)).not.toThrow();
        expect(tetosDeEnergia(f).tetos.mana).toBe(0);
        expect(tetosDeEnergia(f).total).toBe(7000);
    });
});

describe('fracaoDeGastoDeEnergia', () => {
    it('dreno vale valor / soma dos tetos', () => {
        expect(fracaoDeGastoDeEnergia(fichaZ(), { drenos: [{ key: 'mana', valor: 1000 }] })).toBeCloseTo(0.1, 10);
    });
    it('varios drenos somam; chaves que nao sao energia sao ignoradas', () => {
        const r = fracaoDeGastoDeEnergia(fichaZ(), { drenos: [{ key: 'mana', valor: 1000 }, { key: 'chakra', valor: 500 }, { key: 'vida', valor: 99999 }, { key: 'pv', valor: 5 }] });
        expect(r).toBeCloseTo(0.15, 10);
    });
    it('custoPoder so conta com semDesgaste === true, perc% do teto da propria energia', () => {
        const r = fracaoDeGastoDeEnergia(fichaZ(), { custosPoder: [
            { energia: 'corpo', perc: 10, semDesgaste: true },   // 10% de 6000 = 600 -> 0.06
            { energia: 'mana', perc: 50, semDesgaste: false },    // ja tem dreno: nao conta
            { energia: 'mana', perc: 50 },                        // sem flag: nao conta
            { energia: 'mana', perc: 50, semDesgaste: 'true' },   // so true estrito
        ] });
        expect(r).toBeCloseTo(0.06, 10);
    });
    it('dreno e custoPoder semDesgaste somam juntos', () => {
        const r = fracaoDeGastoDeEnergia(fichaZ(), { drenos: [{ key: 'mana', valor: 1000 }], custosPoder: [{ energia: 'corpo', perc: 10, semDesgaste: true }] });
        expect(r).toBeCloseTo(0.16, 10);
    });
    it('sem teto total (ficha sem energias) devolve 0', () => {
        expect(fracaoDeGastoDeEnergia({}, { drenos: [{ key: 'mana', valor: 10 }] })).toBe(0);
        expect(fracaoDeGastoDeEnergia(null, { drenos: [{ key: 'mana', valor: 10 }] })).toBe(0);
    });
    it('sem argumento de gasto, ou listas vazias, devolve 0', () => {
        expect(fracaoDeGastoDeEnergia(fichaZ())).toBe(0);
        expect(fracaoDeGastoDeEnergia(fichaZ(), {})).toBe(0);
        expect(fracaoDeGastoDeEnergia(fichaZ(), { drenos: [], custosPoder: [] })).toBe(0);
    });
    it('valores zero, negativos, invalidos e entradas nulas sao ignorados', () => {
        const r = fracaoDeGastoDeEnergia(fichaZ(), {
            drenos: [null, undefined, { key: 'mana', valor: 0 }, { key: 'mana', valor: -100 }, { key: 'mana', valor: 'abc' }, { key: 'mana' }],
            custosPoder: [null, { energia: 'corpo', perc: 0, semDesgaste: true }, { energia: 'corpo', perc: -5, semDesgaste: true }, { energia: 'corpo', perc: 'x', semDesgaste: true }, { energia: 'vida', perc: 50, semDesgaste: true }],
        });
        expect(r).toBe(0);
    });
    it('listas que nao sao array sao tratadas como vazias', () => {
        expect(fracaoDeGastoDeEnergia(fichaZ(), { drenos: 'x', custosPoder: { a: 1 } })).toBe(0);
        expect(fracaoDeGastoDeEnergia(fichaZ(), { drenos: null, custosPoder: null })).toBe(0);
    });
    it('perc acima de 100 nao e limitado aqui (o teto por turno e aplicado ao fechar o turno)', () => {
        expect(fracaoDeGastoDeEnergia(fichaZ(), { custosPoder: [{ energia: 'corpo', perc: 200, semDesgaste: true }] })).toBeCloseTo(1.2, 10);
    });
    it('energia com teto 0 contribui 0 no custoPoder', () => {
        expect(fracaoDeGastoDeEnergia(fichaZ(), { custosPoder: [{ energia: 'aura', perc: 100, semDesgaste: true }] })).toBe(0);
    });
    it('resultado nao finito vira 0', () => {
        expect(fracaoDeGastoDeEnergia(fichaZ(), { drenos: [{ key: 'mana', valor: Infinity }] })).toBe(0);
    });
});

describe('registrarGastoDeEnergia', () => {
    it('com Zenkai ligado e telemetria aberta soma no buffer e devolve true', () => {
        const f = fichaZ();
        expect(registrarGastoDeEnergia(f, { drenos: [{ key: 'mana', valor: 1000 }] })).toBe(true);
        expect(f.combate.zenkai.energiaBuffer).toBeCloseTo(0.1, 10);
        registrarGastoDeEnergia(f, { drenos: [{ key: 'mana', valor: 1000 }] });
        expect(f.combate.zenkai.energiaBuffer).toBeCloseTo(0.2, 10);
    });
    it('Zenkai desligado, ausente ou telemetria fechada: false e nada muda', () => {
        const off = fichaZ(); off.combate.zenkaiLigado = false;
        expect(registrarGastoDeEnergia(off, { drenos: [{ key: 'mana', valor: 1000 }] })).toBe(false);
        expect(off.combate.zenkai.energiaBuffer).toBe(0);
        const fechada = fichaZ(); delete fechada.combate.zenkai;
        expect(registrarGastoDeEnergia(fechada, { drenos: [{ key: 'mana', valor: 1000 }] })).toBe(false);
        expect(registrarGastoDeEnergia({}, { drenos: [] })).toBe(false);
        expect(registrarGastoDeEnergia(null, {})).toBe(false);
    });
    it('gasto zero nao registra', () => {
        const f = fichaZ();
        expect(registrarGastoDeEnergia(f, { drenos: [] })).toBe(false);
        expect(registrarGastoDeEnergia(f)).toBe(false);
        expect(f.combate.zenkai.energiaBuffer).toBe(0);
    });
    it('erro interno e engolido (loga e devolve false)', () => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
        const f = fichaZ(); Object.defineProperty(f.combate, 'zenkaiLigado', { get() { throw new Error('boom'); } });
        expect(registrarGastoDeEnergia(f, { drenos: [{ key: 'mana', valor: 1 }] })).toBe(false);
        expect(spy).toHaveBeenCalled();
    });
});

describe('temFormaAtiva', () => {
    it('true so para poder ativo da categoria forma (sem diferenca de caixa)', () => {
        expect(temFormaAtiva({ poderes: [{ ativa: true, categoria: 'forma' }] })).toBe(true);
        expect(temFormaAtiva({ poderes: [{ ativa: true, categoria: 'Forma' }] })).toBe(true);
        expect(temFormaAtiva({ poderes: [{ ativa: true, categoria: 'FORMA' }] })).toBe(true);
    });
    it('inativa, outra categoria ou sem categoria: false', () => {
        expect(temFormaAtiva({ poderes: [{ ativa: false, categoria: 'forma' }] })).toBe(false);
        expect(temFormaAtiva({ poderes: [{ ativa: true, categoria: 'tecnica' }] })).toBe(false);
        expect(temFormaAtiva({ poderes: [{ ativa: true }] })).toBe(false);
        expect(temFormaAtiva({ poderes: [{ ativa: true, categoria: 'formas' }] })).toBe(false);
    });
    it('ficha nula, sem poderes, poderes nao-array e itens nulos: false', () => {
        expect(temFormaAtiva(null)).toBe(false);
        expect(temFormaAtiva(undefined)).toBe(false);
        expect(temFormaAtiva({})).toBe(false);
        expect(temFormaAtiva({ poderes: 'forma' })).toBe(false);
        expect(temFormaAtiva({ poderes: [null, undefined] })).toBe(false);
    });
    it('basta uma forma ativa entre varios poderes', () => {
        expect(temFormaAtiva({ poderes: [{ ativa: true, categoria: 'x' }, null, { ativa: true, categoria: 'forma' }] })).toBe(true);
    });
});

describe('medirTurnoZenkai', () => {
    it('registra turno, fadiga, forma e razao', () => {
        const f = fichaZ({}, { poderes: [{ ativa: true, categoria: 'forma' }], vida: { atual: 50000 } });
        f.combate.fadigaExtra = 30;
        expect(medirTurnoZenkai(f, { razao: 1.5, vidaMaxBruta: 100000 })).toBe(true);
        const z = f.combate.zenkai;
        expect(z.turnos).toBe(1);
        expect(z.fadigaPico).toBe(30);
        expect(z.formasTurnos).toBe(1);
        expect(z.razaoSoma).toBe(1.5);
        expect(z.razaoTurnos).toBe(1);
        expect(z.vidaMinimaFracao).toBe(0.5);
    });
    it('razao null (sem oponente) nao conta razao; razao > 2 e limitada a 2', () => {
        const f = fichaZ();
        medirTurnoZenkai(f, { razao: null });
        expect(f.combate.zenkai.razaoTurnos).toBe(0);
        medirTurnoZenkai(f, { razao: 10 });
        expect(f.combate.zenkai.razaoSoma).toBe(2);
        expect(f.combate.zenkai.razaoTurnos).toBe(1);
    });
    it('fadiga acima de 100 e limitada; pico nunca diminui', () => {
        const f = fichaZ(); f.combate.fadigaExtra = 500;
        medirTurnoZenkai(f);
        expect(f.combate.zenkai.fadigaPico).toBe(100);
        f.combate.fadigaExtra = 10;
        medirTurnoZenkai(f);
        expect(f.combate.zenkai.fadigaPico).toBe(100);
        expect(f.combate.zenkai.turnos).toBe(2);
    });
    it('Zenkai desligado ou fechado devolve false e nao muda a ficha', () => {
        const off = fichaZ(); off.combate.zenkaiLigado = false;
        const antes = JSON.stringify(off);
        expect(medirTurnoZenkai(off)).toBe(false);
        expect(JSON.stringify(off)).toBe(antes);
        expect(medirTurnoZenkai({})).toBe(false);
        expect(medirTurnoZenkai(null)).toBe(false);
    });
    it('sem segundo argumento usa os padroes', () => {
        const f = fichaZ();
        expect(medirTurnoZenkai(f)).toBe(true);
        expect(f.combate.zenkai.turnos).toBe(1);
    });
    it('erro interno e engolido e devolve false', () => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
        const f = fichaZ(); Object.defineProperty(f.combate, 'zenkaiLigado', { get() { throw new Error('boom'); } });
        expect(medirTurnoZenkai(f)).toBe(false);
        expect(spy).toHaveBeenCalled();
    });
});

describe('zenkaiAposGasto', () => {
    it('devolve so os campos alterados de combate/zenkai sem mutar a ficha original', () => {
        const f = fichaZ();
        const antes = JSON.stringify(f);
        const r = zenkaiAposGasto(f, { drenos: [{ key: 'mana', valor: 1000 }] });
        expect(r).not.toBeNull();
        expect(Object.keys(r)).toEqual(['combate/zenkai/energiaBuffer']);
        expect(r['combate/zenkai/energiaBuffer']).toBeCloseTo(0.1, 10);
        expect(JSON.stringify(f)).toBe(antes);
    });
    it('null quando nada foi registrado (sem gasto, Zenkai desligado, ficha nula)', () => {
        expect(zenkaiAposGasto(fichaZ(), { drenos: [] })).toBeNull();
        const off = fichaZ(); off.combate.zenkaiLigado = false;
        expect(zenkaiAposGasto(off, { drenos: [{ key: 'mana', valor: 1000 }] })).toBeNull();
        expect(zenkaiAposGasto(null, {})).toBeNull();
    });
});
