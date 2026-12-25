import React from 'react';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({ definir: vi.fn() }));
vi.mock('../../services/selosRelicario', () => ({ definirSeloRelicario: h.definir }));

import useStore from '../../stores/useStore';
import { MARCA_FANTASMA } from '../../core/ilusoes';
import PainelSelosRelicario from './PainelSelosRelicario';

const cb = (selo, n) => screen.queryByLabelText(`${selo} de ${n}`);
beforeEach(() => {
    vi.clearAllMocks();
    h.definir.mockResolvedValue(true);
    useStore.setState({
        isMestre: true, meuNome: 'Heroi', minhaFicha: {}, avisosAcao: [],
        personagens: {
            Vilao: { armaEspiritual: { acessoArma: true, acessoFantasma: true } },
            Aliado: {},
            Capanga: { isNPC: true },
            [`Vilao${MARCA_FANTASMA}`]: {},
        },
    });
});
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, avisosAcao: [] }); });

describe('PainelSelosRelicario', () => {
    it('null para não-Mestre', () => {
        useStore.setState({ isMestre: false });
        expect(render(<PainelSelosRelicario />).container.innerHTML).toBe('');
    });
    it('lista jogadores, oculta NPC (até marcar) e ilusões', () => {
        render(<PainelSelosRelicario />);
        for (const n of ['Heroi', 'Vilao', 'Aliado']) expect(cb('Arma Espiritual', n)).toBeTruthy();
        expect(cb('Arma Espiritual', 'Capanga')).toBeNull();
        expect(cb('Arma Espiritual', `Vilao${MARCA_FANTASMA}`)).toBeNull();
        fireEvent.click(screen.getByLabelText(/Mostrar NPCs/));
        expect(cb('Arma Espiritual', 'Capanga')).toBeTruthy();
    });
    it('Verdadeira/Fantasma só com Arma ligada; checked reflete a ficha', () => {
        render(<PainelSelosRelicario />);
        expect(cb('Arma Espiritual', 'Vilao').checked).toBe(true);
        expect(cb('Forma Verdadeira', 'Vilao').checked).toBe(true);
        expect(cb('Fantasma Nobre', 'Vilao').checked).toBe(true);
        expect(cb('Forma Verdadeira', 'Aliado')).toBeNull();
        expect(cb('Fantasma Nobre', 'Aliado')).toBeNull();
        expect(screen.getByText('1 com Arma Espiritual')).toBeTruthy();
    });
    it('toggle chama o serviço e desabilita enquanto grava', async () => {
        let resolver;
        h.definir.mockReturnValue(new Promise(r => { resolver = r; }));
        render(<PainelSelosRelicario />);
        fireEvent.click(cb('Arma Espiritual', 'Aliado'));
        expect(h.definir).toHaveBeenCalledWith('Aliado', 'arma', true);
        expect(cb('Arma Espiritual', 'Aliado').disabled).toBe(true);
        await act(async () => resolver(true));
        expect(cb('Arma Espiritual', 'Aliado').disabled).toBe(false);
        expect(useStore.getState().avisosAcao).toHaveLength(0);
    });
    it('desligar passa false', async () => {
        render(<PainelSelosRelicario />);
        await act(async () => { fireEvent.click(cb('Fantasma Nobre', 'Vilao')); });
        expect(h.definir).toHaveBeenCalledWith('Vilao', 'fantasma', false);
    });
    it('falha gera aviso', async () => {
        h.definir.mockResolvedValue(false);
        render(<PainelSelosRelicario />);
        await act(async () => { fireEvent.click(cb('Arma Espiritual', 'Aliado')); });
        expect(useStore.getState().avisosAcao[0].texto).toContain('Aliado');
    });
});
