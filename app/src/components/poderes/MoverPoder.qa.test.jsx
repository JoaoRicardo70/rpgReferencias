import React from 'react';
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PoderesFormProvider, usePoderesForm } from './PoderesFormContext';
import { PoderesNavegacaoLivro, PoderesLista } from './PoderesSubComponents';
import { TIPO_ARRASTO_PODER } from './MoverPoder';
import { chaveRascunhoPoder } from '../../core/rascunhoPoder';
import useStore, { fichaPadrao } from '../../stores/useStore';

// QA - arrastar cartoes do Grimorio para outra aba/pasta e "Mover para..." (store real).

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoSilencioso: vi.fn(),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
    iniciarSincronizacaoFichaAlvo: vi.fn(),
    pararSincronizacaoFichaAlvo: vi.fn(),
    uploadImagem: vi.fn(() => Promise.resolve('')),
    enviarParaFeed: vi.fn(),
}));

let probe;
function Harness() { probe = usePoderesForm(); return null; }
const montar = () => render(<PoderesFormProvider><Harness /><PoderesNavegacaoLivro /><PoderesLista /></PoderesFormProvider>);

const item = (id, nome, categoria, extra = {}) => ({ id, nome, categoria, ativa: false, efeitos: [], efeitosPassivos: [], ...extra });
function reset({ poderes = [], isMestre = true, hierarquia = {}, poderEditandoId = null, rascunhosPoder = {} } = {}) {
    const base = structuredClone(fichaPadrao);
    useStore.setState({
        minhaFicha: { ...base, hierarquia: { ...base.hierarquia, ...hierarquia }, poderes, contadores: [] },
        meuNome: 'Heroi', isMestre, personagens: {}, efeitosTemp: [], efeitosTempPassivos: [], poderEditandoId,
        rascunhosPoder, avisosAcao: [], pastasPoderAbertas: {},
    });
}
const p = (id) => useStore.getState().minhaFicha.poderes.find(x => x.id === id);
const avisos = () => useStore.getState().avisosAcao.map(a => a.texto);

const transferencia = () => {
    const dados = {};
    return {
        setData: (t, v) => { dados[t] = String(v); }, getData: (t) => dados[t] ?? '',
        get types() { return Object.keys(dados); }, setDragImage: vi.fn(), dropEffect: 'none', effectAllowed: 'all',
    };
};
const alca = (nome) => screen.getByLabelText(`Arrastar ${nome} para outra aba ou pasta`);
const aba = (re) => screen.getByRole('tab', { name: re });
const selecionada = () => screen.getAllByRole('tab').find(t => t.getAttribute('aria-selected') === 'true').textContent;
const pasta = (nome) => [...document.querySelectorAll('.pasta-no')].find(n => n.querySelector('.grimorio-pasta-toggle').textContent.includes(`📁 ${nome}`));
const lista = () => document.querySelector('.grimorio-lista');
const realcados = () => document.querySelectorAll('.alvo-soltar-ativo').length;
const expandir = () => fireEvent.click(screen.getByText('📂 Expandir tudo'));
function arrastar(nome, alvo) {
    const dt = transferencia();
    fireEvent.dragStart(alca(nome), { dataTransfer: dt });
    fireEvent.dragOver(alvo, { dataTransfer: dt });
    fireEvent.drop(alvo, { dataTransfer: dt });
    return dt;
}

beforeEach(() => { reset(); vi.spyOn(window, 'confirm').mockReturnValue(true); vi.spyOn(window, 'alert').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); document.body.classList.remove('arrastando-poder'); });

describe('arrastar e soltar', () => {
    it('dragStart grava o id no tipo proprio e marca o body', () => {
        reset({ poderes: [item(1, 'Alfa', 'habilidade')] });
        montar();
        const dt = transferencia();
        fireEvent.dragStart(alca('Alfa'), { dataTransfer: dt });
        expect(dt.getData(TIPO_ARRASTO_PODER)).toBe('1');
        expect(document.body.classList.contains('arrastando-poder')).toBe(true);
        fireEvent.dragEnd(alca('Alfa'), { dataTransfer: dt });
        expect(document.body.classList.contains('arrastando-poder')).toBe(false);
    });
    it('soltar na aba move a categoria, abre a aba, avisa e limpa realce/classe', () => {
        reset({ poderes: [item(1, 'Alfa', 'habilidade')] });
        montar();
        const dt = transferencia();
        fireEvent.dragStart(alca('Alfa'), { dataTransfer: dt });
        fireEvent.dragOver(aba(/Formas/), { dataTransfer: dt });
        expect(aba(/Formas/).className).toContain('alvo-soltar-ativo');
        fireEvent.drop(aba(/Formas/), { dataTransfer: dt });
        expect(p(1).categoria).toBe('forma');
        expect(p(1)).toHaveProperty('fadigaPorUso', 0);
        expect(selecionada()).toContain('Formas');
        expect(avisos().join()).toContain('"Alfa" foi para Formas');
        expect(realcados()).toBe(0);
        expect(document.body.classList.contains('arrastando-poder')).toBe(false);
    });
    it('soltar na propria aba nao muda nada nem avisa', () => {
        reset({ poderes: [item(1, 'Alfa', 'habilidade', { pasta: 'X' })] });
        montar(); expandir();
        arrastar('Alfa', aba(/Habilidades$/));
        expect(p(1).pasta).toBe('X');
        expect(avisos()).toEqual([]);
    });
    it('soltar na pasta muda a pasta; "Sem Pasta" tira; realces aninhados somem', () => {
        reset({ poderes: [item(1, 'Alfa', 'habilidade'), item(2, 'Beta', 'habilidade', { pasta: 'Tai' })] });
        montar(); expandir();
        const dt = transferencia();
        fireEvent.dragStart(alca('Alfa'), { dataTransfer: dt });
        fireEvent.dragOver(lista(), { dataTransfer: dt });
        fireEvent.dragOver(pasta('Tai'), { dataTransfer: dt });
        expect(realcados()).toBe(2);
        fireEvent.drop(pasta('Tai'), { dataTransfer: dt });
        expect(p(1).pasta).toBe('Tai');
        expect(p(1).categoria).toBe('habilidade');
        expect(realcados()).toBe(0);
        arrastar('Beta', lista());
        expect(p(2).pasta).toBe('Tai');
        expandir();
        // cria o balde "Sem Pasta" para poder soltar nele
        act(() => { probe.moverPoder(2, { pasta: '' }, { abrir: false }); });
        expandir();
        arrastar('Alfa', pasta('Sem Pasta'));
        expect(p(1).pasta).toBeUndefined();
    });
    it('soltar em subpasta usa o caminho completo', () => {
        reset({ poderes: [item(1, 'Alfa', 'habilidade'), item(2, 'Beta', 'habilidade', { pasta: 'A/B' })] });
        montar(); expandir();
        arrastar('Alfa', pasta('B'));
        expect(p(1).pasta).toBe('A/B');
    });
    it('arrasto que nao e de poder e ignorado', () => {
        reset({ poderes: [item(1, 'Alfa', 'habilidade')] });
        montar();
        const dt = transferencia(); dt.setData('text/plain', '1');
        expect(fireEvent.dragOver(aba(/Formas/), { dataTransfer: dt })).toBe(true); // nao preveniu
        fireEvent.drop(aba(/Formas/), { dataTransfer: dt });
        expect(p(1).categoria).toBe('habilidade');
        expect(realcados()).toBe(0);
    });
    it('dragEnd (cancelado) e dragLeave apagam o realce', () => {
        reset({ poderes: [item(1, 'Alfa', 'habilidade')] });
        montar();
        const dt = transferencia();
        fireEvent.dragStart(alca('Alfa'), { dataTransfer: dt });
        fireEvent.dragOver(aba(/Formas/), { dataTransfer: dt });
        fireEvent.dragLeave(aba(/Formas/), { dataTransfer: dt });
        expect(realcados()).toBe(0);
        fireEvent.dragOver(aba(/Formas/), { dataTransfer: dt });
        fireEvent.dragEnd(alca('Alfa'), { dataTransfer: dt });
        expect(realcados()).toBe(0);
    });
    it('parado 700ms sobre a aba, ela abre; antes disso nao', () => {
        vi.useFakeTimers();
        reset({ poderes: [item(1, 'Alfa', 'habilidade')] });
        montar();
        const dt = transferencia();
        fireEvent.dragStart(alca('Alfa'), { dataTransfer: dt });
        fireEvent.dragOver(aba(/Formas/), { dataTransfer: dt });
        act(() => { vi.advanceTimersByTime(699); });
        expect(selecionada()).toContain('Habilidades');
        act(() => { vi.advanceTimersByTime(1); });
        expect(selecionada()).toContain('Formas');
        expect(p(1).categoria).toBe('habilidade');
    });
    it('item ligado com id em texto e desligado ao trocar de categoria', () => {
        reset({ poderes: [item(1, 'Alfa', 'habilidade', { ativa: true })] });
        montar();
        const dt = arrastar('Alfa', aba(/Poderes$/));
        expect(typeof dt.getData(TIPO_ARRASTO_PODER)).toBe('string');
        expect(p(1).categoria).toBe('poder');
        expect(p(1).ativa).toBe(false);
    });
    it('item ligado que so muda de pasta continua ligado', () => {
        reset({ poderes: [item(1, 'Alfa', 'habilidade', { ativa: true }), item(2, 'Beta', 'habilidade', { pasta: 'Tai' })] });
        montar(); expandir();
        arrastar('Alfa', pasta('Tai'));
        expect(p(1)).toMatchObject({ pasta: 'Tai', ativa: true });
    });
    it('item em edicao e bloqueado com aviso', () => {
        reset({ poderes: [item(1, 'Alfa', 'habilidade', { ativa: true })], poderEditandoId: 1 });
        montar();
        arrastar('Alfa', aba(/Formas/));
        expect(p(1)).toMatchObject({ categoria: 'habilidade', ativa: true });
        expect(avisos().join()).toContain('Termine ou cancele a edição de "Alfa"');
    });
    it('item em edicao no rascunho de outra categoria tambem e bloqueado', () => {
        reset({ poderes: [item(1, 'Alfa', 'habilidade')], rascunhosPoder: { [chaveRascunhoPoder('Heroi', 'ocular')]: { poderEditandoId: 1 } } });
        montar();
        arrastar('Alfa', aba(/Formas/));
        expect(p(1).categoria).toBe('habilidade');
        expect(avisos().join()).toContain('Termine ou cancele');
    });
    it('jogador barrado em Raca; item ligado continua ligado', () => {
        reset({ isMestre: false, poderes: [item(1, 'Alfa', 'habilidade', { ativa: true }), item(2, 'Racial', 'habilidadeRaca')] });
        montar();
        arrastar('Alfa', aba(/Raça/));
        expect(p(1)).toMatchObject({ categoria: 'habilidade', ativa: true });
        expect(avisos().join()).toContain('Só o Mestre põe um item nas Habilidades de Raça.');
        expect(realcados()).toBe(0);
    });
    it('jogador nao tira item de Raca', () => {
        reset({ isMestre: false, poderes: [item(2, 'Racial', 'habilidadeRaca')] });
        montar();
        fireEvent.click(aba(/Raça/));
        arrastar('Racial', aba(/Formas/));
        expect(p(2).categoria).toBe('habilidadeRaca');
    });
});

describe('Mover para (Gerenciar)', () => {
    const caixa = () => within(document.querySelector('.gp-mover'));
    const select = () => caixa().getByRole('combobox', { name: '📦 Mover para' });
    const campoPasta = () => caixa().getByLabelText('Pasta de destino');
    const botao = () => caixa().getByRole('button', { name: 'Mover', hidden: true });
    const sel = () => document.querySelector('.gp-mover select');

    it('move categoria e pasta, sugerindo a pasta que o destino ja tem', () => {
        reset({ poderes: [item(1, 'Alfa', 'habilidade', { pasta: 'Tai' }), item(2, 'Beta', 'poder', { pasta: 'Tai' })] });
        montar(); expandir();
        expect(document.querySelector('.gp-mover button').disabled).toBe(true);
        fireEvent.change(sel(), { target: { value: 'forma' } });
        expect(campoPasta().value).toBe('');
        fireEvent.change(sel(), { target: { value: 'poder' } });
        expect(campoPasta().value).toBe('Tai');
        fireEvent.click(document.querySelector('.gp-mover button'));
        expect(p(1)).toMatchObject({ categoria: 'poder', pasta: 'Tai' });
        expect(selecionada()).toContain('Poderes');
    });
    it('so a pasta, digitada', () => {
        reset({ poderes: [item(1, 'Alfa', 'habilidade')] });
        montar();
        fireEvent.change(document.querySelector('.gp-mover input'), { target: { value: ' Nova / Sub ' } });
        fireEvent.click(document.querySelector('.gp-mover button'));
        expect(p(1).pasta).toBe('Nova/Sub');
        expect(screen.getByText('Alfa')).toBeDefined(); // pasta aberta
    });
    it('jogador so ve as categorias permitidas', () => {
        reset({ isMestre: false, hierarquia: { ocular: true, singularidade: '1' }, poderes: [item(1, 'Alfa', 'habilidade'), item(2, 'Racial', 'habilidadeRaca')] });
        montar();
        expect([...sel().options].map(o => o.value)).toEqual(['habilidade', 'forma', 'poder', 'ocular']);
    });
    it('Mestre ve todas', () => {
        reset({ poderes: [item(1, 'Alfa', 'habilidade')] });
        montar();
        expect(sel().options).toHaveLength(8);
    });
});
