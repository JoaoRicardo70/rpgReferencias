import React from 'react';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', async (importOriginal) => ({
    ...(await importOriginal()),
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), enviarParaFeed: vi.fn(),
}));
vi.mock('../../services/habilidadesEfeitos', () => ({ aplicarEfeitosDaHabilidade: vi.fn(), habilidadeAgride: () => false, motivoNaoAgredir: () => '' }));
vi.mock('../../hooks/useGastarAcao', () => ({ default: () => () => true }));
vi.mock('../shared/useCegueira', () => ({ default: () => null, useNomeNaTela: () => (n) => n, mascararNomesAgora: (t) => t }));

import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';
import { aplicarEfeitosDaHabilidade } from '../../services/habilidadesEfeitos';
import { UsoDiretoUsar } from './UsoDireto';

// QA - UsoDireto repassa avisosEnergia ao Feed.
const base = useStore.getState();
beforeEach(() => { vi.clearAllMocks(); useStore.setState(base, true); });
afterEach(() => cleanup());

const usar = async (retorno) => {
    aplicarEfeitosDaHabilidade.mockReturnValue(retorno);
    const poder = { id: 9, nome: 'Rajada', uso: 'direto', direto: { dano: { valor: '10' } } };
    useStore.setState({ meuNome: 'Heroi', isMestre: false, minhaFicha: { ...base.minhaFicha, poderes: [poder] }, personagens: { Vilao: { poderes: [] } }, cenario: {} });
    render(<UsoDiretoUsar poder={poder} />);
    fireEvent.click(screen.getByRole('button', { name: /Usar Rajada/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Vilao' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(enviarParaFeed).toHaveBeenCalled());
    return enviarParaFeed.mock.calls[0][0];
};

describe('UsoDireto e avisosEnergia', () => {
    const avisosEnergia = [{ texto: 'Vilao: Vantagem de energia: Aura contra Mana (+25%)' }];
    it('vai no campo próprio, fora do texto e do aviso na tela', async () => {
        const f = await usar({ textos: ['Vilao sofreu o golpe'], textosMestre: ['Vilao: 12'], avisosEnergia });
        expect(f.avisosEnergia).toEqual(avisosEnergia);
        expect(f.texto).not.toMatch(/energia/i);
        expect(document.body.textContent).not.toMatch(/antagem de energia/);
    });
    it('sem aviso, o campo não vai (o Firebase recusa undefined)', async () => {
        const f = await usar({ textos: ['ok'], textosMestre: [] });
        expect(f).not.toHaveProperty('avisosEnergia');
    });
});
