import React from 'react';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/ilusoes', () => ({
    adicionarIlusao: vi.fn(), atualizarIlusao: vi.fn(), removerIlusao: vi.fn(),
    adicionarEfeitoMapa: vi.fn(), removerEfeitoMapa: vi.fn(), adicionarMensagemIlusao: vi.fn(), removerMensagemIlusao: vi.fn(),
}));

import IlusoesPainel from './IlusoesPainel';
import useStore from '../../stores/useStore';
import { adicionarEfeitoMapa, removerEfeitoMapa, adicionarMensagemIlusao, removerMensagemIlusao } from '../../services/ilusoes';

const aviso = vi.fn();
const stat = (b) => ({ base: b, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1, reducaoCusto: 0, regeneracao: 0 });
const ficha = (extra = {}) => ({ vida: { ...stat(1000), atual: 1000 }, forca: stat(100), poderes: [], inventario: [], passivas: [], combate: {}, ...extra });
const GENJ = { id: 'p1', nome: 'Tsukuyomi', ativa: true, maestria: 40, genjutsu: { rank: 5, sentidos: ['visao'] } };
const alvo = (nome, estado) => ({ nome, estado, cd: 12 });
const ilusao = (extra = {}) => ({ id: 'i1', usuario: 'Itachi', poderId: 'p1', poderNome: 'Tsukuyomi', rank: 5, maestria: 40, sentidos: ['visao'], criadoEm: 1, alvos: [alvo('Naruto', 'oculta')], ...extra });

function preparar({ il = ilusao(), ativa = 'cena-x' } = {}) {
    useStore.setState({
        isMestre: true, adicionarAviso: aviso, divisorPoderMesa: 1,
        personagens: { Itachi: ficha({ poderes: [GENJ] }), Naruto: ficha(), Sasuke: ficha(), Sakura: ficha() },
        cenario: { ativa, ilusoes: { i1: il } },
    });
}
const sel = (re) => screen.getByLabelText(re);
const mudar = (rotulo, v) => fireEvent.change(sel(rotulo), { target: { value: v } });
const clicar = (nome) => fireEvent.click(screen.getByRole('button', { name: nome }));

beforeEach(() => {
    vi.clearAllMocks();
    [adicionarEfeitoMapa, removerEfeitoMapa, adicionarMensagemIlusao, removerMensagemIlusao].forEach(f => f.mockResolvedValue(true));
});
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, personagens: {}, cenario: {} }); });

describe('EnganosIlusao - efeitos do Mapa', () => {
    it('figura falsa: chama o servico com efeito validado na cena ativa', async () => {
        preparar();
        render(<IlusoesPainel />);
        mudar('Tipo de efeito no Mapa', 'fantasma');
        mudar('Nome da figura falsa', '  Vulto  ');
        mudar('Rosto da figura falsa', 'Sakura');
        mudar('Casa X', '3');
        mudar('Casa Y', '4');
        clicar(/\+ Efeito no Mapa/);
        await waitFor(() => expect(adicionarEfeitoMapa).toHaveBeenCalledTimes(1));
        const [id, ef] = adicionarEfeitoMapa.mock.calls[0];
        expect(id).toBe('i1');
        expect(ef).toMatchObject({ tipo: 'fantasma', nome: 'Vulto', imitar: 'Sakura', x: 3, y: 4, cena: 'cena-x' });
        expect(ef.id).toBeTruthy();
    });
    it('figura falsa sem rosto nao leva imitar', async () => {
        preparar();
        render(<IlusoesPainel />);
        mudar('Nome da figura falsa', 'Sombra'); mudar('Casa X', '1'); mudar('Casa Y', '2');
        clicar(/\+ Efeito no Mapa/);
        await waitFor(() => expect(adicionarEfeitoMapa).toHaveBeenCalled());
        expect(adicionarEfeitoMapa.mock.calls[0][1]).not.toHaveProperty('imitar');
    });
    it('esconder: so quem, sem casas', async () => {
        preparar();
        render(<IlusoesPainel />);
        mudar('Tipo de efeito no Mapa', 'esconder');
        expect(screen.queryByLabelText('Casa X')).toBeNull();
        mudar('Quem é afetado no Mapa', 'Sakura');
        clicar(/\+ Efeito no Mapa/);
        await waitFor(() => expect(adicionarEfeitoMapa).toHaveBeenCalled());
        expect(adicionarEfeitoMapa.mock.calls[0][1]).toMatchObject({ tipo: 'esconder', quem: 'Sakura', cena: 'cena-x' });
    });
    it('deslocar: quem + X/Y (coordenadas limitadas a 0..999)', async () => {
        preparar();
        render(<IlusoesPainel />);
        mudar('Tipo de efeito no Mapa', 'deslocar');
        mudar('Quem é afetado no Mapa', 'Itachi');
        mudar('Casa X', '5000'); mudar('Casa Y', '-3');
        clicar(/\+ Efeito no Mapa/);
        await waitFor(() => expect(adicionarEfeitoMapa).toHaveBeenCalled());
        expect(adicionarEfeitoMapa.mock.calls[0][1]).toMatchObject({ tipo: 'deslocar', quem: 'Itachi', x: 999, y: 0 });
    });
    it('sem cenario.ativa usa a cena default', async () => {
        preparar({ ativa: null });
        render(<IlusoesPainel />);
        mudar('Nome da figura falsa', 'V'); mudar('Casa X', '1'); mudar('Casa Y', '1');
        clicar(/\+ Efeito no Mapa/);
        await waitFor(() => expect(adicionarEfeitoMapa).toHaveBeenCalled());
        expect(adicionarEfeitoMapa.mock.calls[0][1].cena).toBe('default');
    });
    it('alvo da propria ilusao nao aparece na lista de "quem"', () => {
        preparar({ il: ilusao({ alvos: [alvo('Naruto', 'oculta'), alvo('Sasuke', 'detectada')] }) });
        render(<IlusoesPainel />);
        mudar('Tipo de efeito no Mapa', 'esconder');
        const ops = [...sel('Quem é afetado no Mapa').options].map(o => o.value).filter(Boolean);
        expect(ops).toEqual(['Itachi', 'Sakura']);
    });
    it('esconder/deslocar alvo da propria ilusao e recusado com aviso (select forcado)', async () => {
        preparar();
        render(<IlusoesPainel />);
        mudar('Tipo de efeito no Mapa', 'esconder');
        // o select nao oferece "Naruto"; mesmo assim o valor so e aceito se existir como opcao, entao nao ha como enviar
        expect([...sel('Quem é afetado no Mapa').options].map(o => o.value)).not.toContain('Naruto');
        mudar('Quem é afetado no Mapa', 'Naruto');
        clicar(/\+ Efeito no Mapa/);
        await Promise.resolve();
        expect(adicionarEfeitoMapa).not.toHaveBeenCalled();
        expect(aviso).toHaveBeenCalled();
    });
    it.each([
        ['fantasma sem nome', () => { mudar('Casa X', '1'); mudar('Casa Y', '1'); }],
        ['fantasma sem Y', () => { mudar('Nome da figura falsa', 'V'); mudar('Casa X', '1'); }],
        ['fantasma sem X', () => { mudar('Nome da figura falsa', 'V'); mudar('Casa Y', '1'); }],
        ['fantasma so com espacos no nome', () => { mudar('Nome da figura falsa', '   '); mudar('Casa X', '1'); mudar('Casa Y', '1'); }],
        ['deslocar sem quem', () => { mudar('Tipo de efeito no Mapa', 'deslocar'); mudar('Casa X', '1'); mudar('Casa Y', '1'); }],
        ['deslocar sem casas', () => { mudar('Tipo de efeito no Mapa', 'deslocar'); mudar('Quem é afetado no Mapa', 'Sakura'); }],
        ['esconder sem quem', () => { mudar('Tipo de efeito no Mapa', 'esconder'); }],
    ])('campos faltando (%s) mostra aviso e nao chama o servico', async (_n, preencher) => {
        preparar();
        render(<IlusoesPainel />);
        preencher();
        clicar(/\+ Efeito no Mapa/);
        await Promise.resolve();
        expect(adicionarEfeitoMapa).not.toHaveBeenCalled();
        expect(aviso).toHaveBeenCalledTimes(1);
        expect(aviso.mock.calls[0][1]).toBe('alerta');
    });
    it('servico devolve false => aviso de falha', async () => {
        adicionarEfeitoMapa.mockResolvedValue(false);
        preparar();
        render(<IlusoesPainel />);
        mudar('Nome da figura falsa', 'V'); mudar('Casa X', '1'); mudar('Casa Y', '1');
        clicar(/\+ Efeito no Mapa/);
        await waitFor(() => expect(aviso).toHaveBeenCalled());
        expect(aviso.mock.calls[0][0]).toMatch(/Não foi possível gravar/);
    });
    it('lista efeitos existentes, marca "outra cena" e remove pelo id', () => {
        preparar({ il: ilusao({ mapa: {
            e1: { id: 'e1', tipo: 'esconder', quem: 'Sakura', cena: 'cena-x', criadoEm: 1 },
            e2: { id: 'e2', tipo: 'fantasma', nome: 'Vulto', imitar: 'Sakura', x: 2, y: 3, cena: 'outra', criadoEm: 2 },
        } }) });
        const { container } = render(<IlusoesPainel />);
        const t = container.textContent;
        expect(t).toContain('Esconder Sakura');
        expect(t).toContain('"Vulto" (rosto de Sakura) em 2,3 · outra cena');
        fireEvent.click(screen.getAllByLabelText('Remover efeito do Mapa')[1]);
        expect(removerEfeitoMapa).toHaveBeenCalledWith('i1', 'e2');
    });
    it('ilusao encerrada (todos quebrados) nao mostra os controles de enganos', () => {
        preparar({ il: ilusao({ alvos: [alvo('Naruto', 'quebrada')] }) });
        render(<IlusoesPainel />);
        expect(screen.queryByLabelText('Tipo de efeito no Mapa')).toBeNull();
    });
});

describe('EnganosIlusao - mensagens', () => {
    it('adiciona mensagem com sentido escolhido, limpa o campo', async () => {
        preparar();
        render(<IlusoesPainel />);
        mudar('Sentido da mensagem', 'olfato');
        mudar('O que o alvo percebe', '  cheiro de fumaça  ');
        clicar(/\+ Mensagem/);
        await waitFor(() => expect(adicionarMensagemIlusao).toHaveBeenCalledTimes(1));
        const [id, m] = adicionarMensagemIlusao.mock.calls[0];
        expect(id).toBe('i1');
        expect(m).toMatchObject({ texto: 'cheiro de fumaça', sentido: 'olfato' });
        await waitFor(() => expect(sel('O que o alvo percebe').value).toBe(''));
    });
    it('texto vazio ou so espacos: aviso, sem chamar o servico', async () => {
        preparar();
        render(<IlusoesPainel />);
        clicar(/\+ Mensagem/);
        mudar('O que o alvo percebe', '   ');
        clicar(/\+ Mensagem/);
        await Promise.resolve();
        expect(adicionarMensagemIlusao).not.toHaveBeenCalled();
        expect(aviso).toHaveBeenCalledTimes(2);
    });
    it('servico recusa (false): aviso e o texto e mantido', async () => {
        adicionarMensagemIlusao.mockResolvedValue(false);
        preparar();
        render(<IlusoesPainel />);
        mudar('O que o alvo percebe', 'algo');
        clicar(/\+ Mensagem/);
        await waitFor(() => expect(aviso).toHaveBeenCalled());
        expect(sel('O que o alvo percebe').value).toBe('algo');
    });
    it('lista mensagens com rotulo do sentido e remove pelo id', () => {
        preparar({ il: ilusao({ mensagens: { m1: { id: 'm1', texto: 'Um grito', sentido: 'audicao', criadoEm: 1 } } }) });
        const { container } = render(<IlusoesPainel />);
        expect(container.textContent).toContain('👂 Audição: Um grito');
        fireEvent.click(screen.getByLabelText('Remover mensagem'));
        expect(removerMensagemIlusao).toHaveBeenCalledWith('i1', 'm1');
    });
    it('mensagem longa e truncada em 200 caracteres', async () => {
        preparar();
        render(<IlusoesPainel />);
        fireEvent.change(sel('O que o alvo percebe'), { target: { value: 'a'.repeat(300) } });
        clicar(/\+ Mensagem/);
        await waitFor(() => expect(adicionarMensagemIlusao).toHaveBeenCalled());
        expect(adicionarMensagemIlusao.mock.calls[0][1].texto.length).toBeLessThanOrEqual(200);
    });
});
