import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import MarcadosPanel from './Marcados';
import useStore from '../../stores/useStore';
import { salvarFirebaseImediato } from '../../services/firebase-sync';
import { MOLDURAS_DO_SITE } from '../../core/classIcons';

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({
    uploadImagem: vi.fn(),
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarDivisorPoderMesa: vi.fn(() => Promise.resolve(true)),
}));

const M = MOLDURAS_DO_SITE[0];

function montar(estetica = {}) {
    const ficha = {
        mana: { base: 100 }, aura: { base: 100 }, chakra: { base: 100 }, corpo: { base: 100 }, vida: { base: 0 },
        divisores: {}, bio: { classe: '' }, estetica, labels: {},
    };
    const state = {
        minhaFicha: ficha,
        updateFicha: vi.fn((cb) => cb(ficha)),
        meuNome: 'Testador', importarDaAbaStatus: vi.fn(), isMestre: false, personagens: {},
        divisorPoderMesa: 1, setDivisorPoderMesa: vi.fn(),
    };
    useStore.mockImplementation((s) => (s ? s(state) : state));
    useStore.getState = vi.fn(() => state);
    const r = render(<MarcadosPanel />);
    fireEvent.click(screen.getByText('🎨 Estilo'));
    return { ficha, state, ...r };
}
const botao = () => screen.getByRole('button', { name: M.nome });
const avancar = (ms) => act(() => { vi.advanceTimersByTime(ms); });

describe('MarcadosPanel: galeria de molduras prontas', () => {
    beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); });
    afterEach(() => { cleanup(); vi.useRealTimers(); });

    it('mostra um botão por moldura, não marcado por padrão', () => {
        montar();
        const grupo = screen.getByRole('group', { name: 'Molduras prontas' });
        expect(grupo.querySelectorAll('button')).toHaveLength(MOLDURAS_DO_SITE.length);
        expect(botao().getAttribute('aria-pressed')).toBe('false');
    });

    it('um clique marca o botão e grava url, modo "normal" e foto dentro após o debounce', () => {
        const { ficha, state } = montar({ modoMoldura: 'screen', fotoNaMoldura: false, corTexto: '#111111' });
        avancar(2000);
        state.updateFicha.mockClear();
        salvarFirebaseImediato.mockClear();

        fireEvent.click(botao());
        expect(botao().getAttribute('aria-pressed')).toBe('true');
        expect(botao().className).toContain('ativa');
        avancar(799);
        expect(ficha.estetica.molduraAvatar).toBeUndefined();
        avancar(1);
        expect(ficha.estetica).toMatchObject({ molduraAvatar: M.url, modoMoldura: 'normal', fotoNaMoldura: true, corTexto: '#111111' });
        expect(state.updateFicha).toHaveBeenCalledTimes(1);
        avancar(400);
        expect(salvarFirebaseImediato).toHaveBeenCalledTimes(1);
    });

    it('desmontar antes do debounce não perde a escolha', () => {
        const { ficha, unmount } = montar();
        fireEvent.click(botao());
        unmount();
        expect(ficha.estetica).toMatchObject({ molduraAvatar: M.url, modoMoldura: 'normal', fotoNaMoldura: true });
    });

    it('✖ remove a moldura escolhida e desmarca o botão', () => {
        const { ficha } = montar({ molduraAvatar: M.url, modoMoldura: 'normal' });
        expect(botao().getAttribute('aria-pressed')).toBe('true');
        fireEvent.click(screen.getByTitle('Remover Moldura'));
        avancar(800);
        expect(botao().getAttribute('aria-pressed')).toBe('false');
        expect(ficha.estetica.molduraAvatar).toBe('');
    });
});
