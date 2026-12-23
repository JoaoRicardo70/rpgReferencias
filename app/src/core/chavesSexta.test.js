import { describe, it, expect, beforeEach } from 'vitest';
import {
    normalizarConfigPessoal, lerConfigPessoal, gravarConfigPessoal, chaveLocalPessoal, combinarConfigSexta, mesaEmpresta, descreverOrigem,
} from './chavesSexta.js';
import useStore from '../stores/useStore';

const memoria = () => {
    const m = new Map();
    return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m };
};

describe('🔑 chave própria da Sexta-Feira', () => {
    it('normaliza: Azure só com região, modelo só com chave do Gemini, vazio vira null', () => {
        expect(normalizarConfigPessoal({ chaveGemini: ' G ', modelo: 'x' })).toEqual({ chaveGemini: 'G', modelo: 'x' });
        expect(normalizarConfigPessoal({ chaveAzure: 'A' })).toBeNull();
        expect(normalizarConfigPessoal({ chaveAzure: 'A', regiaoAzure: 'BrazilSouth' })).toEqual({ chaveAzure: 'A', regiaoAzure: 'brazilsouth' });
        expect(normalizarConfigPessoal({ modelo: 'x' })).toBeNull();
        expect(normalizarConfigPessoal(null)).toBeNull();
    });

    it('guarda por nome no armazenamento, com nome seguro, e apaga quando vazio', () => {
        const a = memoria();
        expect(chaveLocalPessoal('Na.tsu')).toBe('rpgSextaChave_Na_tsu');
        gravarConfigPessoal('Natsu', { chaveGemini: 'G' }, a);
        expect(lerConfigPessoal('Natsu', a)).toEqual({ chaveGemini: 'G' });
        expect(lerConfigPessoal('Joao', a)).toBeNull();
        gravarConfigPessoal('Natsu', {}, a);
        expect(a.m.size).toBe(0);
        expect(lerConfigPessoal('', a)).toBeNull();
    });

    it('JSON quebrado no armazenamento não derruba', () => {
        const a = memoria();
        a.setItem('rpgSextaChave_Natsu', '{lixo');
        expect(lerConfigPessoal('Natsu', a)).toBeNull();
    });
});

describe('🤝 qual chave vale', () => {
    const mesa = { chaveGemini: 'MESA', modelo: 'm-mesa', chaveAzure: 'AZM', regiaoAzure: 'brazilsouth' };

    it('jogador sem chave própria e sem empréstimo: nenhuma', () => {
        expect(combinarConfigSexta({ mesa, pessoal: null, souMestre: false })).toBeNull();
    });

    it('jogador sem chave própria com empréstimo: a da mesa', () => {
        const c = combinarConfigSexta({ mesa: { ...mesa, emprestarParaJogadores: true }, souMestre: false });
        expect(c).toMatchObject({ chaveGemini: 'MESA', modelo: 'm-mesa', origemGemini: 'mesa', chaveAzure: 'AZM', origemAzure: 'mesa' });
    });

    it('Mestre sempre usa a da mesa', () => {
        expect(combinarConfigSexta({ mesa, souMestre: true })).toMatchObject({ chaveGemini: 'MESA', origemGemini: 'mesa' });
    });

    it('a chave própria vem antes da mesa, e Gemini e voz são separados', () => {
        const c = combinarConfigSexta({ mesa: { ...mesa, emprestarParaJogadores: true }, pessoal: { chaveGemini: 'MINHA' }, souMestre: false });
        expect(c).toMatchObject({ chaveGemini: 'MINHA', modelo: 'm-mesa', origemGemini: 'pessoal', chaveAzure: 'AZM', origemAzure: 'mesa' });
        const so = combinarConfigSexta({ mesa, pessoal: { chaveAzure: 'AZP', regiaoAzure: 'eastus' }, souMestre: false });
        expect(so).toEqual({ chaveAzure: 'AZP', regiaoAzure: 'eastus', origemAzure: 'pessoal' });
    });

    it('mesaEmpresta e descreverOrigem', () => {
        expect(mesaEmpresta({ emprestarParaJogadores: true })).toBe(true);
        expect(mesaEmpresta({ emprestarParaJogadores: 'sim' })).toBe(false);
        expect(descreverOrigem('pessoal')).toContain('sua chave');
        expect(descreverOrigem('mesa')).toContain('mesa');
        expect(descreverOrigem(undefined)).toContain('sem chave');
    });
});

describe('store: sextaFeiraConfig é a que vale', () => {
    beforeEach(() => {
        useStore.setState({ souMestreReal: false, isMestre: false, sextaFeiraConfigMesa: null, sextaFeiraConfigPessoal: null, sextaFeiraConfig: null });
    });

    it('recalcula ao mudar a mesa, a chave própria e o papel', () => {
        const s = () => useStore.getState();
        s().setSextaFeiraConfig({ chaveGemini: 'MESA' });
        expect(s().sextaFeiraConfigMesa).toEqual({ chaveGemini: 'MESA' });
        expect(s().sextaFeiraConfig).toBeNull();
        s().setSextaFeiraConfigPessoal({ chaveGemini: 'MINHA' });
        expect(s().sextaFeiraConfig).toMatchObject({ chaveGemini: 'MINHA', origemGemini: 'pessoal' });
        s().setSextaFeiraConfigPessoal(null);
        s().setIsMestre(true);
        expect(s().sextaFeiraConfig).toMatchObject({ chaveGemini: 'MESA', origemGemini: 'mesa' });
        s().setModoJogador(true); // Mestre em Modo Jogador continua dono da chave da mesa
        expect(s().sextaFeiraConfig).toMatchObject({ chaveGemini: 'MESA' });
        s().setModoJogador(false);
    });
});
