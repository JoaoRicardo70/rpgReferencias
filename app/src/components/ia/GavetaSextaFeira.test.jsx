import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('./AIFormContext', () => ({ AIFormProvider: ({ children }) => <div data-testid="ai-provider">{children}</div> }));
vi.mock('./AISubComponents', async () => {
    const { useDialogosSexta } = await import('./DialogosSexta');
    // O chat falso guarda a API das janelas da Sexta (a gaveta real monta o DialogosSextaProvider).
    return { AIChat: () => { globalThis.__apiSexta = useDialogosSexta(); return <div data-testid="ai-chat">chat</div>; } };
});

import useStore from '../../stores/useStore';
import GavetaSextaFeira from './GavetaSextaFeira';
import BotaoSextaFeira from './BotaoSextaFeira';
import { useDialogosSexta } from './DialogosSexta';

beforeEach(() => { useStore.setState({ sextaGavetaAberta: true, telaCheia3D: false }); });
afterEach(() => { cleanup(); document.body.innerHTML = ''; });

const gaveta = () => document.getElementById('sexta-gaveta');
const esc = (init = {}) => fireEvent.keyDown(document.body, { key: 'Escape', ...init });

describe('GavetaSextaFeira', () => {
    it('aberta: visivel, com dialogo rotulado pelo titulo e o chat montado', () => {
        render(<GavetaSextaFeira aberta />);
        expect(gaveta().hidden).toBe(false);
        expect(gaveta().getAttribute('role')).toBe('dialog');
        const id = gaveta().getAttribute('aria-labelledby');
        expect(document.getElementById(id).textContent).toMatch(/Sexta-Feira/);
        expect(screen.getByTestId('ai-chat')).toBeTruthy();
    });
    it('aberta=false: continua montada (chat vivo) mas escondida', () => {
        render(<GavetaSextaFeira aberta={false} />);
        expect(gaveta()).toBeTruthy();
        expect(gaveta().hidden).toBe(true);
        expect(screen.getByTestId('ai-chat')).toBeTruthy();
    });
    it('fechar de aberta para false mantem o mesmo no do chat (nao remonta)', () => {
        const { rerender } = render(<GavetaSextaFeira aberta />);
        const antes = screen.getByTestId('ai-chat');
        rerender(<GavetaSextaFeira aberta={false} />);
        expect(screen.getByTestId('ai-chat')).toBe(antes);
        expect(gaveta().hidden).toBe(true);
    });
    it('ao abrir o foco vai para o botao de fechar', () => {
        const { rerender } = render(<GavetaSextaFeira aberta={false} />);
        rerender(<GavetaSextaFeira aberta />);
        expect(document.activeElement).toBe(screen.getByLabelText('Fechar a Sexta-Feira'));
    });
    it('Esc fecha o store, chama preventDefault e devolve o foco ao botao que abre', () => {
        render(<><BotaoSextaFeira /><GavetaSextaFeira aberta /></>);
        const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
        document.body.dispatchEvent(ev);
        expect(ev.defaultPrevented).toBe(true);
        expect(useStore.getState().sextaGavetaAberta).toBe(false);
        expect(document.activeElement).toBe(document.querySelector('.sexta-gaveta-botao'));
    });
    it('Esc ja tratado (defaultPrevented, ex.: menu de mencoes) nao fecha', () => {
        render(<GavetaSextaFeira aberta />);
        const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
        ev.preventDefault();
        document.body.dispatchEvent(ev);
        expect(useStore.getState().sextaGavetaAberta).toBe(true);
    });
    it('outras teclas nao fecham; escondida nao escuta Esc', () => {
        const { rerender } = render(<GavetaSextaFeira aberta />);
        fireEvent.keyDown(document.body, { key: 'Enter' });
        expect(useStore.getState().sextaGavetaAberta).toBe(true);
        rerender(<GavetaSextaFeira aberta={false} />);
        const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
        document.body.dispatchEvent(ev);
        expect(ev.defaultPrevented).toBe(false);
    });
    it('o botao X fecha e devolve o foco', () => {
        render(<><BotaoSextaFeira /><GavetaSextaFeira aberta /></>);
        fireEvent.click(screen.getByLabelText('Fechar a Sexta-Feira'));
        expect(useStore.getState().sextaGavetaAberta).toBe(false);
        expect(document.activeElement).toBe(document.querySelector('.sexta-gaveta-botao'));
    });
    it('desmontar remove o listener de Esc', () => {
        const { unmount } = render(<GavetaSextaFeira aberta />);
        unmount();
        const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
        document.body.dispatchEvent(ev);
        expect(ev.defaultPrevented).toBe(false);
    });
    // Achado da revisão (corrigido): um único Esc com uma janela da Sexta aberta fecha só a janela, não a gaveta.
    it('Esc com uma janela da Sexta aberta fecha so a janela, nao a gaveta', () => {
        render(<GavetaSextaFeira aberta />);
        act(() => { globalThis.__apiSexta.confirmar({ titulo: 'Apagar?', mensagem: 'certeza' }); });
        expect(screen.getByText('certeza')).toBeTruthy();
        act(() => { esc(); });
        expect(useStore.getState().sextaGavetaAberta).toBe(true);
        expect(screen.queryByText('certeza')).toBeNull();
        act(() => { esc(); });
        expect(useStore.getState().sextaGavetaAberta).toBe(false);
    });
    it('a janela da Sexta fica fora da gaveta: aparece mesmo com a gaveta escondida', () => {
        render(<GavetaSextaFeira aberta={false} />);
        act(() => { globalThis.__apiSexta.confirmar({ titulo: 'Apagar?', mensagem: 'certeza' }); });
        const texto = screen.getByText('certeza');
        expect(gaveta().contains(texto)).toBe(false);
    });
});

describe('BotaoSextaFeira', () => {
    it('rotulo fixo, aria-controls e aria-expanded refletem o store', () => {
        useStore.setState({ sextaGavetaAberta: false });
        render(<BotaoSextaFeira />);
        const b = screen.getByRole('button', { name: 'Sexta-Feira' });
        expect(b.getAttribute('aria-controls')).toBe('sexta-gaveta');
        expect(b.getAttribute('aria-expanded')).toBe('false');
        expect(b.className).not.toMatch(/aberta/);
        fireEvent.click(b);
        expect(useStore.getState().sextaGavetaAberta).toBe(true);
        expect(b.getAttribute('aria-expanded')).toBe('true');
        expect(b.className).toMatch(/aberta/);
        fireEvent.click(b);
        expect(useStore.getState().sextaGavetaAberta).toBe(false);
    });
});
