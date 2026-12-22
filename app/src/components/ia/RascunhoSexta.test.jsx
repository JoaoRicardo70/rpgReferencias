import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, act, cleanup, fireEvent } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn((db, p) => p), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
    salvarFichaAlvoSilencioso: vi.fn(), salvarFichaAlvoImediato: vi.fn(), salvarFirebaseImediato: vi.fn(),
}));

import RascunhoSexta from './RascunhoSexta';
import { FichaAlvoProvider } from '../Ficha Def/FichaAlvoContext';
import useStore from '../../stores/useStore';

let seq = 0;
const rasc = (over = {}) => ({
    id: `r${++seq}`, tipo: 'poder', campo: 'poderes', versao: 1, em: Date.now(), dono: 'Joao',
    objeto: { nome: 'Golpe Solar', descricao: 'Um golpe forte', categoria: 'habilidade' }, ...over,
});

beforeEach(() => {
    vi.useFakeTimers();
    window.matchMedia = undefined;
    useStore.setState({ meuNome: 'Joao', isMestre: false, rascunhoSexta: null, rascunhosSexta: [], personagens: {} });
});
afterEach(() => { cleanup(); vi.useRealTimers(); delete window.matchMedia; });

describe('RascunhoSexta', () => {
    it('não renderiza sem rascunho', () => {
        const { container } = render(<RascunhoSexta campo="poderes" />);
        expect(container.innerHTML).toBe('');
    });
    it('não renderiza para outro campo', () => {
        useStore.setState({ rascunhoSexta: rasc() });
        const { container } = render(<RascunhoSexta campo="inventario" />);
        expect(container.innerHTML).toBe('');
    });
    it('não renderiza se o dono é outro', () => {
        useStore.setState({ rascunhoSexta: rasc({ dono: 'Outro' }) });
        const { container } = render(<RascunhoSexta campo="poderes" />);
        expect(container.innerHTML).toBe('');
    });
    it('não renderiza ao ver a ficha de outra entidade', () => {
        useStore.setState({ rascunhoSexta: rasc() });
        const { container } = render(<FichaAlvoProvider nome="Ana"><RascunhoSexta campo="poderes" /></FichaAlvoProvider>);
        expect(container.innerHTML).toBe('');
    });
    it('renderiza com FichaAlvoProvider apontando para mim mesmo', () => {
        useStore.setState({ rascunhoSexta: rasc() });
        render(<FichaAlvoProvider nome="Joao"><RascunhoSexta campo="poderes" /></FichaAlvoProvider>);
        expect(screen.getByRole('status')).toBeTruthy();
    });
    it('digita aos poucos e termina com dica', () => {
        useStore.setState({ rascunhoSexta: rasc() });
        const { container } = render(<RascunhoSexta campo="poderes" />);
        expect(screen.getByRole('status').textContent).toMatch(/escrevendo/);
        expect(container.textContent).not.toContain('Golpe Solar');
        act(() => { vi.advanceTimersByTime(80); });
        const parcial = container.querySelector('.sexta-rascunho-nome').textContent;
        expect(parcial.length).toBeGreaterThan(0);
        expect(parcial).not.toBe('Nome' + 'Golpe Solar');
        expect(container.querySelector('.sexta-rascunho-cursor')).toBeTruthy();
        act(() => { vi.advanceTimersByTime(6000); });
        expect(container.textContent).toContain('Golpe Solar');
        expect(container.textContent).toContain('Um golpe forte');
        expect(screen.getByRole('status').textContent).toMatch(/Rascunho da Sexta-Feira/);
        expect(container.querySelector('.sexta-rascunho.pronto')).toBeTruthy();
        expect(container.querySelector('.sexta-rascunho-cursor')).toBeNull();
        expect(container.textContent).toMatch(/envie para o Mestre/);
    });
    it('dica diferente para o Mestre', () => {
        useStore.setState({ isMestre: true, rascunhoSexta: rasc() });
        const { container } = render(<RascunhoSexta campo="poderes" />);
        act(() => { vi.advanceTimersByTime(6000); });
        // O Mestre aprova direto no rascunho (✅ Aprovar e montar); o jogador manda para o Mestre.
        expect(container.textContent).toMatch(/Aprovar e montar/);
    });
    it('mostra versão v2', () => {
        useStore.setState({ rascunhoSexta: rasc({ versao: 2 }) });
        const { container } = render(<RascunhoSexta campo="poderes" />);
        expect(container.textContent).toContain('v2');
    });
    it('✕ limpa a store', () => {
        useStore.setState({ rascunhoSexta: rasc() });
        const { container } = render(<RascunhoSexta campo="poderes" />);
        fireEvent.click(screen.getByLabelText('Esconder o rascunho'));
        expect(useStore.getState().rascunhoSexta).toBeNull();
        expect(container.innerHTML).toBe('');
    });
    it('prefers-reduced-motion mostra o texto inteiro de uma vez', () => {
        window.matchMedia = vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
        useStore.setState({ rascunhoSexta: rasc() });
        const { container } = render(<RascunhoSexta campo="poderes" />);
        expect(container.textContent).toContain('Golpe Solar');
        expect(container.textContent).toContain('Um golpe forte');
        expect(container.querySelector('.sexta-rascunho-cursor')).toBeNull();
    });
    it('rascunho já escrito não é redigitado ao remontar', () => {
        const r = rasc();
        useStore.setState({ rascunhoSexta: r });
        const a = render(<RascunhoSexta campo="poderes" />);
        act(() => { vi.advanceTimersByTime(6000); });
        a.unmount();
        const { container } = render(<RascunhoSexta campo="poderes" />);
        expect(container.textContent).toContain('Um golpe forte');
        expect(container.querySelector('.sexta-rascunho.pronto')).toBeTruthy();
    });
    it('nova versão (novo em) redigita', () => {
        const r = rasc();
        useStore.setState({ rascunhoSexta: r });
        const { container } = render(<RascunhoSexta campo="poderes" />);
        act(() => { vi.advanceTimersByTime(6000); });
        act(() => { useStore.setState({ rascunhoSexta: { ...r, id: 'novo-' + r.id, versao: 2, em: Date.now() + 1, objeto: { ...r.objeto, nome: 'Golpe Lunar' } } }); });
        expect(container.querySelector('.sexta-rascunho.pronto')).toBeNull();
        act(() => { vi.advanceTimersByTime(6000); });
        expect(container.textContent).toContain('Golpe Lunar');
    });
});
