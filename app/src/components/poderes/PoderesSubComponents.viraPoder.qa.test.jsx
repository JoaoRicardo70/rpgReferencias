import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { PoderesFormProvider } from './PoderesFormContext';
import { PoderesNavegacaoLivro, PoderesFormEditor } from './PoderesSubComponents';
import useStore from '../../stores/useStore';

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()), uploadImagem: vi.fn() }));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

function montar(extra) {
    const estado = {
        minhaFicha: { poderes: [] }, meuNome: 'Heroi', isMestre: true, updateFicha: vi.fn(),
        efeitosTemp: [], setEfeitosTemp: vi.fn(), efeitosTempPassivos: [], setEfeitosTempPassivos: vi.fn(),
        poderEditandoId: null, setPoderEditandoId: vi.fn(), ...extra,
    };
    useStore.mockImplementation((s) => (typeof s === 'function' ? s(estado) : estado));
    render(<PoderesFormProvider><PoderesNavegacaoLivro /><PoderesFormEditor /></PoderesFormProvider>);
    if (!document.querySelector('.grimorio-form-efeito-lista')) fireEvent.click(screen.getByText(/➕ Efeitos$/));
}
const avisos = () => [...document.querySelectorAll('.grimorio-efeito-vira-poder')].map(e => e.textContent.trim());
const e = (atributo, propriedade) => ({ atributo, propriedade, valor: 2 });

describe('Grimório — aviso "vale como Poder direto"', () => {
    it('aparece nos efeitos ativos e passivos convertidos, com o tipo', () => {
        montar({ efeitosTemp: [e('forca', 'mgeral')], efeitosTempPassivos: [e('vida', 'mabs')] });
        expect(avisos()).toEqual(['⚡ vale como Poder direto (MGERAL)', '⚡ vale como Poder direto (MABS)']);
    });
    it('não aparece em bônus fixo, Poder direto nem outros alvos', () => {
        montar({ efeitosTemp: [e('forca', 'base'), e('poder_direto', 'mgeral'), e('acerto', 'base')] });
        expect(document.querySelectorAll('.grimorio-form-efeito-item')).toHaveLength(3);
        expect(avisos()).toEqual([]);
    });
});
