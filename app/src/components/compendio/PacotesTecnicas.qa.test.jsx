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

// Os pacotes de PODERES (core/pacotesPoderes.js) têm o próprio teste (PacotesPoderes.qa.test.jsx): aqui ficam de fora.
vi.mock('../../core/pacotesPoderes', async (importar) => ({ ...(await importar()), PACOTES_PODERES: [] }));
import PacotesTecnicas from './PacotesTecnicas';
import useStore from '../../stores/useStore';
import { salvarModelo } from '../../services/registro-sync';
import { salvarFichaSilencioso, salvarFichaAlvoSilencioso, iniciarSincronizacaoFichaAlvo, pararSincronizacaoFichaAlvo } from '../../services/firebase-sync';
import { PACOTES_TECNICAS, tecnicasDoPacote } from '../../core/pacotesTecnicas';

const tecnicas = tecnicasDoPacote(PACOTES_TECNICAS[0]);
const todosModelos = Object.fromEntries(tecnicas.map((t, i) => [`mod_${i}`, { id: `mod_${i}`, tipo: 'tecnica', item: { nome: t.nome } }]));
const botaoAdd = () => screen.getByRole('button', { name: /Grimório Supremo/ });
const seletor = () => screen.getByLabelText('Entregar Elementos do Natsu para');
const escolher = (value) => fireEvent.change(seletor(), { target: { value } });
const botaoEntregar = () => screen.getByRole('button', { name: /Entregar|Já tem todas/ });
const status = () => screen.getByRole('status').textContent;

const originalUpdateAlvo = useStore.getState().updateFichaAlvo;
beforeEach(() => {
    vi.clearAllMocks();
    salvarModelo.mockResolvedValue(true);
    useStore.setState({
        isMestre: true, meuNome: 'Narrador', minhaFicha: { ataquesElementais: [] }, updateFichaAlvo: originalUpdateAlvo,
        personagens: { Aluno: { ataquesElementais: [] }, Cheio: { ataquesElementais: tecnicas }, Capanga: { isNPC: true } },
    });
});
afterEach(() => cleanup());

describe('PacotesTecnicas - acesso e estados do botão', () => {
    it.each([false, undefined, null])('escondido para quem não é Mestre (isMestre=%s)', (isMestre) => {
        useStore.setState({ isMestre });
        const { container } = render(<PacotesTecnicas modelos={{}} carregado />);
        expect(container.firstChild).toBeNull();
    });
    it('desabilitado com "Lendo o Grimório Supremo..." enquanto não carregou (padrão)', () => {
        render(<PacotesTecnicas modelos={{}} />);
        const b = screen.getByRole('button', { name: 'Lendo o Grimório Supremo...' });
        expect(b.disabled).toBe(true);
        fireEvent.click(b);
        expect(salvarModelo).not.toHaveBeenCalled();
    });
    it('quando todas já são modelos, mostra ✔ e desabilita', () => {
        render(<PacotesTecnicas modelos={todosModelos} carregado />);
        expect(screen.getByRole('button', { name: '✔ Todas já estão no Grimório Supremo' }).disabled).toBe(true);
    });
    it('oferece só as que faltam', () => {
        render(<PacotesTecnicas modelos={{ mod_0: todosModelos.mod_0 }} carregado />);
        expect(botaoAdd().textContent).toBe('📐 Adicionar 107 ao Grimório Supremo');
    });
});

describe('PacotesTecnicas - adicionar modelos', () => {
    it('grava 108 modelos de técnica e mostra o sucesso', async () => {
        render(<PacotesTecnicas modelos={{}} carregado />);
        expect(botaoAdd().textContent).toBe('📐 Adicionar 108 ao Grimório Supremo');
        fireEvent.click(botaoAdd());
        await waitFor(() => expect(status()).toBe('✔ 108 técnicas no Grimório Supremo, como modelos (📐).'));
        expect(salvarModelo).toHaveBeenCalledTimes(108);
        expect(salvarModelo.mock.calls.every(([m]) => m.tipo === 'tecnica')).toBe(true);
        expect(new Set(salvarModelo.mock.calls.map(([m]) => m.id)).size).toBe(108);
    });
    it('duplo clique não grava duas vezes', async () => {
        render(<PacotesTecnicas modelos={{}} carregado />);
        const b = botaoAdd();
        fireEvent.click(b);
        fireEvent.click(b);
        await waitFor(() => expect(status()).toContain('✔ 108'));
        expect(salvarModelo).toHaveBeenCalledTimes(108);
    });
    it('falha ao salvar para a sequência com "Parei em N de 108" e permite continuar', async () => {
        for (let i = 0; i < 3; i++) salvarModelo.mockResolvedValueOnce(true);
        salvarModelo.mockResolvedValueOnce(false);
        render(<PacotesTecnicas modelos={{}} carregado />);
        fireEvent.click(botaoAdd());
        await waitFor(() => expect(status()).toContain('Parei em 3 de 108.'));
        expect(status()).toContain('Não consegui gravar');
        expect(salvarModelo).toHaveBeenCalledTimes(4);
        expect(botaoAdd().disabled).toBe(false);
    });
});

describe('PacotesTecnicas - entregar', () => {
    it('lista jogadores antes dos NPCs, inclusive o próprio Mestre; botão desabilitado sem escolha', () => {
        render(<PacotesTecnicas modelos={{}} carregado />);
        expect([...seletor().options].map(o => o.value)).toEqual(['', 'Aluno', 'Cheio', 'Narrador', 'Capanga']);
        expect(botaoEntregar().disabled).toBe(true);
    });
    it('outro personagem: usa updateFichaAlvo + salvarFichaAlvoSilencioso', async () => {
        const espiao = vi.fn(originalUpdateAlvo);
        useStore.setState({ updateFichaAlvo: espiao });
        render(<PacotesTecnicas modelos={{}} carregado />);
        escolher('Aluno');
        expect(botaoEntregar().textContent).toBe('🎁 Entregar 108');
        fireEvent.click(botaoEntregar());
        expect(espiao).toHaveBeenCalledWith('Aluno', expect.any(Function));
        expect(useStore.getState().personagens.Aluno.ataquesElementais).toHaveLength(108);
        expect(salvarFichaAlvoSilencioso).toHaveBeenCalledWith('Aluno');
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(status()).toBe('✔ 108 técnicas no Grimório de Aluno, cada uma no capítulo do seu elemento.');
        await waitFor(() => expect(botaoEntregar().textContent).toBe('✔ Já tem todas'));
    });
    it('sincronização inicia ao escolher, para ao trocar e ao desmontar', () => {
        const { unmount } = render(<PacotesTecnicas modelos={{}} carregado />);
        escolher('Aluno');
        expect(iniciarSincronizacaoFichaAlvo).toHaveBeenLastCalledWith('Aluno');
        expect(pararSincronizacaoFichaAlvo).not.toHaveBeenCalled();
        escolher('Capanga');
        expect(pararSincronizacaoFichaAlvo).toHaveBeenLastCalledWith('Aluno');
        expect(iniciarSincronizacaoFichaAlvo).toHaveBeenLastCalledWith('Capanga');
        unmount();
        expect(pararSincronizacaoFichaAlvo).toHaveBeenLastCalledWith('Capanga');
        expect(iniciarSincronizacaoFichaAlvo).toHaveBeenCalledTimes(2);
        expect(pararSincronizacaoFichaAlvo).toHaveBeenCalledTimes(2);
    });
    it('ficha do próprio Mestre: salvarFichaSilencioso, sem sincronização de alvo', () => {
        render(<PacotesTecnicas modelos={{}} carregado />);
        escolher('Narrador');
        fireEvent.click(botaoEntregar());
        expect(useStore.getState().minhaFicha.ataquesElementais).toHaveLength(108);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(salvarFichaAlvoSilencioso).not.toHaveBeenCalled();
        expect(iniciarSincronizacaoFichaAlvo).not.toHaveBeenCalled();
    });
    it('quem já tem todas: "✔ Já tem todas" desabilitado', () => {
        render(<PacotesTecnicas modelos={{}} carregado />);
        escolher('Cheio');
        expect(botaoEntregar().textContent).toBe('✔ Já tem todas');
        expect(botaoEntregar().disabled).toBe(true);
    });
    it('updateFichaAlvo devolvendo false mostra o erro e não salva', () => {
        useStore.setState({ updateFichaAlvo: vi.fn(() => false) });
        render(<PacotesTecnicas modelos={{}} carregado />);
        escolher('Aluno');
        fireEvent.click(botaoEntregar());
        expect(status()).toBe('Não consegui abrir a ficha de Aluno.');
        expect(salvarFichaAlvoSilencioso).not.toHaveBeenCalled();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
});
