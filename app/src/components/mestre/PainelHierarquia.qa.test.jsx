import React from 'react';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({ selo: vi.fn(), grau: vi.fn(), acesso: vi.fn() }));
vi.mock('../../services/selosHierarquia', () => ({ definirSeloHierarquia: h.selo, definirGrauSingularidade: h.grau, definirAcessoSingularidade: h.acesso }));
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), salvarCamposPersonagem: vi.fn() }));

import useStore from '../../stores/useStore';
import { MARCA_FANTASMA } from '../../core/ilusoes';
import PainelHierarquia from './PainelHierarquia';

function preparar(extra = {}) {
    useStore.setState({
        isMestre: true, meuNome: 'Mestre', minhaFicha: {}, avisosAcao: [],
        personagens: {
            Natsu: { hierarquia: { singularidade: '0', singularidadeAcesso: 10 }, singularidade: { arquivo: [{ id: 'a', nome: 'X', estado: 'pendente' }, { id: 'b', nome: 'Y', estado: 'conhecido' }] }, poderes: [{ nome: 'Z', despertarSingularidade: { entradaId: 'b' } }] },
            Goku: { hierarquia: { poder: true, infinity: true, singularidade: '2' } },
            Lucy: { hierarquia: {} },
            Cheio: { hierarquia: { singularidade: '0', singularidadeAcesso: 100 } },
            Zero: { hierarquia: { singularidade: '0', singularidadeAcesso: 0 } },
            Capanga: { isNPC: true, hierarquia: { poder: true } },
            [`Goku${MARCA_FANTASMA}`]: { hierarquia: { poder: true } },
        }, ...extra,
    });
}
const q = (l) => screen.queryByLabelText(l);
beforeEach(() => { vi.clearAllMocks(); h.selo.mockResolvedValue(true); h.grau.mockResolvedValue(true); h.acesso.mockResolvedValue(true); preparar(); });
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, personagens: {}, avisosAcao: [] }); });

describe('PainelHierarquia', () => {
    it('não renderiza para jogador', () => {
        preparar({ isMestre: false });
        expect(render(<PainelHierarquia />).container.innerHTML).toBe('');
    });
    it('lista personagens com os 4 selos; NPC só com filtro; ilusão nunca', () => {
        render(<PainelHierarquia />);
        ['Poder', 'Infinity', 'Singularidade', 'Poderes Oculares'].forEach(s => expect(q(`${s} de Lucy`)).toBeTruthy());
        expect(q('Poder de Mestre')).toBeTruthy();
        expect(q('Poder de Capanga')).toBeNull();
        fireEvent.click(screen.getByLabelText(/Mostrar NPCs/));
        expect(q('Poder de Capanga')).toBeTruthy();
        expect(q(`Poder de Goku${MARCA_FANTASMA}`)).toBeNull();
    });
    it('contagem no título e checkboxes refletem os selos', () => {
        const { container } = render(<PainelHierarquia />);
        expect(container.querySelector('summary').textContent).toContain('1 Poder · 1 Infinity · 4 Singularidade');
        expect(q('Poder de Goku').checked).toBe(true);
        expect(q('Infinity de Goku').checked).toBe(true);
        expect(q('Singularidade de Goku').checked).toBe(true);
        expect(q('Poderes Oculares de Goku').checked).toBe(false);
        expect(q('Singularidade de Lucy').checked).toBe(false);
    });
    it.each([
        ['Poder de Lucy', 'Lucy', 'poder', true],
        ['Infinity de Goku', 'Goku', 'infinity', false],
        ['Singularidade de Natsu', 'Natsu', 'singularidade', false],
        ['Poderes Oculares de Goku', 'Goku', 'ocular', true],
    ])('clicar "%s" chama definirSeloHierarquia', async (label, nome, id, valor) => {
        render(<PainelHierarquia />);
        fireEvent.click(q(label));
        await waitFor(() => expect(h.selo).toHaveBeenCalledWith(nome, id, valor));
    });
    it('select de Grau só com Singularidade, e troca o Grau', async () => {
        render(<PainelHierarquia />);
        expect(q('Grau da Singularidade de Lucy')).toBeNull();
        const sel = q('Grau da Singularidade de Goku');
        expect(sel.value).toBe('2');
        fireEvent.change(sel, { target: { value: '0' } });
        await waitFor(() => expect(h.grau).toHaveBeenCalledWith('Goku', '0'));
    });
    it('Grau 0 mostra acesso, Despertares e pendentes com +/−', async () => {
        const { container } = render(<PainelHierarquia />);
        expect(q('Aumentar o acesso de Goku')).toBeNull();
        expect(container.textContent).toContain('🌌 10% · 1/2 Despertares · 1 a confirmar');
        fireEvent.click(q('Aumentar o acesso de Natsu'));
        await waitFor(() => expect(h.acesso).toHaveBeenCalledWith('Natsu', 15));
        fireEvent.click(q('Diminuir o acesso de Natsu'));
        await waitFor(() => expect(h.acesso).toHaveBeenCalledWith('Natsu', 5));
    });
    it('limites: + desabilitado em 100%, − desabilitado em 0%', () => {
        render(<PainelHierarquia />);
        expect(q('Aumentar o acesso de Cheio').disabled).toBe(true);
        expect(q('Diminuir o acesso de Cheio').disabled).toBe(false);
        expect(q('Diminuir o acesso de Zero').disabled).toBe(true);
        expect(q('Aumentar o acesso de Zero').disabled).toBe(false);
    });
    it('falha ao gravar mostra aviso', async () => {
        h.selo.mockResolvedValueOnce(false);
        render(<PainelHierarquia />);
        fireEvent.click(q('Poder de Lucy'));
        await waitFor(() => expect(JSON.stringify(useStore.getState().avisosAcao)).toContain('Não foi possível gravar em Lucy.'));
    });
    it('mesa vazia', () => {
        preparar({ personagens: {}, meuNome: '' });
        render(<PainelHierarquia />);
        expect(screen.getByText('Nenhum personagem na mesa.')).toBeTruthy();
    });
});
