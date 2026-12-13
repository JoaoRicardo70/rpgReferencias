import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const ctxMock = { valor: null };
vi.mock('./MapaFormContext', () => ({ useMapaForm: () => ctxMock.valor }));
vi.mock('../../core/altitudeNoMapa', () => ({ textoDoBotaoDeVoo: (v) => `Voar ${v.para}` }));
vi.mock('./MapaFerramentasMestre', () => ({
    MapaMestreGavetaTokens: () => null, MapaMestreGerenciadorZonas: () => null, MapaMestreGerenciadorCenas: () => null,
    MapaMestreCenaVisualizada: () => null, MapaMestreRPToggle: () => null, MapaMestreDanoRapido: () => null,
}));
vi.mock('./MapaAcessoFichas', () => ({ MapaPainelFichas: () => null }));
vi.mock('./FerramentasEstruturas', () => ({ PainelEstruturas3D: () => null, pedidosParaOMestre: () => [] }));
vi.mock('../../services/empurrao', () => ({ gravarNoCenario: vi.fn() }));

import useStore from '../../stores/useStore';
import MapaPalco3D from './MapaPalco3D';

const entrar = () => {
    render(<MapaPalco3D><div data-testid="tab" /></MapaPalco3D>);
    fireEvent.click(screen.getByText(/Tela cheia/));
};
beforeEach(() => {
    useStore.setState({ telaCheia3D: false, abaAtiva: 'aba-mapa', cenario: { ativa: 'c1' } });
    ctxMock.valor = { isMestre: true, cenaRenderId: 'c1', jogadores: {}, cenaAtual: { nome: 'F' }, altitudeInput: '0', setAltitudeInput: vi.fn(), vooAqui: null, voarAqui: null, setModo3D: vi.fn(), nomeMovimento: '', meuNome: 'M' };
});
afterEach(() => { cleanup(); document.body.innerHTML = ''; document.body.className = ''; });

describe('MapaPalco3D com esferas do Mestre', () => {
    it('Mestre ve as esferas dentro da tela cheia', () => {
        entrar();
        expect(document.querySelector('.mapa-3d-tela-cheia .mapa-3d-esferas')).toBeTruthy();
        expect(document.querySelectorAll('.mapa-3d-esfera')).toHaveLength(7);
    });
    it('jogador nao ve as esferas do Mestre, so a do feed', () => {
        ctxMock.valor.isMestre = false;
        entrar();
        expect(screen.queryByRole('navigation', { name: 'Ferramentas do Mestre' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'NPCs e monstros' })).toBeNull();
        // so a esfera do feed de combate, do proprio jogador
        expect(document.querySelectorAll('.mapa-3d-esfera')).toHaveLength(1);
        expect(document.querySelectorAll('.esfera-feed')).toHaveLength(1);
    });
    it('Esc com painel aberto fecha so o painel, a tela cheia fica', () => {
        entrar();
        fireEvent.click(screen.getByRole('button', { name: 'NPCs e monstros' }));
        expect(document.querySelector('.mapa-3d-esfera-painel')).toBeTruthy();
        fireEvent.keyDown(document.body, { key: 'Escape' });
        expect(document.querySelector('.mapa-3d-esfera-painel')).toBeNull();
        expect(useStore.getState().telaCheia3D).toBe(true);
    });
    it('Esc nao sai da tela cheia enquanto .mapa-3d-esfera-painel existe', () => {
        entrar();
        const p = document.createElement('div'); p.className = 'mapa-3d-esfera-painel'; document.body.appendChild(p);
        fireEvent.keyDown(document.body, { key: 'Escape' });
        expect(useStore.getState().telaCheia3D).toBe(true);
        p.remove();
        fireEvent.keyDown(document.body, { key: 'Escape' });
        expect(useStore.getState().telaCheia3D).toBe(false);
    });
    it('segundo Esc (painel ja fechado) sai da tela cheia', () => {
        entrar();
        fireEvent.click(screen.getByRole('button', { name: 'Cenas' }));
        fireEvent.keyDown(document.body, { key: 'Escape' });
        fireEvent.keyDown(document.body, { key: 'Escape' });
        expect(useStore.getState().telaCheia3D).toBe(false);
    });
});
