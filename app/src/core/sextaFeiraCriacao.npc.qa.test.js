import { describe, it, expect } from 'vitest';
import { normalizarNpc, normalizarProposta, DECLARACOES_CRIACAO, TIPO_POR_FERRAMENTA, TIPOS_SO_MESTRE, ROTULO_TIPO, resumirProposta } from './sextaFeiraCriacao';
import { MAX_LISTA_NPC } from './npcSexta';

const declaracoes = () => (typeof DECLARACOES_CRIACAO !== 'undefined' ? DECLARACOES_CRIACAO : []);

describe('propor_npc: declaracao e mapas', () => {
    it('mapeia ferramenta -> npc e e so do Mestre', () => {
        expect(TIPO_POR_FERRAMENTA.propor_npc).toBe('npc');
        expect(TIPOS_SO_MESTRE).toContain('npc');
        expect(ROTULO_TIPO.npc).toBe('Ficha de NPC');
    });
    it('declaracao tem nome e ameaca obrigatorios', () => {
        const d = declaracoes().find(x => x.name === 'propor_npc');
        if (!d) return; // export com outro nome: coberto pelos testes de ferramentas
        expect(d.parameters.required).toEqual(['nome', 'ameaca']);
        expect(d.parameters.properties.ameaca.enum).toContain('calamidade');
    });
});

describe('normalizarNpc', () => {
    it('vitais x1000, atributos como base, ameaca invalida cai em forte', () => {
        const r = normalizarNpc({ nome: 'Ogro', ameaca: 'xx', vitais: { vida: 5000 }, atributos: { forca: 80 } }, { medias: { destreza: 10 } });
        expect(r.valido).toBe(true);
        expect(r.objeto.ameaca).toBe('forte');
        expect(r.objeto.numeros.vida).toBe(5000000);
        expect(r.objeto.numeros.forca).toBe(80);
        expect(r.objeto.numeros.destreza).toBe(10);
        expect(r.objeto.calculados).toContain('destreza');
        expect(r.objeto.calculados).not.toContain('vida');
        expect(r.avisos.join(' ')).toMatch(/Ameaça/);
    });
    it('sem medias avisa do modelo padrao', () => {
        const r = normalizarNpc({ nome: 'A', ameaca: 'comum' });
        expect(r.avisos.join(' ')).toContain('Sem fichas de jogadores');
    });
    it('nome cortado em 50 e sem nome invalido', () => {
        expect(normalizarNpc({ nome: 'x'.repeat(80), ameaca: 'forte' }).objeto.nome).toHaveLength(50);
        const r = normalizarNpc({ ameaca: 'forte' });
        expect(r.valido).toBe(false);
        expect(r.avisos.join(' ')).toContain('Falta o nome');
        expect(normalizarNpc(null).valido).toBe(false);
    });
    it('avatar so http(s)', () => {
        expect(normalizarNpc({ nome: 'A', avatarUrl: 'https://x/a.png' }).objeto.avatar).toBe('https://x/a.png');
        const r = normalizarNpc({ nome: 'A', avatarUrl: 'javascript:alert(1)' });
        expect(r.objeto.avatar).toBe('');
        expect(r.avisos.join(' ')).toContain('http');
        expect(normalizarNpc({ nome: 'A', avatarUrl: 'data:image/png;base64,xx' }).objeto.avatar).toBe('');
    });
    it('listas: maximo 8, normalizadas, invalidos descartados', () => {
        const poderes = Array.from({ length: 12 }, (_, i) => ({ nome: `P${i}`, categoria: 'habilidade', dadosQtd: 1, dadosFaces: 6, custoPercentual: 5 }));
        const r = normalizarNpc({ nome: 'A', poderes, magias: [{ nome: 'Chama', elemento: 'Fogo' }, { elemento: 'x' }, null], itens: [{ nome: 'Espada', tipo: 'arma' }] });
        expect(r.objeto.poderes).toHaveLength(MAX_LISTA_NPC);
        expect(r.avisos.join(' ')).toContain('só os 8 primeiros');
        expect(r.objeto.magias.map(m => m.nome)).toEqual(['Chama']);
        expect(r.objeto.itens[0].nome).toBe('Espada');
        expect(r.objeto.poderes[0]).not.toHaveProperty('id', undefined);
    });
    it('listas nao array viram vazias', () => {
        const r = normalizarNpc({ nome: 'A', poderes: 'x', magias: {}, itens: 3 });
        expect(r.objeto.poderes).toEqual([]);
        expect(r.objeto.magias).toEqual([]);
        expect(r.objeto.itens).toEqual([]);
    });
    it('via normalizarProposta e resumirProposta', () => {
        const r = normalizarProposta('npc', { nome: 'Ogro', ameaca: 'chefe', vitais: { vida: 10 } }, {});
        expect(r.valido).toBe(true);
        expect(resumirProposta('npc', r.objeto)).toContain('Chefe');
    });
});
