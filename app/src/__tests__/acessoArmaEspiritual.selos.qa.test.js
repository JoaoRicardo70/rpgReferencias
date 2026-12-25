import { describe, it, expect } from 'vitest';
import {
    RELIQUIAS, OUTRA_RELIQUIA, SELOS_RELICARIO, PARTES_RELICARIO,
    temAcessoFantasmaNobre, temAcessoReliquia, chaveReliquiaEmUso, reliquiaEmUso, reliquiaEstaEquipada, alternarEquipReliquia,
    nomePadraoReliquia, reliquiaTemConteudo, armaTemTerceiroEstagio, trocarReliquias, lerSelosRelicario,
    partesVisiveisRelicario, parteSeladaParaJogador, parteDoCapitulo,
} from '../core/acessoArmaEspiritual.js';

const ficha = (ae = {}, fn) => ({ armaEspiritual: ae, ...(fn ? { fantasmaNobre: fn } : {}) });

describe('relíquias: constantes', () => {
    it('duas relíquias, só o Fantasma tem o 3º estágio, uma é a outra da outra', () => {
        expect(RELIQUIAS.map(r => [r.chave, r.estados])).toEqual([
            ['armaEspiritual', ['base', 'verdadeira']], ['fantasmaNobre', ['base', 'verdadeira', 'fantasma']]]);
        expect(OUTRA_RELIQUIA[OUTRA_RELIQUIA.armaEspiritual]).toBe('armaEspiritual');
    });
    it('selos: ids, campos e dependências', () => {
        expect(SELOS_RELICARIO.map(s => [s.id, s.reliquia, s.campo, s.depende])).toEqual([
            ['arma', 'armaEspiritual', 'acessoArma', undefined],
            ['armaVerdadeira', 'armaEspiritual', 'acessoVerdadeira', 'arma'],
            ['fantasma', 'fantasmaNobre', 'acesso', undefined],
            ['fantasmaVerdadeira', 'fantasmaNobre', 'acessoVerdadeira', 'fantasma'],
            ['fantasmaApice', 'fantasmaNobre', 'acessoFantasma', 'fantasma']]);
    });
});

describe('acesso e relíquia em uso', () => {
    it.each([undefined, null, {}, { fantasmaNobre: null }, { fantasmaNobre: 'x' }, { fantasmaNobre: { acesso: 'true' } }, { fantasmaNobre: { acesso: 1, nome: 'EA' } }])(
        'Fantasma Nobre sem acesso === true: %j', (f) => expect(temAcessoFantasmaNobre(f)).toBe(false));
    it('temAcessoReliquia despacha pela chave', () => {
        const f = ficha({ acessoArma: false }, { acesso: true });
        expect(temAcessoReliquia(f, 'fantasmaNobre')).toBe(true);
        expect(temAcessoReliquia(f, 'armaEspiritual')).toBe(false);
    });
    it.each([
        ['FN equipado com acesso vence', ficha({ acessoArma: true }, { acesso: true, equipada: true }), 'fantasmaNobre'],
        ['FN equipado sem acesso não vence', ficha({ acessoArma: true }, { equipada: true }), 'armaEspiritual'],
        ['AE com acesso vence FN guardado', ficha({ acessoArma: true, equipada: false }, { acesso: true }), 'armaEspiritual'],
        ['só FN, guardado', ficha({ acessoArma: false }, { acesso: true, equipada: false }), 'fantasmaNobre'],
        ['sem nada', ficha({ acessoArma: false }), 'armaEspiritual'],
        ['ficha nula', null, 'armaEspiritual'],
    ])('%s', (_n, f, chave) => expect(chaveReliquiaEmUso(f)).toBe(chave));
    it('reliquiaEmUso e nome padrão', () => {
        const f = ficha({}, { acesso: true, equipada: true, nome: 'EA' });
        expect(reliquiaEmUso(f).nome).toBe('EA');
        expect(nomePadraoReliquia(f)).toBe('Fantasma Nobre');
        expect(nomePadraoReliquia({})).toBe('Arma Espiritual');
        expect(reliquiaEmUso(null)).toBeUndefined();
    });
    it('equipada: AE ausente = sim; FN só com true; sem acesso = não', () => {
        expect(reliquiaEstaEquipada(ficha({ acessoArma: true }), 'armaEspiritual')).toBe(true);
        expect(reliquiaEstaEquipada(ficha({ acessoArma: false }), 'armaEspiritual')).toBe(false);
        expect(reliquiaEstaEquipada(ficha({}, { acesso: true }), 'fantasmaNobre')).toBe(false);
        expect(reliquiaEstaEquipada(ficha({}, { equipada: true }), 'fantasmaNobre')).toBe(false);
        expect(reliquiaEstaEquipada(ficha({ acessoArma: true }, { acesso: true, equipada: true }), 'armaEspiritual')).toBe(false);
        expect(reliquiaEstaEquipada(null, 'armaEspiritual')).toBe(false);
    });
});

describe('alternarEquipReliquia', () => {
    it('relíquia selada: nada muda (nem a outra)', () => {
        const f = ficha({ acessoArma: true }, { nome: 'EA' });
        const antes = structuredClone(f);
        expect(alternarEquipReliquia(f, 'fantasmaNobre')).toBe(false);
        expect(f).toEqual(antes);
        expect(alternarEquipReliquia(null, 'armaEspiritual')).toBe(false);
    });
    it('equipar uma guarda a outra, nos dois sentidos', () => {
        const f = ficha({ acessoArma: true }, { acesso: true });
        expect(alternarEquipReliquia(f, 'fantasmaNobre')).toBe(true);
        expect([f.armaEspiritual.equipada, f.fantasmaNobre.equipada]).toEqual([false, true]);
        expect(alternarEquipReliquia(f, 'armaEspiritual')).toBe(true);
        expect([f.armaEspiritual.equipada, f.fantasmaNobre.equipada]).toEqual([true, false]);
    });
    it('desequipar o FN não deixa a AE antiga (sem o campo) entrar sozinha', () => {
        const f = ficha({ acessoArma: true }, { acesso: true, equipada: true });
        expect(alternarEquipReliquia(f, 'fantasmaNobre')).toBe(false);
        expect(f.armaEspiritual.equipada).toBe(false);
        expect(f.fantasmaNobre.equipada).toBe(false);
    });
    it('sem a outra relíquia na ficha, não a cria', () => {
        const f = ficha({ acessoArma: true });
        alternarEquipReliquia(f, 'armaEspiritual');
        expect(f.armaEspiritual.equipada).toBe(false);
        expect(f.fantasmaNobre).toBeUndefined();
    });
});

describe('conteúdo, 3º estágio e troca', () => {
    it.each([undefined, null, {}, { acesso: true, acessoArma: true, equipada: true, acessoFantasma: true, estadoAtivo: 'base', trancadaParaJogador: true },
        { nome: '  ', passivas: [], efeitosEstados: {}, contrato: false }])('sem conteúdo: %j', (r) => expect(reliquiaTemConteudo(r)).toBe(false));
    it.each([{ nome: 'x' }, { passivas: [1] }, { efeitosEstados: { base: {} } }, { contrato: true }, { alcance: 3 }])(
        'com conteúdo: %j', (r) => expect(reliquiaTemConteudo(r)).toBe(true));
    it.each([{ acessoFantasma: true }, { estadoAtivo: 'fantasma' }, { danoBaseFantasma: '1d8' }, { passivasFantasma: [1] }, { runasFantasma: [1] },
        { danoAtributosFantasma: [1] }, { efeitosEstados: { fantasma: { efeitos: [] } } }])('3º estágio: %j', (a) => expect(armaTemTerceiroEstagio(a)).toBe(true));
    it('sem 3º estágio', () => {
        [null, {}, { danoBaseFantasma: ' ' }, { passivasFantasma: [] }, { efeitosEstados: { fantasma: {} } }].forEach(a => expect(armaTemTerceiroEstagio(a)).toBe(false));
    });
    it('move AE antiga (em uso, sem flags) para o Fantasma Nobre levando acesso e uso', () => {
        const f = ficha({ nome: 'EA', passivasFantasma: [1], acessoFantasma: true });
        trocarReliquias(f);
        expect(f.fantasmaNobre).toEqual({ nome: 'EA', passivasFantasma: [1], acessoFantasma: true, acesso: true, equipada: true });
        expect(f.armaEspiritual).toEqual({ acessoArma: false, equipada: false });
        expect(chaveReliquiaEmUso(f)).toBe('fantasmaNobre');
    });
    it('troca as duas e a em uso continua sendo o mesmo conteúdo; duas trocas voltam', () => {
        const f = ficha({ nome: 'A', acessoArma: true, equipada: true }, { nome: 'B', acesso: true, equipada: false });
        trocarReliquias(f);
        expect(reliquiaEmUso(f).nome).toBe('A');
        expect(f.armaEspiritual).toMatchObject({ nome: 'B', acessoArma: true, equipada: false });
        expect('acesso' in f.armaEspiritual).toBe(false);
        expect('acessoArma' in f.fantasmaNobre).toBe(false);
        trocarReliquias(f);
        expect(f.armaEspiritual).toMatchObject({ nome: 'A', acessoArma: true, equipada: true });
        expect(f.fantasmaNobre).toMatchObject({ nome: 'B', acesso: true, equipada: false });
    });
    it('relíquia selada continua selada no destino; ficha nula não quebra', () => {
        const f = ficha({ nome: 'A', acessoArma: false });
        trocarReliquias(f);
        expect(temAcessoFantasmaNobre(f)).toBe(false);
        expect(f.fantasmaNobre.equipada).toBe(false);
        expect(() => trocarReliquias(null)).not.toThrow();
    });
});

describe('selos e partes', () => {
    it('padrões: Forma Verdadeira liberada, resto selado', () => {
        expect(lerSelosRelicario(null)).toEqual({ arma: false, armaVerdadeira: true, fantasma: false, fantasmaVerdadeira: true, fantasmaApice: false });
        expect(lerSelosRelicario(ficha({ acessoArma: true, acessoVerdadeira: false }, { acesso: true, acessoVerdadeira: false, acessoFantasma: true })))
            .toEqual({ arma: true, armaVerdadeira: false, fantasma: true, fantasmaVerdadeira: false, fantasmaApice: true });
    });
    it('partes e capítulos', () => {
        expect(PARTES_RELICARIO.map(p => [p.id, p.capitulos])).toEqual([
            ['arma', ['altar', 'passivas', 'formas', 'verdadeiras']],
            ['fantasma', ['fn-altar', 'fn-passivas', 'fn-formas', 'fn-verdadeiras']],
            ['arsenal', ['arsenal', 'suprimentos']]]);
        expect(parteDoCapitulo('fn-formas')).toBe('fantasma');
        expect(parteDoCapitulo('suprimentos')).toBe('arsenal');
        expect(parteDoCapitulo('nada')).toBeNull();
    });
    it('visíveis por selo; Mestre vê tudo; arsenal nunca é selado', () => {
        const ids = (f, m) => partesVisiveisRelicario(f, m).map(p => p.id);
        expect(ids(null, false)).toEqual(['arsenal']);
        expect(ids(ficha({}, { acesso: true }), false)).toEqual(['fantasma', 'arsenal']);
        expect(ids(null, true)).toEqual(['arma', 'fantasma', 'arsenal']);
        expect(parteSeladaParaJogador(PARTES_RELICARIO[0], null)).toBe(true);
        expect(parteSeladaParaJogador(PARTES_RELICARIO[2], null)).toBe(false);
        expect(parteSeladaParaJogador(undefined, null)).toBe(false);
    });
});
