import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import useStore from '../../stores/useStore';
import { CompendioFormProvider, useCompendioForm } from './CompendioFormContext';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    enviarParaFeed: vi.fn(),
    uploadImagem: vi.fn(),
}));

let ctx = null;
function Sonda() { ctx = useCompendioForm(); return null; }
function montar(classes) {
    const minhaFicha = { bio: {}, compendioOverrides: classes ? { classes } : {} };
    useStore.setState({ minhaFicha, isMestre: true, meuNome: 'Eu', personagens: {} });
    render(<CompendioFormProvider><Sonda /></CompendioFormProvider>);
}
const classe = (id) => ctx.todasClasses.find(c => c.id === id);
const salvo = (id) => useStore.getState().minhaFicha.compendioOverrides.classes[id];
const editar = (id) => act(() => { ctx.iniciarEdicao(classe(id)); });
const salvar = (id) => act(() => { ctx.salvarEdicao(id); });

beforeEach(() => { ctx = null; });
afterEach(() => { cleanup(); });

describe('Compêndio: ícones do site', () => {
    it('listas base trazem o ícone do site; "?" sem ícone', () => {
        montar(null);
        expect(classe('saber').iconeUrl).toBe('/classes/saber.webp');
        expect(classe('savior').iconeUrl).toBe('/classes/savior.webp');
        expect(classe('desconhecido').iconeUrl).toBe('');
    });

    it('override com iconeUrl vazio, ausente ou null mantém o do site', () => {
        montar({ saber: { iconeUrl: '' }, archer: { titulo: 'T' }, avenger: { iconeUrl: null } });
        ['saber', 'archer', 'avenger'].forEach(id => expect(classe(id).iconeUrl).toBe(`/classes/${id}.webp`));
    });

    it('override com ícone próprio vence', () => {
        montar({ saber: { iconeUrl: 'data:x' } });
        expect(classe('saber').iconeUrl).toBe('data:x');
    });

    it('salvar sem trocar o ícone grava "" e a tela continua com o do site', () => {
        montar(null);
        editar('saber');
        salvar('saber');
        expect(salvo('saber').iconeUrl).toBe('');
        expect(classe('saber').iconeUrl).toBe('/classes/saber.webp');
    });

    it('salvar com ícone próprio preserva; limpar volta ao do site', () => {
        montar({ saber: { nome: 'Saber', iconeUrl: 'meu.png' } });
        editar('saber');
        salvar('saber');
        expect(salvo('saber').iconeUrl).toBe('meu.png');
        editar('saber');
        act(() => { ctx.setTempIconeUrl(''); });
        salvar('saber');
        expect(salvo('saber').iconeUrl).toBe('');
        expect(classe('saber').iconeUrl).toBe('/classes/saber.webp');
    });

    it('classe criada pelo Mestre mantém o ícone dela (mesmo sendo um do site)', () => {
        montar({ ninja: { nome: 'Ninja', iconeUrl: '/classes/saber.webp' } });
        editar('ninja');
        salvar('ninja');
        expect(salvo('ninja').iconeUrl).toBe('/classes/saber.webp');
    });
});
