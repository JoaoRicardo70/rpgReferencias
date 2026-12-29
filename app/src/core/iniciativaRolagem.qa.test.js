import { describe, it, expect } from 'vitest';
import { rolarIniciativaDaFicha, textoDaRolagem, estaNaCena, npcsSemIniciativaNaCena } from './iniciativaRolagem';

// ---------------------------------------------------------------------------
// QA — core/iniciativaRolagem.js: 1d20 + bônus de Iniciativa (mín. 1) e a lista de NPCs da cena sem iniciativa.
// ---------------------------------------------------------------------------

const sorteioPara = (dado) => () => (dado - 0.5) / 20;
const ef = (valor) => ({ nome: 'Rapidez', atributo: 'iniciativa', propriedade: 'base', valor });

describe('rolarIniciativaDaFicha', () => {
    it('sem efeitos: total = dado', () => {
        expect(rolarIniciativaDaFicha({}, sorteioPara(13))).toEqual({ dado: 13, bonus: 0, total: 13 });
    });
    it('dado nos limites: sorteio 0 -> 1, sorteio 0.9999 -> 20', () => {
        expect(rolarIniciativaDaFicha({}, () => 0).dado).toBe(1);
        expect(rolarIniciativaDaFicha({}, () => 0.99999).dado).toBe(20);
    });
    it('sorteio fora de [0,1) ou inválido é grampeado em 1..20', () => {
        expect(rolarIniciativaDaFicha({}, () => 5).dado).toBe(20);
        expect(rolarIniciativaDaFicha({}, () => -3).dado).toBe(1);
        expect(rolarIniciativaDaFicha({}, () => NaN).dado).toBe(1);
        expect(rolarIniciativaDaFicha({}, () => undefined).dado).toBe(1);
    });
    it('soma só os efeitos de Iniciativa (base)', () => {
        const ficha = { passivas: [{ efeitos: [ef(4), { nome: 'x', atributo: 'acerto', propriedade: 'base', valor: 50 }] }] };
        expect(rolarIniciativaDaFicha(ficha, sorteioPara(10))).toEqual({ dado: 10, bonus: 4, total: 14 });
    });
    it('bônus negativo nunca leva o total abaixo de 1 (0 = fora de combate)', () => {
        const r = rolarIniciativaDaFicha({ passivas: [{ efeitos: [ef(-30)] }] }, sorteioPara(5));
        expect(r.bonus).toBe(-30);
        expect(r.total).toBe(1);
    });
    it('ficha nula/undefined não quebra', () => {
        expect(rolarIniciativaDaFicha(null, sorteioPara(7)).total).toBe(7);
        expect(rolarIniciativaDaFicha(undefined, sorteioPara(7)).total).toBe(7);
    });
    it('padrão usa Math.random e devolve dado entre 1 e 20', () => {
        for (let i = 0; i < 50; i++) {
            const { dado, total } = rolarIniciativaDaFicha({});
            expect(dado).toBeGreaterThanOrEqual(1);
            expect(dado).toBeLessThanOrEqual(20);
            expect(total).toBe(dado);
        }
    });
});

describe('textoDaRolagem', () => {
    it('sem bônus: "Nome dado = total"', () => {
        expect(textoDaRolagem('Orc', { dado: 12, bonus: 0, total: 12 })).toBe('Orc 12 = 12');
    });
    it('bônus positivo e negativo', () => {
        expect(textoDaRolagem('Orc', { dado: 12, bonus: 3, total: 15 })).toBe('Orc 12 + 3 = 15');
        expect(textoDaRolagem('Orc', { dado: 2, bonus: -5, total: 1 })).toBe('Orc 2 - 5 = 1');
    });
});

describe('estaNaCena', () => {
    it('posicoes[cena] presente', () => {
        expect(estaNaCena({ posicoes: { c1: { x: 1 } } }, 'c1')).toBe(true);
        expect(estaNaCena({ posicoes: { c2: { x: 1 } } }, 'c1')).toBe(false);
    });
    it('posição antiga: posicao.cenaId ou default', () => {
        expect(estaNaCena({ posicao: { cenaId: 'c1' } }, 'c1')).toBe(true);
        expect(estaNaCena({ posicao: { x: 0 } }, 'default')).toBe(true);
        expect(estaNaCena({ posicao: { x: 0 } }, 'c1')).toBe(false);
    });
    it('ficha nula ou sem posição: false', () => {
        expect(estaNaCena(null, 'c1')).toBe(false);
        expect(estaNaCena({}, 'c1')).toBe(false);
    });
});

describe('npcsSemIniciativaNaCena', () => {
    const na = (extra = {}) => ({ isNPC: true, posicoes: { c1: { x: 1, y: 1 } }, ...extra });
    it('só NPCs (isNPC ou bio.mesa npc) da cena, sem iniciativa, não caídos, por nome', () => {
        const personagens = {
            Zumbi: na(),
            Arqueiro: na({ isNPC: false, bio: { mesa: 'npc' } }),
            Heroi: { bio: { mesa: 'jogador' }, posicoes: { c1: { x: 2 } } },
            Lobo: na({ iniciativa: 12 }),
            Morto: na({ vida: { atual: 0 } }),
            Desmaiado: na({ condicoes: [{ id: 'inconsciente', stacks: 1 }] }),
            Longe: { isNPC: true, posicoes: { c2: { x: 1 } } },
            Neg: na({ iniciativa: -2 }),
            Texto: na({ iniciativa: '0' }),
        };
        const nomes = npcsSemIniciativaNaCena(personagens, 'c1').map(([n]) => n);
        expect(nomes).toContain('Arqueiro');
        expect(nomes).toContain('Zumbi');
        expect(nomes).toContain('Neg');
        expect(nomes).toContain('Texto');
        expect(nomes).not.toContain('Heroi');
        expect(nomes).not.toContain('Lobo');
        expect(nomes).not.toContain('Morto');
        expect(nomes).not.toContain('Desmaiado');
        expect(nomes).not.toContain('Longe');
        expect(nomes).toEqual([...nomes].sort((a, b) => a.localeCompare(b, 'pt-BR')));
    });
    it('NPC com Vida > 0 registrada entra; Vida não registrada também (NPC antigo)', () => {
        const r = npcsSemIniciativaNaCena({ A: na({ vida: { atual: 50 } }), B: na() }, 'c1').map(([n]) => n);
        expect(r).toEqual(['A', 'B']);
    });
    it('devolve pares [nome, ficha]', () => {
        const f = na();
        expect(npcsSemIniciativaNaCena({ Orc: f }, 'c1')).toEqual([['Orc', f]]);
    });
    it('entradas inválidas (null, não-objeto) e personagens vazios/nulos', () => {
        expect(npcsSemIniciativaNaCena({ X: null, Y: 'npc', Z: 3 }, 'c1')).toEqual([]);
        expect(npcsSemIniciativaNaCena(null, 'c1')).toEqual([]);
        expect(npcsSemIniciativaNaCena(undefined, 'c1')).toEqual([]);
    });
});
