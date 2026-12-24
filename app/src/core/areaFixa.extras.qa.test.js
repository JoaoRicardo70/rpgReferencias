import { describe, it, expect } from 'vitest';
import { modificadoresDeEstados, estadosEfetivos, ehEstadoValido } from './condicoes';
import { prepararItemEnsinado } from './ensinar';
import { normalizarPoder, DECLARACOES_CRIACAO } from './sextaFeiraCriacao';

describe('estado Suspenso no ar', () => {
    const f = { condicoes: [{ id: 'suspenso', stacks: 1 }] };
    it('valido, sem deslocamento e Vulneravel', () => {
        expect(ehEstadoValido('suspenso')).toBe(true);
        expect(modificadoresDeEstados(f).semMovimento).toBe(true);
        expect(modificadoresDeEstados(f).movimentoMult).toBe(0);
        expect(JSON.stringify(estadosEfetivos(f))).toContain('vulneravel');
    });
});

describe('prepararItemEnsinado', () => {
    it('nao leva o lugar da area, o alvo anotado nem a Expansao aberta, e nao muta o original', () => {
        const original = { id: 'a', nome: 'Bolha', ativa: true, auraTurno: { raio: 2, fixa: true }, auraNoChao: { x: 1 }, auraAlvo: 'Goblin', expansaoAtiva: { raio: 9 } };
        const copia = prepararItemEnsinado(original);
        ['auraNoChao', 'auraAlvo', 'expansaoAtiva'].forEach(k => expect(copia).not.toHaveProperty(k));
        expect(copia.auraTurno).toMatchObject({ fixa: true });
        expect(original.auraAlvo).toBe('Goblin');
    });
});

describe('sextaFeiraCriacao: area fixa', () => {
    const criar = (auraTurno) => normalizarPoder({ nome: 'Mina', auraTurno });
    it('aceita todos os campos', () => {
        const { objeto } = criar({ raio: 2, fixa: true, onde: 'alvo', turnos: '1d4+1', age: 'detonar', acaoDetonar: 'bonus', dano: { valor: '7d10' } });
        expect(objeto.auraTurno).toMatchObject({ fixa: true, onde: 'alvo', turnos: '1d4+1', age: 'detonar', acaoDetonar: 'bonus' });
        expect(objeto.auraTurno.efeitos.dano.valor).toBe('7d10');
    });
    it('fixa sem efeito vale, sem aviso', () => {
        const { objeto, avisos } = criar({ raio: 4, fixa: true, turnos: '3' });
        expect(objeto.auraTurno).toEqual({ raio: 4, alvos: 'inimigos', fixa: true, turnos: '3' });
        expect(avisos.filter(a => /Aura por turno/.test(a))).toEqual([]);
    });
    it('o esquema da Sexta declara os campos novos', () => {
        const esquema = JSON.stringify(DECLARACOES_CRIACAO);
        ['"fixa"', '"onde"', '"turnos"', '"aoAbrir"', '"age"', '"acaoDetonar"'].forEach(k => expect(esquema).toContain(k));
    });
});
