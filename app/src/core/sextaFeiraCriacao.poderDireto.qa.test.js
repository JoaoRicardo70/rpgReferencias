import { describe, it, expect } from 'vitest';
import {
    ATRIBUTOS_EFEITO, ATRIBUTOS_EFEITO_PODER, ATRIBUTO_PODER_DIRETO, DECLARACOES_CRIACAO,
    normalizarProposta, avaliarEquilibrio,
} from './sextaFeiraCriacao';
import { getPoderDiretoMultiplier } from './poder';

const pd = (propriedade, valor, extra = {}) => ({ nome: 'PD', atributo: 'poder_direto', propriedade, valor, ...extra });
const base = { poder: { nome: 'Forma X' }, item: { nome: 'Anel', tipo: 'artefato' } };

describe('constantes', () => {
    it('ATRIBUTOS_EFEITO_PODER = ATRIBUTOS_EFEITO + poder_direto', () => {
        expect(ATRIBUTO_PODER_DIRETO).toBe('poder_direto');
        expect(ATRIBUTOS_EFEITO_PODER).toEqual([...ATRIBUTOS_EFEITO, 'poder_direto']);
        expect(ATRIBUTOS_EFEITO).not.toContain('poder_direto');
    });
});

describe.each(['poder', 'item'])('normalizarProposta(%s) com poder_direto', (tipo) => {
    for (const lista of ['efeitos', 'efeitosPassivos']) {
        it(`${lista}: mformas 399 é mantido como está`, () => {
            const r = normalizarProposta(tipo, { ...base[tipo], [lista]: [pd('mformas', 399)] });
            expect(r.objeto[lista]).toHaveLength(1);
            expect(r.objeto[lista][0]).toMatchObject({ atributo: 'poder_direto', propriedade: 'mformas', valor: '399' });
            expect(r.avisos.join(' ')).not.toMatch(/Poder Direto|Atributo/);
        });
    }
    it.each([['mbase', 399], ['mgeral', 399], ['mabs', 399], ['munico', 400]])('%s %s mantido', (prop, v) => {
        const r = normalizarProposta(tipo, { ...base[tipo], efeitos: [pd(prop, v)] });
        expect(r.objeto.efeitos[0]).toMatchObject({ atributo: 'poder_direto', propriedade: prop, valor: String(v) });
    });
    it('o resultado multiplica o Poder por 400', () => {
        const r = normalizarProposta(tipo, { ...base[tipo], efeitos: [pd('mformas', 400)] });
        const item = { ...r.objeto, ativa: true, equipado: true, ativo: true };
        const ficha = tipo === 'poder' ? { poderes: [item] } : { inventario: [item] };
        expect(getPoderDiretoMultiplier(ficha)).toBe(400);
    });
    it.each(['base', 'reducaocusto', 'regeneracao', 'bonus_acerto', 'inexistente', undefined])('propriedade %s: descarta com aviso', (prop) => {
        const r = normalizarProposta(tipo, { ...base[tipo], efeitos: [pd(prop, 399), { atributo: 'forca', propriedade: 'base', valor: 2 }] });
        expect(r.objeto.efeitos.map(e => e.atributo)).toEqual(['forca']);
        expect(r.avisos.some(a => /Poder Direto/.test(a) && /descartado/.test(a))).toBe(true);
    });
});

describe('buffs de Combo / Follow Up / Suporte não aceitam poder_direto', () => {
    const buff = pd('mformas', 399);
    it('combo descarta o buff com aviso', () => {
        const r = normalizarProposta('combo', { nome: 'C', iniciador: { nome: 'a', buffs: [buff] }, passos: [{ nome: 'b', buffs: [buff] }] });
        expect(r.objeto.iniciador.buffs).toEqual([]);
        expect(r.objeto.passos[0].buffs).toEqual([]);
        expect(r.avisos.join(' ')).toMatch(/2 buff\(s\)/);
    });
    it('follow up descarta o buff com aviso', () => {
        const r = normalizarProposta('followup', { nome: 'F', niveis: [{ combos: 0, buffs: [buff] }] });
        expect(r.objeto.niveis[0].buffs).toEqual([]);
        expect(r.avisos.join(' ')).toMatch(/1 buff\(s\)/);
    });
    it.each(['poder', 'item'])('suporte de %s descarta o buff com aviso', (tipo) => {
        const r = normalizarProposta(tipo, { ...base[tipo], suporte: { buffs: [buff, { atributo: 'forca', propriedade: 'base', valor: 3 }], alvos: 'aliados' } });
        expect(r.objeto.suporte.buffs.map(b => b.atributo)).toEqual(['forca']);
        expect(r.avisos.join(' ')).toMatch(/buff\(s\) de Suporte/);
    });
});

describe('schema', () => {
    const decl = (n) => DECLARACOES_CRIACAO.find(d => d.name === n).parameters.properties;
    it.each(['propor_habilidade', 'propor_item'])('%s: efeitos e passivos aceitam poder_direto e explicam que o valor é o próprio N', (nome) => {
        for (const campo of ['efeitos', 'efeitosPassivos']) {
            const s = decl(nome)[campo];
            expect(s.items.properties.atributo.enum).toContain('poder_direto');
            expect(s.description).toMatch(/O valor é o próprio N de xN/);
            expect(s.description).not.toMatch(/N-1/);
            expect(s.description).toMatch(/x400[\s\S]*"valor":400/);
        }
    });
    it('lotes não levam efeitos (são completados depois, um a um)', () => {
        for (const n of ['propor_varias_habilidades', 'propor_varios_itens']) {
            const item = decl(n).itens.items.properties;
            expect(item.efeitos).toBeUndefined();
            expect(item.efeitosPassivos).toBeUndefined();
        }
    });
    it('propor_combo, propor_follow_up e suporte não incluem poder_direto', () => {
        expect(decl('propor_combo').iniciador.properties.buffs.items.properties.atributo.enum).not.toContain('poder_direto');
        expect(decl('propor_combo').passos.items.properties.buffs.items.properties.atributo.enum).not.toContain('poder_direto');
        expect(JSON.stringify(decl('propor_follow_up'))).not.toContain('"poder_direto"');
        expect(decl('propor_habilidade').suporte.properties.buffs.items.properties.atributo.enum).not.toContain('poder_direto');
    });
});

describe('avaliarEquilibrio - limiar do poder_direto', () => {
    const avisa = (ef, tipo = 'poder') => avaliarEquilibrio(tipo, { efeitos: [ef], categoria: 'habilidade' }, {}).some(a => /multiplicador de 2x ou mais/.test(a));
    it.each(['mbase', 'mgeral', 'mformas', 'mabs'])('poder_direto %s 2 (x2) avisa', (p) => {
        expect(avisa(pd(p, '2'))).toBe(true);
        expect(avisa(pd(p, '2'), 'item')).toBe(true);
        expect(avisa(pd(p, '1'))).toBe(false);
    });
    it('abaixo de x2 não avisa', () => expect(avisa(pd('mformas', '0.9'))).toBe(false));
    it('passivo também conta', () => {
        expect(avaliarEquilibrio('poder', { efeitosPassivos: [pd('mformas', '2')] }, {}).join(' ')).toMatch(/2x ou mais/);
    });
    it('não poder_direto mgeral 1 não avisa; 2 avisa', () => {
        expect(avisa({ atributo: 'forca', propriedade: 'mgeral', valor: '1' })).toBe(false);
        expect(avisa({ atributo: 'forca', propriedade: 'mgeral', valor: '2' })).toBe(true);
    });
    it('munico 1 (x1) não avisa, munico 2 avisa', () => {
        expect(avisa(pd('munico', '1'))).toBe(false);
        expect(avisa(pd('munico', '2'))).toBe(true);
    });
});
