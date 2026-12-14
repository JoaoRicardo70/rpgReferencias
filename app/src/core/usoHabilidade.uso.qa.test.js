import { describe, it, expect, vi } from 'vitest';
import {
    normalizarUsoHabilidade, normalizarUsoTecnica, tipoAcaoDoUso, poderConsomeNoGolpe, tecnicaConsomeNoGolpe,
    consumirNoFimDoGolpe, fontesComEscolha, fontesComTipoEscolhido, rotuloUsoHabilidade, chaveFonteGolpe, temEscolhaDeTipo,
} from './usoHabilidade';

describe('normalizarUso*', () => {
    it('habilidade: valores validos passam, o resto vira ligar', () => {
        expect(normalizarUsoHabilidade('ligar')).toBe('ligar');
        expect(normalizarUsoHabilidade('ataque')).toBe('ataque');
        expect(normalizarUsoHabilidade('infusao')).toBe('infusao');
        [undefined, null, '', 'ATAQUE', 'x', 3, {}].forEach(v => expect(normalizarUsoHabilidade(v)).toBe('ligar'));
    });
    it('tecnica: so infusao vale, o resto vira vazio', () => {
        expect(normalizarUsoTecnica('infusao')).toBe('infusao');
        [undefined, null, '', 'ataque', 'ligar', 'INFUSAO', 0].forEach(v => expect(normalizarUsoTecnica(v)).toBe(''));
    });
    it('rotulo cai em Liga/Desliga para invalido', () => {
        expect(rotuloUsoHabilidade('ataque')).toBe('Ataque');
        expect(rotuloUsoHabilidade('lixo')).toBe('Liga/Desliga');
    });
});

describe('tipoAcaoDoUso', () => {
    it('infusao forca bonus; outros mantem o tipo do item', () => {
        expect(tipoAcaoDoUso('infusao', 'padrao')).toBe('bonus');
        expect(tipoAcaoDoUso('infusao', undefined)).toBe('bonus');
        expect(tipoAcaoDoUso('ataque', 'reacao')).toBe('reacao');
        expect(tipoAcaoDoUso('ligar', 'padrao')).toBe('padrao');
        expect(tipoAcaoDoUso('', '')).toBe('');
        expect(tipoAcaoDoUso(undefined, undefined)).toBeUndefined();
    });
});

describe('consome no golpe', () => {
    it('poder', () => {
        expect(poderConsomeNoGolpe({ uso: 'ataque' })).toBe(true);
        expect(poderConsomeNoGolpe({ uso: 'infusao' })).toBe(true);
        expect(poderConsomeNoGolpe({ uso: 'ligar' })).toBe(false);
        expect(poderConsomeNoGolpe({})).toBe(false);
        expect(poderConsomeNoGolpe(null)).toBe(false);
        expect(poderConsomeNoGolpe(undefined)).toBe(false);
    });
    it('tecnica', () => {
        expect(tecnicaConsomeNoGolpe({ uso: 'infusao' })).toBe(true);
        expect(tecnicaConsomeNoGolpe({ uso: '' })).toBe(false);
        expect(tecnicaConsomeNoGolpe({ uso: 'ataque' })).toBe(false);
        expect(tecnicaConsomeNoGolpe(null)).toBe(false);
    });
});

describe('consumirNoFimDoGolpe', () => {
    const ficha = () => ({
        poderes: [
            { id: 1, nome: 'A', ativa: true, uso: 'ataque' },
            { id: 2, nome: 'B', ativa: true, uso: 'infusao' },
            { id: 3, nome: 'C', ativa: true, uso: 'ligar' },
            { id: 4, nome: 'D', ativa: false, uso: 'ataque' },
            { id: 5, nome: 'E', ativa: true, uso: 'ataque' },
        ],
        ataquesElementais: [
            { id: 10, nome: 'T1', equipado: true, uso: 'infusao' },
            { id: 11, nome: 'T2', equipado: true, uso: '' },
            { id: 12, nome: 'T3', equipado: false, uso: 'infusao' },
            { id: 13, nome: 'T4', equipado: true, uso: 'infusao' },
        ],
    });
    it('desliga so os ids passados que estao ligados e consomem', () => {
        const f = ficha();
        const nomes = consumirNoFimDoGolpe(f, { poderIds: [1, 2, 3, 4], tecnicaIds: [10, 11, 12] });
        expect(nomes).toEqual(['A', 'B', 'T1']);
        expect(f.poderes.map(p => p.ativa)).toEqual([false, false, true, false, true]);
        expect(f.ataquesElementais.map(t => t.equipado)).toEqual([false, true, false, true]);
    });
    it('ids numericos x texto casam nos dois sentidos', () => {
        const f = ficha();
        expect(consumirNoFimDoGolpe(f, { poderIds: ['1'], tecnicaIds: ['10'] })).toEqual(['A', 'T1']);
        const g = ficha(); g.poderes[0].id = '1';
        expect(consumirNoFimDoGolpe(g, { poderIds: [1] })).toEqual(['A']);
    });
    it('usa o callback desligarPoder e so reporta o que realmente desligou', () => {
        const f = ficha();
        const cb = vi.fn((fi, id) => { if (id === 1) fi.poderes.find(p => p.id === 1).ativa = false; });
        const nomes = consumirNoFimDoGolpe(f, { poderIds: [1, 2] }, cb);
        expect(cb).toHaveBeenCalledTimes(2);
        expect(cb).toHaveBeenCalledWith(f, 1);
        expect(nomes).toEqual(['A']);
        expect(f.poderes[1].ativa).toBe(true);
    });
    it('sem ids passados nao mexe em nada', () => {
        const f = ficha(); const antes = JSON.stringify(f);
        expect(consumirNoFimDoGolpe(f, {})).toEqual([]);
        expect(consumirNoFimDoGolpe(f)).toEqual([]);
        expect(JSON.stringify(f)).toBe(antes);
    });
    it('ficha nula/sem listas nao quebra', () => {
        expect(consumirNoFimDoGolpe(null, { poderIds: [1] })).toEqual([]);
        expect(consumirNoFimDoGolpe({}, { poderIds: [1], tecnicaIds: [1] })).toEqual([]);
        expect(consumirNoFimDoGolpe({ poderes: [null, { id: 1, ativa: true, uso: 'ataque', nome: 'X' }], ataquesElementais: [null] }, { poderIds: [1], tecnicaIds: [1] })).toEqual(['X']);
    });
    it('chamar duas vezes nao repete nomes', () => {
        const f = ficha();
        consumirNoFimDoGolpe(f, { poderIds: [1] });
        expect(consumirNoFimDoGolpe(f, { poderIds: [1] })).toEqual([]);
    });
});

describe('escolha de tipo de dano', () => {
    const p1 = { id: 1, nome: 'Lamina', tiposDano: ['perfurante', 'cortante'], tiposDanoEscolha: true };
    const p2 = { id: 2, nome: 'Fixa', tiposDano: ['perfurante', 'cortante'] };
    const p3 = { id: 3, nome: 'Unica', tiposDano: ['cortante'], tiposDanoEscolha: true };
    const t1 = { id: 5, nome: 'Tec', tiposDano: ['contundente', 'magico'], tiposDanoEscolha: true };

    it('chaveFonteGolpe', () => {
        expect(chaveFonteGolpe('poder', 1)).toBe('p:1');
        expect(chaveFonteGolpe('tecnica', 5)).toBe('t:5');
    });
    it('temEscolhaDeTipo exige flag === true e 2+ tipos validos', () => {
        expect(temEscolhaDeTipo(p1)).toBe(true);
        expect(temEscolhaDeTipo(p2)).toBe(false);
        expect(temEscolhaDeTipo(p3)).toBe(false);
        expect(temEscolhaDeTipo({ ...p1, tiposDanoEscolha: 'true' })).toBe(false);
        expect(temEscolhaDeTipo({ ...p1, tiposDano: ['x', 'cortante'] })).toBe(false);
        expect(temEscolhaDeTipo(null)).toBe(false);
    });
    it('fontesComEscolha lista so quem pede, com nome padrao', () => {
        expect(fontesComEscolha([p1, p2, p3], [t1])).toEqual([
            { chave: 'p:1', nome: 'Lamina', tipos: ['perfurante', 'cortante'] },
            { chave: 't:5', nome: 'Tec', tipos: ['contundente', 'magico'] },
        ]);
        expect(fontesComEscolha([{ ...p1, nome: undefined }], [{ ...t1, nome: '' }]).map(f => f.nome)).toEqual(['Habilidade', 'Técnica']);
        expect(fontesComEscolha()).toEqual([]);
    });
    it('respeita a escolha, cai no 1o se invalida/ausente, nao toca nas outras', () => {
        const r = fontesComTipoEscolhido([p1, p2, p3], [t1], { 'p:1': 'cortante', 't:5': 'magico' });
        expect(r[0].tiposDano).toEqual(['cortante']);
        expect(r[1]).toBe(p2);
        expect(r[2]).toBe(p3);
        expect(r[3].tiposDano).toEqual(['magico']);
        const inv = fontesComTipoEscolhido([p1], [t1], { 'p:1': 'necrotico', 't:5': 123 });
        expect(inv[0].tiposDano).toEqual(['perfurante']);
        expect(inv[1].tiposDano).toEqual(['contundente']);
        expect(fontesComTipoEscolhido([p1], [], undefined)[0].tiposDano).toEqual(['perfurante']);
        expect(fontesComTipoEscolhido([p1], [], null)[0].tiposDano).toEqual(['perfurante']);
    });
    it('escolha de tipo que nao esta na fonte e ignorada (so vale o que a fonte tem)', () => {
        expect(fontesComTipoEscolhido([p1], [], { 'p:1': 'magico' })[0].tiposDano).toEqual(['perfurante']);
    });
    it('chave de poder e de tecnica nao se misturam (mesmo id)', () => {
        const t = { ...t1, id: 1 };
        const r = fontesComTipoEscolhido([p1], [t], { 'p:1': 'cortante' });
        expect(r[0].tiposDano).toEqual(['cortante']);
        expect(r[1].tiposDano).toEqual(['contundente']);
    });
    it('nao muta as entradas', () => {
        const antes = JSON.stringify([p1, p2, t1]);
        const esc = { 'p:1': 'cortante' }; Object.freeze(esc);
        fontesComTipoEscolhido([p1, p2], [t1], esc);
        expect(JSON.stringify([p1, p2, t1])).toBe(antes);
        expect(p1.tiposDano).toEqual(['perfurante', 'cortante']);
    });
});
