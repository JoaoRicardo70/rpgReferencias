import React from 'react';
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-config', () => ({ db: {} }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
}));
vi.mock('../../services/registro-sync', () => ({ salvarModelo: vi.fn() }));
// Estes testes olham só o 1º pacote (Elementos); os outros têm o próprio teste (PacotesTecnicas.varios.qa.test.jsx).
vi.mock('../../core/pacotesTecnicas', async (importar) => {
    const real = await importar();
    return { ...real, PACOTES_TECNICAS: [real.PACOTES_TECNICAS[0]] };
});

import PacotesTecnicas from './PacotesTecnicas';
import useStore from '../../stores/useStore';
import { salvarModelo } from '../../services/registro-sync';
import { PACOTES_TECNICAS, tecnicasDoPacote, itemParaModelo } from '../../core/pacotesTecnicas';
import { montarModelo } from '../../core/modelosCapacidade';

const tecnicas = tecnicasDoPacote(PACOTES_TECNICAS[0]);
const emDia = tecnicas.reduce((mapa, t, i) => {
    const m = montarModelo({ item: itemParaModelo(t), tipo: 'tecnica', modelos: mapa, agora: 1000 + i });
    return { ...mapa, [m.modelo.id]: m.modelo };
}, {});
const velhos = (n) => {
    const mapa = { ...emDia };
    Object.values(emDia).slice(0, n).forEach((m) => { mapa[m.id] = { ...m, item: { ...m.item, custoValor: 999 } }; });
    return mapa;
};
const nomesVelhos = (mapa) => Object.values(mapa).filter(m => m.item.custoValor === 999).map(m => m.item.nome);
const botao = () => screen.queryByRole('button', { name: /Atualizar \d+ modelo/ });
const status = () => screen.getByRole('status').textContent;

let confirmar;
beforeEach(() => {
    vi.clearAllMocks();
    salvarModelo.mockResolvedValue(true);
    confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true);
    useStore.setState({ isMestre: true, meuNome: 'Narrador', minhaFicha: { ataquesElementais: [] }, personagens: {} });
});
afterEach(() => { cleanup(); confirmar.mockRestore(); });

describe('PacotesTecnicas - atualizar modelos', () => {
    it('sem botão quando tudo está em dia ou não há modelos', () => {
        render(<PacotesTecnicas modelos={emDia} carregado />);
        expect(botao()).toBeNull();
        cleanup();
        render(<PacotesTecnicas modelos={{}} carregado />);
        expect(botao()).toBeNull();
    });
    it('sem botão enquanto não carregou', () => {
        render(<PacotesTecnicas modelos={velhos(2)} />);
        expect(botao()).toBeNull();
    });
    it('singular e plural no rótulo', () => {
        render(<PacotesTecnicas modelos={velhos(1)} carregado />);
        expect(botao().textContent).toBe('♻️ Atualizar 1 modelo do pacote');
        cleanup();
        render(<PacotesTecnicas modelos={velhos(3)} carregado />);
        expect(botao().textContent).toBe('♻️ Atualizar 3 modelos do pacote');
    });
    it('a confirmação lista os nomes; cancelar não grava nada', async () => {
        const mapa = velhos(3);
        confirmar.mockReturnValue(false);
        render(<PacotesTecnicas modelos={mapa} carregado />);
        await act(async () => { fireEvent.click(botao()); });
        expect(confirmar).toHaveBeenCalledTimes(1);
        const texto = confirmar.mock.calls[0][0];
        for (const n of nomesVelhos(mapa)) expect(texto).toContain(n);
        expect(salvarModelo).not.toHaveBeenCalled();
        expect(screen.queryByRole('status')).toBeNull();
        expect(botao().disabled).toBe(false);
    });
    it('mais de 15: lista 15 e resume o resto', async () => {
        confirmar.mockReturnValue(false);
        render(<PacotesTecnicas modelos={velhos(18)} carregado />);
        await act(async () => { fireEvent.click(botao()); });
        expect(confirmar.mock.calls[0][0]).toContain('e mais 3');
    });
    it('confirmar grava uma vez cada desatualizado, com o mesmo id e a versão do pacote', async () => {
        const mapa = velhos(3);
        const ids = Object.values(mapa).filter(m => m.item.custoValor === 999).map(m => m.id);
        render(<PacotesTecnicas modelos={mapa} carregado />);
        fireEvent.click(botao());
        await waitFor(() => expect(status()).toBe('✔ 3 modelos atualizados.'));
        expect(salvarModelo).toHaveBeenCalledTimes(3);
        const gravados = salvarModelo.mock.calls.map(([m]) => m);
        expect(gravados.map(m => m.id).sort()).toEqual([...ids].sort());
        for (const m of gravados) expect(m.item).toEqual(emDia[m.id].item);
    });
    it('grava em sequência e a trava segura o duplo clique', async () => {
        let soltar;
        salvarModelo.mockImplementationOnce(() => new Promise((r) => { soltar = r; }));
        render(<PacotesTecnicas modelos={velhos(3)} carregado />);
        const b = botao();
        fireEvent.click(b);
        fireEvent.click(b);
        expect(salvarModelo).toHaveBeenCalledTimes(1);
        expect(b.disabled).toBe(true);
        await act(async () => { soltar(true); });
        await waitFor(() => expect(status()).toContain('✔ 3'));
        expect(salvarModelo).toHaveBeenCalledTimes(3);
        expect(confirmar).toHaveBeenCalledTimes(1);
    });
    it.each([[0], [1]])('falha depois de %i gravações para e mostra "Atualizei N de M"', async (ok) => {
        for (let i = 0; i < ok; i++) salvarModelo.mockResolvedValueOnce(true);
        salvarModelo.mockResolvedValueOnce(false);
        render(<PacotesTecnicas modelos={velhos(3)} carregado />);
        fireEvent.click(botao());
        await waitFor(() => expect(status()).toContain(`Atualizei ${ok} de 3.`));
        expect(status()).toContain('Não consegui gravar');
        expect(salvarModelo).toHaveBeenCalledTimes(ok + 1);
        expect(botao().disabled).toBe(false);
    });
});
