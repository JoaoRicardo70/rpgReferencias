import { describe, it, expect } from 'vitest';
import {
    alvoDoNome, normalizarMarcador, marcadoresDaFicha, efeitosDosStacks, criarMarcador, aprovarMarcador, mudarStacks, mudarAlvo,
    alternarPorTurno, removerMarcador, passarTurnoDosStacks, rotuloAlvoStack, LIMITE_MARCADORES, LIMITE_STACKS,
} from './marcadoresCena.js';

// QA — Stacks por Turno (ficha.marcadores).

const marc = (extra = {}) => ({ id: 'a', nome: 'Fúria', alvo: 'acerto', bonus: 2, stacks: 3, aprovado: true, porTurno: true, ...extra });

describe('alvoDoNome', () => {
    it('deduz pelo nome', () => {
        expect(alvoDoNome('Bônus de Acerto')).toBe('acerto');
        expect(alvoDoNome('ataque')).toBe('acerto');
        expect(alvoDoNome('Resistência')).toBe('resistencia');
        expect(alvoDoNome('CA')).toBe('evasiva');
        expect(alvoDoNome('Esquiva')).toBe('evasiva');
        expect(alvoDoNome('Defesa extra')).toBe('evasiva');
        expect(alvoDoNome('Iniciativa')).toBe('iniciativa');
    });
    it('sem pista => livre', () => {
        expect(alvoDoNome('Fúria')).toBe('livre');
        expect(alvoDoNome('')).toBe('livre');
        expect(alvoDoNome(null)).toBe('livre');
        expect(alvoDoNome('cabana')).toBe('livre'); // "ca" dentro de palavra não é CA
    });
});

describe('normalizarMarcador', () => {
    it('antigo sem alvo: alvo deduzido, pendente e parado', () => {
        const m = normalizarMarcador({ nome: 'Acerto', bonus: '3', stacks: '2' }, 4);
        expect(m).toMatchObject({ id: 'm4', alvo: 'acerto', bonus: 3, stacks: 2, aprovado: false, porTurno: false });
    });
    it('com alvo e sem aprovado: aprovado e por turno', () => {
        expect(normalizarMarcador({ nome: 'X', alvo: 'evasiva', bonus: 1, stacks: 1 })).toMatchObject({ aprovado: true, porTurno: true });
    });
    it('aprovado=false explícito fica pendente; porTurno=false fica parado', () => {
        expect(normalizarMarcador({ nome: 'X', alvo: 'evasiva', aprovado: false, porTurno: false })).toMatchObject({ aprovado: false, porTurno: false });
    });
    it('alvo inválido cai no nome; bônus não numérico => 0; stacks limitados', () => {
        const m = normalizarMarcador({ nome: 'Iniciativa', alvo: 'xyz', bonus: 'abc', stacks: 5000 });
        expect(m.alvo).toBe('iniciativa');
        expect(m.bonus).toBe(0);
        expect(m.stacks).toBe(LIMITE_STACKS);
        expect(normalizarMarcador({ nome: 'a', stacks: -4 }).stacks).toBe(0);
        expect(normalizarMarcador({ nome: 'a', stacks: 'x' }).stacks).toBe(0);
    });
    it('marcadoresDaFicha aceita objeto do Firebase e ignora lixo', () => {
        const f = { marcadores: { k1: marc({ id: 'k1' }), k2: null, k3: 'x' } };
        expect(marcadoresDaFicha(f).map(m => m.id)).toEqual(['k1']);
        expect(marcadoresDaFicha(null)).toEqual([]);
    });
});

describe('efeitosDosStacks', () => {
    it('só aprovados, alvo != livre, stacks>0, bônus≠0; valor = bônus×stacks', () => {
        const f = { marcadores: [
            marc({ id: '1', bonus: 2, stacks: 3 }),
            marc({ id: '2', aprovado: false }),
            marc({ id: '3', alvo: 'livre' }),
            marc({ id: '4', stacks: 0 }),
            marc({ id: '5', bonus: 0 }),
            marc({ id: '6', nome: '', alvo: 'evasiva', bonus: -1, stacks: 4 }),
        ] };
        expect(efeitosDosStacks(f)).toEqual([
            { nome: 'Stacks: Fúria', atributo: 'acerto', propriedade: 'base', valor: 6 },
            { nome: 'Stacks: evasiva', atributo: 'evasiva', propriedade: 'base', valor: -4 },
        ]);
    });
    it('marcador antigo (sem alvo) não entra', () => {
        expect(efeitosDosStacks({ marcadores: [{ nome: 'Acerto', bonus: 3, stacks: 2 }] })).toEqual([]);
    });
    it('ficha vazia => []', () => { expect(efeitosDosStacks({})).toEqual([]); });
});

describe('criarMarcador', () => {
    it('jogador: nasce pendente, com 1 stack e autor', () => {
        const f = {};
        const m = criarMarcador(f, { nome: '  Fúria  ', alvo: 'acerto', bonus: '5' }, { autor: 'Ana', agora: 1000 });
        expect(m).toMatchObject({ nome: 'Fúria', alvo: 'acerto', bonus: 5, stacks: 1, aprovado: false, porTurno: true, autor: 'Ana' });
        expect(f.marcadores).toHaveLength(1);
    });
    it('Mestre: já aprovado; sem autor não grava o campo', () => {
        const f = { marcadores: [] };
        const m = criarMarcador(f, { nome: 'X', alvo: 'evasiva', bonus: 1 }, { isMestre: true });
        expect(m.aprovado).toBe(true);
        expect(m).not.toHaveProperty('autor');
    });
    it('alvo inválido é deduzido do nome; nome cortado em 60', () => {
        const f = {};
        expect(criarMarcador(f, { nome: 'Iniciativa rápida', alvo: '??', bonus: 1 }).alvo).toBe('iniciativa');
        expect(criarMarcador(f, { nome: 'x'.repeat(100), alvo: 'acerto', bonus: 1 }).nome).toHaveLength(60);
    });
    it('recusa sem ficha, sem nome ou bônus inválido', () => {
        expect(criarMarcador(null, { nome: 'a', bonus: 1 })).toBeNull();
        const f = {};
        expect(criarMarcador(f, { nome: '   ', bonus: 1 })).toBeNull();
        expect(criarMarcador(f, { nome: 'a', bonus: 'abc' })).toBeNull();
        expect(f.marcadores).toBeUndefined();
    });
    it('respeita o limite', () => {
        const f = { marcadores: Array.from({ length: LIMITE_MARCADORES }, (_, i) => marc({ id: `x${i}` })) };
        expect(criarMarcador(f, { nome: 'a', alvo: 'acerto', bonus: 1 }, { isMestre: true })).toBeNull();
        expect(f.marcadores).toHaveLength(LIMITE_MARCADORES);
    });
});

describe('aprovar, stacks, alvo, por turno e remover', () => {
    it('aprovarMarcador liga aprovado e porTurno (inclusive antigo parado)', () => {
        const f = { marcadores: [{ id: 'v', nome: 'Acerto', bonus: 1, stacks: 1 }] };
        expect(aprovarMarcador(f, 'v')).toBe(true);
        expect(f.marcadores[0]).toMatchObject({ aprovado: true, porTurno: true, alvo: 'acerto' });
        expect(aprovarMarcador(f, 'nao')).toBe(false);
    });
    it('mudarStacks limita a 0..999', () => {
        const f = { marcadores: [marc({ stacks: 2 })] };
        mudarStacks(f, 'a', -5);
        expect(f.marcadores[0].stacks).toBe(0);
        mudarStacks(f, 'a', 5000);
        expect(f.marcadores[0].stacks).toBe(999);
        mudarStacks(f, 'a', undefined);
        expect(f.marcadores[0].stacks).toBe(999);
        expect(mudarStacks(f, 'zz', 1)).toBe(false);
    });
    it('mudarAlvo só aceita alvo válido', () => {
        const f = { marcadores: [marc()] };
        mudarAlvo(f, 'a', 'xx');
        expect(f.marcadores[0].alvo).toBe('acerto');
        mudarAlvo(f, 'a', 'resistencia');
        expect(f.marcadores[0].alvo).toBe('resistencia');
    });
    it('alternarPorTurno inverte', () => {
        const f = { marcadores: [marc()] };
        alternarPorTurno(f, 'a');
        expect(f.marcadores[0].porTurno).toBe(false);
        alternarPorTurno(f, 'a');
        expect(f.marcadores[0].porTurno).toBe(true);
    });
    it('removerMarcador', () => {
        const f = { marcadores: [marc(), marc({ id: 'b' })] };
        expect(removerMarcador(f, 'a')).toBe(true);
        expect(f.marcadores.map(m => m.id)).toEqual(['b']);
        expect(removerMarcador(f, 'a')).toBe(false);
    });
    it('rotuloAlvoStack', () => {
        expect(rotuloAlvoStack('acerto')).toBe('Acerto');
        expect(rotuloAlvoStack('???')).toBe('Só anotação');
    });
});

describe('passarTurnoDosStacks', () => {
    it('só aprovados e por turno ganham 1 (sem Acumulativo) e devolve o texto', () => {
        const f = { marcadores: [marc({ id: '1', stacks: 3 }), marc({ id: '2', nome: 'P', aprovado: false, stacks: 1 }), marc({ id: '3', nome: 'Parado', porTurno: false, stacks: 1 })] };
        const t = passarTurnoDosStacks(f);
        expect(f.marcadores.map(m => m.stacks)).toEqual([4, 1, 1]);
        expect(t).toBe('⚔️ Stacks +1: Fúria 4');
    });
    it('ganho = 1 + nível do Acumulativo', () => {
        const f = { hierarquia: { infinity: true, infinityVertente: 'Acumulativo' }, marcadores: [marc({ stacks: 0 }), marc({ id: 'b', nome: 'B', stacks: 10 })] };
        expect(passarTurnoDosStacks(f)).toBe('⚔️ Stacks +3: Fúria 3, B 13');
    });
    it('não passa de 999; quem já está no teto não conta', () => {
        const f = { marcadores: [marc({ stacks: 998 }), marc({ id: 'b', nome: 'B', stacks: 999 })], hierarquia: { singularidade: '0', singularidadeVertente: 'Acumulativo' } };
        expect(passarTurnoDosStacks(f)).toBe('⚔️ Stacks +4: Fúria 999');
        expect(f.marcadores[1].stacks).toBe(999);
    });
    it('nada a fazer => "" e não mexe na ficha', () => {
        const f = { marcadores: [marc({ aprovado: false })] };
        const antes = f.marcadores;
        expect(passarTurnoDosStacks(f)).toBe('');
        expect(f.marcadores).toBe(antes);
        expect(passarTurnoDosStacks({})).toBe('');
        expect(passarTurnoDosStacks({ marcadores: [{ nome: 'Acerto', bonus: 1, stacks: 1 }] })).toBe(''); // antigo: parado
    });
});
