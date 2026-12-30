import React from 'react';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-config', () => ({ db: {} }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
}));
vi.mock('../../services/registro-sync', () => ({ salvarModelo: vi.fn() }));
// Os pacotes de técnicas têm os próprios testes: aqui ficam de fora.
vi.mock('../../core/pacotesTecnicas', async (importar) => ({ ...(await importar()), PACOTES_TECNICAS: [] }));

import PacotesTecnicas from './PacotesTecnicas';
import useStore from '../../stores/useStore';
import { salvarModelo } from '../../services/registro-sync';
import { salvarFichaSilencioso, salvarFichaAlvoSilencioso } from '../../services/firebase-sync';
import { PACOTES_PODERES, poderesDoPacote } from '../../core/pacotesPoderes';

const pacote = (id) => poderesDoPacote(PACOTES_PODERES.find(p => p.id === id));
const seletor = (rotulo) => screen.getByLabelText(`Entregar ${rotulo} para`);
const linha = (rotulo) => seletor(rotulo).closest('.pacote-tecnicas');
const botaoDe = (rotulo, re) => Array.from(linha(rotulo).querySelectorAll('button')).find(b => re.test(b.textContent));
const escolher = (rotulo, v) => fireEvent.change(seletor(rotulo), { target: { value: v } });
const entregar = (rotulo) => fireEvent.click(botaoDe(rotulo, /Entregar/));
const fichaDe = (n) => useStore.getState().personagens[n];
const status = () => screen.getByRole('status').textContent;
const originalUpdateAlvo = useStore.getState().updateFichaAlvo;

beforeEach(() => {
    vi.clearAllMocks();
    salvarModelo.mockResolvedValue(true);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    useStore.setState({
        isMestre: true, meuNome: 'Narrador', minhaFicha: { poderes: [] }, updateFichaAlvo: originalUpdateAlvo,
        personagens: { Aluno: { poderes: [] }, Antigo: { poderes: [{ id: 1, nome: 'Domínio Absoluto da Morte', descricao: 'meu' }] } },
    });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('PacotesTecnicas — pacotes de poderes', () => {
    it.each([false, undefined])('escondido sem ser Mestre (%s)', (isMestre) => {
        useStore.setState({ isMestre });
        expect(render(<PacotesTecnicas modelos={{}} carregado />).container.firstChild).toBeNull();
    });
    it('3 linhas com contagem em "poderes"', () => {
        const { container } = render(<PacotesTecnicas modelos={{}} carregado />);
        expect(Array.from(container.querySelectorAll('.registro-tag'), e => e.textContent)).toEqual(['9 poderes', '13 poderes', '3 poderes']);
        expect(container.textContent).toContain('3 pacotes');
    });
    it('adiciona modelos de poder e mostra o texto', async () => {
        render(<PacotesTecnicas modelos={{}} carregado />);
        fireEvent.click(botaoDe('Expansão do Natsu', /Adicionar 3/));
        await waitFor(() => expect(status()).toBe('✔ 3 poderes no Grimório Supremo, como modelos (📐).'));
        expect(salvarModelo.mock.calls.map(([m]) => m.tipo)).toEqual(['poder', 'poder', 'poder']);
    });
    it('novos com passivas "sempre": pede confirmação e cancelar não faz nada', () => {
        window.confirm.mockReturnValue(false);
        render(<PacotesTecnicas modelos={{}} carregado />);
        escolher('Fênix do Natsu', 'Aluno');
        entregar('Fênix do Natsu');
        expect(window.confirm).toHaveBeenCalledTimes(1);
        expect(window.confirm.mock.calls[0][0]).toContain('Fênix Negra');
        expect(window.confirm.mock.calls[0][0]).toContain('ficha de Aluno');
        expect(fichaDe('Aluno').poderes).toEqual([]);
        expect(salvarFichaAlvoSilencioso).not.toHaveBeenCalled();
        expect(screen.queryByRole('status')).toBeNull();
    });
    it('confirmar entrega desligados, salva e mostra o sucesso; botão vira "Já tem todos"', () => {
        render(<PacotesTecnicas modelos={{}} carregado />);
        escolher('Fênix do Natsu', 'Aluno');
        entregar('Fênix do Natsu');
        expect(fichaDe('Aluno').poderes).toHaveLength(9);
        expect(fichaDe('Aluno').poderes.every(p => p.ativa === false)).toBe(true);
        expect(status()).toBe('✔ No Grimório de Aluno: 9 poderes novos (desligados; os efeitos "sempre" já contam). Os efeitos que já estavam na ficha não mudaram.');
        expect(salvarFichaAlvoSilencioso).toHaveBeenCalledWith('Aluno');
        expect(botaoDe('Fênix do Natsu', /Já tem todos/).disabled).toBe(true);
    });
    it('sem passivas "sempre" não pede confirmação; nome antigo só é renomeado', () => {
        render(<PacotesTecnicas modelos={{}} carregado />);
        escolher('Expansão do Natsu', 'Antigo');
        expect(botaoDe('Expansão do Natsu', /Entregar/).textContent).toBe('🎁 Entregar 3');
        entregar('Expansão do Natsu');
        expect(window.confirm).not.toHaveBeenCalled();
        expect(fichaDe('Antigo').poderes.map(p => p.nome)).toEqual(['Réquiem da Singularidade', 'Reino Carmesim', 'Oto Patama']);
        expect(status()).toContain('2 poderes novos');
        expect(status()).toContain('1 com o nome antigo ganhou o nome novo');
    });
    it('entregar para mim usa o save próprio', () => {
        useStore.setState({ meuNome: 'Aluno', minhaFicha: { poderes: [] } });
        render(<PacotesTecnicas modelos={{}} carregado />);
        escolher('Expansão do Natsu', 'Aluno');
        entregar('Expansão do Natsu');
        expect(salvarFichaSilencioso).toHaveBeenCalled();
        expect(salvarFichaAlvoSilencioso).not.toHaveBeenCalled();
    });
    it('quem já tem tudo: botão desabilitado', () => {
        useStore.setState({ personagens: { Cheio: { poderes: pacote('natsu-dominio') } } });
        render(<PacotesTecnicas modelos={{}} carregado />);
        escolher('Expansão do Natsu', 'Cheio');
        expect(botaoDe('Expansão do Natsu', /Já tem todos/).disabled).toBe(true);
    });
    it('depois de adicionar e reabrir o Grimório (nova sessão), nada aparece como desatualizado', async () => {
        const primeira = render(<PacotesTecnicas modelos={{}} carregado />);
        fireEvent.click(botaoDe('Expansão do Natsu', /Adicionar 3/));
        await waitFor(() => expect(status()).toContain('✔ 3 poderes'));
        const modelos = Object.fromEntries(salvarModelo.mock.calls.map(([m]) => [m.id, m]));
        primeira.unmount();
        render(<PacotesTecnicas modelos={modelos} carregado />);
        expect(botaoDe('Expansão do Natsu', /Atualizar/)?.textContent).toBeUndefined();
    });
});
