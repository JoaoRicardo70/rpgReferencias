import { describe, it, expect, vi } from 'vitest';
import { consultarRegrasDaMesa, TEMAS_REGRAS } from './regrasMesaSexta.js';
import { TEMAS_MECANICAS } from './regrasMecanicasSexta.js';
import { executarFerramenta, DECLARACOES_FERRAMENTAS } from './sextaFeiraFerramentas.js';

const estado = (isMestre) => ({ meuNome: 'Heroi', isMestre, minhaFicha: {}, personagens: {}, cenario: {}, feedCombate: [] });
const sem = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const ids = (r) => (r.regras || []).map(x => x.id);
const segredos = TEMAS_REGRAS.filter(t => t.textoMestre);

describe('guia de regras', () => {
    it('ids únicos e todo tema com título, palavras e texto', () => {
        expect(new Set(TEMAS_REGRAS.map(t => t.id)).size).toBe(TEMAS_REGRAS.length);
        expect(TEMAS_MECANICAS.length).toBeGreaterThan(0);
        TEMAS_REGRAS.forEach((t) => {
            expect(t.titulo, t.id).toBeTruthy();
            expect(t.palavras.length, t.id).toBeGreaterThan(0);
            expect(t.texto.length, t.id).toBeGreaterThan(20);
        });
    });
    it.each(TEMAS_REGRAS.map(t => [t.id, t]))('tema %s: por id, maiúsculas, palavras-chave e sem acento', (id, t) => {
        expect(ids(consultarRegrasDaMesa(id))).toContain(id);
        expect(ids(consultarRegrasDaMesa(`  ${id.toUpperCase()}  `))).toContain(id);
        t.palavras.forEach((p) => {
            expect(ids(consultarRegrasDaMesa(p)), p).toContain(id);
            expect(ids(consultarRegrasDaMesa(sem(p).toUpperCase())), p).toContain(id);
        });
    });
    it.each([
        ['como funciona a expansão de domínio?', 'expansao'],
        ['COMO FUNCIONA O ARREMESSO', 'arremesso'],
        ['qual a regra de fusao de poderes', 'fusao'],
        ['me explica o genjutsu', 'genjutsu'],
    ])('frase "%s" acha %s', (frase, id) => { expect(ids(consultarRegrasDaMesa(frase))).toContain(id); });
    it.each([undefined, null, '', '   '])('sem tema (%j) devolve só o índice', (tema) => {
        const r = consultarRegrasDaMesa(tema, true);
        expect(r.temas).toHaveLength(TEMAS_REGRAS.length);
        expect(r.regras).toBeUndefined();
        expect(JSON.stringify(r)).not.toContain('Só o Mestre sabe');
    });
    it('tema inexistente devolve aviso e índice, sem regras', () => {
        const r = consultarRegrasDaMesa('zzzqqqxxx', true);
        expect(r.aviso).toContain('zzzqqqxxx');
        expect(r.temas).toHaveLength(TEMAS_REGRAS.length);
        expect(r.regras).toBeUndefined();
    });
    it('textoMestre só via ferramenta do Mestre (todos os temas com segredo)', async () => {
        expect(segredos.length).toBeGreaterThan(0);
        for (const t of segredos) {
            const jogador = await executarFerramenta('consultar_regras', { tema: t.id }, estado(false), {});
            const mestre = await executarFerramenta('consultar_regras', { tema: t.id }, estado(true), {});
            expect(JSON.stringify(jogador)).not.toContain('Só o Mestre sabe');
            expect(JSON.stringify(jogador)).not.toContain(t.textoMestre.slice(0, 30));
            expect(mestre.regras.find(x => x.id === t.id).texto).toContain(t.textoMestre);
        }
    });
    it('jogador não ganha o segredo por palavra, frase, argumento extra ou isMestre "truthy"', async () => {
        for (const t of segredos) {
            for (const p of t.palavras) {
                const r = await executarFerramenta('consultar_regras', { tema: p, isMestre: true }, estado(false), {});
                expect(JSON.stringify(r)).not.toContain('Só o Mestre sabe');
            }
            const r = await executarFerramenta('consultar_regras', { tema: t.id }, estado('true'), {});
            expect(JSON.stringify(r)).not.toContain('Só o Mestre sabe');
        }
    });
    it('a descrição da ferramenta lista todos os temas', () => {
        const d = DECLARACOES_FERRAMENTAS.find(f => f.name === 'consultar_regras').description;
        TEMAS_REGRAS.forEach(t => expect(d).toContain(t.id));
    });
});
