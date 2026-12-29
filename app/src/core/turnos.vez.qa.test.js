import { describe, it, expect } from 'vitest';
import { ordenarOrdemTurno, indiceDaVez, camposDaVez, recalcularIndiceTurno } from './turnos';

// ---------------------------------------------------------------------------
// QA — core/turnos.js: desempate por id, indiceDaVez (chave gravada de quem está na vez) e camposDaVez.
// ---------------------------------------------------------------------------

const ent = (id, iniciativa = 10) => ({ id, nome: id, iniciativa });
const ids = (lista) => lista.map(e => e.id);

describe('ordenarOrdemTurno — desempate por id', () => {
    it('empate de iniciativa: desempata por id em ordem alfabética (pt-BR), independente da ordem de entrada', () => {
        const a = ordenarOrdemTurno([ent('Zed', 10), ent('Ana', 10), ent('Mia', 10)]);
        const b = ordenarOrdemTurno([ent('Mia', 10), ent('Zed', 10), ent('Ana', 10)]);
        expect(ids(a)).toEqual(['Ana', 'Mia', 'Zed']);
        expect(ids(b)).toEqual(ids(a));
    });
    it('a iniciativa ainda manda antes do desempate', () => {
        expect(ids(ordenarOrdemTurno([ent('Ana', 5), ent('Zed', 15), ent('Bia', 5)]))).toEqual(['Zed', 'Ana', 'Bia']);
    });
    it('acentos seguem o collation pt-BR (Álvaro antes de Bruno)', () => {
        expect(ids(ordenarOrdemTurno([ent('Bruno', 3), ent('Álvaro', 3)]))).toEqual(['Álvaro', 'Bruno']);
    });
    it('iniciativa em string numérica empata com número igual e desempata pelo id', () => {
        expect(ids(ordenarOrdemTurno([{ id: 'B', iniciativa: '7' }, { id: 'A', iniciativa: 7 }]))).toEqual(['A', 'B']);
    });
    it('com ordem manual: recém-chegados empatados entre si entram em ordem de id, igual em qualquer cliente', () => {
        const manual = ['p:Heroi'];
        const r1 = ordenarOrdemTurno([ent('Heroi', 20), ent('Orc (3)', 5), ent('Orc (2)', 5)], manual);
        const r2 = ordenarOrdemTurno([ent('Orc (2)', 5), ent('Heroi', 20), ent('Orc (3)', 5)], manual);
        expect(ids(r1)).toEqual(['Heroi', 'Orc (2)', 'Orc (3)']);
        expect(ids(r2)).toEqual(ids(r1));
    });
    it('não muta a lista recebida', () => {
        const lista = [ent('B', 1), ent('A', 1)];
        ordenarOrdemTurno(lista);
        expect(ids(lista)).toEqual(['B', 'A']);
    });
});

describe('indiceDaVez', () => {
    const ordem = [ent('A', 30), ent('B', 20), ent('C', 10)];

    it('ordem vazia/não-array devolve 0', () => {
        expect(indiceDaVez([], 5, { chave: 'p:A', indice: 5 })).toBe(0);
        expect(indiceDaVez(null, 2)).toBe(0);
        expect(indiceDaVez(undefined, 2)).toBe(0);
    });
    it('sem `vez`: usa o índice gravado (com módulo)', () => {
        expect(indiceDaVez(ordem, 1)).toBe(1);
        expect(indiceDaVez(ordem, 4)).toBe(1);
        expect(indiceDaVez(ordem, -1)).toBe(2);
        expect(indiceDaVez(ordem, 'x')).toBe(0);
        expect(indiceDaVez(ordem, 1.9)).toBe(1);
    });
    it('chave presente e índice batendo: devolve a posição atual da chave (alguém entrou antes dela)', () => {
        const nova = [ent('Novo', 40), ...ordem]; // entrou alguém na frente
        expect(indiceDaVez(nova, 1, { chave: 'p:B', indice: 1, ordem: ['p:A', 'p:B', 'p:C'] })).toBe(2);
    });
    it('chave ignorada se vezAtualIndice difere do índice gravado (aba antiga passou o turno sem gravar a chave)', () => {
        expect(indiceDaVez(ordem, 2, { chave: 'p:A', indice: 1, ordem: ['p:A', 'p:B', 'p:C'] })).toBe(2);
    });
    it('vezAtualIndice fracionário compara pelo floor', () => {
        expect(indiceDaVez(ordem, 1, { chave: 'p:C', indice: 1.7 })).toBe(2);
    });
    it('vezAtualIndice ausente (undefined) invalida a chave', () => {
        expect(indiceDaVez(ordem, 0, { chave: 'p:C' })).toBe(0);
    });
    it('chave saiu mas estava na ordem gravada: o próximo dela que ainda está presente assume', () => {
        const semB = [ent('A', 30), ent('C', 10)];
        expect(indiceDaVez(semB, 1, { chave: 'p:B', indice: 1, ordem: ['p:A', 'p:B', 'p:C'] })).toBe(1); // C
    });
    it('quem saiu era o último: dá a volta para o primeiro presente', () => {
        const semC = [ent('A', 30), ent('B', 20)];
        expect(indiceDaVez(semC, 2, { chave: 'p:C', indice: 2, ordem: ['p:A', 'p:B', 'p:C'] })).toBe(0);
    });
    it('quem saiu e o próximo imediato também: pula para o seguinte presente', () => {
        const so = [ent('A', 30), ent('D', 5)];
        expect(indiceDaVez(so, 1, { chave: 'p:B', indice: 1, ordem: ['p:A', 'p:B', 'p:C', 'p:D'] })).toBe(1);
    });
    it('chave saiu e não está na ordem gravada (ou ordem gravada ausente): cai no índice gravado com módulo', () => {
        expect(indiceDaVez(ordem, 4, { chave: 'p:X', indice: 4, ordem: ['p:A'] })).toBe(1);
        expect(indiceDaVez(ordem, 2, { chave: 'p:X', indice: 2 })).toBe(2);
    });
    it('ordem gravada com lixo (não-strings) é filtrada sem quebrar', () => {
        const semB = [ent('A', 30), ent('C', 10)];
        expect(indiceDaVez(semB, 1, { chave: 'p:B', indice: 1, ordem: [null, 'p:A', 3, 'p:B', 'p:C'] })).toBe(1);
    });
    it('`vez` não-objeto / chave vazia é ignorado', () => {
        expect(indiceDaVez(ordem, 1, 'p:A')).toBe(1);
        expect(indiceDaVez(ordem, 1, { chave: '', indice: 1 })).toBe(1);
    });
    it('sempre devolve índice válido da ordem atual', () => {
        for (let n = -5; n < 10; n++) {
            const i = indiceDaVez(ordem, n, { chave: 'p:Z', indice: n, ordem: ['p:Z'] });
            expect(i).toBeGreaterThanOrEqual(0);
            expect(i).toBeLessThan(ordem.length);
        }
    });
    it('consistente com recalcularIndiceTurno quando quem estava na vez saiu', () => {
        const antes = ['p:A', 'p:B', 'p:C', 'p:D'];
        const depois = [ent('A', 1), ent('D', 1)];
        expect(indiceDaVez(depois, 2, { chave: 'p:C', indice: 2, ordem: antes })).toBe(recalcularIndiceTurno(antes, ['p:A', 'p:D'], 2));
    });
});

describe('camposDaVez', () => {
    const ordem = [ent('A'), ent('B'), ent('C')];
    it('ordem vazia/inválida: {}', () => {
        expect(camposDaVez([], 0)).toEqual({});
        expect(camposDaVez(null, 1)).toEqual({});
    });
    it('grava chave, índice e a ordem de chaves', () => {
        expect(camposDaVez(ordem, 1)).toEqual({ vezAtualChave: 'p:B', vezAtualIndice: 1, vezAtualOrdem: ['p:A', 'p:B', 'p:C'] });
    });
    it('índice fora do intervalo: a chave usa módulo, mas vezAtualIndice guarda o valor (floor) recebido', () => {
        expect(camposDaVez(ordem, 4).vezAtualChave).toBe('p:B');
        expect(camposDaVez(ordem, 4).vezAtualIndice).toBe(4);
        expect(camposDaVez(ordem, -1).vezAtualChave).toBe('p:C');
        expect(camposDaVez(ordem, 2.9).vezAtualIndice).toBe(2);
        expect(camposDaVez(ordem, 'abc')).toMatchObject({ vezAtualChave: 'p:A', vezAtualIndice: 0 });
    });
    it('ida e volta: camposDaVez + indiceDaVez devolvem o mesmo jogador após alguém entrar na frente', () => {
        const campos = camposDaVez(ordem, 2);
        const nova = ordenarOrdemTurno([ent('A', 30), ent('B', 20), ent('C', 10), ent('Novo', 50)]);
        const i = indiceDaVez(nova, 2, { chave: campos.vezAtualChave, indice: campos.vezAtualIndice, ordem: campos.vezAtualOrdem });
        expect(nova[i].id).toBe('C');
    });
});
