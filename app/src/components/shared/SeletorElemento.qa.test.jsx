import React, { useState } from 'react';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import SeletorElemento from './SeletorElemento';
import { ELEMENTOS_SISTEMA } from '../../core/elementos';

const poder = { hierarquia: { poder: true, poderVertente: 'Elemental', poderElemento: 'fogo' } };
const escolha = vi.fn();
function Controlado({ ficha, inicial = 'fisico', elementos = ELEMENTOS_SISTEMA }) {
    const [v, setV] = useState(inicial);
    return <SeletorElemento elementos={elementos} valor={v} aoEscolher={(id) => { escolha(id); setV(id); }} ficha={ficha} />;
}
const todos = () => screen.getByRole('button', { name: /Todos \(\d+\)/ });
const atalhos = (c) => [...c.querySelectorAll('.seletor-elemento-linha .seletor-elemento-opcao')];
const busca = () => screen.getByLabelText('Buscar elemento');
const grade = (c) => [...c.querySelectorAll('.seletor-elemento-grade button')];

afterEach(() => { cleanup(); escolha.mockClear(); });

describe('SeletorElemento - recolhido', () => {
    it('mostra o escolhido e o inato da hierarquia, sem o painel', () => {
        const { container } = render(<Controlado ficha={poder} />);
        expect(atalhos(container).map(b => b.textContent)).toEqual(['⚔️ Cinético', '🔥 Fogo']);
        expect(container.querySelector('.seletor-elemento-painel')).toBeNull();
        expect(todos().textContent).toContain(`Todos (${ELEMENTOS_SISTEMA.length})`);
        expect(todos().getAttribute('aria-expanded')).toBe('false');
    });
    it('poder ativo elemental vira atalho; desligado ou nao elemental nao', () => {
        const ficha = { poderes: [
            { ativa: true, vertente: 'Elemental', elemento: 'Gelo' },
            { ativa: false, vertente: 'Elemental', elemento: 'raio' },
            { ativa: true, vertente: 'Fisica', elemento: 'terra' },
        ] };
        const { container } = render(<Controlado ficha={ficha} />);
        expect(atalhos(container).map(b => b.textContent)).toEqual(['⚔️ Cinético', '❄️ Gelo']);
    });
    it('escolhido igual ao inato nao se repete', () => {
        const { container } = render(<Controlado ficha={poder} inicial="fogo" />);
        expect(atalhos(container).map(b => b.textContent)).toEqual(['⚔️ Cinético', '🔥 Fogo']);
    });
    it('ordem fixa: neutro, inatos e o escolhido no fim; escolher um atalho nao reordena', () => {
        const { container } = render(<Controlado ficha={poder} inicial="gelo" />);
        expect(atalhos(container).map(b => b.textContent)).toEqual(['⚔️ Cinético', '🔥 Fogo', '❄️ Gelo']);
        fireEvent.click(screen.getByRole('button', { name: /Fogo/ }));
        expect(atalhos(container).map(b => b.textContent)).toEqual(['⚔️ Cinético', '🔥 Fogo']);
    });
    it('aria-pressed marca so o ativo, e acompanha o clique no atalho', () => {
        const { container } = render(<Controlado ficha={poder} />);
        expect(atalhos(container).map(b => b.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
        fireEvent.click(screen.getByRole('button', { name: /Fogo/ }));
        expect(escolha).toHaveBeenCalledWith('fogo');
        expect(screen.getByRole('button', { name: /Fogo/ }).getAttribute('aria-pressed')).toBe('true');
    });
    it('sem ficha, lista invalida e valor desconhecido nao quebram', () => {
        render(<SeletorElemento elementos={undefined} valor="x" aoEscolher={vi.fn()} ficha={null} />);
        expect(screen.getByText('nenhum')).toBeTruthy();
        expect(todos().textContent).toContain('Todos (0)');
    });
});

describe('SeletorElemento - painel', () => {
    it.each([['AGUA', 'Água'], ['vácuo', 'Vácuo'], ['eter', 'Éter'], ['  cineti ', 'Cinético']])('busca %j acha %s', (texto, nome) => {
        const { container } = render(<Controlado />);
        fireEvent.click(todos());
        fireEvent.change(busca(), { target: { value: texto } });
        expect(grade(container).some(b => b.textContent.includes(nome))).toBe(true);
        expect(grade(container).length).toBeLessThan(ELEMENTOS_SISTEMA.length);
    });
    it('abre com todos, escolhe, fecha e limpa a busca', () => {
        const { container } = render(<Controlado />);
        fireEvent.click(todos());
        expect(todos().getAttribute('aria-expanded')).toBe('true');
        expect(grade(container)).toHaveLength(ELEMENTOS_SISTEMA.length);
        fireEvent.change(busca(), { target: { value: 'gelo' } });
        fireEvent.click(within(container.querySelector('.seletor-elemento-grade')).getByRole('button', { name: /Gelo/ }));
        expect(escolha).toHaveBeenCalledWith('gelo');
        expect(container.querySelector('.seletor-elemento-painel')).toBeNull();
        fireEvent.click(todos());
        expect(busca().value).toBe('');
    });
    it('Esc na busca fecha sem escolher e devolve o foco ao botao Todos', () => {
        const { container } = render(<Controlado />);
        fireEvent.click(todos());
        fireEvent.keyDown(busca(), { key: 'Escape' });
        expect(container.querySelector('.seletor-elemento-painel')).toBeNull();
        expect(document.activeElement).toBe(todos());
        expect(escolha).not.toHaveBeenCalled();
    });
    it('sem resultado avisa', () => {
        render(<Controlado />);
        fireEvent.click(todos());
        fireEvent.change(busca(), { target: { value: 'zzzz' } });
        expect(screen.getByText('Nenhum elemento com esse nome.')).toBeTruthy();
    });
});
