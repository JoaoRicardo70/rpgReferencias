import React from 'react';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import SeletorFormaArma from './SeletorFormaArma';
import { FichaAlvoProvider } from '../Ficha Def/FichaAlvoContext';
import useStore from '../../stores/useStore';
import * as sync from '../../services/firebase-sync';

vi.mock('../../stores/useStore', async (importOriginal) => ({ ...(await importOriginal()), default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFichaAlvoImediato: vi.fn(), salvarFirebaseImediato: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
}));

const ficha = (formas = [{ id: 'io', nome: 'Io-iôs', dano: '2d4', armaTipo: 'chicote' }, { id: 'k', nome: 'Katana' }]) => ({
    armaEspiritual: { nome: 'Lamina', acessoArma: true, equipada: true, armaTipo: 'espada', danoBase: '1d6', formasArma: formas },
    poderes: [{ id: 'p', nome: 'Corte', ativa: true, requisitos: [{ tipo: 'armaTipo', valores: ['espada'] }] }],
    inventario: [], ataquesElementais: [],
});
let state;
function montar({ bloqueado = false, alvo = false, minha = ficha(), outro = ficha() } = {}) {
    state = {
        meuNome: 'Heroi', isMestre: true, minhaFicha: minha, personagens: { Vilao: outro },
        updateFicha: vi.fn((cb) => cb(state.minhaFicha)), updateFichaAlvo: vi.fn((n, cb) => cb(state.personagens[n])),
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    const el = <SeletorFormaArma ficha={alvo ? outro : minha} bloqueado={bloqueado} />;
    return render(alvo ? <FichaAlvoProvider nome="Vilao">{el}</FichaAlvoProvider> : el);
}
beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('SeletorFormaArma', () => {
    it('some sem formas', () => {
        expect(montar({ minha: ficha([]) }).container.innerHTML).toBe('');
    });
    it('lista as formas com o dano', () => {
        const textos = [...montar().container.querySelectorAll('option')].map(o => o.textContent);
        expect(textos).toEqual(['Como ela é', 'Io-iôs (2d4)', 'Katana']);
    });
    it('troca, desliga o que dependia do tipo antigo e salva', () => {
        const r = montar();
        fireEvent.change(r.container.querySelector('select'), { target: { value: 'io' } });
        expect(state.minhaFicha.armaEspiritual.formaArmaId).toBe('io');
        expect(state.minhaFicha.poderes[0].ativa).toBe(false);
        expect(sync.salvarFichaSilencioso).toHaveBeenCalledTimes(1);
    });
    it('bloqueado desabilita e explica', () => {
        const s = montar({ bloqueado: true }).container.querySelector('select');
        expect(s.disabled).toBe(true);
        expect(s.title).toContain('travou');
    });
    it('no FichaAlvoProvider grava na ficha do alvo, não na do Mestre', () => {
        const r = montar({ alvo: true });
        fireEvent.change(r.container.querySelector('select'), { target: { value: 'k' } });
        expect(state.personagens.Vilao.armaEspiritual.formaArmaId).toBe('k');
        expect(state.minhaFicha.armaEspiritual.formaArmaId).toBeUndefined();
        expect(state.updateFicha).not.toHaveBeenCalled();
        expect(sync.salvarFichaAlvoSilencioso).toHaveBeenCalledWith('Vilao');
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
    });
});
