import { describe, it, expect } from 'vitest';
import { EA_LV20, CAMPOS_EA, ehAEA, oQueFaltaNaEA, preencherEA } from './relicarioEA';

const ROTULO_BUFFS = 'Buffs da EA (Runa, Crítico, Postura, Envenenado)';
const PASSIVAS = [['margem_critico', 14], ['margem_critico_fatal', 19], ['vantagem', 1], ['desvantagem_atacante', 1]]
    .map(([atributo, valor]) => expect.objectContaining({ atributo, propriedade: 'base', valor }));
const idsDe = (r) => [...r.passivas, ...r.runas, ...[...r.formas, ...r.formasVerdadeiras].flatMap(f => [f, ...f.configs])].map(x => x.id);

describe('ehAEA', () => {
    it.each(['EA', 'ea', 'EA-Scathach Tilith', 'Scáthach Tilith', 'A espada (EA)'])('%s é a EA', (nome) => expect(ehAEA({ nome })).toBe(true));
    it.each(['Excalibur', 'Eagle', 'Lança da Area', 'Bea', '', undefined])('%s não é', (nome) => expect(ehAEA({ nome })).toBe(false));
    it('relíquia nula', () => expect(ehAEA(null)).toBe(false));
});

describe('oQueFaltaNaEA / preencherEA', () => {
    it('vazia: falta tudo; preenche com ids únicos e não muta o JSON', () => {
        const original = JSON.stringify(EA_LV20);
        const r = { nome: 'EA' };
        expect(oQueFaltaNaEA(r, 'fantasmaNobre').map(c => c.campo)).toEqual(CAMPOS_EA.map(c => c.campo));
        expect(preencherEA(r, 1000, 'fantasmaNobre')).toEqual(['Cântico', 'Passivas', 'Runas', 'Formas Base', 'Formas Verdadeiras', ROTULO_BUFFS]);
        expect(Object.keys(r.efeitosEstados).sort()).toEqual(['base', 'fantasma', 'verdadeira']);
        [['base', 10], ['verdadeira', 20], ['fantasma', 40]].forEach(([est, valor]) => {
            expect(r.efeitosEstados[est].efeitos).toEqual([expect.objectContaining({ atributo: 'poder_direto', propriedade: 'mgeral', valor }), ...PASSIVAS]);
            expect(r.efeitosEstados[est].aplicaEstados).toEqual([{ id: 'envenenado', stacks: 1 }]);
        });
        expect([r.passivas.length, r.runas.length, r.formas.length, r.formasVerdadeiras.length]).toEqual([18, 3, 15, 16]);
        expect(r.cantico).toBe(EA_LV20.cantico);
        expect(new Set(idsDe(r)).size).toBe(idsDe(r).length);
        expect(r.nome).toBe('EA');
        expect(r.danoBase).toBeUndefined();
        expect(oQueFaltaNaEA(r, 'fantasmaNobre')).toEqual([]);
        expect(preencherEA(r, 2000, 'fantasmaNobre')).toEqual([]);
        r.efeitosEstados.base.efeitos[0].valor = 999; // o preenchido é cópia: editar não mexe no JSON
        expect(JSON.stringify(EA_LV20)).toBe(original);
    });
    it('nunca sobrescreve o que já existe', () => {
        const meu = { nome: 'EA', cantico: 'meu', passivas: [{ id: 1, texto: 'p' }], runas: [], formas: [{ id: 2, nome: 'F' }], formasVerdadeiras: [] };
        const r = JSON.parse(JSON.stringify(meu));
        expect(preencherEA(r, 5)).toEqual(['Runas', 'Formas Verdadeiras', ROTULO_BUFFS]);
        expect(r.cantico).toBe('meu');
        expect(r.passivas).toEqual(meu.passivas);
        expect(r.formas).toEqual(meu.formas);
    });
    it('Buffs da EA: acrescenta só o que falta; os escritos à mão, os Estados já postos e o suporte ficam', () => {
        const meuBuff = [{ atributo: 'forca', propriedade: 'base', valor: 3 }];
        const r = { efeitosEstados: {
            base: { efeitos: meuBuff.map(e => ({ ...e })), aplicaEstados: [{ id: 'queimando' }] },
            verdadeira: { efeitos: [], aplicaEstados: [{ id: 'sangrando' }], suporte: { cura: 5 } },
        } };
        preencherEA(r, 1, 'fantasmaNobre');
        expect(r.efeitosEstados.base.efeitos).toEqual([...meuBuff, expect.objectContaining({ atributo: 'poder_direto', valor: 10 }), ...PASSIVAS]);
        expect(r.efeitosEstados.base.aplicaEstados).toEqual([{ id: 'queimando' }]);
        expect(r.efeitosEstados.verdadeira.aplicaEstados).toEqual([{ id: 'sangrando' }]);
        expect(r.efeitosEstados.verdadeira.suporte).toEqual({ cura: 5 });
        expect(r.efeitosEstados.verdadeira.efeitos).toEqual([expect.objectContaining({ atributo: 'poder_direto', valor: 20 }), ...PASSIVAS]);
        expect(r.efeitosEstados.fantasma.efeitos[0].valor).toBe(40);
        expect(oQueFaltaNaEA(r, 'fantasmaNobre').map(c => c.campo)).not.toContain('efeitosEstados');
    });
    // A Arma Espiritual vai só até a Forma Verdadeira: um bloco 'fantasma' a faria parecer guardar o 3º estágio.
    it('na Arma Espiritual o Fantasma Nobre não é preenchido (só Base x10 e Verdadeira x20)', () => {
        const r = { nome: 'EA', acessoArma: true };
        preencherEA(r, 1, 'armaEspiritual');
        expect(Object.keys(r.efeitosEstados).sort()).toEqual(['base', 'verdadeira']);
        expect(oQueFaltaNaEA(r, 'armaEspiritual').map(c => c.campo)).not.toContain('efeitosEstados');
    });
    it('sem dizer qual relíquia: o Fantasma só entra com acessoFantasma', () => {
        const sem = { nome: 'EA' };
        preencherEA(sem, 1);
        expect(Object.keys(sem.efeitosEstados).sort()).toEqual(['base', 'verdadeira']);
        const com = { nome: 'EA', acessoFantasma: true };
        preencherEA(com, 1);
        expect(Object.keys(com.efeitosEstados).sort()).toEqual(['base', 'fantasma', 'verdadeira']);
    });
    it('cântico só com espaços conta como vazio', () => expect(oQueFaltaNaEA({ cantico: '  ' }).map(c => c.campo)).toContain('cantico'));
    it('lista guardada como objeto (Firebase) não é trocada', () => {
        const r = { runas: { 3: { id: 1, texto: 'x' } } };
        preencherEA(r);
        expect(r.runas).toEqual({ 3: { id: 1, texto: 'x' } });
    });
    it.each([null, undefined, 'x', 5])('%j não quebra', (v) => expect(preencherEA(v)).toEqual([]));
});

describe('preencherEA: Buff escrito à mão com outro nome', () => {
    it('a Runa "Poder x10" não ganha outra (não soma x20); o resto entra', () => {
        const minha = { nome: 'Poder x10', atributo: 'poder_direto', propriedade: 'mgeral', valor: 10 };
        const r = { nome: 'EA', efeitosEstados: { base: { efeitos: [{ ...minha }] } } };
        preencherEA(r, 1, 'armaEspiritual');
        const base = r.efeitosEstados.base.efeitos;
        expect(base.filter(e => e.atributo === 'poder_direto')).toEqual([minha]);
        expect(base).toEqual([minha, ...PASSIVAS]);
        expect(oQueFaltaNaEA(r, 'armaEspiritual').map(c => c.campo)).not.toContain('efeitosEstados');
    });
    it('vantagem em outro escopo não conta como a Postura', () => {
        const r = { nome: 'EA', efeitosEstados: { base: { efeitos: [{ nome: 'v', atributo: 'vantagem', propriedade: 'base', valor: 1, escopo: 'teste' }] } } };
        preencherEA(r, 1);
        expect(r.efeitosEstados.base.efeitos.filter(e => e.atributo === 'vantagem').map(e => e.escopo)).toEqual(['teste', 'ataque']);
    });
});
