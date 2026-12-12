import { describe, it, expect, vi } from 'vitest';
import {
    agarrePor, listarAgarroes, casasDoAgarrao, forcaDoAgarrao, destinoDoAgarrao, DIRECOES_DO_AGARRAO, DIFICULDADE_AGARRADO, STACKS_AGARRE_FIRME,
} from './agarrao';
import { resolverTesteDeArremesso, podeDescreverTentativa } from './arremessoAutomatico';

const ficha = (extra = {}) => ({ forca: { base: 1000000 }, constituicao: { base: 1000000 }, combate: {}, ...extra });
const preso = (fonte, stacks = 1, extra = {}) => ficha({ condicoes: [{ id: 'agarrado', stacks, ...(fonte ? { fonte } : {}) }], ...extra });
const forte = (n) => ficha({ forca: { base: n * 100000 } });
const dados = (...v) => { const fila = [...v]; return vi.fn(() => fila.shift()); };

describe('agarrePor / listarAgarroes', () => {
    it('stacks do agarre só para quem segura, sem ligar para maiúsculas e espaços', () => {
        expect(agarrePor(preso('Alice', 2), 'Alice')).toBe(2);
        expect(agarrePor(preso('Alice'), ' alice ')).toBe(1);
        expect(agarrePor(preso('Alice'), 'Bruno')).toBe(0);
        expect(agarrePor(preso(''), '')).toBe(0);
        expect(agarrePor(ficha(), 'Alice')).toBe(0);
        expect(agarrePor(undefined, 'Alice')).toBe(0);
    });
    it('lista os pares; ignora sem agarrador e a si mesmo; firme a partir do limite', () => {
        const r = listarAgarroes({ Bruno: preso('Alice', STACKS_AGARRE_FIRME), Carla: preso('Golem', STACKS_AGARRE_FIRME - 1), Orc: preso(''), Alice: preso('Alice'), Golem: ficha() });
        expect(r).toEqual([{ agarrador: 'Alice', alvo: 'Bruno', firme: true }, { agarrador: 'Golem', alvo: 'Carla', firme: false }]);
        expect(listarAgarroes(undefined)).toEqual([]);
    });
});

describe('casas e força do agarrão', () => {
    it.each([
        [10, 10, 0, 4], [14, 10, 0, 4], [15, 10, 0, 6], [20, 10, 0, 8], [10, 20, 0, 4], [10, 10, 1, 6], [10, 10, 2, 8], [99, 10, 2, 30],
    ])('Força %i x %i, vantagem %i -> %i casas', (a, d, vantagem, casas) => {
        expect(casasDoAgarrao({ fichaAtacante: forte(a), fichaAlvo: forte(d), vantagem })).toBe(casas);
    });
    it('sem argumento devolve o mínimo', () => expect(casasDoAgarrao()).toBe(4));
    it.each([[4, 0, 2], [5, 0, 2], [8, 1, 7], [8, 2, 10], [0, 0, 0]])('%i casas, vantagem %i -> força %i', (casas, vantagem, f) => expect(forcaDoAgarrao({ casas, vantagem })).toBe(f));
});

describe('destinoDoAgarrao', () => {
    const p = (x, y, z = 0) => ({ x, y, z });
    const base = { posAtacante: p(4, 5), posAlvo: p(5, 5), casas: 4 };
    it('para longe de quem segura (padrão)', () => expect(destinoDoAgarrao(base)).toEqual(p(9, 5)));
    it.each([['n', p(5, 1)], ['s', p(5, 9)], ['l', p(9, 5)], ['o', p(1, 5)], ['ne', p(8, 2)], ['so', p(2, 8)]])('direção %s', (direcao, esperado) => {
        expect(destinoDoAgarrao({ ...base, direcao })).toEqual(esperado);
    });
    it('contra o chão: desce casas x escala', () => {
        expect(destinoDoAgarrao({ ...base, direcao: 'chao' })).toEqual(p(5, 5, -6));
        expect(destinoDoAgarrao({ ...base, posAlvo: p(5, 5, 10), direcao: 'chao', escala: 2 })).toEqual(p(5, 5, 2));
    });
    it('rumo cardeal mantém a altura e dispensa o atacante', () => {
        expect(destinoDoAgarrao({ posAlvo: p(5, 5, 3), direcao: 'n', casas: 2 })).toEqual(p(5, 3, 3));
    });
    it('sem direção, alvo ou casas: null', () => {
        expect(destinoDoAgarrao({ ...base, posAtacante: p(5, 5) })).toBeNull();
        expect(destinoDoAgarrao({ ...base, posAtacante: null })).toBeNull();
        expect(destinoDoAgarrao({ ...base, posAlvo: null })).toBeNull();
        expect(destinoDoAgarrao({ ...base, casas: 0 })).toBeNull();
    });
    it('todas as direções da lista dão destino', () => {
        DIRECOES_DO_AGARRAO.forEach(d => expect(destinoDoAgarrao({ ...base, direcao: d.id })).not.toBeNull());
    });
});

describe('teste de arremesso do agarrado', () => {
    const r = (fichaAlvo, extra = {}) => resolverTesteDeArremesso({ fichaAtacante: ficha(), fichaAlvo, nomeAtacante: 'Alice', rolar: dados(1, 1), ...extra });
    it('agarrado por quem arremessa: +dificuldade no teste', () => {
        expect(r(preso('Alice')).atacante.mod).toBe(10 + DIFICULDADE_AGARRADO);
        expect(r(preso('Golem')).atacante.mod).toBe(10);
        expect(r(preso('Alice'), { nomeAtacante: '' }).atacante.mod).toBe(10);
    });
    it('agarre firme, ou agarre com atacante 1,5x: falha automática', () => {
        expect(r(preso('Alice', 3)).automatico).toBe('Agarrado com firmeza');
        expect(r(preso('Alice'), { vantagem: 1 }).automatico).toBe('Agarrado por alguém bem mais forte');
        expect(r(preso('Golem', 3), { vantagem: 1 }).automatico).toBeNull();
    });
    it('quem está preso ainda pode descrever a tentativa', () => {
        expect(podeDescreverTentativa({ fichaAtacante: ficha(), fichaAlvo: preso('Alice'), nomeAtacante: 'Alice' })).toBe(true);
        expect(podeDescreverTentativa({ fichaAtacante: ficha(), fichaAlvo: preso('Alice', 3), nomeAtacante: 'Alice' })).toBe(true);
    });
});
