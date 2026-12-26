import React from 'react';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import TreinosPainel from './TreinosPainel';
import { FichaAlvoProvider } from '../Ficha Def/FichaAlvoContext';
import useStore, { fichaPadrao } from '../../stores/useStore';
import * as sync from '../../services/firebase-sync';
import { concederPrestigioEmLote } from '../../services/prestigioMestre';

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
vi.mock('../../services/prestigioMestre', () => ({ concederPrestigioEmLote: vi.fn() }));

const forma = (id, nome, maestria = 0) => ({ id, nome, categoria: 'forma', ativa: false, maestria, efeitos: [], efeitosPassivos: [] });
const poderesPadrao = () => [forma(1, 'Forma do Raio', 20), forma(2, 'Forma do Vento', 40)];
const treino = (extra = {}) => ({
    id: 'tr1', nome: 'Juntas', meta: 10, feito: 0, maestriaFinal: 100, prestigio: 5,
    itens: [{ id: '1', nome: 'Forma do Raio', inicial: 20 }, { id: '2', nome: 'Forma do Vento', inicial: 40 }],
    desbloqueios: [{ id: 'd1', texto: 'Segredo oculto', liberado: false }, { id: 'd2', texto: 'Passo aberto', liberado: true }],
    registros: [], ...extra,
});
const fichaDe = (poderes, treinos) => ({ ...JSON.parse(JSON.stringify(fichaPadrao)), poderes, ...(treinos ? { treinos } : {}) });
function semear({ isMestre = true, treinos, poderes = poderesPadrao(), personagens = {} } = {}) {
    useStore.setState({ minhaFicha: fichaDe(poderes, treinos), meuNome: 'Heroi', isMestre, personagens, avisosAcao: [] });
}
const ficha = () => useStore.getState().minhaFicha;
const t0 = () => ficha().treinos[0];
const botao = (name) => screen.getByRole('button', { name });
const abrir = () => fireEvent.click(botao(/Treinos/));
const digitar = (rotulo, v) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: v } });
const avancar = (dias) => { digitar('Dias que passaram', dias); fireEvent.click(botao('Avançar')); };
const botaoPrestigio = () => botao(/de Prestígio$|Prestígio já dado/);
const clicarEsperando = async (el) => { await act(async () => { fireEvent.click(el); }); };

beforeEach(() => {
    vi.clearAllMocks();
    concederPrestigioEmLote.mockImplementation(async (nomes) => ({ feitos: nomes, falhas: [] }));
    vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('jogador', () => {
    it('sem treinos não vê o painel', () => {
        semear({ isMestre: false });
        const { container } = render(<TreinosPainel />);
        expect(container.innerHTML).toBe('');
    });
    it('só acompanha: sem controles e sem desbloqueio escondido', () => {
        semear({ isMestre: false, treinos: [treino({ feito: 5, registros: [{ ts: 1, dias: 5, nota: 'na montanha' }] })] });
        const { container } = render(<TreinosPainel />);
        abrir();
        expect(screen.getByText(/Passo aberto/)).toBeTruthy();
        expect(container.innerHTML).not.toContain('Segredo oculto');
        expect(screen.getAllByRole('button')).toHaveLength(1);
        expect(container.querySelectorAll('input')).toHaveLength(0);
        expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('50');
        expect(container.textContent).toContain('Sincronia 50%');
        expect(container.textContent).toContain('na montanha');
    });
});

describe('Mestre', () => {
    it('sem itens treináveis e sem treinos não aparece', () => {
        semear({ poderes: [] });
        expect(render(<TreinosPainel />).container.innerHTML).toBe('');
    });
    it('cria pelo formulário', () => {
        semear();
        render(<TreinosPainel />);
        abrir();
        fireEvent.click(botao('+ Novo treino'));
        expect(botao('Começar treino').disabled).toBe(true);
        fireEvent.click(screen.getByRole('checkbox', { name: /Forma do Raio/ }));
        fireEvent.click(screen.getByRole('checkbox', { name: /Forma do Vento/ }));
        digitar(/^Nome/, 'Duas juntas');
        digitar(/Duração/, '20');
        digitar(/Maestria ao terminar/, '80');
        digitar(/Pontos de Prestígio/, '3');
        fireEvent.click(botao('Começar treino'));
        expect(t0()).toMatchObject({ nome: 'Duas juntas', meta: 20, maestriaFinal: 80, prestigio: 3, feito: 0 });
        expect(sync.salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole('checkbox')).toBeNull();
    });
    it('duração inválida avisa e não grava', () => {
        semear();
        render(<TreinosPainel />);
        abrir();
        fireEvent.click(botao('+ Novo treino'));
        fireEvent.click(screen.getByRole('checkbox', { name: /Forma do Raio/ }));
        digitar(/Duração/, '0');
        fireEvent.click(botao('Começar treino'));
        expect(ficha().treinos || []).toHaveLength(0);
        expect(useStore.getState().avisosAcao.at(-1).texto).toContain('dias');
    });
    it('avança com nota, volta e conclui', () => {
        semear({ treinos: [treino()] });
        render(<TreinosPainel />);
        abrir();
        expect(botao('Avançar').disabled).toBe(true);
        digitar(/^Anotação/, 'dia bom');
        avancar('5');
        expect(t0().feito).toBe(5);
        expect(ficha().poderes.map(p => p.maestria)).toEqual([60, 70]);
        expect(t0().registros[0].nota).toBe('dia bom');
        expect(screen.getByLabelText('Dias que passaram').value).toBe('');
        digitar('Dias que passaram', '2');
        fireEvent.click(botao('Voltar'));
        expect(ficha().poderes.map(p => p.maestria)).toEqual([44, 58]);
        avancar('999');
        expect(t0().feito).toBe(10);
        expect(useStore.getState().avisosAcao.at(-1).texto).toContain('concluído');
        digitar('Dias que passaram', '1');
        expect(botao('Avançar').disabled).toBe(true);
    });
    it('cria, libera, esconde e remove desbloqueio', () => {
        semear({ treinos: [treino({ desbloqueios: [] })] });
        render(<TreinosPainel />);
        abrir();
        digitar(/^Desbloqueio/, 'Fusão Perfeita');
        fireEvent.click(botao('Adicionar'));
        expect(t0().desbloqueios[0]).toMatchObject({ texto: 'Fusão Perfeita', liberado: false });
        fireEvent.click(botao('Liberar Fusão Perfeita'));
        expect(t0().desbloqueios[0].liberado).toBe(true);
        fireEvent.click(botao('Esconder Fusão Perfeita'));
        expect(t0().desbloqueios[0].liberado).toBe(false);
        fireEvent.click(botao('Remover Fusão Perfeita'));
        expect(t0().desbloqueios).toHaveLength(0);
    });
    it('apagar só com confirmação', () => {
        semear({ treinos: [treino()] });
        window.confirm.mockReturnValueOnce(false);
        render(<TreinosPainel />);
        abrir();
        fireEvent.click(botao('Apagar'));
        expect(ficha().treinos).toHaveLength(1);
        fireEvent.click(botao('Apagar'));
        expect(ficha().treinos).toHaveLength(0);
    });
    it('Forma com Poder não mostra Sincronia', () => {
        semear({ treinos: [treino({ feito: 5 })], poderes: [poderesPadrao()[0], { ...poderesPadrao()[1], categoria: 'poder' }] });
        const { container } = render(<TreinosPainel />);
        abrir();
        expect(container.textContent).not.toContain('Sincronia');
    });
    it('item removido da ficha aparece como fora', () => {
        semear({ treinos: [treino()], poderes: [poderesPadrao()[0]] });
        const { container } = render(<TreinosPainel />);
        abrir();
        expect(container.textContent).toContain('Forma do Vento (saiu da ficha)');
    });
});

describe('Prestígio do treino', () => {
    const concluido = () => semear({ treinos: [treino({ feito: 10 })] });
    const montar = () => { render(<TreinosPainel />); abrir(); };

    it('só libera no fim', () => {
        semear({ treinos: [treino({ feito: 9.9 })] });
        montar();
        expect(botaoPrestigio().disabled).toBe(true);
    });
    it('dá uma vez, com motivo e detalhe', async () => {
        concluido();
        montar();
        await clicarEsperando(botaoPrestigio());
        expect(concederPrestigioEmLote).toHaveBeenCalledWith(['Heroi'], 5, { motivo: 'treino', detalhe: 'Juntas' });
        expect(t0().prestigioDado).toBe(true);
        expect(botaoPrestigio().disabled).toBe(true);
        await clicarEsperando(botaoPrestigio());
        expect(concederPrestigioEmLote).toHaveBeenCalledTimes(1);
    });
    it('cancelar a confirmação não dá', async () => {
        concluido();
        window.confirm.mockReturnValue(false);
        montar();
        await clicarEsperando(botaoPrestigio());
        expect(concederPrestigioEmLote).not.toHaveBeenCalled();
    });
    it('falha do servidor permite tentar de novo', async () => {
        concluido();
        concederPrestigioEmLote.mockResolvedValueOnce({ feitos: [], falhas: ['Heroi'] });
        montar();
        await clicarEsperando(botaoPrestigio());
        expect(t0().prestigioDado).toBeUndefined();
        expect(useStore.getState().avisosAcao.at(-1).texto).toContain('Não foi possível');
        expect(botaoPrestigio().disabled).toBe(false);
        await clicarEsperando(botaoPrestigio());
        expect(t0().prestigioDado).toBe(true);
    });
    it('marca e salva na hora ANTES de dar', async () => {
        concluido();
        const ordem = [];
        sync.salvarFirebaseImediato.mockImplementationOnce(() => { ordem.push(['salvar', t0().prestigioDado]); return Promise.resolve(); });
        concederPrestigioEmLote.mockImplementationOnce(async (nomes) => { ordem.push(['dar', t0().prestigioDado]); return { feitos: nomes, falhas: [] }; });
        montar();
        await clicarEsperando(botaoPrestigio());
        expect(ordem).toEqual([['salvar', true], ['dar', true]]);
    });
    it('erro lançado ao dar desmarca e avisa', async () => {
        concluido();
        concederPrestigioEmLote.mockRejectedValueOnce(new Error('sem rede'));
        montar();
        await clicarEsperando(botaoPrestigio());
        expect(t0().prestigioDado).toBeUndefined();
        expect(botaoPrestigio().disabled).toBe(false);
        expect(useStore.getState().avisosAcao.at(-1).texto).toContain('Não foi possível');
    });
    it('falha com o painel fechado não mexe na ficha e manda dar pelo Painel do Mestre', async () => {
        concluido();
        let soltar;
        concederPrestigioEmLote.mockImplementationOnce(() => new Promise((r) => { soltar = r; }));
        montar();
        fireEvent.click(botaoPrestigio());
        abrir();
        await act(async () => { soltar({ feitos: [], falhas: ['Heroi'] }); });
        expect(t0().prestigioDado).toBe(true);
        expect(useStore.getState().avisosAcao.at(-1).texto).toContain('Painel do Mestre');
    });
    it('clique duplo com o envio pendente dá uma vez', async () => {
        concluido();
        let soltar;
        concederPrestigioEmLote.mockImplementation(() => new Promise((r) => { soltar = r; }));
        montar();
        fireEvent.click(botaoPrestigio());
        fireEvent.click(botaoPrestigio());
        expect(concederPrestigioEmLote).toHaveBeenCalledTimes(1);
        await act(async () => { soltar({ feitos: ['Heroi'], falhas: [] }); });
        expect(t0().prestigioDado).toBe(true);
    });
    it('fechar e reabrir o painel com o envio pendente não dá duas vezes', async () => {
        concluido();
        const soltar = [];
        concederPrestigioEmLote.mockImplementation(() => new Promise((r) => { soltar.push(r); }));
        montar();
        fireEvent.click(botaoPrestigio());
        abrir();
        abrir();
        fireEvent.click(botaoPrestigio());
        await act(async () => { soltar.forEach(r => r({ feitos: ['Heroi'], falhas: [] })); });
        expect(concederPrestigioEmLote).toHaveBeenCalledTimes(1);
    });
});

describe('ficha de outro personagem', () => {
    it('cria o avanço, o Prestígio e o save no alvo, sem tocar na própria', async () => {
        semear({ personagens: { Vilao: fichaDe(poderesPadrao(), [treino({ feito: 8 })]) } });
        render(<FichaAlvoProvider nome="Vilao"><TreinosPainel /></FichaAlvoProvider>);
        abrir();
        avancar('2');
        const alvo = () => useStore.getState().personagens.Vilao;
        expect(alvo().treinos[0].feito).toBe(10);
        expect(alvo().poderes.map(p => p.maestria)).toEqual([100, 100]);
        await clicarEsperando(botaoPrestigio());
        expect(concederPrestigioEmLote).toHaveBeenCalledWith(['Vilao'], 5, { motivo: 'treino', detalhe: 'Juntas' });
        expect(alvo().treinos[0].prestigioDado).toBe(true);
        expect(sync.salvarFichaAlvoSilencioso).toHaveBeenCalledWith('Vilao');
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(sync.salvarFichaAlvoImediato).toHaveBeenCalledWith('Vilao');
        expect(sync.salvarFirebaseImediato).not.toHaveBeenCalled();
        expect(ficha().treinos).toBeUndefined();
        expect(ficha().poderes[0].maestria).toBe(20);
    });
});
