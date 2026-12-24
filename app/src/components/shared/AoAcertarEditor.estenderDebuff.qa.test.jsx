import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import AoAcertarEditor from './AoAcertarEditor';
import useStore from '../../stores/useStore';

// QA - editor Ao acertar > "Prolonga os debuffs do alvo (turnos)": sem seletor de modo, valor em turnos, limites, so em critico, troca de tipo.
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()), salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
}));

const lista = () => useStore.getState().minhaFicha.poderes[0].aoAcertar;
const tipo = (v) => fireEvent.change(screen.getByLabelText('O que acontece'), { target: { value: v } });
const digitar = (rotulo, v) => { const c = screen.getByLabelText(rotulo); fireEvent.change(c, { target: { value: v } }); fireEvent.blur(c); };

beforeEach(() => {
    vi.clearAllMocks();
    useStore.setState({
        meuNome: 'Heroi',
        minhaFicha: { ...useStore.getState().minhaFicha, poderes: [{ id: 'p1', nome: 'Golpe' }], ataquesElementais: [], inventario: [] },
        personagens: {},
    });
    render(<AoAcertarEditor colecao="poderes" itemId="p1" />);
    fireEvent.click(screen.getByRole('button', { name: /💚/ }));
    fireEvent.click(screen.getByText('+ Ao acertar'));
});
afterEach(() => cleanup());

describe('AoAcertarEditor: estenderDebuffAlvo', () => {
    it('o tipo aparece nas opcoes com o rotulo certo', () => {
        const opcoes = [...screen.getByLabelText('O que acontece').querySelectorAll('option')].map(o => [o.value, o.textContent]);
        expect(opcoes).toContainEqual(['estenderDebuffAlvo', '⏳ Prolonga os debuffs do alvo (turnos)']);
    });
    it('ao escolher o tipo novo: some o seletor de modo e fica so o valor', () => {
        expect(screen.getByLabelText('Como o valor é medido')).toBeTruthy(); // tipo padrao (curar atacante) tem o seletor
        tipo('estenderDebuffAlvo');
        expect(screen.queryByLabelText('Como o valor é medido')).toBeNull();
        expect(screen.getByLabelText('Valor')).toBeTruthy();
        expect(lista()[0].tipo).toBe('estenderDebuffAlvo');
    });
    it('a dica do campo fala em turnos', () => {
        tipo('estenderDebuffAlvo');
        expect(screen.getByLabelText('Valor').getAttribute('title')).toContain('turnos');
    });
    it('digitar valor grava em turnos (modo fixo)', () => {
        tipo('estenderDebuffAlvo');
        digitar('Valor', '3');
        expect(lista()[0]).toMatchObject({ tipo: 'estenderDebuffAlvo', modo: 'fixo', valor: 3 });
    });
    it('valor acima do limite fica em 20', () => {
        tipo('estenderDebuffAlvo');
        digitar('Valor', '500');
        expect(lista()[0].valor).toBe(20);
    });
    it('valor fracionado vira inteiro (para baixo)', () => {
        tipo('estenderDebuffAlvo');
        digitar('Valor', '2.9');
        expect(lista()[0].valor).toBe(2);
    });
    it.each(['0', '-3', 'abc'])('valor invalido %s: o efeito invalido e descartado ao confirmar (nunca fica salvo com valor < 1)', (v) => {
        tipo('estenderDebuffAlvo');
        digitar('Valor', v);
        (lista() || []).filter(e => e.tipo === 'estenderDebuffAlvo').forEach(e => expect(e.valor).toBeGreaterThanOrEqual(1));
        expect((lista() || []).length).toBe(0);
    });
    it('"so em critico" marca apenasCritico', () => {
        tipo('estenderDebuffAlvo');
        digitar('Valor', '2');
        fireEvent.click(screen.getByLabelText(/só em crítico/));
        expect(lista()[0].apenasCritico).toBe(true);
    });
    it('trocar de volta para outro tipo traz o seletor de modo de novo', () => {
        tipo('estenderDebuffAlvo');
        tipo('curarAtacante');
        expect(screen.getByLabelText('Como o valor é medido')).toBeTruthy();
    });
    it('remover apaga o efeito', () => {
        tipo('estenderDebuffAlvo');
        fireEvent.click(screen.getByLabelText('Remover efeito ao acertar'));
        expect(lista() || []).toHaveLength(0);
    });
});
