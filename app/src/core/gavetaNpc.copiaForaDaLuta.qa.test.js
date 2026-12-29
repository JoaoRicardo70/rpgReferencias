import { describe, it, expect } from 'vitest';
import { fichaCopiaDeNpc } from './gavetaNpc';
import { iniciarCombateNoCenario, encerrarCombateNoCenario } from './combateEstado';

// ---------------------------------------------------------------------------
// QA — fichaCopiaDeNpc (a cópia nasce FORA da luta do original) e a limpeza de vezAtual* ao iniciar/encerrar o combate.
// ---------------------------------------------------------------------------

const original = () => ({
    isNPC: true,
    iniciativa: 17,
    condicoes: [{ id: 'sangrando', stacks: 2 }],
    vida: { base: 1000, atual: 300 },
    poderes: [{ nome: 'Raio' }],
    combos: [{ nome: 'Combo' }],
    combate: { adaptacaoTipos: { fogo: 2 }, adaptacaoInfinita: { x: 1 }, adaptacaoAnalise: { y: 2 }, equipe: 'vermelha', fadigaTurnos: 3 },
    posicoes: { c1: { x: 1, y: 1 } },
    posicao: { x: 1, y: 1 },
});

describe('fichaCopiaDeNpc — fora da luta do original', () => {
    it('remove iniciativa, condições e contadores de Adaptação/análise', () => {
        const c = fichaCopiaDeNpc(original());
        expect(c.iniciativa).toBeUndefined();
        expect(c.condicoes).toBeUndefined();
        expect(c.combate.adaptacaoTipos).toBeUndefined();
        expect(c.combate.adaptacaoInfinita).toBeUndefined();
        expect(c.combate.adaptacaoAnalise).toBeUndefined();
    });
    it('mantém o resto (Vida, Poderes, Combos, equipe, outros campos de combate)', () => {
        const c = fichaCopiaDeNpc(original());
        expect(c.vida).toEqual({ base: 1000, atual: 300 });
        expect(c.poderes).toEqual([{ nome: 'Raio' }]);
        expect(c.combos).toEqual([{ nome: 'Combo' }]);
        expect(c.combate.equipe).toBe('vermelha');
        expect(c.combate.fadigaTurnos).toBe(3);
        expect(c.isNPC).toBe(true);
    });
    it('iniciativa vinda em camposPosicao é aplicada (Gaveta com "Já rola iniciativa")', () => {
        const c = fichaCopiaDeNpc(original(), { 'posicoes/c2': { x: 4, y: 5, cenaId: 'c2' }, iniciativa: 9 });
        expect(c.iniciativa).toBe(9);
        expect(c.posicoes).toEqual({ c2: { x: 4, y: 5, cenaId: 'c2' } });
        expect(c.posicao).toBeUndefined();
    });
    it('não muta a ficha original', () => {
        const o = original();
        fichaCopiaDeNpc(o, { iniciativa: 3 });
        expect(o.iniciativa).toBe(17);
        expect(o.condicoes).toHaveLength(1);
        expect(o.combate.adaptacaoTipos).toEqual({ fogo: 2 });
    });
    it('combate ausente ou não-objeto não quebra', () => {
        expect(() => fichaCopiaDeNpc({ iniciativa: 1 })).not.toThrow();
        expect(fichaCopiaDeNpc({ combate: 'x' }).combate).toBe('x');
        expect(fichaCopiaDeNpc({ combate: null }).combate).toBeNull();
    });
    it('ficha nula vira só { isNPC: true }', () => {
        expect(fichaCopiaDeNpc(null)).toEqual({ isNPC: true });
    });
});

describe('combateEstado — vezAtual* some ao iniciar/encerrar', () => {
    const comVez = () => ({ turnoAtualIndex: 2, vezAtualChave: 'p:Orc', vezAtualIndice: 2, vezAtualOrdem: ['p:A', 'p:B', 'p:Orc'], outro: 1 });

    it('iniciar apaga vezAtualChave/Indice/Ordem e zera o turno, sem mutar o original', () => {
        const antes = comVez();
        const novo = iniciarCombateNoCenario(antes, 'c1', 123);
        expect(novo.vezAtualChave).toBeUndefined();
        expect(novo.vezAtualIndice).toBeUndefined();
        expect(novo.vezAtualOrdem).toBeUndefined();
        expect(novo.turnoAtualIndex).toBe(0);
        expect(novo.outro).toBe(1);
        expect(antes.vezAtualChave).toBe('p:Orc');
    });
    it('encerrar (padrão) apaga vezAtual* e zera o turno', () => {
        const novo = encerrarCombateNoCenario({ ...comVez(), combates: { c1: { ativo: true, rodada: 3 } } }, 'c1');
        expect(novo.turnoAtualIndex).toBe(0);
        expect(novo.vezAtualChave).toBeUndefined();
        expect(novo.vezAtualIndice).toBeUndefined();
        expect(novo.vezAtualOrdem).toBeUndefined();
        expect(novo.combates).toBeUndefined();
    });
    it('encerrar com resetarTurno:false mantém turno e vezAtual* (troca de cena)', () => {
        const novo = encerrarCombateNoCenario({ ...comVez(), combates: { c1: { ativo: true } } }, 'c1', { resetarTurno: false });
        expect(novo.turnoAtualIndex).toBe(2);
        expect(novo.vezAtualChave).toBe('p:Orc');
        expect(novo.vezAtualOrdem).toEqual(['p:A', 'p:B', 'p:Orc']);
    });
});
