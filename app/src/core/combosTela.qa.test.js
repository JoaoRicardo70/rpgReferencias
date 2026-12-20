import { describe, it, expect } from 'vitest';
import { destinoDoDestaque } from './destaqueSexta';
import { acharNaFicha, resolverDestinoTela } from './telaSexta';
import { TIPOS_RASCUNHO, linhasDoRascunho } from './rascunhoSexta';
import { SYSTEM_PROMPT_SEXTA_FEIRA } from './sextaFeira';
import { normalizarProposta } from './sextaFeiraCriacao';
import { ehCriador, tomDaSexta, fraseDoAviso } from './personalidadeSexta';

const DEST = { aba: 'aba-Ficha Def', paginaFicha: 8, capituloFicha: 'combos' };
const ficha = { combos: [{ id: 'c1', nome: 'Tempestade' }], followUps: [{ id: 'f1', nome: 'Perseguição' }], poderes: [] };

describe('destaque/tela de Combos e Follow Ups', () => {
    it('destinoDoDestaque', () => {
        expect(destinoDoDestaque('combos')).toEqual(DEST);
        expect(destinoDoDestaque('followUps')).toEqual(DEST);
        expect(destinoDoDestaque('xyz')).toBeNull();
    });
    it('acharNaFicha e resolverDestinoTela', () => {
        expect(acharNaFicha(ficha, 'tempestade')).toMatchObject({ campo: 'combos' });
        expect(acharNaFicha(ficha, 'Perseguição')).toMatchObject({ campo: 'followUps' });
        const r = resolverDestinoTela({ item: 'Tempestade' }, { minhaFicha: ficha });
        expect(r).toMatchObject({ ...DEST, destaque: { campo: 'combos', id: 'c1' } });
        expect(r.rotulo).toContain('Ficha › Combos');
        expect(resolverDestinoTela({ item: 'Perseguição' }, { minhaFicha: ficha }).destaque).toEqual({ campo: 'followUps', id: 'f1' });
    });
    it('resolverDestinoTela destino combos', () => {
        const r = resolverDestinoTela({ destino: 'combos' }, {});
        expect(r.erro).toBeUndefined();
        expect(r).toMatchObject({ aba: 'aba-Ficha Def', paginaFicha: 8, capituloFicha: 'combos' });
    });
});

describe('rascunho de combos/follow-ups', () => {
    it('tipos e linhas', () => {
        expect(TIPOS_RASCUNHO).toEqual(expect.arrayContaining(['combo', 'followup']));
        const l = linhasDoRascunho('combo', normalizarProposta('combo', { nome: 'T', iniciador: { nome: 'Abre', acao: 'padrao' }, passos: [{ nome: 'G2', acao: 'bonus' }, { nome: 'G3', acao: 'padrao' }] }).objeto);
        expect(l.filter(x => x.rotulo === 'Início' || x.rotulo.startsWith('Golpe')).map(x => [x.rotulo, x.texto]))
            .toEqual([['Início', 'Abre'], ['Golpe 2', 'G2'], ['Golpe 3', 'G3']]);
        const f = linhasDoRascunho('followup', normalizarProposta('followup', { nome: 'F', acao: 'reacao', quando: 'qualquer', niveis: [{ combos: 0, descricao: 'Base', buffs: [] }, { combos: 2, buffs: [] }] }).objeto);
        expect(f.filter(x => x.rotulo.startsWith('Nível')).map(x => [x.rotulo, x.texto])).toEqual([['Nível 1', 'Base'], ['Nível 2', '2 Combo(s) para liberar']]);
    });
});

describe('persona', () => {
    it('prompt menciona Protocolo Chara', () => {
        expect(SYSTEM_PROMPT_SEXTA_FEIRA).toMatch(/Protocolo Chara/);
        expect(SYSTEM_PROMPT_SEXTA_FEIRA).toMatch(/Chara/);
        expect(SYSTEM_PROMPT_SEXTA_FEIRA).toMatch(/Elizabeth Frisk/);
    });
    it('tom criador e frases com chefe', () => {
        expect(ehCriador('Natsu Ackermann')).toBe(true);
        expect(tomDaSexta({ meuNome: 'Natsu Ackermann', vidaPct: 100 })).toBe('criador');
        for (const tipo of ['vidaBaixa', 'vida_baixa', 'combate']) {
            const f = fraseDoAviso(tipo, 'criador', { pct: 20, sorteio: 0 });
            if (f) expect(f.toLowerCase()).toContain('chefe');
        }
    });
});
