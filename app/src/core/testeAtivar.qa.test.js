import { describe, it, expect, vi } from 'vitest';
import { normalizarTesteAtivar, nomeDoTesteAtivar, descreverTesteAtivar, rolarTesteAtivar, registrarFalhaAoAtivar, LIMITE_CD_ATIVAR, TESTE_PURO } from './testeAtivar';

const ficha = (extra = {}) => ({ forca: { base: 25000 }, proficienciaBase: 3, proficiencias: {}, ...extra });
const poder = (testeAtivar) => ({ id: 'p1', nome: 'Postura', testeAtivar });
const fixo = (n) => () => n;

describe('testeAtivar: normalizacao', () => {
    it('aceita puro, atributo e pericia validos', () => {
        expect(normalizarTesteAtivar({ teste: 'puro', cd: 6 })).toEqual({ teste: 'puro', cd: 6 });
        expect(normalizarTesteAtivar({ teste: 'forca', cd: 10 })).toEqual({ teste: 'forca', cd: 10 });
        expect(normalizarTesteAtivar({ teste: 'atletismo', cd: 12 })).toEqual({ teste: 'atletismo', cd: 12 });
    });
    it.each([[null], [undefined], [''], [0], ['texto'], [[]], [[{ teste: 'puro', cd: 5 }]], [true]])('entrada %j vira null', (v) => {
        expect(normalizarTesteAtivar(v)).toBeNull();
    });
    it.each([['inexistente'], [''], [null], [undefined], [7], ['PURO'], ['Forca']])('teste %j invalido vira null', (t) => {
        expect(normalizarTesteAtivar({ teste: t, cd: 5 })).toBeNull();
    });
    it.each([[0], [-1], [-100], [0.5], ['abc'], [''], [null], [undefined], [NaN], [Infinity], [-Infinity]])('cd %j invalida vira null', (cd) => {
        expect(normalizarTesteAtivar({ teste: 'puro', cd })).toBeNull();
    });
    it('cd decimal e truncada, texto numerico com virgula funciona', () => {
        expect(normalizarTesteAtivar({ teste: 'puro', cd: 5.9 }).cd).toBe(5);
        expect(normalizarTesteAtivar({ teste: 'puro', cd: '7,8' }).cd).toBe(7);
        expect(normalizarTesteAtivar({ teste: 'puro', cd: '12' }).cd).toBe(12);
    });
    it('limites: 1 passa, 999 passa, acima e limitado a 999', () => {
        expect(normalizarTesteAtivar({ teste: 'puro', cd: 1 }).cd).toBe(1);
        expect(normalizarTesteAtivar({ teste: 'puro', cd: 999 }).cd).toBe(999);
        expect(normalizarTesteAtivar({ teste: 'puro', cd: 1000 }).cd).toBe(LIMITE_CD_ATIVAR);
        expect(normalizarTesteAtivar({ teste: 'puro', cd: 1e30 }).cd).toBe(999);
    });
    it('descarta chaves extras e nao muta a entrada', () => {
        const entrada = { teste: 'puro', cd: 5, lixo: 1 };
        const copia = JSON.parse(JSON.stringify(entrada));
        expect(normalizarTesteAtivar(entrada)).toEqual({ teste: 'puro', cd: 5 });
        expect(entrada).toEqual(copia);
    });
    it('constante TESTE_PURO e o texto puro', () => { expect(TESTE_PURO).toBe('puro'); });
});

describe('testeAtivar: nome e descricao', () => {
    it('nomes legiveis', () => {
        expect(nomeDoTesteAtivar('puro')).toBe('d20 puro');
        expect(nomeDoTesteAtivar('forca')).toBe('Força');
        expect(nomeDoTesteAtivar('atletismo')).toBe('Atletismo');
    });
    it('descreve ou devolve vazio', () => {
        expect(descreverTesteAtivar(poder({ teste: 'puro', cd: 6 }))).toBe('teste para ligar: d20 puro 6+');
        expect(descreverTesteAtivar(poder({ teste: 'atletismo', cd: 15 }))).toBe('teste para ligar: Atletismo 15+');
        expect(descreverTesteAtivar(poder(undefined))).toBe('');
        expect(descreverTesteAtivar(poder({ teste: 'x', cd: 3 }))).toBe('');
        expect(descreverTesteAtivar(null)).toBe('');
        expect(descreverTesteAtivar(undefined)).toBe('');
    });
});

describe('testeAtivar: rolagem', () => {
    it('sem teste valido devolve null e nunca rola', () => {
        const rolar = vi.fn(() => 20);
        expect(rolarTesteAtivar(ficha(), poder(undefined), rolar)).toBeNull();
        expect(rolarTesteAtivar(ficha(), poder({ teste: 'puro', cd: 0 }), rolar)).toBeNull();
        expect(rolarTesteAtivar(ficha(), null, rolar)).toBeNull();
        expect(rolar).not.toHaveBeenCalled();
    });
    it('puro: total e o dado, sem bonus mesmo com atributo alto', () => {
        const r = rolarTesteAtivar(ficha({ forca: { base: 99000 }, proficienciaBase: 50 }), poder({ teste: 'puro', cd: 6 }), fixo(5));
        expect(r).toEqual({ passou: false, total: 5, dado: 5, cd: 6, rotulo: 'd20 puro' });
    });
    it('puro: passa exatamente no limite (total === cd) e falha um abaixo', () => {
        expect(rolarTesteAtivar(ficha(), poder({ teste: 'puro', cd: 6 }), fixo(6)).passou).toBe(true);
        expect(rolarTesteAtivar(ficha(), poder({ teste: 'puro', cd: 6 }), fixo(5)).passou).toBe(false);
        expect(rolarTesteAtivar(ficha(), poder({ teste: 'puro', cd: 6 }), fixo(7)).passou).toBe(true);
    });
    it('puro: so rola uma vez', () => {
        const rolar = vi.fn(() => 10);
        rolarTesteAtivar(ficha(), poder({ teste: 'puro', cd: 6 }), rolar);
        expect(rolar).toHaveBeenCalledTimes(1);
    });
    it('puro: cd 1 sempre passa e cd 999 nunca passa', () => {
        expect(rolarTesteAtivar(ficha(), poder({ teste: 'puro', cd: 1 }), fixo(1)).passou).toBe(true);
        expect(rolarTesteAtivar(ficha(), poder({ teste: 'puro', cd: 999 }), fixo(20)).passou).toBe(false);
    });
    it('atributo soma a dezena do atributo (25000 -> 25)', () => {
        const r = rolarTesteAtivar(ficha(), poder({ teste: 'forca', cd: 30 }), fixo(5));
        expect(r.dado).toBe(5);
        expect(r.total).toBe(30);
        expect(r.passou).toBe(true);
        expect(r.rotulo).toBe('Força');
    });
    it('pericia soma dezena + proficiencia x proficienciaBase', () => {
        const f = ficha({ proficiencias: { atletismo: 2 } });
        const r = rolarTesteAtivar(f, poder({ teste: 'atletismo', cd: 36 }), fixo(5));
        expect(r.total).toBe(5 + 25 + 6);
        expect(r.passou).toBe(true);
        expect(rolarTesteAtivar(f, poder({ teste: 'atletismo', cd: 37 }), fixo(5)).passou).toBe(false);
    });
    it('pericia sem proficiencia nao soma o bonus', () => {
        const r = rolarTesteAtivar(ficha(), poder({ teste: 'atletismo', cd: 1 }), fixo(5));
        expect(r.total).toBe(30);
    });
    it('ficha sem atributo (base ausente) nao quebra: total = dado', () => {
        const r = rolarTesteAtivar({}, poder({ teste: 'forca', cd: 5 }), fixo(5));
        expect(r.total).toBe(5);
        expect(r.passou).toBe(true);
    });
    it('rolagem padrao fica entre 1 e 20', () => {
        for (let i = 0; i < 100; i++) {
            const r = rolarTesteAtivar(ficha(), poder({ teste: 'puro', cd: 1 }));
            expect(r.dado).toBeGreaterThanOrEqual(1);
            expect(r.dado).toBeLessThanOrEqual(20);
        }
    });
    it('rolagem padrao usa Math.random (0 -> 1, 0.999 -> 20)', () => {
        const s = vi.spyOn(Math, 'random').mockReturnValue(0);
        expect(rolarTesteAtivar(ficha(), poder({ teste: 'puro', cd: 1 })).dado).toBe(1);
        s.mockReturnValue(0.9999);
        expect(rolarTesteAtivar(ficha(), poder({ teste: 'puro', cd: 1 })).dado).toBe(20);
        s.mockRestore();
    });
});

describe('testeAtivar: falha registra recarga', () => {
    it('em combate (iniciativa > 0) trava ate o proximo turno', () => {
        const p = poder({ teste: 'puro', cd: 6 });
        registrarFalhaAoAtivar({ iniciativa: 12 }, p);
        expect(p.recargaRestante).toBe(1);
    });
    it.each([[0], [-1], [undefined], [null], ['abc']])('fora de combate (iniciativa %j) nao grava recarga', (ini) => {
        const p = poder({ teste: 'puro', cd: 6 });
        registrarFalhaAoAtivar({ iniciativa: ini }, p);
        expect(p).not.toHaveProperty('recargaRestante');
    });
    it('ficha nula nao quebra', () => {
        const p = poder({ teste: 'puro', cd: 6 });
        expect(() => registrarFalhaAoAtivar(null, p)).not.toThrow();
        expect(p).not.toHaveProperty('recargaRestante');
    });
});
