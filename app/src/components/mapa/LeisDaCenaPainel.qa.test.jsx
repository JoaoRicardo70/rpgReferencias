import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import { describe, it, expect, afterEach } from 'vitest';
import useStore from '../../stores/useStore';
import LeisDaCenaPainel from './LeisDaCenaPainel';

// QA — painel público das Leis da Cena no Mapa.

const lei = (extra = {}) => ({ id: 'l1', texto: 'Tudo pesa', tipo: 'peso', alcance: 'todos', estado: 'ativa', nivel: 2, ...extra });
const naCena = (leis, cena = 'c1') => ({ posicoes: { [cena]: { x: 1, y: 1 } }, combate: { leis } });
function montar({ personagens = {}, minhaFicha = null, meuNome = '', cenario = { ativa: 'c1' } } = {}) {
    useStore.setState({ personagens, minhaFicha, meuNome, cenario });
    return render(<LeisDaCenaPainel />);
}
const painel = () => screen.queryByRole('region', { name: 'Leis da Cena em vigor' });
const itens = () => Array.from(document.querySelectorAll('.leis-cena-item'));

afterEach(() => { cleanup(); useStore.setState({ personagens: {}, minhaFicha: null, meuNome: '', cenario: null }); });

describe('LeisDaCenaPainel', () => {
    it('não renderiza sem Leis', () => {
        const { container } = montar({ personagens: { A: naCena([]) } });
        expect(container.innerHTML).toBe('');
    });
    it('não renderiza com Leis só pendentes ou de quem está fora da cena', () => {
        const { container } = montar({ personagens: { A: naCena([lei({ estado: 'pendente' })]), B: naCena([lei()], 'c2') } });
        expect(container.innerHTML).toBe('');
    });
    it('lista Lei ativa com autor, tipo, força e nível', () => {
        montar({ personagens: { Gojo: naCena([lei()]) } });
        expect(painel()).toBeTruthy();
        expect(itens()).toHaveLength(1);
        expect(itens()[0].querySelector('.leis-cena-texto').textContent).toBe('«Tudo pesa»');
        const meta = itens()[0].querySelector('.leis-cena-meta').textContent;
        expect(meta).toContain('Gojo');
        expect(meta).toContain('⛓️ Lei do Peso −6');
        expect(meta).toContain('todos');
        expect(meta).toContain('Infinity');
    });
    it('Lei livre sem força; alcance inimigos; nível 0 = Mestre; Singularidade força 10', () => {
        montar({ personagens: {
            A: naCena([lei({ id: 'a', tipo: 'livre', texto: 'Livre', alcance: 'inimigos', nivel: 0 })]),
            B: naCena([lei({ id: 'b', tipo: 'hesitacao', texto: 'Treme', nivel: 3 })]),
        } });
        const [a, b] = itens().map(i => i.querySelector('.leis-cena-meta').textContent);
        expect(a).toBe('A · 📜 Lei livre · inimigos · Mestre');
        expect(b).toBe('B · 🌫️ Lei da Hesitação −10 · todos · Singularidade');
    });
    it('inclui a minha ficha local (prevalece sobre o espelho) pelo nome sanitizado', () => {
        montar({
            personagens: { 'Dr_ X': naCena([lei({ id: 'velha', texto: 'Velha' })]) },
            meuNome: 'Dr. X', minhaFicha: naCena([lei({ id: 'nova', texto: 'Nova', nivel: 1 })]),
        });
        expect(itens()).toHaveLength(1);
        expect(itens()[0].textContent).toContain('«Nova»');
        expect(itens()[0].textContent).toContain('Dr_ X');
        expect(itens()[0].textContent).toContain('−3');
    });
    it('cena padrão "default" quando não há cena ativa', () => {
        montar({ personagens: { A: { posicao: { x: 1, y: 1 }, combate: { leis: [lei()] } } }, cenario: null });
        expect(itens()).toHaveLength(1);
    });
});
