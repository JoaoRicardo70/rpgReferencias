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
vi.mock('@react-three/drei', () => ({ OrbitControls: () => null, Grid: () => null, Sky: () => <div data-testid="ceu" />, Html: ({ children }) => <div>{children}</div> }));

afterEach(() => { cleanup(); vi.restoreAllMocks(); recebidos.length = 0; });
const montar = (props) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    return render(<Tabuleiro3D mapSize={30} moverJogador={() => {}} mapUrl="" inspecionarToken={() => {}} tokens={[]} {...props} />);
};
const CENA = { escala: 1.5, obstaculos: { '1_1': { t: 'duro', h: 12 }, '2_2': { t: 'escombros' }, '3_3': { t: 'leve', h: 6 } } };
const GERADA = { fundo: { bioma: 'montanhas', semente: 42, detalhe: 'elaborado' } };

describe('Tabuleiro3D - relevo', () => {
    it('não cego recebe blocos', () => {
        const { getByTestId } = montar({ cena: CENA });
        expect(getByTestId('relevo').getAttribute('data-qtd')).toBe('3');
    });
    it('cego (escuro) recebe 0 blocos', () => {
        const { getByTestId } = montar({ cena: CENA, escuro: true });
        expect(getByTestId('relevo').getAttribute('data-qtd')).toBe('0');
    });
    it('cego com cenário gerado recebe 0; sem ser cego recebe vários', () => {
        expect(montar({ cena: GERADA, escuro: true }).getByTestId('relevo').getAttribute('data-qtd')).toBe('0');
        cleanup();
        // Cenário gerado: o relevo do tabuleiro (o primeiro) e os enfeites em volta (o segundo, só visual).
        const relevos = montar({ cena: GERADA }).getAllByTestId('relevo');
        expect(relevos.length).toBe(2);
        expect(Number(relevos[0].getAttribute('data-qtd'))).toBeGreaterThan(0);
        expect(Number(relevos[1].getAttribute('data-qtd'))).toBeGreaterThan(0);
    });
    it('sem cena (null) renderiza com 0 blocos', () => {
        expect(montar({}).getByTestId('relevo').getAttribute('data-qtd')).toBe('0');
    });
    it('blocos refletem altura na escala da cena', () => {
        montar({ cena: { escala: 3, obstaculos: { '1_1': { t: 'duro', h: 12 } } } });
        expect(recebidos.at(-1).blocos[0].altura).toBe(4);
    });
    it('aoClicarCasa é moverJogador', () => {
        const mover = vi.fn();
        montar({ cena: CENA, moverJogador: mover });
        recebidos.at(-1).aoClicarCasa(3, 4);
        expect(mover).toHaveBeenCalledWith(3, 4);
    });
    it('alternar escuro recalcula o relevo', () => {
        const { rerender, getByTestId } = montar({ cena: CENA });
        expect(getByTestId('relevo').getAttribute('data-qtd')).toBe('3');
        rerender(<Tabuleiro3D mapSize={30} moverJogador={() => {}} mapUrl="" inspecionarToken={() => {}} tokens={[]} cena={CENA} escuro />);
        expect(getByTestId('relevo').getAttribute('data-qtd')).toBe('0');
    });
    it('rótulo mostra altitude "Nome ☁️ 9m"', () => {
        const { container } = montar({ cena: CENA, tokens: [{ nome: 'Alice', x: 1, y: 1, z: 9, cor: '#0f0' }] });
        expect(container.textContent).toContain('Alice ☁️ 9m');
    });
    it('z=0 sem altitude no rótulo', () => {
        const { container } = montar({ tokens: [{ nome: 'Alice', x: 1, y: 1, z: 0, cor: '#0f0' }] });
        expect(container.textContent).not.toContain('☁️');
    });
    it('vulto continua "?" mesmo com relevo', () => {
        const { container } = montar({ cena: CENA, escuro: true, tokens: [{ nome: 'Bruno', x: 1, y: 1, z: 9, cor: '#444', vulto: true }] });
        expect(container.textContent).toContain('?');
        expect(container.textContent).not.toContain('Bruno');
    });
    it('token com z inválido não quebra', () => {
        expect(() => montar({ cena: { escala: 'x' }, tokens: [{ nome: 'A', x: 1, y: 1, z: NaN, cor: '#0f0' }] })).not.toThrow();
    });
});
