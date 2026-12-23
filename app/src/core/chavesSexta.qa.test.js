import { describe, it, expect, beforeEach } from 'vitest';
import {
    normalizarConfigPessoal, lerConfigPessoal, gravarConfigPessoal, chaveLocalPessoal, combinarConfigSexta, mesaEmpresta,
} from './chavesSexta.js';
import useStore from '../stores/useStore';

describe('chavesSexta (bordas)', () => {
    it('entradas que não são objeto viram null', () => {
        for (const v of [undefined, '', 'G', 5, true, [], ['G']]) expect(normalizarConfigPessoal(v)).toBeNull();
    });
    it('só espaços não conta; campos desconhecidos e origem não passam', () => {
        expect(normalizarConfigPessoal({ chaveGemini: '   ', chaveAzure: 'A', regiaoAzure: '  ' })).toBeNull();
        expect(normalizarConfigPessoal({ chaveGemini: 'G', origemGemini: 'mesa', emprestarParaJogadores: true })).toEqual({ chaveGemini: 'G' });
    });
    it('corta tamanhos exagerados', () => {
        const c = normalizarConfigPessoal({ chaveGemini: 'g'.repeat(999), modelo: 'm'.repeat(999), chaveAzure: 'a'.repeat(999), regiaoAzure: 'r'.repeat(999) });
        expect([c.chaveGemini.length, c.modelo.length, c.chaveAzure.length, c.regiaoAzure.length]).toEqual([200, 80, 200, 40]);
    });
    it('nome vazio/nulo não gera chave; caracteres proibidos são trocados', () => {
        for (const n of ['', '   ', null, undefined]) expect(chaveLocalPessoal(n)).toBe('');
        expect(chaveLocalPessoal('a.#$[]/b')).toBe('rpgSextaChave_a______b');
    });
    it('armazenamento ausente ou que lança não derruba', () => {
        const ruim = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, removeItem: () => { throw new Error('x'); } };
        expect(lerConfigPessoal('N', ruim)).toBeNull();
        expect(gravarConfigPessoal('N', { chaveGemini: 'G' }, ruim)).toEqual({ erro: true });
        expect(lerConfigPessoal('N', null)).toBeNull();
        expect(gravarConfigPessoal('N', { chaveGemini: 'G' }, null)).toBeNull();
    });
    it('empréstimo só com true literal; mesa inválida não empresta', () => {
        for (const m of [null, undefined, {}, { emprestarParaJogadores: 1 }, { emprestarParaJogadores: 'true' }]) expect(mesaEmpresta(m)).toBe(false);
        expect(combinarConfigSexta()).toBeNull();
        expect(combinarConfigSexta({ mesa: 'x', souMestre: true })).toBeNull();
    });
    it('voz da mesa incompleta não vale; voz própria incompleta cai na da mesa', () => {
        expect(combinarConfigSexta({ mesa: { chaveAzure: 'A' }, souMestre: true })).toBeNull();
        expect(combinarConfigSexta({ mesa: { chaveAzure: 'A', regiaoAzure: 'eastus' }, pessoal: { chaveAzure: 'P' }, souMestre: true }))
            .toEqual({ chaveAzure: 'A', regiaoAzure: 'eastus', origemAzure: 'mesa' });
    });
});

describe('store: empréstimo ligando e desligando', () => {
    beforeEach(() => {
        useStore.setState({ souMestreReal: false, isMestre: false, modoJogador: false, sextaFeiraConfigMesa: null, sextaFeiraConfigPessoal: null, sextaFeiraConfig: null });
    });
    it('jogador ganha e perde a chave da mesa; perder o papel de Mestre também tira', () => {
        const s = () => useStore.getState();
        s().setSextaFeiraConfig({ chaveGemini: 'MESA', emprestarParaJogadores: true });
        expect(s().sextaFeiraConfig).toMatchObject({ chaveGemini: 'MESA', origemGemini: 'mesa' });
        s().setSextaFeiraConfig({ chaveGemini: 'MESA' });
        expect(s().sextaFeiraConfig).toBeNull();
        s().setIsMestre(true);
        expect(s().sextaFeiraConfig).toMatchObject({ chaveGemini: 'MESA' });
        s().setIsMestre(false);
        expect(s().sextaFeiraConfig).toBeNull();
    });
});
