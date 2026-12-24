import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import GrimorioPersonalizar from './GrimorioPersonalizar';

const salvo = () => JSON.parse(localStorage.getItem('rpg_grimorio'));
const abrir = () => fireEvent.click(screen.getByRole('button', { name: /Cores do Grimório/ }));

beforeEach(() => { localStorage.clear(); document.body.removeAttribute('style'); });
afterEach(cleanup);

describe('GrimorioPersonalizar', () => {
    it('não aparece fora do tema Grimório', () => {
        const { container } = render(<GrimorioPersonalizar tema="theme-cyber" />);
        expect(container.innerHTML).toBe('');
    });
    it('começa fechado, abre e fecha', () => {
        render(<GrimorioPersonalizar tema="theme-grimorio" />);
        const cabeca = screen.getByRole('button', { name: /Cores do Grimório/ });
        expect(cabeca.getAttribute('aria-expanded')).toBe('false');
        expect(screen.queryByRole('button', { name: 'Energia Arcano' })).toBeNull();
        abrir();
        expect(cabeca.getAttribute('aria-expanded')).toBe('true');
        expect(screen.getByRole('button', { name: 'Energia Ouro' }).getAttribute('aria-pressed')).toBe('true');
        abrir();
        expect(screen.queryByRole('button', { name: 'Energia Arcano' })).toBeNull();
    });
    it('clicar numa amostra salva e define --grim-energia no body; a página preserva a energia', () => {
        render(<GrimorioPersonalizar tema="theme-grimorio" />);
        abrir();
        fireEvent.click(screen.getByRole('button', { name: 'Energia Arcano' }));
        expect(salvo().energia).toBe('#9B7BFF');
        expect(document.body.style.getPropertyValue('--grim-energia')).toBe('#9B7BFF');
        expect(screen.getByText('Energia · Arcano')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Página Vinho' }));
        expect(salvo()).toEqual({ energia: '#9B7BFF', pagina: '#261318' });
        expect(document.body.style.getPropertyValue('--grim-pagina')).toBe('#261318');
        expect(screen.getByRole('button', { name: 'Página Vinho' }).getAttribute('aria-pressed')).toBe('true');
    });
    it('cor livre clara para a página é salva escurecida', () => {
        render(<GrimorioPersonalizar tema="theme-grimorio" />);
        abrir();
        fireEvent.change(screen.getByLabelText('Cor livre da página'), { target: { value: '#ffffff' } });
        expect(salvo().pagina).not.toBe('#ffffff');
        expect(screen.getByText('Página · Livre')).toBeTruthy();
    });
    it('lê a escolha salva ao montar', () => {
        localStorage.setItem('rpg_grimorio', JSON.stringify({ energia: '#3D7BFF', pagina: '#121A2B' }));
        render(<GrimorioPersonalizar tema="theme-grimorio" />);
        abrir();
        expect(screen.getByText('Energia · Safira')).toBeTruthy();
        expect(screen.getByText('Página · Azul noite')).toBeTruthy();
    });
});
