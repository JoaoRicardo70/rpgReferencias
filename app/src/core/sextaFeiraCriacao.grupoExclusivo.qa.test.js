import { describe, it, expect } from 'vitest';
import { normalizarProposta, DECLARACOES_CRIACAO } from './sextaFeiraCriacao';
import { LIMITE_GRUPO_EXCLUSIVO } from './grupoExclusivo';

const poder = (extra) => normalizarProposta('poder', { nome: 'Forma X', ...extra }).objeto;

describe('grupoExclusivo na proposta', () => {
    it('normaliza espaços e corta no limite', () => {
        expect(poder({ grupoExclusivo: '  Meus   Espíritos ' }).grupoExclusivo).toBe('Meus Espíritos');
        expect(poder({ grupoExclusivo: 'a'.repeat(90) }).grupoExclusivo).toHaveLength(LIMITE_GRUPO_EXCLUSIVO);
    });
    it.each([[''], ['   '], [null], [42], [{}]])('valor %j não grava o campo', (v) => {
        expect('grupoExclusivo' in poder({ grupoExclusivo: v })).toBe(false);
    });
    it('a ferramenta individual declara o campo', () => {
        expect(DECLARACOES_CRIACAO.some(d => d.parameters?.properties?.grupoExclusivo)).toBe(true);
    });
});
