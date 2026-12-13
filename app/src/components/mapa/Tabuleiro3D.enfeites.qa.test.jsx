import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import Tabuleiro3D from './Tabuleiro3D';

const recebidos = [];
vi.mock('./Relevo3D', () => ({
    default: ({ blocos, aoClicarCasa }) => {
        recebidos.push({ blocos, aoClicarCasa });
        return <div data-testid="relevo" data-qtd={blocos.length} />;
    },
}));
vi.mock('@react-three/fiber', () => ({ Canvas: ({ children }) => <div>{children}</div>, useFrame: () => {}, useThree: () => ({}) }));
vi.mock('@react-three/drei', () => ({ OrbitControls: () => null, Grid: () => null, Sky: () => null, Html: ({ children }) => <div>{children}</div> }));

afterEach(() => { cleanup(); vi.restoreAllMocks(); recebidos.length = 0; });
const LADO = 30;
const montar = (props) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    return render(<Tabuleiro3D mapSize={LADO} moverJogador={() => {}} mapUrl="" inspecionarToken={() => {}} tokens={[]} {...props} />);
};
const GERADA = { fundo: { bioma: 'floresta', semente: 42, detalhe: 'elaborado' } };
const ultimos = () => { const n = recebidos.length; return recebidos.slice(-Math.min(n, 2)); };

describe('Tabuleiro3D - enfeites em volta', () => {
    it('cenário gerado, não cego: 2 relevos; o 2º é só visual (sem aoClicarCasa) e fica fora das casas', () => {
        const { getAllByTestId } = montar({ cena: GERADA });
        expect(getAllByTestId('relevo').length).toBe(2);
        const [tab, dec] = recebidos.slice(0, 2);
        expect(typeof tab.aoClicarCasa).toBe('function');
        expect(dec.aoClicarCasa).toBeUndefined();
        expect(dec.blocos.length).toBeGreaterThan(0);
        dec.blocos.forEach(b => expect(b.x >= 0 && b.y >= 0 && b.x < LADO && b.y < LADO).toBe(false));
    });
    it('cego (escuro): só o relevo do tabuleiro, vazio, sem enfeites', () => {
        const { getAllByTestId } = montar({ cena: GERADA, escuro: true });
        const todos = getAllByTestId('relevo');
        expect(todos.length).toBe(1);
        expect(todos[0].getAttribute('data-qtd')).toBe('0');
    });
    it('cena com imagem enviada (sem fundo gerado): sem enfeites', () => {
        const { getAllByTestId } = montar({ cena: { img: 'https://x/y.png', obstaculos: { '1_1': { t: 'duro', h: 6 } } } });
        expect(getAllByTestId('relevo').length).toBe(1);
    });
    it('sem cena ou fundo inválido: sem enfeites', () => {
        expect(montar({}).getAllByTestId('relevo').length).toBe(1);
        cleanup();
        expect(montar({ cena: { fundo: { bioma: 'lua', semente: 1 } } }).getAllByTestId('relevo').length).toBe(1);
    });
    it('céu (sem objetos 3D) não monta o 2º relevo', () => {
        expect(montar({ cena: { fundo: { bioma: 'ceu', semente: 3, detalhe: 'simples' } } }).getAllByTestId('relevo').length).toBe(1);
    });
    it('re-render com as mesmas props mantém a mesma lista de enfeites (memo)', () => {
        const { rerender } = montar({ cena: GERADA });
        const antes = recebidos[1].blocos;
        rerender(<Tabuleiro3D mapSize={LADO} moverJogador={() => {}} mapUrl="" inspecionarToken={() => {}} tokens={[]} cena={{ ...GERADA, fundo: { ...GERADA.fundo } }} />);
        expect(recebidos.at(-1).blocos).toBe(antes);
    });
    it('trocar de cenário gerado para imagem tira os enfeites', () => {
        const { rerender, getAllByTestId } = montar({ cena: GERADA });
        expect(getAllByTestId('relevo').length).toBe(2);
        rerender(<Tabuleiro3D mapSize={LADO} moverJogador={() => {}} mapUrl="" inspecionarToken={() => {}} tokens={[]} cena={{ img: 'x' }} />);
        expect(getAllByTestId('relevo').length).toBe(1);
    });
    it('o chão do 3D (setTimeout) não quebra a montagem nem a desmontagem (jsdom sem canvas)', () => {
        vi.useFakeTimers();
        try {
            const { unmount } = montar({ cena: GERADA });
            expect(() => vi.runAllTimers()).not.toThrow();
            expect(() => unmount()).not.toThrow();
        } finally { vi.useRealTimers(); }
    });
});
