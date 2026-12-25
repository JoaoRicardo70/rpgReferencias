import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import AbasCapitulos from './AbasCapitulos';
import useTemaAtivo, { temaDoBody } from '../../hooks/useTemaAtivo';

const caps = [{ id: 'a', label: 'Um', icon: '1' }, { id: 'b', label: 'Dois', icon: '2' }];
afterEach(() => { cleanup(); document.body.className = ''; });

describe('AbasCapitulos', () => {
    it('aria-pressed só na atual, sem título repetido embaixo e onEscolher com o id', () => {
        const fn = vi.fn();
        render(<AbasCapitulos capitulos={caps} abaAtual="b" onEscolher={fn} rotulo="Caps" />);
        expect(screen.getByRole('group', { name: 'Caps' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Um' }).getAttribute('aria-pressed')).toBe('false');
        expect(screen.getByRole('button', { name: 'Dois' }).getAttribute('aria-pressed')).toBe('true');
        // A aba ativa já mostra o capítulo: não há mais "Capítulo N" nem título repetido.
        expect(screen.queryByText('Capítulo 2')).toBeNull();
        expect(screen.queryByRole('heading')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Um' }));
        expect(fn).toHaveBeenCalledWith('a');
    });
    it('aba desconhecida cai na primeira', () => {
        render(<AbasCapitulos capitulos={caps} abaAtual="zzz" onEscolher={() => {}} rotulo="Caps" />);
        expect(screen.getByRole('button', { name: 'Um' }).getAttribute('aria-pressed')).toBe('true');
    });
});

describe('useTemaAtivo', () => {
    function Sonda() { return <span data-testid="t">{useTemaAtivo()}</span>; }
    const tique = () => act(async () => { await Promise.resolve(); });
    it('acompanha as trocas de classe no body, ignorando outras classes', async () => {
        render(<Sonda />);
        const t = () => screen.getByTestId('t').textContent;
        expect(t()).toBe('theme-cyber');
        document.body.className = 'tela-celular theme-grimorio'; await tique();
        expect(t()).toBe('theme-grimorio');
        document.body.classList.add('modo-ausente'); await tique();
        expect(t()).toBe('theme-grimorio');
        document.body.className = ''; await tique();
        expect(t()).toBe('theme-cyber');
    });
    it('temaDoBody aceita um elemento', () => {
        const el = document.createElement('div'); el.className = 'x theme-glass';
        expect(temaDoBody(el)).toBe('theme-glass');
    });
});
