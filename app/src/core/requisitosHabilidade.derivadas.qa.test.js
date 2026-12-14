import { describe, it, expect } from 'vitest';
import { derivadasDe, renomearNasReferencias } from './requisitosHabilidade';

const P = (id, nome, nasceDe, extra = {}) => ({ id, nome, ...(nasceDe ? { nasceDe } : {}), ...extra });
const nomes = (r) => r.map(d => `${d.tipo}:${d.item.nome}`);

describe('derivadasDe', () => {
    it('devolve filhas diretas', () => {
        const f = { poderes: [P(1, 'Raiz'), P(2, 'Filha', { tipo: 'poder', id: '1' }), P(3, 'Solta')] };
        expect(nomes(derivadasDe(f, 'poder', 1))).toEqual(['poder:Filha']);
    });
    it('netas vem depois das maes (mae antes da filha)', () => {
        const f = { poderes: [P(3, 'Neta', { tipo: 'poder', id: 2 }), P(2, 'Filha', { tipo: 'poder', id: 1 }), P(1, 'Raiz')] };
        expect(nomes(derivadasDe(f, 'poder', 1))).toEqual(['poder:Filha', 'poder:Neta']);
    });
    it('tecnica derivada de poder e poder derivado de tecnica', () => {
        const f = {
            poderes: [P(1, 'Raiz'), P(5, 'PDeT', { tipo: 'tecnica', id: 9 })],
            ataquesElementais: [P(7, 'TDeP', { tipo: 'poder', id: 1 }), P(9, 'TRaiz')],
        };
        expect(nomes(derivadasDe(f, 'poder', 1))).toEqual(['tecnica:TDeP']);
        expect(nomes(derivadasDe(f, 'tecnica', 9))).toEqual(['poder:PDeT']);
    });
    it('nasceDe so com nome (copia) e resolvido pelo nome, sem acento/caixa', () => {
        const f = { poderes: [P(1, 'Olho Mágico'), P(2, 'Copia', { tipo: 'poder', nome: 'olho magico' })] };
        expect(nomes(derivadasDe(f, 'poder', 1))).toEqual(['poder:Copia']);
    });
    it('ciclo nao entra em loop e nao inclui a propria raiz', () => {
        const f = { poderes: [P(1, 'A', { tipo: 'poder', id: 2 }), P(2, 'B', { tipo: 'poder', id: 1 })] };
        const r = derivadasDe(f, 'poder', 1);
        expect(nomes(r)).toEqual(['poder:B']);
    });
    it('auto-referencia nao devolve nada', () => {
        const f = { poderes: [P(1, 'A', { tipo: 'poder', id: 1 })] };
        expect(derivadasDe(f, 'poder', 1)).toEqual([]);
    });
    it('itens sem relacao e tipo errado (tecnica id igual) ficam fora', () => {
        const f = { poderes: [P(1, 'Raiz'), P(2, 'Outra', { tipo: 'poder', id: 99 })], ataquesElementais: [P(1, 'TMesmoId', { tipo: 'poder', id: 1 })] };
        expect(nomes(derivadasDe(f, 'tecnica', 1))).toEqual([]);
        expect(nomes(derivadasDe(f, 'poder', 1))).toEqual(['tecnica:TMesmoId']);
    });
    it('ficha vazia/nula/id inexistente devolve []', () => {
        expect(derivadasDe({}, 'poder', 1)).toEqual([]);
        expect(derivadasDe(null, 'poder', 1)).toEqual([]);
        expect(derivadasDe({ poderes: [P(1, 'A')] }, 'poder', 42)).toEqual([]);
    });
    it('limite de 100', () => {
        const poderes = [P(0, 'Raiz')];
        for (let i = 1; i <= 150; i++) poderes.push(P(i, `F${i}`, { tipo: 'poder', id: 0 }));
        expect(derivadasDe({ poderes }, 'poder', 0).length).toBeLessThanOrEqual(100);
        expect(derivadasDe({ poderes }, 'poder', 0).length).toBeGreaterThan(0);
    });
});

describe('renomearNasReferencias', () => {
    const montar = () => ({
        poderes: [
            P(1, 'Raiz'),
            P(2, 'Filha', { tipo: 'poder', id: 1, nome: 'Velho' }, { requisitos: [
                { tipo: 'ligado', ref: { tipo: 'poder', id: 1, nome: 'Velho' } },
                { tipo: 'ligado', ref: { tipo: 'tecnica', id: 1, nome: 'TVelha' } },
                { tipo: 'ligado', ref: { tipo: 'poder', id: 5, nome: 'Outro' } },
                { tipo: 'desarmado' },
            ] }),
        ],
        ataquesElementais: [P(3, 'T', { tipo: 'tecnica', id: 1, nome: 'TVelha' })],
    });
    it('atualiza nasceDe e requisitos so do tipo+id', () => {
        const f = montar();
        renomearNasReferencias(f, 'poder', 1, 'Novo');
        expect(f.poderes[1].nasceDe.nome).toBe('Novo');
        const rs = f.poderes[1].requisitos;
        expect(rs[0].ref.nome).toBe('Novo');
        expect(rs[1].ref.nome).toBe('TVelha');
        expect(rs[2].ref.nome).toBe('Outro');
        expect(f.ataquesElementais[0].nasceDe.nome).toBe('TVelha');
    });
    it('tecnica nao mexe em poder de mesmo id', () => {
        const f = montar();
        renomearNasReferencias(f, 'tecnica', 1, 'TNova');
        expect(f.poderes[1].nasceDe.nome).toBe('Velho');
        expect(f.poderes[1].requisitos[1].ref.nome).toBe('TNova');
        expect(f.ataquesElementais[0].nasceDe.nome).toBe('TNova');
    });
    it('nome vazio/espacos ou id vazio nao altera; ficha nula nao quebra', () => {
        const f = montar();
        renomearNasReferencias(f, 'poder', 1, '   ');
        renomearNasReferencias(f, 'poder', '', 'X');
        renomearNasReferencias(f, 'poder', undefined, 'X');
        expect(f).toEqual(montar());
        expect(() => renomearNasReferencias(null, 'poder', 1, 'X')).not.toThrow();
        expect(() => renomearNasReferencias({}, 'poder', 1, 'X')).not.toThrow();
    });
    it('id numerico casa com id em texto', () => {
        const f = montar();
        renomearNasReferencias(f, 'poder', '1', 'Novo');
        expect(f.poderes[1].nasceDe.nome).toBe('Novo');
    });
});
