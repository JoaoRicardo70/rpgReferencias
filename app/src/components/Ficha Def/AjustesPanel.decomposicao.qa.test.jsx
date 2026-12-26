import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';

const salvar = vi.fn();
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: (...a) => salvar(...a),
    salvarFichaAlvoSilencioso: vi.fn(), salvarFichaAlvoImediato: vi.fn(), salvarFirebaseImediato: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(), enviarParaFeed: vi.fn()
}));

import AjustesPanel from './AjustesPanel';
import useStore from '../../stores/useStore';
import { calcularPoderAtual } from '../../core/poder';

const fichaBase = () => ({
    bio: { classe: '', mesa: 'presente' },
    forca: { base: 5e9, mBase: 1 },
    vida: { base: 3e12, mBase: 1, atual: 3e12 },
    mana: { base: 2e12, mBase: 1, atual: 2e12 },
    dano: { mBase: 1, mPotencial: 1, mGeral: 3, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', danoBruto: 0 },
    inventario: [{ nome: 'Excalibur', equipado: true, bonusTipo: 'mult_dano', bonusValor: 4 }],
});
const secao = (c) => c.querySelector('.ajustes-decomposicao');
const final = (c) => secao(c).querySelector('.ajustes-poder-final b').textContent;
const esperado = (div) => calcularPoderAtual(useStore.getState().minhaFicha, div).poderGlobal.toLocaleString('pt-BR');

beforeEach(() => { salvar.mockClear(); useStore.setState({ meuNome: 'Ana', minhaFicha: fichaBase(), personagens: {}, divisorPoderMesa: 1, isMestre: false }); });
afterEach(() => cleanup());

describe('AjustesPanel — De onde vem o seu Poder', () => {
    it('renderiza com o mesmo Poder Calculado do core', () => {
        const { container } = render(<AjustesPanel />);
        expect(screen.getByRole('heading', { name: /De onde vem o seu Poder/ })).toBeTruthy();
        expect(calcularPoderAtual(useStore.getState().minhaFicha, 1).poderGlobal).toBeGreaterThan(0);
        expect(final(container)).toBe(esperado(1));
    });

    it('etapas neutras resumidas em "Sem efeito agora", as ativas listadas', () => {
        const { container } = render(<AjustesPanel />);
        const nota = [...secao(container).querySelectorAll('p')].find(p => p.textContent.startsWith('Sem efeito agora:')).textContent;
        for (const r of ['Mult Base', 'Mult Formas', 'Mult Absoluto', 'Mult Potencial', 'Adaptação', 'Supressão', 'Fadiga de Combate', 'Divisor de Poder']) expect(nota).toContain(r);
        expect(nota).not.toContain('Mult Geral');
        expect(secao(container).querySelector('[data-etapa="mbase"]')).toBeNull();
        expect(secao(container).querySelector('[data-etapa="escala"]')).toBeNull();
        expect(secao(container).querySelector('[data-etapa="mgeral"] .ajustes-etapa-valor').textContent).toBe('×4');
    });

    it('lista as fontes de cada etapa', () => {
        const { container } = render(<AjustesPanel />);
        expect(secao(container).querySelector('[data-etapa="mgeral"] li').textContent).toBe('Manual (esta página): +3');
        expect(secao(container).querySelector('[data-etapa="munico"] li').textContent).toBe('Item: Excalibur: ×4');
    });

    it('jogador não vê o valor nem a origem do Divisor', () => {
        useStore.setState({ divisorPoderMesa: 1000 });
        const { container } = render(<AjustesPanel />);
        const li = secao(container).querySelector('[data-etapa="divisor"]');
        expect(li.querySelector('.ajustes-etapa-valor').textContent).toBe('do Mestre');
        expect(li.textContent).toContain('Ajuste de escala definido pelo Mestre.');
        expect(li.textContent).not.toMatch(/1\.000|Divisor da mesa/);
    });

    it('nota de aviso só aparece quando o produto não confere (estouro numérico)', () => {
        const limpo = render(<AjustesPanel />);
        expect(secao(limpo.container).textContent).not.toContain('⚠️');
        cleanup();
        useStore.setState({ minhaFicha: { ...fichaBase(), dano: { mUnico: '1e200,1e200' } } });
        const { container } = render(<AjustesPanel />);
        expect(secao(container).textContent).toContain('⚠️');
    });

    it('Mestre vê o Divisor e o painel reage à troca', () => {
        useStore.setState({ isMestre: true });
        const { container } = render(<AjustesPanel />);
        const antes = final(container);
        act(() => { useStore.setState({ divisorPoderMesa: 1000 }); });
        expect(final(container)).toBe(esperado(1000));
        expect(final(container)).not.toBe(antes);
        expect(secao(container).querySelector('[data-etapa="divisor"] .ajustes-etapa-valor').textContent).toBe('÷1.000');
    });

    it('só reflete o gravado: muda depois de salvar os multiplicadores', () => {
        const { container } = render(<AjustesPanel />);
        const antes = final(container);
        fireEvent.change(screen.getByLabelText(/Mult Geral/), { target: { value: '9' } });
        expect(final(container)).toBe(antes);
        fireEvent.click(screen.getByText('SALVAR MULTIPLICADORES'));
        expect(final(container)).toBe(esperado(1));
        expect(final(container)).not.toBe(antes);
    });

    it('supressão aparece como percentual', () => {
        useStore.setState({ minhaFicha: { ...fichaBase(), supressaoPoder: 50 } });
        const { container } = render(<AjustesPanel />);
        expect(secao(container).querySelector('[data-etapa="supressao"] .ajustes-etapa-valor').textContent).toBe('50%');
    });
});

describe('AjustesPanel — prévia do Mult Único', () => {
    const dica = () => document.getElementById('ajustes-unico-dica').textContent;
    const digitar = (v) => fireEvent.change(screen.getByLabelText(/Mult Único/), { target: { value: v } });
    it('"2,3" mostra ×2 · ×3 = ×6', () => {
        render(<AjustesPanel />);
        digitar('2,3');
        expect(dica()).toContain('×2 · ×3 = ×6');
    });
    it('decimal com ponto é um único valor', () => {
        render(<AjustesPanel />);
        digitar('1.5');
        expect(dica()).toContain('×1,5 = ×1,5');
    });
    it('inválido/vazio volta para a dica genérica; partes inválidas são ignoradas', () => {
        render(<AjustesPanel />);
        digitar('');
        expect(dica()).toMatch(/^Vírgula separa valores/);
        digitar('abc,-2,0');
        expect(dica()).toMatch(/^Vírgula separa valores/);
        digitar('2,,x,5');
        expect(dica()).toContain('×2 · ×5 = ×10');
    });
});
