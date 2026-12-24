import { describe, it, expect } from 'vitest';
import { prepararTecnicaImportada, montarPromptTecnicas } from './importadorTecnicas';
import { normalizarPoder, normalizarMagia } from './sextaFeiraCriacao';
import { prepararItemImportado, montarPoderFinal, montarPromptImportacao } from './importadorIA';
import { modificadoresDeEstados, nomeDoEstado } from './condicoes';

const VALIDO = { dano: 50, efeitos: 'nenhum' };
const dados = (seBloqueado) => ({ nome: 'Onda', elemento: 'Neutro', descricao: 'd', danoQtd: 1, danoFaces: 6, ...(seBloqueado !== undefined ? { seBloqueado } : {}) });
const leitores = {
    tecnicas: (d) => { const r = prepararTecnicaImportada(d); return { objeto: r.objeto, avisos: JSON.stringify(r) }; },
    poderSexta: (d) => { const r = normalizarPoder(d); return { objeto: r.objeto, avisos: JSON.stringify(r) }; },
    magiaSexta: (d) => { const r = normalizarMagia(d); return { objeto: r.objeto, avisos: JSON.stringify(r) }; },
    importadorIA: (d) => { const r = prepararItemImportado(d, 'habilidade'); return { objeto: montarPoderFinal(r.objeto, 1), avisos: JSON.stringify(r) }; },
};

describe.each(Object.entries(leitores))('%s le seBloqueado', (_n, ler) => {
    it('valido', () => expect(ler(dados(VALIDO)).objeto.seBloqueado).toEqual(VALIDO));
    it('ausente: campo nao existe e sem aviso', () => { const r = ler(dados()); expect('seBloqueado' in r.objeto).toBe(false); expect(r.avisos).not.toContain('Se bloqueado'); });
    it.each([{ dano: 0 }, { dano: 'x' }, 'metade'])('invalido %o: fora, com aviso', (v) => {
        const r = ler(dados(v)); expect('seBloqueado' in r.objeto).toBe(false); expect(r.avisos).toContain('Se bloqueado');
    });
});

describe('prompts', () => {
    it('explicam seBloqueado', () => {
        expect(montarPromptTecnicas('x')).toContain('seBloqueado');
        expect(montarPromptImportacao('x')).toContain('seBloqueado');
    });
});

describe('estado membroinutil', () => {
    const mods = (stacks) => modificadoresDeEstados({ condicoes: [{ id: 'membroinutil', stacks }] });
    it('1 stack', () => {
        expect(nomeDoEstado('membroinutil')).toBe('Membro inutilizado');
        expect(mods(1)).toMatchObject({ desvAtaque: 1, movimentoMult: 0.75, semMovimento: false });
        expect(mods(1).desvPorAtributo).toMatchObject({ forca: 1, destreza: 1 });
    });
    it('2+ stacks', () => {
        expect(mods(2)).toMatchObject({ desvAtaque: 2, movimentoMult: 0.5 });
        expect(mods(5)).toMatchObject({ desvAtaque: 2, movimentoMult: 0.5 });
    });
});
