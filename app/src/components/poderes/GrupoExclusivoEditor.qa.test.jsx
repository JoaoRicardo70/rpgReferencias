import React from 'react';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import GrupoExclusivoEditor from './GrupoExclusivoEditor';
import { FichaAlvoProvider } from '../Ficha Def/FichaAlvoContext';
import useStore from '../../stores/useStore';
import * as sync from '../../services/firebase-sync';

vi.mock('../../stores/useStore', async (importOriginal) => ({ ...(await importOriginal()), default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFichaAlvoImediato: vi.fn(), salvarFirebaseImediato: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(), enviarParaFeed: vi.fn(),
}));

let state;
const P = (id, extra = {}) => ({ id, nome: `Poder ${id}`, ativa: false, ...extra });
function montar(poderes, { alvo, poderesAlvo, idx = 0 } = {}) {
    state = {
        meuNome: 'Heroi', isMestre: true, minhaFicha: { poderes }, personagens: { Vilao: { poderes: poderesAlvo || [] } },
        updateFicha: vi.fn((cb) => cb(state.minhaFicha)), updateFichaAlvo: vi.fn((n, cb) => cb(state.personagens[n])),
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    const poder = (alvo ? poderesAlvo : poderes)[idx];
    const el = <GrupoExclusivoEditor poder={poder} />;
    return render(alvo ? <FichaAlvoProvider nome={alvo}>{el}</FichaAlvoProvider> : el);
}
const salvarCom = (r, texto) => {
    fireEvent.click(r.container.querySelector('button.hab-titulo'));
    fireEvent.change(r.getByLabelText(/Nome do grupo/), { target: { value: texto } });
    fireEvent.click(r.getByText('Salvar'));
};
beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('GrupoExclusivoEditor', () => {
    it('não aparece para uso direto nem sem poder', () => {
        expect(montar([P(1, { uso: 'direto' })]).container.innerHTML).toBe('');
    });
    it('grava o grupo normalizado e salva', () => {
        const r = montar([P(1)]);
        salvarCom(r, '  Meus   Espíritos ');
        expect(state.minhaFicha.poderes[0].grupoExclusivo).toBe('Meus Espíritos');
        expect(sync.salvarFichaSilencioso).toHaveBeenCalledTimes(1);
    });
    it('entrar no grupo estando ligado desliga os outros, sem bloqueio pós-uso', () => {
        const r = montar([P(1, { ativa: true }), P(2, { ativa: true, grupoExclusivo: 'espiritos', bloqueioDepois: { turnos: 2, energias: ['mana'] } })]);
        salvarCom(r, 'Espíritos');
        expect(state.minhaFicha.poderes.map(p => p.ativa)).toEqual([true, false]);
        expect(state.minhaFicha.combate?.bloqueios).toBeUndefined();
    });
    it('entrar no grupo desligado não desliga ninguém', () => {
        const r = montar([P(1), P(2, { ativa: true, grupoExclusivo: 'Espíritos' })]);
        salvarCom(r, 'Espíritos');
        expect(state.minhaFicha.poderes[1].ativa).toBe(true);
    });
    it('tirar do grupo apaga o campo; cancelar não grava', () => {
        const r = montar([P(1, { grupoExclusivo: 'Posturas' }), P(2, { grupoExclusivo: 'Posturas' })]);
        expect(r.container.textContent).toContain('Grupo Posturas: troca com Poder 2');
        fireEvent.click(r.container.querySelector('button.hab-titulo'));
        fireEvent.click(r.getByText('Cancelar'));
        expect(state.updateFicha).not.toHaveBeenCalled();
        fireEvent.click(r.container.querySelector('button.hab-titulo'));
        fireEvent.click(r.getByText('Tirar do grupo'));
        expect('grupoExclusivo' in state.minhaFicha.poderes[0]).toBe(false);
    });
    it('dentro do FichaAlvoProvider grava só na ficha do alvo', () => {
        const r = montar([P(1)], { alvo: 'Vilao', poderesAlvo: [P(1)] });
        salvarCom(r, 'Posturas');
        expect(state.personagens.Vilao.poderes[0].grupoExclusivo).toBe('Posturas');
        expect(state.minhaFicha.poderes[0].grupoExclusivo).toBeUndefined();
        expect(sync.salvarFichaAlvoSilencioso).toHaveBeenCalledWith('Vilao');
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
    });
});
