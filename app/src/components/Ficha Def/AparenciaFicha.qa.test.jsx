import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import AparenciaFicha from './AparenciaFicha';
import { CHAVE_GRIMORIO, PADRAO_GRIMORIO, ENERGIAS_GRIMORIO, PAGINAS_GRIMORIO, calcularCoresCarta, limparVariaveisGrimorio } from '../../core/aparenciaGrimorio';

const CHAVE = 'rpg_grimorio_aparencia_aberta';
const montar = (props = {}) => {
    const p = { carta: null, coresBarras: null, onCarta: vi.fn(), onBarras: vi.fn(), onUsarCarta: vi.fn(), ehCarta: false, ...props };
    return { p, ...render(<AparenciaFicha {...p} />) };
};
const cabeca = () => screen.getByRole('button', { name: /Aparência/ });
const abrir = () => fireEvent.click(cabeca());
const salvo = () => JSON.parse(localStorage.getItem(CHAVE_GRIMORIO));
const variavel = (n) => document.body.style.getPropertyValue(n);

beforeEach(() => { localStorage.clear(); limparVariaveisGrimorio(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); limparVariaveisGrimorio(); });

describe('recolher e abrir', () => {
    it('começa fechado, sem editores e sem gravar nada', () => {
        montar({ ehCarta: true });
        expect(cabeca().getAttribute('aria-expanded')).toBe('false');
        expect(screen.queryByRole('group', { name: /Cores/ })).toBeNull();
        expect(screen.queryByRole('button', { name: /^Energia / })).toBeNull();
        expect(localStorage.length).toBe(0);
    });
    it('abre e fecha gravando 1/0', () => {
        montar();
        abrir();
        expect(cabeca().getAttribute('aria-expanded')).toBe('true');
        expect(localStorage.getItem(CHAVE)).toBe('1');
        abrir();
        expect(cabeca().getAttribute('aria-expanded')).toBe('false');
        expect(localStorage.getItem(CHAVE)).toBe('0');
        expect(screen.queryByRole('group', { name: 'Cores das barras' })).toBeNull();
    });
    it.each([['1', 'true'], ['0', 'false'], ['lixo', 'false']])('valor salvo %s -> aria-expanded %s', (v, esperado) => {
        localStorage.setItem(CHAVE, v);
        montar();
        expect(cabeca().getAttribute('aria-expanded')).toBe(esperado);
    });
    it('lembra o estado depois de remontar', () => {
        montar(); abrir(); cleanup(); montar();
        expect(cabeca().getAttribute('aria-expanded')).toBe('true');
    });
    it('localStorage indisponível não quebra', () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('bloqueado'); });
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('cheio'); });
        montar();
        abrir();
        expect(cabeca().getAttribute('aria-expanded')).toBe('true');
        fireEvent.click(screen.getByRole('button', { name: 'Energia Arcano' }));
        expect(variavel('--grim-energia')).toBe('#9B7BFF');
    });
});

describe('cabeçalho', () => {
    it('amostras mostram energia, página, metal e estrela atuais', () => {
        localStorage.setItem(CHAVE_GRIMORIO, JSON.stringify({ energia: '#9B7BFF', pagina: '#261318' }));
        const carta = { metal: 'ouro', estrelas: 'brancas' };
        const { container } = montar({ carta });
        const cores = calcularCoresCarta(carta);
        const spans = [...container.querySelector('.grim-aparencia-amostras').children];
        const rgb = (hex) => { const d = document.createElement('i'); d.style.color = hex; return d.style.color; };
        expect(spans.map((s, i) => i < 3 ? s.style.background : s.style.color))
            .toEqual(['#9B7BFF', '#261318', cores.metalMeio, cores.corEstrela].map(rgb));
    });
});

describe('cores do livro', () => {
    it('clicar em energia e página salva rpg_grimorio, aplica no body e acumula', () => {
        montar(); abrir();
        const arcano = ENERGIAS_GRIMORIO.find(e => e.nome === 'Arcano');
        const vinho = PAGINAS_GRIMORIO.find(p => p.nome === 'Vinho');
        fireEvent.click(screen.getByRole('button', { name: 'Energia Arcano' }));
        expect(salvo()).toEqual({ energia: arcano.cor, pagina: PADRAO_GRIMORIO.pagina });
        fireEvent.click(screen.getByRole('button', { name: 'Página Vinho' }));
        expect(salvo()).toEqual({ energia: arcano.cor, pagina: vinho.cor });
        expect(variavel('--grim-energia')).toBe(arcano.cor);
        expect(variavel('--grim-pagina')).toBe(vinho.cor);
        expect(screen.getByRole('button', { name: 'Energia Arcano' }).getAttribute('aria-pressed')).toBe('true');
        expect(screen.getByRole('button', { name: 'Energia Ouro' }).getAttribute('aria-pressed')).toBe('false');
    });
    it('não chama os callbacks da ficha', () => {
        const { p } = montar({ ehCarta: true }); abrir();
        fireEvent.click(screen.getByRole('button', { name: 'Energia Gelo' }));
        expect(p.onCarta).not.toHaveBeenCalled();
        expect(p.onBarras).not.toHaveBeenCalled();
    });
    it('cor livre clara demais de página é escurecida', () => {
        montar(); abrir();
        fireEvent.change(screen.getByLabelText('Cor livre da página'), { target: { value: '#ffffff' } });
        expect(salvo().pagina).not.toBe('#ffffff');
        expect(variavel('--grim-pagina')).toBe(salvo().pagina);
    });
});

describe('carta e barras', () => {
    it('sem moldura Carta: botão chama onUsarCarta e não há editor de carta', () => {
        const { p } = montar(); abrir();
        expect(screen.queryByRole('group', { name: 'Cores da carta' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Usar a moldura Carta' }));
        expect(p.onUsarCarta).toHaveBeenCalledTimes(1);
        expect(p.onCarta).not.toHaveBeenCalled();
    });
    it('com moldura Carta: editor no lugar do botão, onCarta recebe o payload completo', () => {
        const { p } = montar({ ehCarta: true, carta: { metal: 'bronze' } }); abrir();
        expect(screen.queryByRole('button', { name: 'Usar a moldura Carta' })).toBeNull();
        const g = screen.getByRole('group', { name: 'Cores da carta' });
        fireEvent.click(within(g).getByRole('button', { name: 'Ouro' }));
        expect(p.onCarta).toHaveBeenCalledWith(expect.objectContaining({ metal: 'ouro', moldura: 'classica', estrelas: 'metal' }));
    });
    it('onBarras recebe o mapa com as cores anteriores preservadas; restaurar manda {}', () => {
        const { p } = montar({ coresBarras: { vida: '#111111' } }); abrir();
        fireEvent.change(screen.getByLabelText('Cor da barra de Mana'), { target: { value: '#123456' } });
        expect(p.onBarras).toHaveBeenLastCalledWith({ vida: '#111111', mana: '#123456' });
        fireEvent.click(screen.getByRole('button', { name: 'Voltar às cores originais' }));
        expect(p.onBarras).toHaveBeenLastCalledWith({});
    });
    it('a ordem é livro, carta, barras', () => {
        const { container } = montar({ ehCarta: true }); abrir();
        const t = container.querySelector('.grim-aparencia-corpo').textContent;
        expect(t.indexOf('Energia')).toBeLessThan(t.indexOf('Cores da carta'));
        expect(t.indexOf('Cores da carta')).toBeLessThan(t.indexOf('Cores das barras'));
    });
});
