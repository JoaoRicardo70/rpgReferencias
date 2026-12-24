import { describe, it, expect } from 'vitest';
import {
    normalizarRequisitos, descreverRequisito, requisitoAtendido, avaliarRequisitos, mesmoRequisito,
    comNomesNasReferencias, referenciasParaCopia, desligarSemRequisito,
} from './requisitosHabilidade';
import { ligarPoderNoRascunho, desligarOQuePerdeuRequisito } from './custoPorTurno';
import { fontesDoGolpe } from './fontesDoGolpe';

const req = (extra = {}) => ({ tipo: 'contador', id: 'c1', minimo: 3, ...extra });
const ficha = (valor = 3, extra = {}) => ({ contadores: [{ id: 'c1', nome: 'Cargas', valor, min: 0, max: 10 }], poderes: [], ataquesElementais: [], inventario: [], ...extra });

describe('requisito contador: normalizar', () => {
    it.each([[3, 3], ['4', 4], [0, 1], [-5, 1], ['abc', 1], [undefined, 1], [2.9, 2], [1e9, 9999]])('minimo %s vira %s', (entra, sai) => {
        expect(normalizarRequisitos([req({ minimo: entra })])[0].minimo).toBe(sai);
    });
    it('sem id nem nome é descartado; repetido (mesmo contador) entra uma vez', () => {
        expect(normalizarRequisitos([{ tipo: 'contador', minimo: 2 }])).toEqual([]);
        expect(normalizarRequisitos([req(), req({ minimo: 5 })])).toHaveLength(1);
        expect(mesmoRequisito(req(), req({ minimo: 9 }))).toBe(true);
    });
});

describe('requisito contador: descrever e atender', () => {
    it('atende a partir do mínimo', () => {
        expect(requisitoAtendido(ficha(2), req())).toBe(false);
        expect(requisitoAtendido(ficha(3), req())).toBe(true);
        expect(requisitoAtendido(ficha(9), req())).toBe(true);
        expect(requisitoAtendido({}, req())).toBe(false);
    });
    it('acha pelo nome sem acento/caixa', () => {
        expect(requisitoAtendido(ficha(5), { tipo: 'contador', nome: 'CARGAS', minimo: 1 })).toBe(true);
    });
    it('textos', () => {
        expect(descreverRequisito(ficha(1), req())).toBe('Cargas em 3 ou mais (agora 1)');
        expect(descreverRequisito({}, req({ nome: 'Cargas' }))).toBe('contador Cargas (não está na ficha)');
        expect(descreverRequisito({}, req())).toBe('contador (não está na ficha)');
    });
});

describe('cópia', () => {
    it('grava o nome e depois tira o id', () => {
        const { requisitos } = comNomesNasReferencias(ficha(), { requisitos: [req()] });
        expect(requisitos[0].nome).toBe('Cargas');
        const copia = referenciasParaCopia({ requisitos });
        expect(copia.requisitos).toEqual([{ tipo: 'contador', nome: 'Cargas', minimo: 3 }]);
    });
});

describe('cobrado só para ligar', () => {
    const base = (valor, extra = {}) => ficha(valor, { poderes: [{ id: 'p', nome: 'Rajada', ativa: false, requisitos: [req()] }], ...extra });
    it('não liga sem carga; liga com carga; continua ligado depois de gastar', () => {
        const f = base(2);
        expect(ligarPoderNoRascunho(f, 'p')).toMatchObject({ ok: false, motivo: 'falta Cargas em 3 ou mais (agora 2)' });
        f.contadores[0].valor = 3;
        expect(ligarPoderNoRascunho(f, 'p').ok).toBe(true);
        f.contadores[0].valor = 0;
        expect(desligarOQuePerdeuRequisito(f)).toEqual([]);
        expect(f.poderes[0].ativa).toBe(true);
        expect(avaliarRequisitos(f, f.poderes[0]).ok).toBe(true);
        expect(avaliarRequisitos(f, { ...f.poderes[0], ativa: false }).ok).toBe(false);
    });
    it('os outros requisitos de um Poder ligado continuam valendo', () => {
        const f = base(3);
        f.poderes[0].ativa = true;
        f.poderes[0].requisitos.push({ tipo: 'ligado', ref: { tipo: 'poder', id: 'x' } });
        expect(desligarSemRequisito(f, (fi) => { fi.poderes[0].ativa = false; return true; })).toEqual(['Rajada']);
    });
    it('Técnica continua equipada sem carga, mas fora das fontes do golpe', () => {
        const t = { id: 't', nome: 'Disparo', equipado: true, requisitos: [req()] };
        const f = ficha(0, { ataquesElementais: [t] });
        expect(desligarOQuePerdeuRequisito(f)).toEqual([]);
        expect(f.ataquesElementais[0].equipado).toBe(true);
        expect(fontesDoGolpe(f).tecnicas.map(x => x.nome)).not.toContain('Disparo');
        f.contadores[0].valor = 3;
        expect(fontesDoGolpe(f).tecnicas.map(x => x.nome)).toContain('Disparo');
    });
    it('Técnica com outro requisito perdido ainda é desequipada', () => {
        const f = ficha(0, { ataquesElementais: [{ id: 't', nome: 'T', equipado: true, requisitos: [req(), { tipo: 'ligado', ref: { tipo: 'poder', id: 'x' } }] }] });
        desligarOQuePerdeuRequisito(f);
        expect(f.ataquesElementais[0].equipado).toBe(false);
    });
});
