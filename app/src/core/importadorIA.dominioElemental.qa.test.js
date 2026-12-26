import { describe, it, expect } from 'vitest';
import { prepararItemImportado, montarPromptImportacao } from './importadorIA';
import { normalizarPoder, normalizarItem, ATRIBUTOS_EFEITO, DECLARACOES_CRIACAO } from './sextaFeiraCriacao';

// QA - importador e Sexta-Feira com o efeito dominio_elemental.

const ef = (extra = {}) => ({ nome: 'Pulso', atributo: 'dominio_elemental', propriedade: 'base', valor: 2, escopo: 'fogo', ...extra });
const sexta = (efeitos, passivos = []) => normalizarPoder({ nome: 'Forma do Vento', categoria: 'forma', efeitos, efeitosPassivos: passivos });
const importar = (efeitos) => prepararItemImportado({ nome: 'Forma do Gelo', descricao: 'x', efeitos }, 'forma');

describe('Sexta-Feira', () => {
    it('atributo conhecido', () => { expect(ATRIBUTOS_EFEITO).toContain('dominio_elemental'); });
    it('aceita com elemento, ativo, passivo e item', () => {
        const { objeto } = sexta([ef({ escopo: 'Água' })], [ef()]);
        expect(objeto.efeitos[0]).toMatchObject({ atributo: 'dominio_elemental', escopo: 'agua' });
        expect(Number(objeto.efeitos[0].valor)).toBe(2);
        expect(objeto.efeitosPassivos[0].escopo).toBe('fogo');
        expect(normalizarItem({ nome: 'Anel', tipo: 'acessorio', efeitos: [ef()] }).objeto.efeitos[0]).toMatchObject({ escopo: 'fogo' });
    });
    it.each([undefined, '', 'todos', 'fisico', 'cat:elementos-basicos', 'banana'])('escopo %j descarta o efeito com aviso', (escopo) => {
        const { objeto, avisos } = sexta([ef({ escopo })]);
        expect(objeto.efeitos).toHaveLength(0);
        expect(avisos.length).toBeGreaterThan(0);
    });
    it('o esquema ensina o atributo e os lotes ficam abaixo de 8000', () => {
        expect(JSON.stringify(DECLARACOES_CRIACAO)).toContain('dominio_elemental');
        DECLARACOES_CRIACAO.filter(d => /^propor_vari[ao]s_/.test(d.name)).forEach(d => expect(JSON.stringify(d).length).toBeLessThan(8000));
    });
});

describe('importador', () => {
    it('aceita com elemento e mantem o escopo', () => {
        const { objeto } = importar([ef()]);
        expect(objeto.efeitos[0]).toMatchObject({ atributo: 'dominio_elemental', escopo: 'fogo' });
        expect(Number(objeto.efeitos[0].valor)).toBe(2);
    });
    it('sem elemento: nao entra como efeito valido', () => {
        const { objeto, avisos } = importar([ef({ escopo: undefined })]);
        expect(objeto.efeitos).toHaveLength(0);
        expect(avisos.length).toBeGreaterThan(0);
    });
    it('o prompt ensina o efeito', () => {
        const p = montarPromptImportacao('Dominio de fogo +2', 'forma');
        expect(p).toContain('dominio_elemental');
    });
});
