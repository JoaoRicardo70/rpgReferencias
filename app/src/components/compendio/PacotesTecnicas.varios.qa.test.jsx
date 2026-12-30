import React from 'react';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-config', () => ({ db: {} }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
}));
vi.mock('../../services/registro-sync', () => ({ salvarModelo: vi.fn(() => Promise.resolve(true)) }));

// Os pacotes de PODERES (core/pacotesPoderes.js) têm o próprio teste (PacotesPoderes.qa.test.jsx): aqui ficam de fora.
vi.mock('../../core/pacotesPoderes', async (importar) => ({ ...(await importar()), PACOTES_PODERES: [] }));
import PacotesTecnicas from './PacotesTecnicas';
import useStore from '../../stores/useStore';
import { PACOTES_TECNICAS, tecnicasDoPacote } from '../../core/pacotesTecnicas';

beforeEach(() => { useStore.setState({ isMestre: true, meuNome: 'Narrador', minhaFicha: { ataquesElementais: [] }, personagens: { Aluno: { ataquesElementais: [] } } }); });
afterEach(() => cleanup());

// 📦 Os 5 pacotes do Natsu: Elementos, Corpo, Mana, Chakra e Aura.
describe('PacotesTecnicas - vários pacotes', () => {
    it('mostra os 5 pacotes, cada um com a própria contagem e o próprio seletor', () => {
        const { container } = render(<PacotesTecnicas modelos={{}} carregado />);
        const linhas = container.querySelectorAll('.pacote-tecnicas');
        expect(PACOTES_TECNICAS.map(p => p.id)).toEqual(['natsu-elementos', 'natsu-corpo', 'natsu-mana', 'natsu-chakra', 'natsu-aura']);
        expect(linhas).toHaveLength(5);
        PACOTES_TECNICAS.forEach((p, i) => {
            const n = tecnicasDoPacote(p).length;
            expect(within(linhas[i]).getByText(`${n} técnicas`)).toBeTruthy();
            expect(within(linhas[i]).getByRole('button', { name: `📐 Adicionar ${n} ao Grimório Supremo` })).toBeTruthy();
            expect(within(linhas[i]).getByLabelText(`Entregar ${p.rotulo} para`)).toBeTruthy();
        });
    });
    it('entregar o Corpo põe só as técnicas do Corpo na ficha', () => {
        const { container } = render(<PacotesTecnicas modelos={{}} carregado />);
        const corpo = container.querySelectorAll('.pacote-tecnicas')[1];
        fireEvent.change(within(corpo).getByLabelText('Entregar Corpo do Natsu para'), { target: { value: 'Aluno' } });
        fireEvent.click(within(corpo).getByRole('button', { name: /Entregar/ }));
        const ficha = useStore.getState().personagens.Aluno.ataquesElementais;
        expect(ficha).toHaveLength(tecnicasDoPacote(PACOTES_TECNICAS[1]).length);
        expect(new Set(ficha.map(t => t.elemento))).toEqual(new Set(['Artes Marciais', 'Técnicas de Espada', 'Zona', 'Portões Internos', 'Kaio-Ken']));
    });
});
