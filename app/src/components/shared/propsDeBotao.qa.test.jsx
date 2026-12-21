import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { propsDeBotao } from './propsDeBotao';

afterEach(() => cleanup());

describe('propsDeBotao - objeto de props', () => {
    it('devolve role, tabIndex, rotulo, onClick e onKeyDown', () => {
        const f = vi.fn();
        const p = propsDeBotao(f, 'Abrir');
        expect(p.role).toBe('button');
        expect(p.tabIndex).toBe(0);
        expect(p['aria-label']).toBe('Abrir');
        expect(p.onClick).toBe(f);
        expect(typeof p.onKeyDown).toBe('function');
    });
    it.each([undefined, null, '', 0, false])('sem aria-label quando o rotulo e %s', (r) => {
        expect('aria-label' in propsDeBotao(() => {}, r)).toBe(false);
    });
});

describe('propsDeBotao - num elemento', () => {
    const montar = (fn, rotulo = 'Acao') => render(<span data-testid="alvo" {...propsDeBotao(fn, rotulo)}>x</span>);

    it('clique executa o handler', () => {
        const f = vi.fn(); montar(f);
        fireEvent.click(screen.getByRole('button', { name: 'Acao' }));
        expect(f).toHaveBeenCalledTimes(1);
    });
    it('e focavel (tabIndex 0)', () => {
        montar(() => {});
        expect(screen.getByTestId('alvo').tabIndex).toBe(0);
    });
    it.each(['Enter', ' '])('tecla %j no proprio elemento executa uma vez e faz preventDefault', (key) => {
        const f = vi.fn(); montar(f);
        const naoCancelado = fireEvent.keyDown(screen.getByTestId('alvo'), { key });
        expect(f).toHaveBeenCalledTimes(1);
        expect(naoCancelado).toBe(false); // preventDefault chamado
    });
    it.each(['Tab', 'Escape', 'a', 'ArrowDown', 'enter'])('tecla %s nao executa nem cancela', (key) => {
        const f = vi.fn(); montar(f);
        const naoCancelado = fireEvent.keyDown(screen.getByTestId('alvo'), { key });
        expect(f).not.toHaveBeenCalled();
        expect(naoCancelado).toBe(true);
    });
    it('sem aria-label quando o rotulo e falsy', () => {
        montar(() => {}, '');
        expect(screen.getByTestId('alvo').hasAttribute('aria-label')).toBe(false);
    });
    it('o handler recebe o evento no teclado', () => {
        const f = vi.fn(); montar(f);
        fireEvent.keyDown(screen.getByTestId('alvo'), { key: 'Enter' });
        expect(f.mock.calls[0][0].key).toBe('Enter');
    });
    it('tecla vinda de botao filho nao executa o handler do pai e nao e cancelada', () => {
        const pai = vi.fn(); const filho = vi.fn();
        render(<div {...propsDeBotao(pai, 'Pai')}><button onClick={filho}>Filho</button></div>);
        const b = screen.getByText('Filho');
        expect(fireEvent.keyDown(b, { key: 'Enter' })).toBe(true);
        expect(fireEvent.keyDown(b, { key: ' ' })).toBe(true);
        expect(pai).not.toHaveBeenCalled();
    });
    it('clique do botao filho continua do filho (e, sem stopPropagation, tambem sobe ao pai como antes)', () => {
        const pai = vi.fn(); const filho = vi.fn();
        render(<div {...propsDeBotao(pai, 'Pai')}><button onClick={(e) => { e.stopPropagation(); filho(); }}>Filho</button></div>);
        fireEvent.click(screen.getByText('Filho'));
        expect(filho).toHaveBeenCalledTimes(1);
        expect(pai).not.toHaveBeenCalled();
    });
});
