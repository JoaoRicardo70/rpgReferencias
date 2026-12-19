import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaMestreGerenciadorCenas } from './MapaFerramentasMestre';

let ctx;
vi.mock('./MapaFormContext', async (importOriginal) => ({ ...(await importOriginal()), useMapaForm: () => ctx }));
vi.mock('../../stores/useStore', () => ({ default: vi.fn((sel) => (typeof sel === 'function' ? sel({}) : {})) }));

const montar = (extra = {}) => {
    ctx = {
        isMestre: true, souCriador: true, isModoRP: false, mestreVendoRP: false,
        cenario: { lista: { c1: { nome: 'Taverna', img: 'https://x/a.png' }, c2: { nome: 'Bosque', img: 'https://x/b.png', hora: 'noite', clima: 'chuva' } } },
        cenaAtivaIdGlobal: 'c1', cenaRenderId: 'c1', setCenaVisualizadaId: vi.fn(), ativarCena: vi.fn(), deletarCena: vi.fn(), definirAcessoCena: null, jogadores: {},
        novaCenaNome: '', setNovaCenaNome: vi.fn(), novaCenaEscala: 1.5, setNovaCenaEscala: vi.fn(), novaCenaUnidade: 'm', setNovaCenaUnidade: vi.fn(),
        novaCenaApenasCriador: false, setNovaCenaApenasCriador: vi.fn(), uploadingMap: false, handleUploadNovaCena: vi.fn(),
        criarCenaComCenario: vi.fn(() => true), definirFundoDaCena: vi.fn(() => true), definirClimaDaCena: vi.fn(() => true), ...extra,
    };
    return render(<MapaMestreGerenciadorCenas />);
};
const botoes = () => screen.getAllByTitle(/Hora e clima no 3D/);
const painel = () => screen.queryByRole('group', { name: /Hora e clima da cena/ });

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('Gerenciador de Cenas - hora e clima (🌦️)', () => {
    it('um botão por cena; o título mostra o texto atual', () => {
        montar();
        expect(botoes()).toHaveLength(2);
        expect(botoes()[0].title).toContain('☀️ Dia · 🌤️ Limpo');
        expect(botoes()[1].title).toContain('🌙 Noite · 🌧️ Chuva');
    });
    it('sem definirClimaDaCena o botão não existe', () => {
        montar({ definirClimaDaCena: undefined });
        expect(screen.queryAllByTitle(/Hora e clima no 3D/)).toHaveLength(0);
    });
    it('abre o painel com os valores da cena e Fechar fecha', () => {
        montar();
        expect(painel()).toBeNull();
        fireEvent.click(botoes()[1]);
        expect(painel()).not.toBeNull();
        const [hora, clima] = screen.getAllByRole('combobox');
        expect(hora.value).toBe('noite');
        expect(clima.value).toBe('chuva');
        fireEvent.click(screen.getByText('Fechar'));
        expect(painel()).toBeNull();
    });
    it('clicar de novo no botão fecha', () => {
        montar();
        fireEvent.click(botoes()[0]);
        expect(painel()).not.toBeNull();
        fireEvent.click(botoes()[0]);
        expect(painel()).toBeNull();
    });
    it('cena sem campos abre com dia/limpo', () => {
        montar();
        fireEvent.click(botoes()[0]);
        const [hora, clima] = screen.getAllByRole('combobox');
        expect([hora.value, clima.value]).toEqual(['dia', 'limpo']);
    });
    it('mudar a hora chama definirClimaDaCena(id, hora, climaAtual)', () => {
        montar();
        fireEvent.click(botoes()[1]);
        fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: 'amanhecer' } });
        expect(ctx.definirClimaDaCena).toHaveBeenCalledWith('c2', 'amanhecer', 'chuva');
    });
    it('mudar o clima chama definirClimaDaCena(id, horaAtual, clima)', () => {
        montar();
        fireEvent.click(botoes()[0]);
        fireEvent.change(screen.getAllByRole('combobox')[1], { target: { value: 'tempestade' } });
        expect(ctx.definirClimaDaCena).toHaveBeenCalledWith('c1', 'dia', 'tempestade');
    });
    it('os selects listam todas as horas e climas', () => {
        montar();
        fireEvent.click(botoes()[0]);
        const [hora, clima] = screen.getAllByRole('combobox');
        expect([...hora.options].map(o => o.value)).toEqual(['dia', 'amanhecer', 'entardecer', 'noite']);
        expect([...clima.options].map(o => o.value)).toEqual(['limpo', 'nublado', 'chuva', 'tempestade', 'neve', 'neblina']);
    });
    it('não Mestre: nada renderizado', () => {
        const { container } = montar({ isMestre: false });
        expect(container.innerHTML).toBe('');
    });
});
