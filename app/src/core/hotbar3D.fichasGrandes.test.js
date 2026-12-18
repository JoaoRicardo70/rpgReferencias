import { describe, it, expect } from 'vitest';
import {
    ABA_FIXADOS, MAX_FIXADOS, PREFIXO_FIXADOS, slotsDaAba, slotsDeTodas, buscarSlots, elementosDosSlots, filtrarPorElemento,
    slotsFixados, alternarFixado, lerFixados, salvarFixados,
} from './hotbar3D';

const ficha = {
    ataqueConfig: { ataquesSalvos: [{ id: 1, nome: 'Corte Relâmpago' }], formulasSalvas: [] },
    ataquesElementais: [
        { id: 10, nome: 'Bola de Fogo', elemento: 'Fogo', equipado: true },
        { id: 11, nome: 'Lança de Gelo', elemento: 'gelo' },
        { id: 12, nome: 'Explosão Ígnea', elemento: 'fogo' },
        { id: 13, nome: 'Sem elemento' },
    ],
    poderes: [{ id: 'p1', nome: 'Modo Sennin', categoria: 'forma', ativa: true }],
    inventario: [],
};
const armazenamentoFalso = () => { const d = {}; return { getItem: k => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); }, d }; };

describe('hotbar3D — fichas grandes', () => {
    it('técnica leva elemento e a cor dele; sem elemento, sem cor', () => {
        const g = slotsDaAba(ficha, 'grimorio');
        expect(g[0]).toMatchObject({ elemento: 'Fogo', cor: '#ff4444' });
        expect(g[1].cor).toBe('#00ffff');
        expect(g[3]).toMatchObject({ elemento: '', cor: '' });
    });
    it('slotsDeTodas junta as abas com a aba de origem', () => {
        const t = slotsDeTodas(ficha);
        expect(t.map(s => s.aba)).toEqual(['ataques', 'grimorio', 'grimorio', 'grimorio', 'grimorio', 'formas']);
        expect(slotsDeTodas(null)).toEqual([]);
    });
    it('busca sem acento e maiúscula, todas as palavras, em nome/tipo/elemento', () => {
        const t = slotsDeTodas(ficha);
        expect(buscarSlots(t, 'ignea').map(s => s.nome)).toEqual(['Explosão Ígnea']);
        expect(buscarSlots(t, 'FOGO').map(s => s.nome)).toEqual(['Bola de Fogo', 'Explosão Ígnea']);
        expect(buscarSlots(t, 'lanca gelo').length).toBe(1);
        expect(buscarSlots(t, 'gelo fogo').length).toBe(0);
        expect(buscarSlots(t, '  ')).toBe(t);
        expect(buscarSlots(null, 'x')).toEqual([]);
    });
    it('elementos do grimório (juntando maiúsculas) e o filtro', () => {
        const g = slotsDaAba(ficha, 'grimorio');
        const els = elementosDosSlots(g);
        expect(els.map(e => [e.id, e.quantidade])).toEqual([['fogo', 2], ['gelo', 1]]);
        expect(filtrarPorElemento(g, 'fogo').map(s => s.nome)).toEqual(['Bola de Fogo', 'Explosão Ígnea']);
        expect(filtrarPorElemento(g, null)).toBe(g);
    });
    it('fixados: na ordem em que foram fixados, some quem saiu da ficha', () => {
        const t = slotsDeTodas(ficha);
        const chaves = ['m12', 'sumiu', 'a1'];
        expect(slotsFixados(t, chaves).map(s => s.chave)).toEqual(['m12', 'a1']);
    });
    it('alternarFixado fixa, solta e respeita o máximo', () => {
        expect(alternarFixado([], 'a')).toEqual(['a']);
        expect(alternarFixado(['a', 'b'], 'a')).toEqual(['b']);
        expect(alternarFixado(['a'], '')).toEqual(['a']);
        const cheio = Array.from({ length: MAX_FIXADOS }, (_, i) => 'k' + i);
        const r = alternarFixado(cheio, 'novo');
        expect(r).toHaveLength(MAX_FIXADOS);
        expect(r[0]).toBe('k1');
        expect(r[r.length - 1]).toBe('novo');
    });
    it('lê/grava por personagem com chave segura; lixo e erros não quebram', () => {
        const a = armazenamentoFalso();
        salvarFixados('Ali.ce', ['m10', 'a1'], a);
        expect(a.d[PREFIXO_FIXADOS + 'Ali_ce']).toBe('["m10","a1"]');
        expect(lerFixados('Ali.ce', a)).toEqual(['m10', 'a1']);
        expect(lerFixados('Outro', a)).toEqual([]);
        a.d[PREFIXO_FIXADOS + 'X'] = '{oi';
        expect(lerFixados('X', a)).toEqual([]);
        a.d[PREFIXO_FIXADOS + 'Y'] = '[1,"ok"]';
        expect(lerFixados('Y', a)).toEqual(['ok']);
        expect(lerFixados('', a)).toEqual([]);
        const quebrado = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
        expect(lerFixados('Z', quebrado)).toEqual([]);
        expect(() => salvarFixados('Z', ['a'], quebrado)).not.toThrow();
        expect(ABA_FIXADOS).toBe('fixados');
    });
});
