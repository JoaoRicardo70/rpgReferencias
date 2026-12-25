import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import MarcadosPanel from './Marcados';
import useStore from '../../stores/useStore';
import useMinhaVidaFalsa from '../shared/useVidaFalsa';
import { URL_CARTA_PRATA } from './CartaRecolorida';

vi.mock('../../stores/useStore');
vi.mock('../shared/useVidaFalsa', () => ({ default: vi.fn(() => null) }));
vi.mock('../../services/firebase-sync', () => ({
    uploadImagem: vi.fn(),
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarDivisorPoderMesa: vi.fn(() => Promise.resolve(true)),
}));

// Páginas 3-6 e 8 têm testes próprios; aqui só interessa a moldura do livro em volta delas.
vi.mock('./RelicarioPanel', () => ({ default: () => null }));
vi.mock('./ClassificacaoPanel', () => ({ default: () => null }));
vi.mock('./PactosPanel', () => ({ default: () => null }));
vi.mock('./CombateFichaPanel', () => ({ default: () => null }));
vi.mock('./AjustesPanel', () => ({ default: () => null }));

const AVATAR = 'data:image/png;base64,AA==';

function montar({ estetica = {}, avatar = { base: AVATAR }, bio = { classe: '' }, extra = {} } = {}) {
    const ficha = {
        mana: { base: 100000000 }, aura: { base: 100000000 }, chakra: { base: 100000000 }, corpo: { base: 100000000 },
        vida: { base: 100000000 }, divisores: {}, bio, estetica, labels: {}, avatar, ...extra,
    };
    const state = {
        minhaFicha: ficha, updateFicha: vi.fn((cb) => cb(ficha)),
        meuNome: 'Testador', importarDaAbaStatus: vi.fn(), isMestre: false, personagens: {},
        divisorPoderMesa: 1, setDivisorPoderMesa: vi.fn(), efeitosTempArsenal: [], efeitosTempPassivosArsenal: [],
    };
    useStore.mockImplementation((s) => (s ? s(state) : state));
    useStore.getState = vi.fn(() => state);
    return { ficha, state, ...render(<MarcadosPanel />) };
}
const grimorio = () => { document.body.className = 'theme-grimorio'; };
const q = (c, s) => c.querySelector(s);
const retratos = () => screen.queryAllByAltText('Avatar');
const botoes = () => within(screen.getByRole('navigation', { name: 'Sumário da ficha' })).getAllByRole('button');

beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); useMinhaVidaFalsa.mockReturnValue(null); localStorage.clear(); });
afterEach(() => { cleanup(); vi.useRealTimers(); document.body.className = ''; });

const tema = (t) => { document.body.className = t; };
const painel = () => screen.queryByRole('region', { name: 'Aparência' });
const abrir = () => fireEvent.click(within(painel()).getByRole('button', { name: /Aparência/ }));
const avancar = (ms) => act(() => { vi.advanceTimersByTime(ms); });

describe('painel Aparência na Ficha', () => {
    it.each(['theme-grimorio', 'theme-cyber'])('em %s fica embaixo do Sumário', (t) => {
        tema(t);
        const { container } = montar();
        const col = q(container, '.grim-ficha-esquerda');
        expect([...col.children].map(e => e.tagName)).toEqual(['NAV', 'SECTION']);
        expect(painel()).toBeTruthy();
    });
    it('as cores do livro (energia/página) só aparecem no Grimório; carta e barras em qualquer estilo', () => {
        tema('theme-cyber');
        montar({ estetica: { molduraAvatar: URL_CARTA_PRATA, modoMoldura: 'normal' } });
        abrir();
        expect(within(painel()).getByRole('group', { name: 'Cores das barras' })).toBeTruthy();
        expect(within(painel()).getByRole('group', { name: 'Cores da carta' })).toBeTruthy();
        expect(painel().querySelector('.grim-paleta')).toBeNull();
    });
    it('"Usar a moldura Carta" grava moldura, modo e foto depois do debounce de 800 ms', () => {
        tema('theme-grimorio');
        const { ficha } = montar({ estetica: { molduraAvatar: 'x.png', modoMoldura: 'screen', fotoNaMoldura: false } });
        abrir();
        fireEvent.click(screen.getByRole('button', { name: 'Usar a moldura Carta' }));
        // o painel já troca para o editor antes de salvar
        expect(screen.getByRole('group', { name: 'Cores da carta' })).toBeTruthy();
        avancar(799);
        expect(ficha.estetica.molduraAvatar).toBe('x.png');
        avancar(1);
        expect(URL_CARTA_PRATA).toBeTruthy();
        expect(ficha.estetica).toMatchObject({ molduraAvatar: URL_CARTA_PRATA, modoMoldura: 'normal', fotoNaMoldura: true });
    });
    it.each([[undefined], ['screen']])('moldura Carta em modo %j ainda oferece o botão (o editor só vale em modo normal)', (modoMoldura) => {
        tema('theme-grimorio');
        montar({ estetica: { molduraAvatar: URL_CARTA_PRATA, modoMoldura } });
        abrir();
        expect(screen.getByRole('button', { name: 'Usar a moldura Carta' })).toBeTruthy();
    });
    it('editar o metal e uma barra salva as duas coisas', () => {
        tema('theme-grimorio');
        const { ficha } = montar({ estetica: { molduraAvatar: URL_CARTA_PRATA, modoMoldura: 'normal', coresBarras: { vida: '#111111' } } });
        abrir();
        fireEvent.click(within(screen.getByRole('group', { name: 'Cores da carta' })).getByRole('button', { name: 'Ouro' }));
        fireEvent.change(screen.getByLabelText('Cor da barra de Mana'), { target: { value: '#123456' } });
        expect(ficha.estetica.coresBarras).toEqual({ vida: '#111111' });
        avancar(800);
        expect(ficha.estetica.coresBarras).toEqual({ vida: '#111111', mana: '#123456' });
        expect(ficha.estetica.carta.metal).toBe('ouro');
    });
    it('mudança pendente é gravada se a ficha desmontar antes do debounce', () => {
        tema('theme-grimorio');
        const { ficha, unmount } = montar();
        abrir();
        fireEvent.change(screen.getByLabelText('Cor da barra de Aura'), { target: { value: '#654321' } });
        unmount();
        expect(ficha.estetica.coresBarras).toEqual({ aura: '#654321' });
    });
});

describe('modal Estilo', () => {
    const estetica = { molduraAvatar: URL_CARTA_PRATA, modoMoldura: 'normal' };
    const abrirEstilo = () => fireEvent.click(screen.getByText('🎨 Estilo'));
    it('no Grimório não repete os editores de carta e barras', () => {
        tema('theme-grimorio');
        const { container } = montar({ estetica });
        abrirEstilo();
        const modal = within(q(container, '.ficha-modal-estilo'));
        expect(modal.queryByRole('group', { name: 'Cores das barras' })).toBeNull();
        expect(modal.queryByRole('group', { name: 'Cores da carta' })).toBeNull();
    });
    it('fora do Grimório também não repete (os dois ficam no painel Aparência)', () => {
        tema('theme-cyber');
        const { container } = montar({ estetica });
        abrirEstilo();
        const modal = within(q(container, '.ficha-modal-estilo'));
        expect(modal.queryByRole('group', { name: 'Cores das barras' })).toBeNull();
        expect(modal.queryByRole('group', { name: 'Cores da carta' })).toBeNull();
    });
});

describe('explicação da Fadiga', () => {
    it.each([['theme-grimorio'], ['theme-cyber']])('em %s o texto aparece uma única vez, recolhido em "Como funciona"', (t) => {
        tema(t);
        const { container } = montar();
        let achou = false;
        for (let i = 0; i < 8 && !achou; i++) {
            if (screen.queryByText(/Fadiga de Combate/)) achou = true;
            else fireEvent.click(botoes()[i + 1]);
        }
        expect(achou).toBe(true);
        expect(screen.getAllByText(/A cada turno \(ou grande gasto\)/)).toHaveLength(1);
        const d = q(container, 'details.grim-explicacao');
        expect(d.open).toBe(false);
        expect(d.textContent).toContain('A cada turno');
    });
});
