import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ClassificacaoPanel from './ClassificacaoPanel';
import useStore from '../../stores/useStore';
import { irParaCapitulo, comCapituloAcumulativo } from './testeNavegacaoFicha';

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn() }));

function montar(ficha) {
    comCapituloAcumulativo(ficha); // o capítulo é do Acumulativo (testeNavegacaoFicha.js)
    const state = { minhaFicha: ficha, updateFicha: vi.fn((cb) => cb(ficha)), isMestre: true };
    useStore.mockImplementation((selector) => (selector ? selector(state) : state));
    render(<ClassificacaoPanel />);
    irParaCapitulo('acumulativo');
}
beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe('ClassificacaoPanel com origem da Adaptação', () => {
    it('renderiza o seletor e o selo com a origem', () => {
        montar({ poderes: [{ id: 'p1', nome: 'Poder A', categoria: 'singularidade' }], combate: { adaptacaoLigada: true, adaptacaoOrigem: { tipo: 'poder', id: 'p1', nome: 'Poder A' } } });
        expect(screen.getByLabelText('De onde vem esta Adaptação').value).toBe('p1');
        expect(document.querySelector('.adaptacao-origem-selo').textContent).toContain('Vem de Poder A (Singularidade)');
    });
    it('ficha vazia renderiza "Não definida" e permite escolher "Outra"', () => {
        const ficha = {};
        montar(ficha);
        const sel = screen.getByLabelText('De onde vem esta Adaptação');
        expect(sel.value).toBe('');
        fireEvent.change(sel, { target: { value: '__livre__' } });
        expect(ficha.combate.adaptacaoOrigem).toEqual({ tipo: 'livre', nome: 'Outra origem' });
    });
});
