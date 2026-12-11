import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import useStore from '../../stores/useStore';
import { salvarCenarioCompleto, salvarCaminhosDoCenario } from '../../services/firebase-sync';
import { sugerirObstaculos } from '../../services/detectarObstaculos';
import { MapaVisao, MapaControlesSuperiores } from './MapaGrelha';
import { BotoesEstruturas, PainelEstruturas } from './FerramentasEstruturas';

vi.mock('./Tabuleiro3D', () => ({ default: () => null }));
vi.mock('./MapaMundi', () => ({ default: ({ children }) => <div>{children}</div> }));
vi.mock('./MapaVoz', () => ({ MapaSessaoRP: () => null }));
vi.mock('../../App', async () => {
    const R = await import('react');
    return { VoiceContext: R.createContext(null) };
});
vi.mock('../../services/firebase-sync', async (original) => ({
    ...(await original()),
    salvarCenarioCompleto: vi.fn(() => Promise.resolve(true)),
    salvarCaminhosDoCenario: vi.fn(() => Promise.resolve(true)),
}));
vi.mock('../../services/detectarObstaculos', () => ({ sugerirObstaculos: vi.fn() }));

const ctxMock = { valor: null };
vi.mock('./MapaFormContext', () => ({
    MAP_SIZE: 8,
    urlSeguraParaCss: () => '',
    useMapaForm: () => ctxMock.valor,
}));

const CENA = { nome: 'Cena', escala: 1.5, img: 'https://exemplo.com/mapa.png' };
let pedirMovimento; let arremessarPersonagem; let inspecionar;

function montar({ isMestre = true, cena = CENA, extra = {}, so = null } = {}) {
    pedirMovimento = vi.fn(); arremessarPersonagem = vi.fn(); inspecionar = vi.fn();
    const alice = { posicao: { x: 0, y: 0, z: 0, cenaId: 'default' } };
    const cells = [];
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) cells.push({ x, y });
    act(() => { useStore.setState({ isMestre, ferramentaMapa: null, alvoSelecionado: null, sextaFeiraConfig: null, cenario: { ativa: 'default', lista: { default: cena } } }); });
    ctxMock.valor = {
        modo3D: false, tamanhoCelula: 40, cenaAtual: cena, cells,
        tokenMap: { '0,0': [{ nome: 'Alice', ficha: alice }] }, jogadores: { Alice: alice },
        cenaRenderId: 'default', tokens3D: [], pedirMovimento, arremessarPersonagem, movimentoPendente: null,
        confirmarMovimento: vi.fn(), cancelarMovimento: vi.fn(), getAvatarInfo: () => ({ img: '' }), meuNome: 'Mestre1', corDoJogador: () => '#fff',
        overridesCompendio: {}, cenario: {}, isMestre, inspecionar, inspecao: null, alvoSelecionado: null, setModo3D: vi.fn(),
        ...extra,
    };
    return render(so || <><BotoesEstruturas /><MapaVisao /></>);
}
const casa = (x, y) => document.querySelector(`.map-cell[data-x="${x}"][data-y="${y}"]`);
const botao = (nome) => screen.getByRole('button', { name: nome });
const ferramenta = () => useStore.getState().ferramentaMapa;

beforeEach(() => vi.clearAllMocks());
afterEach(() => { cleanup(); act(() => { useStore.setState({ ferramentaMapa: null }); }); });

describe('Estruturas - botões', () => {
    it('Mestre vê os dois botões', () => {
        montar();
        expect(botao(/Obstáculos/)).toBeTruthy();
        expect(botao(/Arremessar/)).toBeTruthy();
    });
    it('jogador não vê botão nem painel, mesmo com ferramenta sobrando no store (que é fechada)', () => {
        montar({ isMestre: false, so: <BotoesEstruturas /> });
        expect(screen.queryByRole('button')).toBeNull();
        cleanup();
        useStore.setState({ ferramentaMapa: { tipo: 'obstaculos', cenaId: 'default', marcas: {}, pincel: 'duro', altura: 20 } });
        render(<PainelEstruturas />);
        expect(screen.queryByRole('region')).toBeNull();
        expect(ferramenta()).toBeNull();
    });
    it('no 3D os botões somem', () => {
        montar({ extra: { modo3D: true }, so: <BotoesEstruturas /> });
        expect(screen.queryByRole('button')).toBeNull();
    });
    it('ferramenta de outra cena é fechada', () => {
        montar({ so: <div /> });
        act(() => { useStore.setState({ ferramentaMapa: { tipo: 'arremesso', cenaId: 'outra', nome: '' } }); });
        render(<PainelEstruturas />);
        expect(ferramenta()).toBeNull();
    });
    it('clicar de novo no botão fecha o painel', () => {
        montar();
        fireEvent.click(botao(/Obstáculos/));
        expect(screen.getByRole('region', { name: 'Marcar obstáculos' })).toBeTruthy();
        fireEvent.click(botao(/Obstáculos/));
        expect(screen.queryByRole('region')).toBeNull();
    });
    it('a barra superior do Mapa inclui os botões', () => {
        montar({ so: <MapaControlesSuperiores />, extra: { cenario: { lista: { default: CENA } } } });
        expect(botao(/Obstáculos/)).toBeTruthy();
    });
});

describe('Estruturas - clique normal', () => {
    it('sem ferramenta aberta o clique na casa chama pedirMovimento', () => {
        montar();
        fireEvent.click(casa(3, 2));
        expect(pedirMovimento).toHaveBeenCalledWith(3, 2);
    });
    it('sem ferramenta o clique no token inspeciona', () => {
        montar();
        fireEvent.click(document.querySelector('.player-token'));
        expect(inspecionar).toHaveBeenCalledWith('jogador', 'Alice');
    });
    it('depois de Cancelar o clique volta a mover', () => {
        montar();
        fireEvent.click(botao(/Obstáculos/));
        fireEvent.click(botao('Cancelar'));
        fireEvent.click(casa(1, 1));
        expect(pedirMovimento).toHaveBeenCalledWith(1, 1);
    });
});

describe('Estruturas - marcar obstáculos', () => {
    it('pintar uma casa e Salvar grava cena.obstaculos e fecha', async () => {
        montar();
        fireEvent.click(botao(/Obstáculos/));
        fireEvent.pointerDown(casa(3, 2));
        fireEvent.click(casa(3, 2));
        expect(pedirMovimento).not.toHaveBeenCalled();
        expect(casa(3, 2).className).toContain('obst-duro');
        expect(casa(3, 2).title).toContain('20m');
        await act(async () => { fireEvent.click(botao(/Salvar/)); });
        expect(salvarCenarioCompleto).toHaveBeenCalledTimes(1);
        const salvo = salvarCenarioCompleto.mock.calls[0][0];
        expect(salvo.lista.default.obstaculos).toEqual({ '3_2': { t: 'duro', h: 20 } });
        expect(salvo.lista.default.nome).toBe('Cena');
        expect(salvo.ativa).toBe('default');
        expect(ferramenta()).toBeNull();
    });
    it('trocar o pincel muda a classe e a altura', () => {
        montar();
        fireEvent.click(botao(/Obstáculos/));
        fireEvent.click(botao('Leve'));
        fireEvent.pointerDown(casa(1, 1));
        expect(ferramenta().marcas['1_1']).toEqual({ t: 'leve', h: 6 });
    });
    it('apagar a única marca e salvar remove cena.obstaculos', async () => {
        montar({ cena: { ...CENA, obstaculos: { '2_2': { t: 'leve', h: 6 } } } });
        fireEvent.click(botao(/Obstáculos/));
        fireEvent.click(botao(/Apagar/));
        fireEvent.pointerDown(casa(2, 2));
        await act(async () => { fireEvent.click(botao(/Salvar/)); });
        expect(salvarCenarioCompleto.mock.calls[0][0].lista.default).not.toHaveProperty('obstaculos');
    });
    it('Cancelar não salva', () => {
        montar();
        fireEvent.click(botao(/Obstáculos/));
        fireEvent.pointerDown(casa(3, 2));
        fireEvent.click(botao('Cancelar'));
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
        expect(ferramenta()).toBeNull();
        expect(casa(3, 2).className).not.toContain('obst');
    });
    it('falha ao salvar mantém o painel aberto com aviso', async () => {
        salvarCenarioCompleto.mockResolvedValueOnce(false);
        montar();
        fireEvent.click(botao(/Obstáculos/));
        fireEvent.pointerDown(casa(3, 2));
        await act(async () => { fireEvent.click(botao(/Salvar/)); });
        expect(screen.getByRole('status').textContent).toMatch(/Não foi possível salvar/);
        expect(ferramenta()).not.toBeNull();
    });
    it('IA sem chave configurada só avisa', async () => {
        montar();
        fireEvent.click(botao(/Obstáculos/));
        await act(async () => { fireEvent.click(botao(/Detectar com IA/)); });
        expect(sugerirObstaculos).not.toHaveBeenCalled();
        expect(screen.getByRole('status').textContent).toMatch(/não foi configurada/);
    });
    it('IA: junta a sugestão sem passar por cima do que o Mestre pintou', async () => {
        sugerirObstaculos.mockResolvedValue({ '1_1': { t: 'leve', h: 6 }, '3_2': { t: 'leve', h: 6 } });
        montar();
        act(() => { useStore.setState({ sextaFeiraConfig: { chaveGemini: 'K' } }); });
        fireEvent.click(botao(/Obstáculos/));
        fireEvent.pointerDown(casa(3, 2));
        await act(async () => { fireEvent.click(botao(/Detectar com IA/)); });
        expect(ferramenta().marcas).toEqual({ '1_1': { t: 'leve', h: 6 }, '3_2': { t: 'duro', h: 20 } });
    });
    it('IA com erro mostra a mensagem', async () => {
        sugerirObstaculos.mockRejectedValue(new Error('A IA não encontrou estruturas'));
        montar();
        act(() => { useStore.setState({ sextaFeiraConfig: { chaveGemini: 'K' } }); });
        fireEvent.click(botao(/Obstáculos/));
        await act(async () => { fireEvent.click(botao(/Detectar com IA/)); });
        expect(screen.getByRole('status').textContent).toContain('não encontrou estruturas');
    });
});

describe('Estruturas - arremesso', () => {
    const comMuro = { ...CENA, obstaculos: { '4_0': { t: 'duro', h: 20, n: 'Muralha' } } };

    it('escolher personagem e destino mostra o impacto; confirmar chama arremessarPersonagem', () => {
        montar({ cena: comMuro });
        fireEvent.click(botao(/💥 Arremessar/));
        const confirmar = () => botao(/✅ Arremessar/);
        expect(confirmar().disabled).toBe(true);
        fireEvent.click(document.querySelector('.player-token'));
        expect(inspecionar).not.toHaveBeenCalled();
        expect(screen.getByLabelText('Quem é arremessado').value).toBe('Alice');
        fireEvent.click(casa(6, 0));
        expect(pedirMovimento).not.toHaveBeenCalled();
        expect(screen.getByRole('status').textContent).toBe('Bate em Muralha.');
        expect(casa(4, 0).className).toContain('arr-impacto');
        expect(casa(3, 0).className).toContain('arr-destino');
        expect(casa(0, 0).className).toContain('arr-origem');
        const pct = Number(screen.getByLabelText(/Dano de impacto/).value);
        expect(pct).toBeGreaterThanOrEqual(15);
        fireEvent.click(confirmar());
        expect(arremessarPersonagem).toHaveBeenCalledTimes(1);
        const [nome, resultado, enviado] = arremessarPersonagem.mock.calls[0];
        expect(nome).toBe('Alice');
        expect(resultado.destino).toEqual({ x: 3, y: 0, z: 0 });
        expect(resultado.impacto.nome).toBe('Muralha');
        expect(enviado).toBe(pct);
        expect(ferramenta()).toBeNull();
    });
    it('o Mestre pode mudar a porcentagem', () => {
        montar({ cena: comMuro });
        fireEvent.click(botao(/💥 Arremessar/));
        fireEvent.change(screen.getByLabelText('Quem é arremessado'), { target: { value: 'Alice' } });
        fireEvent.click(casa(6, 0));
        fireEvent.change(screen.getByLabelText(/Dano de impacto/), { target: { value: '33' } });
        fireEvent.click(botao(/✅ Arremessar/));
        expect(arremessarPersonagem.mock.calls[0][2]).toBe('33');
    });
    it('voo livre: sem campo de impacto e porcentagem 0', () => {
        montar();
        fireEvent.click(botao(/💥 Arremessar/));
        fireEvent.click(document.querySelector('.player-token'));
        fireEvent.click(casa(5, 5));
        expect(screen.getByRole('status').textContent).toContain('Voo livre');
        expect(screen.queryByLabelText(/Dano de impacto/)).toBeNull();
        fireEvent.click(botao(/✅ Arremessar/));
        expect(arremessarPersonagem.mock.calls[0][2]).toBe(0);
    });
    it('clique em casa vazia antes de escolher personagem não faz nada', () => {
        montar();
        fireEvent.click(botao(/💥 Arremessar/));
        fireEvent.click(casa(5, 5));
        expect(ferramenta().nome).toBe('');
        expect(pedirMovimento).not.toHaveBeenCalled();
    });
    it('já vem escolhido quem está sendo inspecionado', () => {
        montar({ extra: { inspecao: { id: 'Alice' } } });
        fireEvent.click(botao(/💥 Arremessar/));
        expect(ferramenta().nome).toBe('Alice');
    });
    it('Cancelar não arremessa', () => {
        montar();
        fireEvent.click(botao(/💥 Arremessar/));
        fireEvent.click(botao('Cancelar'));
        expect(arremessarPersonagem).not.toHaveBeenCalled();
        expect(ferramenta()).toBeNull();
    });
});

describe('Estruturas - destruição', () => {
    const comCerca = { ...CENA, obstaculos: { '2_0': { t: 'leve', h: 6, n: 'Cerca' } } };
    const mirar = () => {
        fireEvent.click(botao(/💥 Arremessar/));
        fireEvent.click(document.querySelector('.player-token'));
        fireEvent.click(casa(7, 0));
    };
    const caixa = () => screen.getByRole('checkbox', { name: /Quebra estruturas/ });

    it('ligado por padrão: a prévia lista o que atravessa, marca a casa e envia o dano', () => {
        montar({ cena: comCerca });
        mirar();
        expect(caixa().checked).toBe(true);
        expect(screen.getByRole('status').textContent).toBe('Atravessa Cerca. ');
        expect(casa(2, 0).className).toContain('arr-quebra');
        expect(casa(2, 0).className).not.toContain('arr-impacto');
        expect(screen.getByLabelText(/Dano de impacto/).value).toBe('5');
        fireEvent.click(botao(/✅ Arremessar/));
        const [, resultado, pct] = arremessarPersonagem.mock.calls[0];
        expect(resultado.destruidas).toEqual([{ x: 2, y: 0 }]);
        expect(resultado.impacto).toBeNull();
        expect(pct).toBe(5);
    });
    it('desmarcar desliga a destruição: bate na estrutura e recalcula o dano', () => {
        montar({ cena: comCerca });
        mirar();
        fireEvent.change(screen.getByLabelText(/Dano de impacto/), { target: { value: '44' } });
        fireEvent.click(caixa());
        expect(caixa().checked).toBe(false);
        expect(screen.getByRole('status').textContent).toBe('Bate em Cerca.');
        expect(casa(2, 0).className).toContain('arr-impacto');
        expect(casa(2, 0).className).not.toContain('arr-quebra');
        expect(screen.getByLabelText(/Dano de impacto/).value).not.toBe('44');
        fireEvent.click(botao(/✅ Arremessar/));
        expect(arremessarPersonagem.mock.calls[0][1].destruidas).toEqual([]);
    });
    it('marcar de novo volta a atravessar', () => {
        montar({ cena: comCerca });
        mirar();
        fireEvent.click(caixa());
        fireEvent.click(caixa());
        expect(screen.getByRole('status').textContent).toContain('Atravessa Cerca');
    });
    it('sem escombros não há botão Consertar', () => {
        montar({ cena: comCerca });
        fireEvent.click(botao(/Obstáculos/));
        expect(screen.queryByRole('button', { name: /Consertar escombros/ })).toBeNull();
    });
    it('Consertar escombros restaura o `antes` e Salvar grava', async () => {
        montar({ cena: { ...CENA, obstaculos: { '2_0': { t: 'escombros', antes: { t: 'leve', h: 6 } }, '3_0': { t: 'escombros' }, '5_5': { t: 'duro', h: 20 } } } });
        fireEvent.click(botao(/Obstáculos/));
        fireEvent.click(botao(/Consertar escombros/));
        expect(screen.queryByRole('button', { name: /Consertar escombros/ })).toBeNull();
        expect(casa(2, 0).className).toContain('obst-leve');
        await act(async () => { fireEvent.click(botao(/Salvar/)); });
        expect(salvarCenarioCompleto.mock.calls[0][0].lista.default.obstaculos).toEqual({ '2_0': { t: 'leve', h: 6 }, '5_5': { t: 'duro', h: 20 } });
    });
});

describe('Mapa - escombros na grade', () => {
    const comEscombros = { ...CENA, obstaculos: { '3_3': { t: 'escombros' }, '4_4': { t: 'duro', h: 20 } } };

    it.each([[true], [false]])('visível (isMestre=%s) só nas casas destruídas', (isMestre) => {
        montar({ isMestre, cena: comEscombros });
        expect(casa(3, 3).classList.contains('map-cell--escombros')).toBe(true);
        expect(document.querySelectorAll('.map-cell--escombros')).toHaveLength(1);
    });
    it.each([[0], [1], [2]])('jogador cego (nível %i) não vê', (cegueira) => {
        montar({ isMestre: false, cena: comEscombros, extra: { cegueira } });
        expect(document.querySelectorAll('.map-cell--escombros')).toHaveLength(0);
    });
});

describe('Estruturas - pedidos de empurrão', () => {
    const noMapa = (x, y, z = 0) => ({ posicao: { x, y, z, cenaId: 'default' } });
    const pedido = (id, extra = {}) => ({ id, atacante: 'Alice', alvo: 'Bruno', casas: 3, fonte: 'Palma', cenaId: 'default', criadoEm: 1, ...extra });
    const doisPedidos = () => [pedido('e1'), pedido('e2', { atacante: 'Bruno', alvo: 'Alice', criadoEm: 2 })];
    // Alice em (1,2), Bruno em (2,2): ele voa para a direita.
    function comPedidos(lista = [pedido('e1')], { isMestre = true, jogadores, extra = {}, so } = {}) {
        const quem = jogadores || { Alice: noMapa(1, 2), Bruno: noMapa(2, 2) };
        const tela = so || <><BotoesEstruturas /><MapaVisao /></>;
        const r = montar({ isMestre, extra: { jogadores: quem, tokenMap: {}, ...extra }, so: <div /> });
        act(() => { useStore.setState({ cenario: { ativa: 'default', lista: { default: CENA }, empurroes: Object.fromEntries(lista.map(p => [p.id, p])) } }); });
        r.rerender(tela);
        return r;
    }
    // imita o eco do Firebase
    beforeEach(() => salvarCaminhosDoCenario.mockImplementation((alteracoes) => {
        const c = { ...useStore.getState().cenario, empurroes: { ...(useStore.getState().cenario.empurroes || {}) } };
        Object.entries(alteracoes).forEach(([caminho, v]) => {
            const id = caminho.replace(/^empurroes\//, '');
            if (v === null) delete c.empurroes[id]; else c.empurroes[id] = v;
        });
        useStore.setState({ cenario: c });
        return Promise.resolve(true);
    }));
    afterEach(() => salvarCaminhosDoCenario.mockImplementation(() => Promise.resolve(true)));
    const regiao = () => screen.queryByRole('region', { name: 'Empurrões esperando' });
    const pendentes = () => Object.keys(useStore.getState().cenario.empurroes || {});
    const verPrimeiro = () => fireEvent.click(screen.getAllByRole('button', { name: /Ver arremesso/ })[0]);

    it('o Mestre vê quem empurra quem, quantas casas e a fonte', () => {
        comPedidos();
        expect(regiao().textContent).toContain('Alice empurra Bruno 3 casa(s) · Palma');
        expect(botao(/Ver arremesso/).disabled).toBe(false);
    });
    it('jogador não vê o pedido', () => {
        comPedidos([pedido('e1')], { isMestre: false });
        expect(regiao()).toBeNull();
        expect(screen.queryByRole('button', { name: /Ver arremesso/ })).toBeNull();
    });
    it('pedido de outra cena não aparece', () => {
        comPedidos([pedido('e1', { cenaId: 'outra' })]);
        expect(regiao()).toBeNull();
    });
    it('"Ver arremesso" abre a ferramenta com o alvo e o destino certos', () => {
        comPedidos();
        verPrimeiro();
        expect(ferramenta()).toMatchObject({ tipo: 'arremesso', cenaId: 'default', nome: 'Bruno', casa: { x: 5, y: 2 }, z: 0, pedidoId: 'e1' });
        expect(screen.getByLabelText('Quem é arremessado').value).toBe('Bruno');
        expect(casa(5, 2).className).toContain('arr-destino');
        expect(casa(2, 2).className).toContain('arr-origem');
        expect(arremessarPersonagem).not.toHaveBeenCalled();
        expect(pendentes()).toEqual(['e1']);
    });
    it('mantém a altura de quem está voando', () => {
        comPedidos([pedido('e1')], { jogadores: { Alice: noMapa(1, 2), Bruno: noMapa(2, 2, 9) } });
        verPrimeiro();
        expect(ferramenta().z).toBe(9);
    });
    it.each([
        ['na mesma casa', { Alice: noMapa(2, 2), Bruno: noMapa(2, 2) }],
        ['com o atacante fora do Mapa', { Bruno: noMapa(2, 2) }],
    ])('%s: abre sem destino e o Mestre escolhe a casa', (_, jogadores) => {
        comPedidos([pedido('e1')], { jogadores });
        verPrimeiro();
        expect(ferramenta()).toMatchObject({ nome: 'Bruno', casa: null, pedidoId: 'e1' });
        expect(botao(/✅ Arremessar/).disabled).toBe(true);
        fireEvent.click(casa(6, 2));
        expect(botao(/✅ Arremessar/).disabled).toBe(false);
        expect(ferramenta().pedidoId).toBe('e1');
    });
    it('empurrão para fora do Mapa para na borda', () => {
        comPedidos([pedido('e1', { casas: 30 })]);
        verPrimeiro();
        fireEvent.click(botao(/✅ Arremessar/));
        expect(arremessarPersonagem.mock.calls[0][1].destino).toEqual({ x: 29, y: 2, z: 0 }); // o Mapa real tem 30 casas
    });
    it('confirmar arremessa e remove só o pedido atendido', () => {
        comPedidos(doisPedidos());
        verPrimeiro();
        fireEvent.click(botao(/✅ Arremessar/));
        expect(arremessarPersonagem).toHaveBeenCalledTimes(1);
        expect(arremessarPersonagem.mock.calls[0][0]).toBe('Bruno');
        expect(arremessarPersonagem.mock.calls[0][1].destino).toEqual({ x: 5, y: 2, z: 0 });
        expect(pendentes()).toEqual(['e2']);
        expect(ferramenta()).toBeNull();
    });
    it('Cancelar o arremesso mantém o pedido', () => {
        comPedidos();
        verPrimeiro();
        fireEvent.click(botao('Cancelar'));
        expect(pendentes()).toEqual(['e1']);
        expect(regiao()).toBeTruthy();
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });
    it('arremesso aberto à mão não apaga pedido nenhum', () => {
        comPedidos();
        fireEvent.click(botao(/💥 Arremessar/));
        fireEvent.change(screen.getByLabelText('Quem é arremessado'), { target: { value: 'Bruno' } });
        fireEvent.click(casa(6, 2));
        fireEvent.click(botao(/✅ Arremessar/));
        expect(arremessarPersonagem).toHaveBeenCalledTimes(1);
        expect(pendentes()).toEqual(['e1']);
    });
    it('Ignorar remove o pedido sem arremessar', () => {
        comPedidos();
        fireEvent.click(botao('Ignorar o empurrão em Bruno'));
        expect(pendentes()).toEqual([]);
        expect(regiao()).toBeNull();
        expect(arremessarPersonagem).not.toHaveBeenCalled();
    });
    it('Ignorar o pedido aberto fecha a ferramenta', () => {
        comPedidos();
        verPrimeiro();
        fireEvent.click(botao('Ignorar o empurrão em Bruno'));
        expect(ferramenta()).toBeNull();
    });
    it('Ignorar outro pedido não fecha a ferramenta aberta', () => {
        comPedidos(doisPedidos());
        verPrimeiro();
        fireEvent.click(botao('Ignorar o empurrão em Alice'));
        expect(ferramenta().pedidoId).toBe('e1');
        expect(pendentes()).toEqual(['e1']);
    });
    it('alvo que saiu do Mapa: avisa, não deixa ver, mas deixa ignorar', () => {
        comPedidos([pedido('e1')], { jogadores: { Alice: noMapa(1, 2) } });
        expect(regiao().textContent).toContain('saiu do Mapa');
        expect(botao(/Ver arremesso/).disabled).toBe(true);
        fireEvent.click(botao('Ignorar o empurrão em Bruno'));
        expect(pendentes()).toEqual([]);
    });
    it('no 3D o botão de ver fica desligado', () => {
        comPedidos([pedido('e1')], { extra: { modo3D: true }, so: <PainelEstruturas /> });
        expect(botao(/Ver arremesso/).disabled).toBe(true);
    });
});
