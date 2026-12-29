import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import VantagensElementaisPainel from './VantagensElementaisPainel';
import useStore from '../../stores/useStore';
import { salvarCenarioCompleto } from '../../services/firebase-sync';

// QA - Painel do Mestre: elementos da Cena e "em volta" nos Detectados.
vi.mock('../../services/firebase-sync', async (o) => ({ ...(await o()), salvarCenarioCompleto: vi.fn() }));

const base = useStore.getState();
const pos = { x: 0, y: 0, z: 0, cenaId: 'c1' };
const zona = { id: 1, nome: 'Zona de Vilao (fogo)', x: 0, y: 0, z: 0, raio: 2, cenaId: 'c1' };
const preparar = (cenario = {}, extra = {}) => useStore.setState({
    isMestre: true, meuNome: 'Mestre', minhaFicha: { poderes: [] }, adicionarAviso: vi.fn(),
    personagens: { Goblin: { isNPC: true, poderes: [], posicao: pos } },
    cenario: { ativa: 'c1', zonas: [], lista: { c1: { nome: 'Porto', escala: 3, img: 'x.png' }, c2: { nome: 'Gruta' } }, logias: { Goblin: ['raio'] }, ...cenario }, ...extra,
});
const cen = () => useStore.getState().cenario;
const por = (id) => fireEvent.change(screen.getByLabelText('Pôr um elemento na Cena'), { target: { value: id } });
const detectados = () => screen.queryByLabelText('Detectados nas fichas')?.textContent || '';

beforeEach(() => {
    vi.clearAllMocks(); useStore.setState(base, true);
    salvarCenarioCompleto.mockImplementation((c) => { useStore.getState().setCenario(c); return Promise.resolve(true); });
});
afterEach(() => cleanup());

describe('VantagensElementaisPainel: Cena', () => {
    it('não-Mestre não vê', () => {
        preparar({}, { isMestre: false });
        expect(render(<VantagensElementaisPainel />).container.innerHTML).toBe('');
    });
    it('põe e tira sem apagar outros campos', () => {
        preparar();
        render(<VantagensElementaisPainel />);
        por('agua');
        por('raio');
        expect(cen().lista.c1).toEqual({ nome: 'Porto', escala: 3, img: 'x.png', elementos: ['agua', 'raio'] });
        expect(cen().lista.c2).toEqual({ nome: 'Gruta' });
        expect(cen().logias).toEqual({ Goblin: ['raio'] });
        fireEvent.click(screen.getByRole('button', { name: 'Tirar Água da Cena' }));
        expect(cen().lista.c1.elementos).toEqual(['raio']);
        expect(cen().lista.c1.img).toBe('x.png');
    });
    it('Cena sem lista cria a entrada; lista do Firebase como objeto', () => {
        preparar({ lista: { c1: { nome: 'Porto', elementos: { 0: 'agua' } } } });
        render(<VantagensElementaisPainel />);
        por('terra');
        expect(cen().lista.c1.elementos).toEqual(['agua', 'terra']);
        cleanup();
        useStore.setState({ cenario: {} });
        render(<VantagensElementaisPainel />);
        por('fogo');
        expect(cen().lista.default.elementos).toEqual(['fogo']);
    });
    it('Detectados mostra "em volta" da Zona e não lista só a Cena', () => {
        preparar({ zonas: [zona] });
        render(<VantagensElementaisPainel />);
        expect(detectados()).toContain('Goblin: Fogo (em volta, Zona de Vilao (fogo))');
        cleanup();
        preparar({ lista: { c1: { elementos: ['agua'] } } });
        render(<VantagensElementaisPainel />);
        expect(detectados()).toBe('');
    });
});
