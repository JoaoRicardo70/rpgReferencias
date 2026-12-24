import { describe, it, expect } from 'vitest';
import { normalizarPoder, DECLARACOES_CRIACAO } from './sextaFeiraCriacao';
import { montarPromptImportacao, prepararItemImportado } from './importadorIA';
import { IDS_DE_TESTE } from './listaDeTestes';

const ativar = (v) => normalizarPoder({ nome: 'Postura', testeAtivar: v });
const avisoTeste = (r) => r.avisos.filter(a => /Teste para ligar/.test(a));

describe('Sexta-Feira: testeAtivar em normalizarPoder', () => {
    it('valido e gravado limpo, sem aviso', () => {
        const r = ativar({ teste: 'puro', cd: 6, lixo: 1 });
        expect(r.objeto.testeAtivar).toEqual({ teste: 'puro', cd: 6 });
        expect(avisoTeste(r)).toEqual([]);
    });
    it('atributo e pericia validos', () => {
        expect(ativar({ teste: 'forca', cd: 10 }).objeto.testeAtivar).toEqual({ teste: 'forca', cd: 10 });
        expect(ativar({ teste: 'atletismo', cd: '12' }).objeto.testeAtivar).toEqual({ teste: 'atletismo', cd: 12 });
    });
    it('cd acima do limite e cortada em 999', () => {
        expect(ativar({ teste: 'puro', cd: 5000 }).objeto.testeAtivar.cd).toBe(999);
    });
    it.each([
        ['teste desconhecido', { teste: 'magia', cd: 5 }],
        ['cd 0', { teste: 'puro', cd: 0 }],
        ['cd negativa', { teste: 'puro', cd: -2 }],
        ['sem cd', { teste: 'puro' }],
        ['sem teste', { cd: 5 }],
        ['texto', 'puro 6'],
        ['numero', 6],
        ['array', [{ teste: 'puro', cd: 6 }]],
        ['objeto vazio', {}],
    ])('%s: ignora e avisa uma vez', (_d, v) => {
        const r = ativar(v);
        expect('testeAtivar' in r.objeto).toBe(false);
        expect(avisoTeste(r)).toHaveLength(1);
    });
    it.each([[undefined], [null], ['']])('campo %j nao grava e nao avisa', (v) => {
        const r = ativar(v);
        expect('testeAtivar' in r.objeto).toBe(false);
        expect(avisoTeste(r)).toEqual([]);
    });
    it('poder continua valido mesmo com testeAtivar invalido', () => {
        expect(ativar({ teste: 'x', cd: 1 }).valido).not.toBe(false);
    });
});

describe('Sexta-Feira: schema declara testeAtivar', () => {
    const achar = (o, chave, saida = []) => {
        if (o && typeof o === 'object') Object.entries(o).forEach(([k, v]) => { if (k === chave) saida.push(v); achar(v, chave, saida); });
        return saida;
    };
    it('esta no schema com teste (puro + todos os ids) e cd obrigatorios', () => {
        const defs = achar(DECLARACOES_CRIACAO, 'testeAtivar');
        expect(defs.length).toBeGreaterThan(0);
        const d = defs[0];
        expect(d.type).toBe('OBJECT');
        expect(d.required).toEqual(['teste', 'cd']);
        expect(d.properties.cd.type).toBe('INTEGER');
        expect(d.properties.teste.enum).toContain('puro');
        IDS_DE_TESTE.forEach(id => expect(d.properties.teste.enum).toContain(id));
    });
});

describe('importador: prompt e preparacao', () => {
    it('o prompt explica testeAtivar com exemplo, lista de ids e ressalva do alvo', () => {
        const p = montarPromptImportacao('texto qualquer');
        expect(p).toContain('"testeAtivar"');
        expect(p).toContain('{"teste":"puro","cd":6}');
        expect(p).toContain('forca');
        expect(p).toContain('atletismo');
        expect(p).toMatch(/ALVO/);
        expect(p).not.toContain('undefined');
        expect(p).not.toContain('[object');
    });
    it('o prompt vale para as outras categorias tambem', () => {
        ['habilidade', 'forma', 'magia'].forEach((c) => expect(montarPromptImportacao('x', c)).toContain('testeAtivar'));
    });
    it('prepararItemImportado preserva testeAtivar valido', () => {
        const { objeto } = prepararItemImportado({ nome: 'Postura', testeAtivar: { teste: 'puro', cd: 6 } });
        expect(objeto.testeAtivar).toEqual({ teste: 'puro', cd: 6 });
    });
    it('prepararItemImportado descarta invalido sem quebrar', () => {
        const r = prepararItemImportado({ nome: 'Postura', testeAtivar: { teste: 'puro', cd: 'muito' } });
        expect(r.objeto).not.toHaveProperty('testeAtivar');
        expect(JSON.stringify(r.avisos)).toMatch(/Teste para ligar/);
    });
    it('item sem testeAtivar nao ganha a chave', () => {
        expect(prepararItemImportado({ nome: 'Postura' }).objeto).not.toHaveProperty('testeAtivar');
    });
});
