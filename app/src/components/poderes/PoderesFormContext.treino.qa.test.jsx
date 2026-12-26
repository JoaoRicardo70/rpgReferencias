import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PoderesFormProvider, usePoderesForm } from './PoderesFormContext';
import { PoderesFormEditor } from './PoderesSubComponents';
import useStore from '../../stores/useStore';
import { avancarTreino, criarTreino } from '../../core/treino';

// QA — o formulário do Grimório só grava a Maestria se o campo foi mudado nele (um Treino pode tê-la subido).

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoSilencioso: vi.fn(),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
    iniciarSincronizacaoFichaAlvo: vi.fn(),
    pararSincronizacaoFichaAlvo: vi.fn(),
    uploadImagem: vi.fn(),
    enviarParaFeed: vi.fn(),
}));

let probe;
function Harness() { probe = usePoderesForm(); return null; }
const montar = (comEditor = false) => render(<PoderesFormProvider persistirRascunho><Harness />{comEditor && <PoderesFormEditor />}</PoderesFormProvider>);

let fichaBase;
const poder = (id, categoria = 'forma') => ({ id, nome: `Item ${id}`, descricao: 'antes', categoria, ativa: false, maestria: 20, efeitos: [], efeitosPassivos: [], formas: [], dadosQtd: 0, dadosFaces: 20 });
function semear(poderes) {
    useStore.setState({ minhaFicha: { ...structuredClone(fichaBase), poderes }, meuNome: 'Heroi', isMestre: false, personagens: {}, efeitosTemp: [], efeitosTempPassivos: [], poderEditandoId: null, rascunhosPoder: {} });
}
const gravado = (id) => useStore.getState().minhaFicha.poderes.find(p => p.id === id);
// Cria o treino (10 dias, até 100%) e avança 5: inicial 20 vira 60.
const treinar = (id) => act(() => {
    useStore.getState().updateFicha((f) => {
        const r = criarTreino(f, { ids: [id], meta: 10, agora: id });
        avancarTreino(f, r.id, 5);
    });
});
const abrirAba = (aba) => act(() => { probe.trocarAba(aba); });
const editar = (id) => act(() => { probe.editarPoder(id); });
const salvar = () => act(async () => { await probe.salvarNovoPoder(); });

beforeEach(() => {
    fichaBase = fichaBase || structuredClone(useStore.getState().minhaFicha);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.spyOn(window, 'alert').mockImplementation(() => {});
    Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('Grimório e Maestria do Treino', () => {
    it.each(['forma', 'poder', 'habilidade'])('%s: salvar só a descrição mantém a Maestria do treino', async (categoria) => {
        semear([poder(1, categoria)]);
        montar();
        abrirAba(categoria);
        editar(1);
        treinar(1);
        expect(gravado(1).maestria).toBe(60);
        act(() => { probe.setDescricaoPoder('depois'); });
        await salvar();
        expect(gravado(1)).toMatchObject({ descricao: 'depois', maestria: 60 });
    });

    it('mudar o campo na tela e salvar: vale o digitado', async () => {
        semear([poder(1)]);
        montar(true);
        abrirAba('forma');
        editar(1);
        treinar(1);
        fireEvent.change(document.querySelector('input[type="number"][max="100"][value="20"]'), { target: { value: '35' } });
        await salvar();
        expect(gravado(1).maestria).toBe(35);
    });

    it('item novo grava a Maestria digitada', async () => {
        semear([]);
        montar();
        abrirAba('forma');
        act(() => { probe.setNomePoder('Forma do Raio'); probe.setDescricaoPoder('nova'); probe.setMaestriaPoder(45); });
        await salvar();
        expect(useStore.getState().minhaFicha.poderes[0]).toMatchObject({ nome: 'Forma do Raio', maestria: 45 });
    });

    it('trocar de aba e voltar sem tocar no campo mantém a do treino', async () => {
        semear([poder(1)]);
        montar();
        abrirAba('forma');
        editar(1);
        act(() => { probe.setDescricaoPoder('depois'); });
        abrirAba('habilidade');
        treinar(1);
        abrirAba('forma');
        expect(probe.poderEditandoId).toBe(1);
        expect(probe.descricaoPoder).toBe('depois');
        await salvar();
        expect(gravado(1)).toMatchObject({ descricao: 'depois', maestria: 60 });
    });

    it('trocar de aba e voltar com o campo mudado: vale o digitado', async () => {
        semear([poder(1)]);
        montar();
        abrirAba('forma');
        editar(1);
        act(() => { probe.setMaestriaPoder(33); });
        abrirAba('habilidade');
        treinar(1);
        abrirAba('forma');
        expect(probe.maestriaPoder).toBe(33);
        await salvar();
        expect(gravado(1).maestria).toBe(33);
    });

    it('a marca de "mudei" não passa para a próxima edição', async () => {
        semear([poder(1), poder(2)]);
        montar();
        abrirAba('forma');
        editar(1);
        act(() => { probe.setMaestriaPoder(33); });
        await salvar();
        editar(2);
        treinar(2);
        await salvar();
        expect([gravado(1).maestria, gravado(2).maestria]).toEqual([33, 60]);
    });

    it('cancelar sem ter mudado nada não pede confirmação só porque o treino avançou', () => {
        semear([poder(1)]);
        montar();
        abrirAba('forma');
        editar(1);
        treinar(1);
        act(() => { probe.cancelarEdicaoComConfirmacao(); });
        expect(window.confirm).not.toHaveBeenCalled();
    });
});
