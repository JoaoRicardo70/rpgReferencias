import { describe, it, expect } from 'vitest';
import { prepararItemImportado, montarPromptImportacao } from './importadorIA';
import { normalizarPoder, ATRIBUTOS_EFEITO } from './sextaFeiraCriacao';

const ef = (extra = {}) => ({ nome: 'Escudo', atributo: 'reducao_dano', propriedade: 'base', valor: 100, ...extra });
const sexta = (efeitos, passivos = []) => normalizarPoder({ nome: 'Heroi Barreira', categoria: 'habilidade', efeitos, efeitosPassivos: passivos });
const importar = (efeitos, extra = {}) => prepararItemImportado({ nome: 'Barreira do Vilao', descricao: 'x', efeitos, ...extra }, 'habilidade');

describe('Sexta-Feira (normalizarPoder): escopo nas reducoes', () => {
    it('reducao_dano_fixa e um atributo de efeito conhecido', () => {
        expect(ATRIBUTOS_EFEITO).toContain('reducao_dano_fixa');
        expect(ATRIBUTOS_EFEITO).toContain('reducao_dano');
    });
    it.each([
        ['cat:elementos-avancados', 'cat:elementos-avancados'],
        ['CAT:Elementos Avançados', 'cat:elementos-avancados'],
        ['fogo', 'fogo'],
        ['Gelo', 'gelo'],
        ['dano:cortante', 'dano:cortante'],
        ['pol:yin', 'pol:yin'],
    ])('escopo %j valido e gravado como %j', (entrada, esperado) => {
        const { objeto, avisos } = sexta([ef({ escopo: entrada })]);
        expect(objeto.efeitos).toHaveLength(1);
        expect(objeto.efeitos[0].escopo).toBe(esperado);
        expect(avisos.filter(a => /escopo/i.test(a))).toEqual([]);
    });
    it('vale tambem em reducao_dano_fixa e nos efeitos passivos', () => {
        const { objeto } = sexta([ef({ atributo: 'reducao_dano_fixa', valor: 10, escopo: 'cat:cinetico' })], [ef({ escopo: 'fogo' })]);
        expect(objeto.efeitos[0].escopo).toBe('cat:cinetico');
        expect(objeto.efeitosPassivos[0].escopo).toBe('fogo');
    });
    it('sem escopo ou "todos": nao grava o campo (compatibilidade)', () => {
        [undefined, '', 'todos'].forEach(escopo => {
            const { objeto } = sexta([ef(escopo === undefined ? {} : { escopo })]);
            expect(objeto.efeitos).toHaveLength(1);
            expect('escopo' in objeto.efeitos[0]).toBe(false);
        });
    });
    it.each(['cat:inexistente', 'ataque', 'teste:intuicao', 'banana', 'dano:xyz', 'pol:azul'])('escopo invalido %j descarta o efeito (nao vira imunidade total) com aviso', (escopo) => {
        const { objeto, avisos } = sexta([ef({ escopo })]);
        expect(objeto.efeitos).toHaveLength(0);
        expect(avisos.join(' ')).toMatch(/Escopo/);
    });
    it('escopo de elemento em atributo sem escopo (forca) e invalido: efeito descartado com aviso', () => {
        const { objeto, avisos } = sexta([{ nome: 'Forca', atributo: 'forca', propriedade: 'base', valor: 5, escopo: 'fogo' }]);
        expect(objeto.efeitos).toHaveLength(0);
        expect(avisos.join(' ')).toMatch(/Escopo/);
    });
    it('escopo de rolagem valido ("ataque") em atributo sem escopo: ignorado com aviso, efeito mantido', () => {
        const { objeto, avisos } = sexta([{ nome: 'Forca', atributo: 'forca', propriedade: 'base', valor: 5, escopo: 'ataque' }]);
        expect(objeto.efeitos).toHaveLength(1);
        expect('escopo' in objeto.efeitos[0]).toBe(false);
        expect(avisos.join(' ')).toMatch(/não usa escopo/);
    });
    it('vantagem continua exigindo escopo de rolagem e recusando elemento', () => {
        const ok = sexta([{ nome: 'V', atributo: 'vantagem', propriedade: 'base', valor: 1, escopo: 'ataque' }]);
        expect(ok.objeto.efeitos[0].escopo).toBe('ataque');
        const ruim = sexta([{ nome: 'V', atributo: 'vantagem', propriedade: 'base', valor: 1, escopo: 'fogo' }]);
        expect(ruim.objeto.efeitos).toHaveLength(0);
    });
});

describe('importadorIA (prepararItemImportado): escopo nas reducoes', () => {
    it('aceita escopo de categoria e de elemento', () => {
        const { objeto } = importar([ef({ escopo: 'cat:elementos-avancados' }), ef({ atributo: 'reducao_dano_fixa', valor: 5, escopo: 'fogo' })]);
        expect(objeto.efeitos.map(e => e.escopo)).toEqual(['cat:elementos-avancados', 'fogo']);
    });
    it('sem escopo: efeito igual ao antigo', () => {
        const { objeto } = importar([ef({ valor: 20 })]);
        expect(objeto.efeitos).toHaveLength(1);
        expect(objeto.efeitos[0].valor).toBe('20');
        expect('escopo' in objeto.efeitos[0]).toBe(false);
    });
    it('escopo invalido: efeito descartado e aviso na previa', () => {
        const { objeto, avisos } = importar([ef({ escopo: 'cat:que-nao-existe' }), ef({ valor: 10, nome: 'Ok' })]);
        expect(objeto.efeitos.map(e => e.nome)).toEqual(['Ok']);
        expect(avisos.join(' ')).toMatch(/Escopo/);
    });
    it('valor nao numerico e recusado mesmo com escopo valido', () => {
        const { objeto, naoAplicado } = importar([ef({ valor: 'muito', escopo: 'fogo' })]);
        expect(objeto.efeitos).toHaveLength(0);
        expect(naoAplicado.join(' ')).toMatch(/valor numérico/);
    });
    it('o prompt ensina reducao_dano_fixa e lista as categorias', () => {
        const p = montarPromptImportacao('Imune a gelo', 'habilidade');
        expect(p).toContain('reducao_dano_fixa');
        expect(p).toContain('cat:elementos-avancados');
        expect(p).toContain('cat:cinetico');
    });
});
