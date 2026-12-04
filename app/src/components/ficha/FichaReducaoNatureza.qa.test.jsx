import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { FichaFormProvider } from './FichaFormContext';
import { FichaCondicoesEElementais } from './FichaSubComponents';
import useStore from '../../stores/useStore';
import { salvarFichaSilencioso } from '../../services/firebase-sync.js';
import { getPassosReducaoDano, aplicarReducoesSequenciais } from '../../core/reducaoDano';

vi.mock('../../services/firebase-sync.js', async (importOriginal) => ({ ...(await importOriginal()), salvarFichaSilencioso: vi.fn() }));

const base = useStore.getState();
const montar = (extra) => {
    useStore.setState({ meuNome: 'Ana', minhaFicha: { ...base.minhaFicha, reducoesDano: [], poderes: [], ...extra } });
    render(<FichaFormProvider><FichaCondicoesEElementais /></FichaFormProvider>);
};
const ficha = () => useStore.getState().minhaFicha;
const passa = (tipos) => aplicarReducoesSequenciais(1000, getPassosReducaoDano(ficha(), '', undefined, '', tipos)).final;
const guarda = { id: 'p', nome: 'Aura', ativa: true, efeitos: [{ atributo: 'reducao_dano', propriedade: 'base', valor: 30, nome: 'Guarda [1.0]' }] };
const placas = { id: 'r1', nome: 'Placas', percentual: 50, elemento: 'dano:cortante', elementos: ['dano:cortante'], tipo: 'passiva' };

beforeEach(() => { vi.clearAllMocks(); useStore.setState(base, true); });
afterEach(() => cleanup());

describe('Ficha - natureza das Reducoes', () => {
    it('mostra a Automatica deduzida e grava/apaga a escolha', () => {
        montar({ reducoesDano: [placas] });
        const sel = () => screen.getByText('Natureza', { selector: 'label' }).querySelector('select');
        expect(sel().value).toBe('');
        expect(sel().options[0].textContent).toBe('Automática (Física)');
        expect(passa(['cortante', 'lacerante'])).toBe(1000);
        fireEvent.change(sel(), { target: { value: 'energetica' } });
        expect(ficha().reducoesDano[0].natureza).toBe('energetica');
        expect(passa(['cortante', 'lacerante'])).toBe(500);
        expect(salvarFichaSilencioso).toHaveBeenCalled();
        fireEvent.change(sel(), { target: { value: '' } });
        expect('natureza' in ficha().reducoesDano[0]).toBe(false);
    });
    it('lista de efeitos so aparece quando ha efeito de reducao', () => {
        montar({});
        expect(screen.queryByText(/vindas de efeitos ligados/)).toBeNull();
    });
    it('natureza de efeito: grava com chave segura para o Firebase, afeta o golpe e "Outra" apaga', () => {
        montar({ poderes: [guarda] });
        const sel = () => screen.getByLabelText('Natureza de Guarda [1.0]');
        expect(sel().value).toBe('outra');
        expect(passa(['lacerante'])).toBe(700);
        fireEvent.change(sel(), { target: { value: 'fisica' } });
        expect(ficha().naturezaReducoes).toEqual({ 'guarda _1_0_': 'fisica' });
        expect(sel().value).toBe('fisica');
        expect(passa(['lacerante'])).toBe(1000);
        fireEvent.change(sel(), { target: { value: 'outra' } });
        expect(ficha().naturezaReducoes).toEqual({});
    });
    it('naturezaReducoes e tiposDano sobrevivem a carregar a ficha', () => {
        useStore.getState().carregarDadosFicha({
            naturezaReducoes: { guarda: 'fisica' }, reducoesDano: [{ ...placas, natureza: 'fisica' }],
            poderes: [{ id: 1, nome: 'x', tiposDano: ['cortante'] }], inventario: [{ id: 2, tipo: 'arma', tiposDano: ['magico'] }],
            ataquesElementais: [{ id: 3, tiposDano: ['necrotico'] }], combate: { ajusteGolpeTs: 99 },
        }, 'Ana');
        expect(ficha().naturezaReducoes).toEqual({ guarda: 'fisica' });
        expect(ficha().reducoesDano[0].natureza).toBe('fisica');
        expect(ficha().poderes[0].tiposDano).toEqual(['cortante']);
        expect(ficha().inventario[0].tiposDano).toEqual(['magico']);
        expect(ficha().ataquesElementais[0].tiposDano).toEqual(['necrotico']);
        expect(ficha().combate.ajusteGolpeTs).toBe(99);
    });
});
