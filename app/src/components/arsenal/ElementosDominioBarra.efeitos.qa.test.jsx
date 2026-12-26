import React from 'react';
import { render, screen, cleanup, fireEvent, act, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ElementosPanel from './ElementosPanel';
import useStore, { fichaPadrao } from '../../stores/useStore';

// QA - barra de Dominio com o efeito dominio_elemental ligado.

vi.mock('../forca/ForcaPainel', () => ({ default: () => <div /> }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()), iniciarSincronizacaoFichaAlvo: vi.fn(),
    pararSincronizacaoFichaAlvo: vi.fn(), enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn(),
}));

const forma = (valor, ativa = true) => ({ id: 1, nome: 'Forma do Vento', categoria: 'forma', ativa, efeitos: [{ nome: 'D', atributo: 'dominio_elemental', propriedade: 'base', valor, escopo: 'fogo' }], efeitosPassivos: [] });
const nova = (extra) => ({ ...JSON.parse(JSON.stringify(fichaPadrao)), ...extra });
const montar = (ficha, isMestre = false) => {
    useStore.setState({ minhaFicha: ficha, meuNome: 'Heroi', isMestre, destaqueSexta: null, rascunhoSexta: null, personagens: {} });
    render(<ElementosPanel />);
    const chip = Array.from(document.querySelectorAll('.el-chip')).find(b => Array.from(b.childNodes).filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim().endsWith(' Fogo'));
    fireEvent.click(chip);
};
const barra = () => screen.getByRole('region', { name: 'Domínio de Fogo' });
const medidor = () => within(barra()).getByRole('meter').getAttribute('aria-valuenow');
const slider = () => screen.getByRole('slider', { name: 'Domínio de Fogo (%)' });
const texto = () => barra().textContent;

beforeEach(() => vi.clearAllMocks());
afterEach(() => { cleanup(); useStore.setState({ isMestre: false }); });

describe('barra com bonus de efeito', () => {
    it('mostra o total e o bonus separado, sem aviso de Hierarquia', () => {
        montar(nova({ dominios: { Fogo: { nivel: 3 } }, poderes: [forma(2)] }));
        expect(medidor()).toBe('50');
        expect(texto()).toContain('+2 Nv. pelos efeitos ligados agora');
        expect(texto()).not.toContain('A Hierarquia garante');
    });
    it('Hierarquia e efeito separados: piso 6 (treinado 2) + 2 = 80%', () => {
        montar(nova({ dominios: { Fogo: { nivel: 2 } }, poderes: [forma(2)], hierarquia: { infinity: true, infinityVertente: 'Elemental', infinityElemento: 'Fogo' } }));
        expect(medidor()).toBe('80');
        expect(texto()).toContain('+2 Nv. pelos efeitos ligados agora');
        expect(texto()).toContain('A Hierarquia garante pelo menos Nv. 6 neste elemento (treinado: Nv. 2).');
    });
    it('no teto mostra so o que de fato somou', () => {
        montar(nova({ dominios: { Fogo: { nivel: 9 } }, poderes: [forma(5)] }));
        expect(medidor()).toBe('100');
        expect(texto()).toContain('+1 Nv. pelos efeitos');
    });
    it('Forma desligada: sem aviso; ligar atualiza na hora', () => {
        montar(nova({ dominios: { Fogo: { nivel: 3 } }, poderes: [forma(2, false)] }));
        expect(medidor()).toBe('30');
        expect(texto()).not.toContain('pelos efeitos');
        act(() => { useStore.getState().updateFicha(f => { f.poderes[0].ativa = true; }); });
        expect(medidor()).toBe('50');
        expect(texto()).toContain('+2 Nv. pelos efeitos');
    });
    it('Mestre: o controle mostra e grava o treinado', () => {
        montar(nova({ dominios: { Fogo: { nivel: 3, categoria: 'elementos_basicos' } }, poderes: [forma(2)] }), true);
        expect(slider().value).toBe('30');
        expect(medidor()).toBe('50');
        fireEvent.change(slider(), { target: { value: '60' } });
        expect(useStore.getState().minhaFicha.dominios.Fogo.nivel).toBe(6);
        expect(slider().value).toBe('60');
        expect(medidor()).toBe('80');
        fireEvent.change(slider(), { target: { value: '0' } });
        expect(useStore.getState().minhaFicha.dominios.Fogo).toBeUndefined();
        expect(medidor()).toBe('20');
    });
});
