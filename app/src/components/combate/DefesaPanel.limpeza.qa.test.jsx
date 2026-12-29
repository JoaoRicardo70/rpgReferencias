import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import DefesaPanel from './DefesaPanel';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn() }));
vi.mock('../../core/engine', async (importOriginal) => ({ ...(await importOriginal()), calcularCA: vi.fn((f, t, b) => 10 + b) }));

const VIDA = 200000000;
let ficha;
function montar(extra = {}) {
    const s = (v) => ({ base: v, atual: v, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' });
    ficha = {
        vida: s(VIDA), mana: s(1000000), aura: s(0), chakra: s(0), corpo: s(0), forca: s(0), destreza: s(0), inteligencia: s(0), sabedoria: s(0),
        energiaEsp: s(0), carisma: s(0), stamina: s(0), constituicao: s(0), ascensaoBase: 1, divisores: { vida: 0.0001 }, bio: {}, afinidades: {}, inventario: [], poderes: [], ...extra,
    };
    const state = { minhaFicha: ficha, meuNome: 'Eu', personagens: {}, feedCombate: [], divisorPoderMesa: 1, updateFicha: vi.fn((cb) => cb(ficha)), setAbaAtiva: vi.fn(), cenario: { zonas: [] } };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    return render(<DefesaPanel />);
}
const feed = () => enviarParaFeed.mock.calls.at(-1)[0];
const mudar = (el, value) => fireEvent.change(el, { target: { value } });
beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true); });
afterEach(() => cleanup());

describe('Defesa - limpeza', () => {
    it('seletor do elemento recebido muda a escolha', () => {
        montar();
        expect(screen.getByText('Elemento recebido:')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: /Todos \(/ }));
        expect(screen.getByLabelText('Buscar elemento recebido')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: /Fogo$/ }));
        expect(screen.getByRole('button', { name: /Fogo$/ }).getAttribute('aria-pressed')).toBe('true');
    });
    it('elemento inato aparece como atalho (minhaFicha exposta pelo contexto)', () => {
        montar({ hierarquia: { poder: true, poderVertente: 'Elemental', poderElemento: 'fogo' } });
        expect(screen.getByRole('button', { name: /Fogo/ })).toBeTruthy();
    });
    it('SUBTRAIR HP reduz a vida e anuncia', () => {
        montar();
        mudar(screen.getByLabelText('Valor do Dano Bruto'), '1000');
        fireEvent.click(screen.getByRole('button', { name: 'SUBTRAIR HP' }));
        expect(ficha.vida.atual).toBeLessThan(VIDA);
        expect(enviarParaFeed).toHaveBeenCalled();
    });
    it('SUBTRAIR HP sem valor alerta', () => {
        montar();
        fireEvent.click(screen.getByRole('button', { name: 'SUBTRAIR HP' }));
        expect(window.alert).toHaveBeenCalled();
        expect(ficha.vida.atual).toBe(VIDA);
    });
    it.each([['DECLARAR ESQUIVA', 0, 'evasiva'], ['DECLARAR BLOQUEIO', 1, 'resistencia']])('%s usa os quatro campos', (botao, i, tipo) => {
        montar();
        mudar(screen.getAllByLabelText('Dados (+)')[i], '2');
        mudar(screen.getAllByLabelText('Faces (d)')[i], '1');
        mudar(screen.getAllByLabelText('Proficiência')[i], '3');
        mudar(screen.getAllByLabelText('Bónus Fixo')[i], '5');
        fireEvent.click(screen.getByRole('button', { name: botao }));
        expect(feed()).toMatchObject({ tipo, total: 20 });
    });
    it('ATIVAR ESCUDO usa energia, dreno e multiplicador', () => {
        montar();
        mudar(screen.getByLabelText('Energia'), 'mana');
        mudar(screen.getByLabelText('% Dreno'), '10');
        mudar(screen.getByLabelText('Multiplicador'), '2');
        fireEvent.click(screen.getByRole('button', { name: 'ATIVAR ESCUDO' }));
        expect(feed().tipo).toBe('escudo');
        expect(ficha.mana.atual).toBeLessThan(1000000);
    });
});
