import React, { useState } from 'react';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({ salvarCaminhosDoCenario: vi.fn(() => Promise.resolve(true)) }));
import { salvarCaminhosDoCenario } from '../../services/firebase-sync';
import useStore from '../../stores/useStore';
import OrigemRequisitosCampos from './OrigemRequisitosCampos';
import RequisitosNoCartao from './RequisitosNoCartao';

const ficha = () => ({
    poderes: [
        { id: 1, nome: 'Forma Alfa', categoria: 'habilidade', ativa: true },
        { id: 2, nome: 'Forma Beta', categoria: 'habilidade', ativa: false },
        { id: 3, nome: 'Filha da Alfa', nasceDe: { tipo: 'poder', id: 1 } },
    ],
    ataquesElementais: [{ id: 'a', nome: 'Raio Heroi', equipado: true }],
    inventario: [{ id: 5, tipo: 'arma', nome: 'Espada Curta', armaTipo: 'espada', equipado: true }],
    seresSelados: [{ id: 'p1', nome: 'Fenix', ativo: true }],
});

let ultimo;
function Controlado({ f = ficha(), chaveAtual = '', origemInicial = null, reqsIniciais = [] }) {
    const [origem, setOrigem] = useState(origemInicial);
    const [requisitos, setRequisitos] = useState(reqsIniciais);
    ultimo = { origem, requisitos };
    return <OrigemRequisitosCampos ficha={f} chaveAtual={chaveAtual} origem={origem} setOrigem={setOrigem} requisitos={requisitos} setRequisitos={setRequisitos} />;
}
const escolherOrigem = (valor) => fireEvent.change(screen.getByLabelText('Origem'), { target: { value: valor } });
const tipo = (v) => fireEvent.change(screen.getByLabelText('Tipo de requisito'), { target: { value: v } });
const adicionar = () => fireEvent.click(screen.getByText('+ Adicionar requisito'));

beforeEach(() => { vi.clearAllMocks(); useStore.setState({ isMestre: false, cenario: {} }); });
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, cenario: {} }); });

describe('OrigemRequisitosCampos - origem', () => {
    it('sem requisitos mostra dica e sem checkbox de origem', () => {
        render(<Controlado />);
        expect(screen.getByText(/Sem requisitos/)).toBeTruthy();
        expect(screen.queryByRole('checkbox')).toBeNull();
        expect(screen.getByText('Requisitos para usar (0/8)')).toBeTruthy();
    });
    it('escolher origem adiciona o requisito "origem ligada" por padrao; checkbox marcado', () => {
        render(<Controlado />);
        escolherOrigem('poder:1');
        expect(ultimo.origem).toMatchObject({ tipo: 'poder', id: '1' });
        expect(ultimo.requisitos).toMatchObject([{ tipo: 'ligado', ref: { tipo: 'poder', id: '1' } }]);
        const cb = screen.getByLabelText(/Só funciona com a origem ligada/);
        expect(cb.checked).toBe(true);
    });
    it('desmarcar o checkbox remove o requisito mas mantem a origem; remarcar volta', () => {
        render(<Controlado />);
        escolherOrigem('poder:1');
        fireEvent.click(screen.getByLabelText(/Só funciona com a origem/));
        expect(ultimo.requisitos).toEqual([]);
        expect(ultimo.origem).toMatchObject({ tipo: 'poder', id: '1' });
        fireEvent.click(screen.getByLabelText(/Só funciona com a origem/));
        expect(ultimo.requisitos).toMatchObject([{ tipo: 'ligado', ref: { tipo: 'poder', id: '1' } }]);
    });
    it('trocar de origem troca o requisito (nao acumula) e preserva os outros', () => {
        render(<Controlado />);
        tipo('desarmado'); adicionar();
        // desarmado + arma equipada nao importa para a lista
        escolherOrigem('poder:1');
        escolherOrigem('poder:2');
        expect(ultimo.requisitos).toMatchObject([{ tipo: 'desarmado' }, { tipo: 'ligado', ref: { tipo: 'poder', id: '2' } }]);
    });
    it('trocar origem com checkbox desmarcado nao readiciona requisito', () => {
        render(<Controlado />);
        escolherOrigem('poder:1');
        fireEvent.click(screen.getByLabelText(/Só funciona com a origem/));
        escolherOrigem('poder:2');
        expect(ultimo.requisitos).toEqual([]);
        expect(ultimo.origem).toMatchObject({ tipo: 'poder', id: '2' });
    });
    it('"Nada" limpa origem e o requisito da origem', () => {
        render(<Controlado />);
        escolherOrigem('poder:1');
        escolherOrigem('');
        expect(ultimo.origem).toBeNull();
        expect(ultimo.requisitos).toEqual([]);
    });
    it('origem arma e pacto: textos do checkbox e requisito', () => {
        render(<Controlado />);
        escolherOrigem('arma:5');
        expect(ultimo.requisitos).toMatchObject([{ tipo: 'arma', id: '5' }]);
        expect(screen.getByLabelText(/origem equipada/)).toBeTruthy();
        escolherOrigem('pacto:p1');
        expect(ultimo.requisitos).toMatchObject([{ tipo: 'pacto', id: 'p1' }]);
        expect(screen.getByLabelText(/origem sincronizada/)).toBeTruthy();
    });
    it('chaveAtual exclui o proprio item e descendentes das opcoes', () => {
        render(<Controlado chaveAtual="poder:1" />);
        const valores = [...screen.getByLabelText('Origem').querySelectorAll('option')].map(o => o.value);
        expect(valores).not.toContain('poder:1');
        expect(valores).not.toContain('poder:3');
        expect(valores).toContain('poder:2');
        expect(valores).toContain('tecnica:a');
    });
    it('origem que nao existe mais aparece como opcao especial', () => {
        render(<Controlado origemInicial={{ tipo: 'poder', id: '999' }} />);
        expect(screen.getByText('(origem que não existe mais)')).toBeTruthy();
    });
});

describe('OrigemRequisitosCampos - requisitos', () => {
    it('adiciona poder ligado, mostra estado e remove com o botao', () => {
        render(<Controlado />);
        expect(screen.getByText('+ Adicionar requisito').disabled).toBe(true);
        fireEvent.change(screen.getByLabelText('Qual'), { target: { value: '2' } });
        adicionar();
        expect(ultimo.requisitos).toMatchObject([{ tipo: 'ligado', ref: { tipo: 'poder', id: '2' } }]);
        expect(screen.getByText(/⛔ Forma Beta ligado\(a\)/)).toBeTruthy();
        fireEvent.click(screen.getByLabelText('Tirar o requisito Forma Beta ligado(a)'));
        expect(ultimo.requisitos).toEqual([]);
    });
    it('item atendido mostra ✅', () => {
        render(<Controlado reqsIniciais={[{ tipo: 'ligado', ref: { tipo: 'poder', id: '1' } }]} />);
        expect(screen.getByText(/✅ Forma Alfa ligado\(a\)/)).toBeTruthy();
    });
    it('adiciona tecnica, arma e pacto', () => {
        render(<Controlado />);
        tipo('tecnica'); fireEvent.change(screen.getByLabelText('Qual'), { target: { value: 'a' } }); adicionar();
        tipo('arma'); fireEvent.change(screen.getByLabelText('Qual'), { target: { value: '5' } }); adicionar();
        tipo('pacto'); fireEvent.change(screen.getByLabelText('Qual'), { target: { value: 'p1' } }); adicionar();
        expect(ultimo.requisitos).toEqual([
            { tipo: 'ligado', ref: { tipo: 'tecnica', id: 'a' } }, { tipo: 'arma', id: '5' }, { tipo: 'pacto', id: 'p1' },
        ]);
    });
    it('tipo de arma: varios tipos viram um requisito unico', () => {
        render(<Controlado />);
        tipo('armaTipo');
        const grupo = screen.getByRole('group', { name: /Tipos de arma/ });
        fireEvent.click(within(grupo).getByLabelText('Espada'));
        fireEvent.click(within(grupo).getByLabelText('Lança'));
        adicionar();
        expect(ultimo.requisitos).toMatchObject([{ tipo: 'armaTipo', valores: ['espada', 'lança'] }]);
    });
    it('tipo de arma sem selecao nao adiciona', () => {
        render(<Controlado />);
        tipo('armaTipo');
        expect(screen.getByText('+ Adicionar requisito').disabled).toBe(true);
    });
    it('marcar e desmarcar tipo de arma (com/sem acento)', () => {
        render(<Controlado />);
        tipo('armaTipo');
        const grupo = screen.getByRole('group', { name: /Tipos de arma/ });
        fireEvent.click(within(grupo).getByLabelText('Lança'));
        expect(within(grupo).getByLabelText('Lança').checked).toBe(true);
        fireEvent.click(within(grupo).getByLabelText('Lança'));
        expect(within(grupo).getByLabelText('Lança').checked).toBe(false);
    });
    it('duplicado: botao desabilitado e aviso', () => {
        render(<Controlado reqsIniciais={[{ tipo: 'desarmado' }]} />);
        tipo('desarmado');
        expect(screen.getByText('+ Adicionar requisito').disabled).toBe(true);
        expect(screen.getByText(/já está na lista/)).toBeTruthy();
    });
    it('contradicao: desarmado com arma exigida', () => {
        render(<Controlado reqsIniciais={[{ tipo: 'arma', id: '5' }]} />);
        tipo('desarmado');
        expect(screen.getByText('+ Adicionar requisito').disabled).toBe(true);
        expect(screen.getByText(/não combina com exigir arma/)).toBeTruthy();
    });
    it('contradicao: armaTipo com desarmado ja na lista', () => {
        render(<Controlado reqsIniciais={[{ tipo: 'desarmado' }]} />);
        tipo('armaTipo');
        fireEvent.click(within(screen.getByRole('group', { name: /Tipos de arma/ })).getByLabelText('Espada'));
        expect(screen.getByText('+ Adicionar requisito').disabled).toBe(true);
        expect(screen.getByText(/não combina/)).toBeTruthy();
    });
    it('contradicao: arma especifica com desarmado na lista', () => {
        render(<Controlado reqsIniciais={[{ tipo: 'desarmado' }]} />);
        tipo('arma');
        fireEvent.change(screen.getByLabelText('Qual'), { target: { value: '5' } });
        expect(screen.getByText('+ Adicionar requisito').disabled).toBe(true);
    });
    it('limite de 8: some o bloco de adicionar e o checkbox da origem nao marca', () => {
        const oito = Array.from({ length: 8 }, (_, i) => ({ tipo: 'ligado', ref: { tipo: 'poder', id: `x${i}` } }));
        render(<Controlado reqsIniciais={oito} />);
        expect(screen.getByText('Requisitos para usar (8/8)')).toBeTruthy();
        expect(screen.queryByLabelText('Tipo de requisito')).toBeNull();
        escolherOrigem('poder:1');
        expect(ultimo.requisitos).toHaveLength(8);
        expect(ultimo.origem).toMatchObject({ tipo: 'poder', id: '1' });
    });
    it('sem itens do tipo: select mostra aviso', () => {
        render(<Controlado f={{ poderes: [] }} />);
        expect(screen.getByText('Nada para escolher na ficha')).toBeTruthy();
    });
    it('poder que ja exige o item atual nao e oferecido como requisito (evita travamento mutuo)', () => {
        const f = ficha();
        f.poderes[1].requisitos = [{ tipo: 'ligado', ref: { tipo: 'poder', id: '3' } }];
        render(<Controlado f={f} chaveAtual="poder:3" />);
        const valores = [...screen.getByLabelText('Qual').querySelectorAll('option')].map(o => o.value);
        expect(valores).not.toContain('2');
        expect(valores).not.toContain('3');
        expect(valores).toContain('1');
    });
});

describe('OrigemRequisitosCampos - tipos de arma do Mestre', () => {
    it('jogador nao ve a criacao de tipos', () => {
        render(<Controlado />);
        tipo('armaTipo');
        expect(screen.queryByLabelText('Nome do tipo de arma novo')).toBeNull();
    });
    it('Mestre so ve quando o tipo escolhido e armaTipo', () => {
        useStore.setState({ isMestre: true });
        render(<Controlado />);
        expect(screen.queryByLabelText('Nome do tipo de arma novo')).toBeNull();
        tipo('armaTipo');
        expect(screen.getByLabelText('Nome do tipo de arma novo')).toBeTruthy();
        expect(screen.getByText('+ Criar tipo').disabled).toBe(true);
    });
    it('Mestre cria tipo: grava lista com os existentes + novo, normalizado', () => {
        useStore.setState({ isMestre: true, cenario: { tiposArmaExtra: ['rede'] } });
        render(<Controlado />);
        tipo('armaTipo');
        fireEvent.change(screen.getByLabelText('Nome do tipo de arma novo'), { target: { value: '  Tri.dente  ' } });
        fireEvent.click(screen.getByText('+ Criar tipo'));
        expect(salvarCaminhosDoCenario).toHaveBeenCalledWith({ tiposArmaExtra: ['rede', 'tridente'] });
        expect(screen.getByLabelText('Nome do tipo de arma novo').value).toBe('');
    });
    it('Mestre: tipo ja existente (mesmo sem acento) nao grava e avisa', () => {
        useStore.setState({ isMestre: true });
        const alerta = vi.spyOn(window, 'alert').mockImplementation(() => {});
        render(<Controlado />);
        tipo('armaTipo');
        fireEvent.change(screen.getByLabelText('Nome do tipo de arma novo'), { target: { value: 'LANCA' } });
        fireEvent.click(screen.getByText('+ Criar tipo'));
        expect(salvarCaminhosDoCenario).not.toHaveBeenCalled();
        expect(alerta).toHaveBeenCalled();
        alerta.mockRestore();
    });
    it('Mestre: limite de 40 tipos impede criar', () => {
        useStore.setState({ isMestre: true, cenario: { tiposArmaExtra: Array.from({ length: 40 }, (_, i) => `tipo${i}`) } });
        const alerta = vi.spyOn(window, 'alert').mockImplementation(() => {});
        render(<Controlado />);
        tipo('armaTipo');
        fireEvent.change(screen.getByLabelText('Nome do tipo de arma novo'), { target: { value: 'novo' } });
        fireEvent.click(screen.getByText('+ Criar tipo'));
        expect(salvarCaminhosDoCenario).not.toHaveBeenCalled();
        expect(alerta).toHaveBeenCalled();
        alerta.mockRestore();
    });
    it('tipo da mesa aparece como checkbox e Mestre pode apagar (com confirmacao)', () => {
        useStore.setState({ isMestre: true, cenario: { tiposArmaExtra: ['rede', 'tridente'] } });
        const conf = vi.spyOn(window, 'confirm').mockReturnValue(true);
        render(<Controlado />);
        tipo('armaTipo');
        expect(within(screen.getByRole('group', { name: /Tipos de arma/ })).getByLabelText('Rede')).toBeTruthy();
        fireEvent.click(screen.getAllByTitle('Apagar este tipo')[0]);
        expect(salvarCaminhosDoCenario).toHaveBeenCalledWith({ tiposArmaExtra: ['tridente'] });
        conf.mockRestore();
    });
    it('apagar cancelado nao grava', () => {
        useStore.setState({ isMestre: true, cenario: { tiposArmaExtra: ['rede'] } });
        const conf = vi.spyOn(window, 'confirm').mockReturnValue(false);
        render(<Controlado />);
        tipo('armaTipo');
        fireEvent.click(screen.getAllByTitle('Apagar este tipo')[0]);
        expect(salvarCaminhosDoCenario).not.toHaveBeenCalled();
        conf.mockRestore();
    });
    it('falha ao gravar (false) avisa o Mestre', async () => {
        useStore.setState({ isMestre: true });
        salvarCaminhosDoCenario.mockResolvedValueOnce(false);
        const alerta = vi.spyOn(window, 'alert').mockImplementation(() => {});
        render(<Controlado />);
        tipo('armaTipo');
        fireEvent.change(screen.getByLabelText('Nome do tipo de arma novo'), { target: { value: 'tridente' } });
        fireEvent.click(screen.getByText('+ Criar tipo'));
        await Promise.resolve(); await Promise.resolve();
        expect(alerta).toHaveBeenCalledWith(expect.stringMatching(/Não foi possível/));
        alerta.mockRestore();
    });
});

describe('RequisitosNoCartao', () => {
    const f = ficha();
    // Os nomes de origem/derivadas viram botões (ir até o item): o texto do selo fica dividido em elementos.
    const temSelo = (re) => [...document.querySelectorAll('.req-cartao-selo')].some(e => re.test(e.textContent));
    const montar = (item, extra = {}) => render(<RequisitosNoCartao item={item} tipo="poder" ficha={f} {...extra} />);

    it('item nulo ou sem origem/filhas/requisitos nao renderiza nada', () => {
        const { container } = render(<RequisitosNoCartao item={null} ficha={f} />);
        expect(container.innerHTML).toBe('');
        const r2 = montar({ id: 2, nome: 'Forma Beta' });
        expect(r2.container.querySelector('.req-cartao')).toBeNull();
    });
    it('mostra origem e derivadas', () => {
        montar(f.poderes[0]);
        expect(temSelo(/Derivadas: Filha da Alfa/)).toBe(true);
        cleanup();
        montar(f.poderes[2]);
        expect(temSelo(/Nasce de: Forma Alfa/)).toBe(true);
    });
    it('Falta quando requisito nao vale', () => {
        montar({ id: 10, nome: 'X', requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', id: '2' } }, { tipo: 'desarmado' }] });
        expect(screen.getByText(/⛔ Falta: Forma Beta ligado\(a\) · estar desarmado/)).toBeTruthy();
    });
    it('✅ quando todos cumpridos', () => {
        montar({ id: 10, nome: 'X', requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', id: '1' } }] });
        expect(screen.getByText(/✅ Requisitos cumpridos/)).toBeTruthy();
    });
    it('🔓 quando liberado pelo Mestre e faltava algo', () => {
        montar({ id: 10, nome: 'X', requisitosLiberados: true, requisitos: [{ tipo: 'desarmado' }, { tipo: 'pacto', id: 'zz' }] });
        expect(screen.getByText(/🔓 Liberada pelo Mestre/)).toBeTruthy();
        expect(screen.queryByText(/⛔/)).toBeNull();
    });
    it('liberado mas nada faltando mostra ✅', () => {
        montar({ id: 10, nome: 'X', requisitosLiberados: true, requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', id: '1' } }] });
        expect(screen.getByText(/✅/)).toBeTruthy();
    });
    it('botao do Mestre chama aoLiberar(id, true) e, se ja liberado, aoLiberar(id, false)', () => {
        const aoLiberar = vi.fn();
        montar({ id: 10, nome: 'X', requisitos: [{ tipo: 'desarmado' }, { tipo: 'pacto', id: 'zz' }] }, { isMestre: true, aoLiberar });
        fireEvent.click(screen.getByText(/Liberar sem requisitos/));
        expect(aoLiberar).toHaveBeenCalledWith(10, true);
        cleanup();
        montar({ id: 10, nome: 'X', requisitosLiberados: true, requisitos: [{ tipo: 'pacto', id: 'zz' }] }, { isMestre: true, aoLiberar });
        fireEvent.click(screen.getByText(/Voltar a exigir/));
        expect(aoLiberar).toHaveBeenLastCalledWith(10, false);
    });
    it('jogador nao ve o botao; sem aoLiberar tambem nao; sem requisitos tambem nao', () => {
        const item = { id: 10, nome: 'X', requisitos: [{ tipo: 'pacto', id: 'zz' }] };
        montar(item, { isMestre: false, aoLiberar: vi.fn() });
        expect(screen.queryByText(/Liberar sem requisitos/)).toBeNull();
        cleanup();
        montar(item, { isMestre: true });
        expect(screen.queryByText(/Liberar sem requisitos/)).toBeNull();
        cleanup();
        montar({ id: 2, nome: 'Forma Beta', nasceDe: { tipo: 'poder', id: 1 } }, { isMestre: true, aoLiberar: vi.fn() });
        expect(screen.queryByText(/Liberar sem requisitos/)).toBeNull();
    });
    it('tipo tecnica usa a chave de tecnica para derivadas', () => {
        const g = { ...ficha(), poderes: [{ id: 50, nome: 'Filha Tec', nasceDe: { tipo: 'tecnica', id: 'a' } }] };
        render(<RequisitosNoCartao item={g.ataquesElementais[0]} tipo="tecnica" ficha={g} />);
        expect(temSelo(/Derivadas: Filha Tec/)).toBe(true);
    });
    it('origem removida aparece como (removida)', () => {
        montar({ id: 11, nome: 'Orfa', nasceDe: { tipo: 'poder', id: 404 } });
        expect(screen.getByText(/Nasce de: \(removida\)/)).toBeTruthy();
    });
});
