import React from 'react';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({ definir: vi.fn() }));
vi.mock('../../services/selosRelicario', () => ({ definirSeloRelicario: h.definir }));
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), salvarCamposPersonagem: vi.fn() }));

import useStore from '../../stores/useStore';
import { MARCA_FANTASMA } from '../../core/ilusoes';
import PainelSelosRelicario from './PainelSelosRelicario';

function preparar(extra = {}) {
    useStore.setState({
        isMestre: true, meuNome: 'Heroi', minhaFicha: {}, avisosAcao: [],
        personagens: {
            Kaito: { armaEspiritual: { acessoArma: true } },
            Lyra: { fantasmaNobre: { acesso: true, acessoFantasma: true } },
            Capanga: { isNPC: true },
            [`Kaito${MARCA_FANTASMA}`]: {},
        }, ...extra,
    });
}
const q = (l) => screen.queryByLabelText(l);
beforeEach(() => { vi.clearAllMocks(); h.definir.mockResolvedValue(true); preparar(); });
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, personagens: {}, avisosAcao: [] }); });

describe('PainelSelosRelicario', () => {
    it('não renderiza para jogador', () => {
        preparar({ isMestre: false });
        expect(render(<PainelSelosRelicario />).container.innerHTML).toBe('');
    });
    it('lista jogadores e a própria ficha; NPC só com o filtro; ilusão nunca', () => {
        render(<PainelSelosRelicario />);
        ['Heroi', 'Kaito', 'Lyra'].forEach(n => expect(q(`Arma Espiritual de ${n}`)).toBeTruthy());
        expect(q('Arma Espiritual de Capanga')).toBeNull();
        fireEvent.click(screen.getByLabelText(/Mostrar NPCs/));
        expect(q('Arma Espiritual de Capanga')).toBeTruthy();
        expect(q(`Arma Espiritual de Kaito${MARCA_FANTASMA}`)).toBeNull();
    });
    it('contagem no título', () => {
        const { container } = render(<PainelSelosRelicario />);
        expect(container.querySelector('summary').textContent).toContain('1 com Arma Espiritual · 1 com Fantasma Nobre');
    });
    it('selos dependentes só aparecem com o principal ligado, e refletem o valor', () => {
        render(<PainelSelosRelicario />);
        expect(q('Forma Verdadeira da Arma Espiritual de Kaito').checked).toBe(true);
        expect(q('Forma Verdadeira do Fantasma Nobre de Kaito')).toBeNull();
        expect(q('3º estágio do Fantasma Nobre de Kaito')).toBeNull();
        expect(q('Forma Verdadeira da Arma Espiritual de Lyra')).toBeNull();
        expect(q('Forma Verdadeira do Fantasma Nobre de Lyra').checked).toBe(true);
        expect(q('3º estágio do Fantasma Nobre de Lyra').checked).toBe(true);
        expect(q('Fantasma Nobre de Lyra').checked).toBe(true);
        expect(q('Arma Espiritual de Lyra').checked).toBe(false);
    });
    it.each([
        ['Fantasma Nobre de Kaito', 'Kaito', 'fantasma', true],
        ['3º estágio do Fantasma Nobre de Lyra', 'Lyra', 'fantasmaApice', false],
        ['Arma Espiritual de Kaito', 'Kaito', 'arma', false],
    ])('clicar "%s" chama o serviço', async (label, nome, id, valor) => {
        render(<PainelSelosRelicario />);
        fireEvent.click(q(label));
        expect(h.definir).toHaveBeenCalledWith(nome, id, valor);
        await waitFor(() => expect(q(label).disabled).toBe(false));
        expect(useStore.getState().avisosAcao).toHaveLength(0);
    });
    it('falha ao gravar avisa o Mestre', async () => {
        h.definir.mockResolvedValue(false);
        render(<PainelSelosRelicario />);
        fireEvent.click(q('Fantasma Nobre de Kaito'));
        await waitFor(() => expect(JSON.stringify(useStore.getState().avisosAcao)).toContain('Não foi possível gravar o selo de Kaito'));
    });
});
