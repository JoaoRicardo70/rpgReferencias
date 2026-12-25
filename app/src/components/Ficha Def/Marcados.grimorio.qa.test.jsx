import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import MarcadosPanel from './Marcados';
import useStore from '../../stores/useStore';
import { URL_CARTA_PRATA } from './CartaRecolorida';
import { PAGINAS_FICHA, TOTAL_PAGINAS_FICHA } from '../../core/navegacao';

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({
    uploadImagem: vi.fn(),
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarDivisorPoderMesa: vi.fn(() => Promise.resolve(true)),
}));

function montar(estetica = {}) {
    const ficha = {
        mana: { base: 100 }, aura: { base: 100 }, chakra: { base: 100 }, corpo: { base: 100 }, vida: { base: 0 },
        divisores: {}, bio: { classe: '' }, estetica, labels: {}, avatar: { base: 'data:image/png;base64,AA==' },
    };
    const state = {
        minhaFicha: ficha, updateFicha: vi.fn((cb) => cb(ficha)),
        meuNome: 'Testador', importarDaAbaStatus: vi.fn(), isMestre: false, personagens: {},
        divisorPoderMesa: 1, setDivisorPoderMesa: vi.fn(),
    };
    useStore.mockImplementation((s) => (s ? s(state) : state));
    useStore.getState = vi.fn(() => state);
    return { ficha, state, ...render(<MarcadosPanel />) };
}
const estilo = () => fireEvent.click(screen.getByText('🎨 Estilo'));
const avancar = (ms) => act(() => { vi.advanceTimersByTime(ms); });
const sumario = () => screen.queryByRole('navigation', { name: 'Sumário da ficha' });
// As cores da carta e das barras ficam no painel Aparência (embaixo do Sumário), em qualquer estilo.
const aparencia = () => fireEvent.click(within(screen.getByRole('region', { name: 'Aparência' })).getByRole('button', { name: /Aparência/ }));

beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); localStorage.clear(); });
afterEach(() => { cleanup(); vi.useRealTimers(); document.body.className = ''; });

describe('Marcados: Sumário do Grimório', () => {
    it('fora do Grimório também tem Sumário (sem Anterior/Próxima), mas sem o visual de livro', () => {
        document.body.className = 'theme-cyber';
        const { container } = montar();
        expect(within(sumario()).getAllByRole('button')).toHaveLength(TOTAL_PAGINAS_FICHA);
        expect(screen.queryByText(/Próxima ⮞/)).toBeNull();
        expect(container.querySelector('.ficha-grimorio')).toBeNull();
        expect(container.querySelector('.grim-cabecalho-livro')).toBeNull();
        expect(container.querySelector('.ficha-layout-tema')).toBeTruthy();
    });
    it('no Grimório mostra um botão por página, sem o rodapé antigo, e troca com um clique', () => {
        document.body.className = 'theme-grimorio';
        const { container } = montar();
        expect(PAGINAS_FICHA).toHaveLength(TOTAL_PAGINAS_FICHA);
        const botoes = () => within(sumario()).getAllByRole('button');
        expect(botoes()).toHaveLength(TOTAL_PAGINAS_FICHA);
        expect(screen.queryByText(/Próxima ⮞/)).toBeNull();
        expect(botoes()[0].getAttribute('aria-current')).toBe('page');
        fireEvent.click(botoes()[6]);
        expect(botoes()[6].getAttribute('aria-current')).toBe('page');
        expect(botoes()[0].getAttribute('aria-current')).toBeNull();
        expect(container.querySelector('.grim-numero-pagina').textContent).toBe('— VII —');
    });
});

describe('Marcados: carta e barras', () => {
    const carta = { molduraAvatar: URL_CARTA_PRATA, modoMoldura: 'normal' };

    it('carta padrão não desenha camadas', () => {
        const { container } = montar(carta);
        expect(container.querySelector('.carta-camada')).toBeNull();
    });
    it('carta personalizada salva na ficha desenha as camadas', () => {
        const { container } = montar({ ...carta, carta: { metal: 'ouro' } });
        expect(container.querySelector('.carta-camada-metal')).toBeTruthy();
    });
    it.each([{ modoMoldura: 'screen' }, { molduraAvatar: '/outra.png' }])('sem camadas nem editor com %j', (extra) => {
        const { container } = montar({ ...carta, carta: { metal: 'ouro' }, ...extra });
        estilo();
        expect(container.querySelector('.carta-camada')).toBeNull();
        expect(screen.queryByRole('group', { name: 'Cores da carta' })).toBeNull();
    });
    it('escolher metal mostra as camadas na hora e grava após o debounce', () => {
        const { ficha, container } = montar({ ...carta });
        aparencia();
        fireEvent.click(screen.getByRole('button', { name: 'Bronze' }));
        expect(container.querySelector('.carta-camada-metal')).toBeTruthy();
        expect(ficha.estetica.carta).toBeUndefined();
        avancar(800);
        expect(ficha.estetica.carta.metal).toBe('bronze');
    });
    it('cor de barra é gravada e restaurar grava {}', () => {
        const { ficha } = montar();
        aparencia();
        fireEvent.change(screen.getByLabelText('Cor da barra de Vida'), { target: { value: '#123456' } });
        avancar(800);
        expect(ficha.estetica.coresBarras).toEqual({ vida: '#123456' });
        fireEvent.click(screen.getByRole('button', { name: 'Voltar às cores originais' }));
        avancar(800);
        expect(ficha.estetica.coresBarras).toEqual({});
        expect(screen.getByLabelText('Cor da barra de Vida').value).toBe('#ff0000');
    });
    it('a cor salva chega à barra da ficha (borda dos campos usa a cor)', () => {
        const { container } = montar({ coresBarras: { mana: '#123456' } });
        expect(container.innerHTML).toMatch(/rgba?\(18, 52, 86|#123456/);
    });
});
