import React from 'react';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/ilusoes', () => ({ adicionarIlusao: vi.fn(), atualizarIlusao: vi.fn(), removerIlusao: vi.fn() }));

import IlusoesPainel from './IlusoesPainel';
import useStore from '../../stores/useStore';
import { adicionarIlusao, atualizarIlusao, removerIlusao } from '../../services/ilusoes';
import { chanceManterAoLevarDano } from '../../core/ilusoes';

const aviso = vi.fn();
const stat = (b) => ({ base: b, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1, reducaoCusto: 0, regeneracao: 0 });
const ficha = (extra = {}) => ({ vida: { ...stat(1000), atual: 1000 }, forca: stat(100), poderes: [], inventario: [], passivas: [], combate: {}, ...extra });
const GENJ = { id: 'p1', nome: 'Tsukuyomi', ativa: true, maestria: 40, genjutsu: { rank: 5, sentidos: ['visao'] } };
const alvo = (nome, estado, extra = {}) => ({ nome, estado, cd: 12, ...extra });
const ilusao = (alvos, extra = {}) => ({ id: 'i1', usuario: 'Itachi', poderId: 'p1', poderNome: 'Tsukuyomi', rank: 5, maestria: 40, sentidos: ['visao'], criadoEm: 1, alvos, ...extra });

function preparar({ isMestre = true, ilusoes, personagens } = {}) {
    useStore.setState({
        isMestre, adicionarAviso: aviso, divisorPoderMesa: 1,
        personagens: personagens || { Itachi: ficha({ poderes: [GENJ, { id: 'p2', nome: 'Soco' }] }), Naruto: ficha(), Sasuke: ficha() },
        cenario: ilusoes ? { ilusoes } : {},
    });
}
const sel = (re) => screen.getByLabelText(re);
const abrir = () => { const d = document.querySelector('details'); if (d) d.open = true; };

beforeEach(() => { vi.clearAllMocks(); adicionarIlusao.mockResolvedValue(true); atualizarIlusao.mockResolvedValue(true); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); useStore.setState({ isMestre: false, personagens: {}, cenario: {} }); });

describe('IlusoesPainel - visibilidade', () => {
    it('nao renderiza para jogador', () => {
        preparar({ isMestre: false, ilusoes: { i1: ilusao([alvo('Naruto', 'oculta')]) } });
        expect(render(<IlusoesPainel />).container.innerHTML).toBe('');
    });
    it('renderiza para o Mestre; contagem no resumo', () => {
        preparar({ ilusoes: { i1: ilusao([alvo('Naruto', 'oculta')]) } });
        render(<IlusoesPainel />);
        expect(screen.getByText(/Ilusões \(Genjutsu\) \(1\)/)).toBeTruthy();
    });
    it('sem personagens/cenario nao quebra', () => {
        useStore.setState({ isMestre: true, personagens: null, cenario: null });
        expect(() => render(<IlusoesPainel />)).not.toThrow();
    });
});

describe('IlusoesPainel - aplicar', () => {
    const escolher = () => {
        fireEvent.change(sel('Quem usa o Genjutsu'), { target: { value: 'Itachi' } });
        fireEvent.change(sel('Qual Genjutsu'), { target: { value: 'p1' } });
    };
    it('so lista Genjutsu do usuario; botao desativado sem alvos', () => {
        preparar(); render(<IlusoesPainel />);
        expect(sel('Qual Genjutsu').disabled).toBe(true);
        escolher();
        const ops = [...sel('Qual Genjutsu').options].map(o => o.value).filter(Boolean);
        expect(ops).toEqual(['p1']);
        expect(screen.getByRole('button', { name: /Aplicar Genjutsu/ }).disabled).toBe(true);
    });
    it('usuario nao aparece como alvo possivel', () => {
        preparar(); render(<IlusoesPainel />);
        escolher();
        const grupo = screen.getByRole('group', { name: 'Alvos do Genjutsu' });
        expect(grupo.textContent).not.toContain('Itachi');
        expect(grupo.textContent).toContain('Naruto');
    });
    it('alvo que nao sabe => oculta; marcado "sabe da tentativa" => pendente', async () => {
        preparar(); render(<IlusoesPainel />);
        escolher();
        const g2 = screen.getByRole('group', { name: 'Alvos do Genjutsu' });
        const c2 = (nome) => [...g2.querySelectorAll('.ilusoes-alvo-escolha')].find(s => s.textContent.includes(nome));
        fireEvent.click(c2('Naruto').querySelector('input'));
        fireEvent.click(c2('Sasuke').querySelector('input'));
        fireEvent.click(c2('Sasuke').querySelector('.ilusoes-ciente input'));
        fireEvent.click(screen.getByRole('button', { name: /Aplicar Genjutsu/ }));
        await waitFor(() => expect(adicionarIlusao).toHaveBeenCalledTimes(1));
        const il = adicionarIlusao.mock.calls[0][0];
        expect(il.usuario).toBe('Itachi');
        expect(il.poderId).toBe('p1');
        const por = Object.fromEntries(il.alvos.map(a => [a.nome, a.estado]));
        expect(por).toEqual({ Naruto: 'oculta', Sasuke: 'pendente' });
        await waitFor(() => expect(aviso).toHaveBeenCalledWith(expect.stringMatching(/Genjutsu aplicado em 2/), 'info'));
    });
    it('falha ao gravar (false) avisa e nao limpa a escolha', async () => {
        adicionarIlusao.mockResolvedValue(false);
        preparar(); render(<IlusoesPainel />); escolher();
        const g = screen.getByRole('group', { name: 'Alvos do Genjutsu' });
        const caixa = g.querySelector('input');
        fireEvent.click(caixa);
        fireEvent.click(screen.getByRole('button', { name: /Aplicar Genjutsu/ }));
        await waitFor(() => expect(aviso).toHaveBeenCalledWith(expect.stringMatching(/Não foi possível/), 'alerta'));
        expect(g.querySelector('input').checked).toBe(true);
    });
    it('trocar o usuario zera o Genjutsu escolhido', () => {
        preparar(); render(<IlusoesPainel />); escolher();
        fireEvent.change(sel('Quem usa o Genjutsu'), { target: { value: 'Naruto' } });
        expect(sel('Qual Genjutsu').value).toBe('');
        expect([...sel('Qual Genjutsu').options][0].textContent).toMatch(/Sem Genjutsu/);
    });
    it('Poder desligado mostra nota', () => {
        preparar({ personagens: { Itachi: ficha({ poderes: [{ ...GENJ, ativa: false }] }), Naruto: ficha() } });
        render(<IlusoesPainel />); escolher();
        expect(screen.getByText(/está desligado/)).toBeTruthy();
    });
});

describe('IlusoesPainel - acompanhar', () => {
    const clicar = (nome) => fireEvent.click(screen.getByRole('button', { name: nome }));
    const aplicarFn = (call, il) => atualizarIlusao.mock.calls[call][1](il);
    it('Passou/Falhou em alvo pendente', () => {
        const il = ilusao([alvo('Naruto', 'pendente')]);
        preparar({ ilusoes: { i1: il } }); render(<IlusoesPainel />);
        clicar('Passou');
        expect(atualizarIlusao).toHaveBeenLastCalledWith('i1', expect.any(Function));
        expect(aplicarFn(0, il).alvos[0].estado).toBe('resistiu');
        clicar('Falhou');
        expect(aplicarFn(1, il).alvos[0].estado).toBe('oculta');
    });
    it('Percebeu / Revelar em alvo oculta', () => {
        const il = ilusao([alvo('Naruto', 'oculta')]);
        preparar({ ilusoes: { i1: il } }); render(<IlusoesPainel />);
        clicar('Percebeu');
        expect(aplicarFn(0, il).alvos[0]).toMatchObject({ estado: 'detectada', via: 'percepcao' });
        clicar('Revelar');
        expect(aplicarFn(1, il).alvos[0]).toMatchObject({ estado: 'detectada', via: 'mestre' });
    });
    it('Quebrar chama atualizarIlusao e quebra o alvo; nao aparece em estado final', () => {
        const il = ilusao([alvo('Naruto', 'detectada'), alvo('Sasuke', 'quebrada'), alvo('Sakura', 'resistiu')]);
        preparar({ ilusoes: { i1: il } }); render(<IlusoesPainel />);
        expect(screen.getAllByRole('button', { name: /Quebrar a ilusão de/ })).toHaveLength(1);
        clicar('Quebrar a ilusão de Naruto');
        expect(aplicarFn(0, il).alvos.map(a => a.estado)).toEqual(['quebrada', 'quebrada', 'resistiu']);
    });
    it('Passou/Falhou so aparecem para pendente; Percebeu so para oculta', () => {
        preparar({ ilusoes: { i1: ilusao([alvo('Naruto', 'detectada')]) } }); render(<IlusoesPainel />);
        expect(screen.queryByRole('button', { name: 'Passou' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Percebeu' })).toBeNull();
    });
    it('Usuario levou Dano: mantem com rolagem baixa', () => {
        const il = ilusao([alvo('Naruto', 'oculta')]);
        preparar({ ilusoes: { i1: il } }); render(<IlusoesPainel />);
        const chance = chanceManterAoLevarDano(5, 40);
        vi.spyOn(Math, 'random').mockReturnValue((chance - 1) / 100); // rolou = chance
        fireEvent.click(screen.getByRole('button', { name: /Usuário levou Dano/ }));
        expect(atualizarIlusao).not.toHaveBeenCalled();
        expect(aviso).toHaveBeenCalledWith(expect.stringMatching(/manteve/), 'info');
    });
    it('Usuario levou Dano: perde com rolagem alta e quebra todos', () => {
        const il = ilusao([alvo('Naruto', 'oculta'), alvo('Sasuke', 'detectada')]);
        preparar({ ilusoes: { i1: il } }); render(<IlusoesPainel />);
        const chance = chanceManterAoLevarDano(5, 40);
        vi.spyOn(Math, 'random').mockReturnValue(chance / 100); // rolou = chance + 1
        fireEvent.click(screen.getByRole('button', { name: /Usuário levou Dano/ }));
        expect(aviso).toHaveBeenCalledWith(expect.stringMatching(/perdeu/), 'alerta');
        expect(aplicarFn(0, il).alvos.map(a => a.estado)).toEqual(['quebrada', 'quebrada']);
    });
    it('Encerrar tudo / Limpar chama removerIlusao', () => {
        preparar({ ilusoes: { i1: ilusao([alvo('Naruto', 'oculta')]) } }); render(<IlusoesPainel />);
        clicar('Encerrar tudo');
        expect(removerIlusao).toHaveBeenCalledWith('i1');
        cleanup();
        preparar({ ilusoes: { i1: ilusao([alvo('Naruto', 'quebrada')]) } }); render(<IlusoesPainel />);
        clicar('Limpar');
        expect(removerIlusao).toHaveBeenLastCalledWith('i1');
    });
    it('selo reflete Poder desligado e dica de dano', () => {
        preparar({ personagens: { Itachi: ficha({ poderes: [{ ...GENJ, ativa: false }] }), Naruto: ficha() }, ilusoes: { i1: ilusao([alvo('Naruto', 'oculta', { notaAposDano: true })]) } });
        render(<IlusoesPainel />);
        expect(screen.getByText(/Poder desligado: encerrada/)).toBeTruthy();
        expect(screen.getByText(/percebe ao levar Dano/)).toBeTruthy();
    });
    it('ilusao sem usuario na mesa (personagem removido) nao quebra', () => {
        preparar({ personagens: { Naruto: ficha() }, ilusoes: { i1: ilusao([alvo('Naruto', 'oculta')]) } });
        expect(() => render(<IlusoesPainel />)).not.toThrow();
    });
});
