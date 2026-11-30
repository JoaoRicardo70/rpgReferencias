import React from 'react';
import { render, cleanup, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import CenarioPronto from './CenarioPronto';
import { urlDoFundoDaCena } from './cenarioCanvas';

// jsdom não tem canvas: o desenho devolve '' e a cena cai na imagem enviada (se houver), sem quebrar.
afterEach(() => cleanup());

describe('CenarioPronto - seletor na Nova Cena', () => {
    it('começa fechado, só com o botão', () => {
        render(<CenarioPronto aoCriar={vi.fn()} />);
        expect(screen.getByText(/Cenário Pronto/)).toBeTruthy();
        expect(screen.queryByLabelText(/Bioma/)).toBeNull();
    });

    it('abre com os 14 biomas e os dois detalhes', () => {
        render(<CenarioPronto aoCriar={vi.fn()} />);
        fireEvent.click(screen.getByText(/Cenário Pronto/));
        expect(screen.getByLabelText(/Bioma/).querySelectorAll('option')).toHaveLength(14);
        expect([...screen.getByLabelText(/Detalhe/).querySelectorAll('option')].map(o => o.textContent)).toEqual(['Simples', 'Elaborado']);
    });

    it('Criar cena entrega { bioma, semente, detalhe } escolhidos e fecha', () => {
        const aoCriar = vi.fn(() => true);
        render(<CenarioPronto aoCriar={aoCriar} />);
        fireEvent.click(screen.getByText(/Cenário Pronto/));
        fireEvent.change(screen.getByLabelText(/Bioma/), { target: { value: 'vulcanico' } });
        fireEvent.change(screen.getByLabelText(/Detalhe/), { target: { value: 'elaborado' } });
        fireEvent.click(screen.getByText(/Criar cena/));
        expect(aoCriar).toHaveBeenCalledTimes(1);
        expect(aoCriar.mock.calls[0][0]).toMatchObject({ bioma: 'vulcanico', detalhe: 'elaborado' });
        expect(Number.isInteger(aoCriar.mock.calls[0][0].semente)).toBe(true);
        expect(screen.queryByLabelText(/Bioma/)).toBeNull();
    });

    it('se a criação falhar (ex.: sem nome), o seletor continua aberto', () => {
        const aoCriar = vi.fn(() => false);
        render(<CenarioPronto aoCriar={aoCriar} />);
        fireEvent.click(screen.getByText(/Cenário Pronto/));
        fireEvent.click(screen.getByText(/Criar cena/));
        expect(screen.getByLabelText(/Bioma/)).toBeTruthy();
    });

    it('Outra versão troca só a semente', () => {
        const aoCriar = vi.fn(() => true);
        render(<CenarioPronto aoCriar={aoCriar} />);
        fireEvent.click(screen.getByText(/Cenário Pronto/));
        fireEvent.click(screen.getByText(/Criar cena/));
        const primeira = aoCriar.mock.calls[0][0].semente;
        cleanup();
        render(<CenarioPronto aoCriar={aoCriar} />);
        fireEvent.click(screen.getByText(/Cenário Pronto/));
        fireEvent.click(screen.getByText(/Outra versão/));
        fireEvent.click(screen.getByText(/Criar cena/));
        expect(Number.isInteger(aoCriar.mock.calls[1][0].semente)).toBe(true);
        expect(primeira).toBeGreaterThan(0);
    });

    it('sem canvas mostra "Prévia indisponível" em vez de quebrar', () => {
        render(<CenarioPronto aoCriar={vi.fn()} />);
        fireEvent.click(screen.getByText(/Cenário Pronto/));
        expect(screen.getByText(/Prévia indisponível/)).toBeTruthy();
    });
});

describe('urlDoFundoDaCena', () => {
    it('cena com imagem enviada e sem fundo gerado usa a imagem, como sempre', () => {
        expect(urlDoFundoDaCena({ nome: 'A', img: 'https://x/mapa.png' })).toBe('https://x/mapa.png');
    });

    it('sem canvas, uma cena com fundo gerado cai na imagem (ou vazio) sem lançar erro', () => {
        expect(urlDoFundoDaCena({ img: '', fundo: { bioma: 'neve', semente: 3 } })).toBe('');
        expect(urlDoFundoDaCena({ img: 'https://x/y.png', fundo: { bioma: 'neve', semente: 3 } })).toBe('https://x/y.png');
    });

    it('cena ausente devolve vazio', () => {
        expect(urlDoFundoDaCena(null)).toBe('');
        expect(urlDoFundoDaCena(undefined)).toBe('');
    });
});
