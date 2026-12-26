import React from 'react';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()), salvarCamposPersonagem: vi.fn(), enviarParaFeed: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(), aplicarDanoDireto: vi.fn(),
}));
const h = vi.hoisted(() => ({ reais: null }));
vi.mock('../../services/habilidadesEfeitos', async (importOriginal) => {
    const actual = await importOriginal();
    h.reais = actual;
    return { ...actual, aplicarEfeitosDaHabilidade: vi.fn(() => ({ textos: ['Zed ficou Sangrando'], textosMestre: ['🎲 Zed rolou 3'] })) };
});

import useStore from '../../stores/useStore';
import * as sync from '../../services/firebase-sync';
import * as efeitos from '../../services/habilidadesEfeitos';
import ForcaPainel from './ForcaPainel';
import { FichaAlvoProvider } from '../Ficha Def/FichaAlvoContext';
import { MARCA_FANTASMA } from '../../core/ilusoes';
import { idAlvoPersonagem } from '../../core/alvoCombate';

const MAE = 'neutro-telecinese'; // Telecinese: custo fixo (20% na maestria 0)
const TUDO = { luz: 100, sombrio: 100, neutro: 100 };
const SANGRA = [{ id: 'sangrando', stacks: 2, duracao: 3, teste: { atributo: 'constituicao', cd: 15 } }];
const comAcesso = (estados) => ({
    energiaForca: { max: 200 },
    forcaConexao: { acesso: true, afinidades: { ...TUDO }, tecnicas: { [MAE]: { maestriaPct: 0, usos: 0, ...(estados ? { estados } : {}) } } },
});
const OUTROS = { Zed: { nome: 'Zed' }, Bia: { nome: 'Bia' } };
const montar = (f, { isMestre = false, modo = 'completo', personagens = OUTROS, cenario = {}, extra = {} } = {}) => {
    useStore.setState({ meuNome: 'Ana', minhaFicha: f, isMestre, personagens: { Ana: f, ...personagens }, cenario, alvoSelecionado: null, ...extra });
    return render(<ForcaPainel modo={modo} />);
};
const ficha = () => useStore.getState().minhaFicha;
const usarBtn = () => screen.getByRole('button', { name: 'Usar Telecinese' });
const seletor = () => screen.queryByRole('group', { name: /Em quem Telecinese acerta/ });
const nomesNoSeletor = () => within(seletor()).getAllByRole('checkbox').map(c => c.parentElement.textContent.trim());

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, personagens: {}, cenario: {}, alvoSelecionado: null }); });

describe('QA ForcaPainel — estados (debuffs) das técnicas', () => {
    it('técnica sem estados: Usar gasta na hora, sem seletor nem aplicar efeitos', () => {
        montar(comAcesso());
        expect(screen.queryByRole('list', { name: /Estados de/ })).toBeNull();
        fireEvent.click(usarBtn());
        expect(seletor()).toBeNull();
        expect(ficha().energiaForca.atual).toBe(150);
        expect(efeitos.aplicarEfeitosDaHabilidade).not.toHaveBeenCalled();
        expect(sync.enviarParaFeed).toHaveBeenCalledTimes(1);
        expect(sync.enviarParaFeed.mock.calls[0][0]).not.toHaveProperty('textoMestre');
    });

    it('cartão lista os chips dos estados', () => {
        montar(comAcesso([...SANGRA, { id: 'lento', stacks: 1, apenasCritico: true, duracao: 1 }]));
        const chips = within(screen.getByRole('list', { name: 'Estados de Telecinese' })).getAllByRole('listitem').map(li => li.textContent);
        expect(chips).toHaveLength(2);
        expect(chips[0]).toMatch(/Sangrando ×2 · ⏳ 3 turnos · teste de Constituição CD 15/);
        expect(chips[1]).toMatch(/Lento · ⏳ 1 turno/);
        expect(chips[1]).not.toMatch(/só em crítico/); // técnica da Força não tem crítico: a marca é ignorada
        expect(chips[1]).not.toMatch(/×1/);
    });

    it('com estados: Usar abre o seletor (sem gastar), lista alvos visíveis e desabilita Usar', () => {
        montar(comAcesso(SANGRA));
        fireEvent.click(usarBtn());
        expect(seletor()).toBeTruthy();
        expect(ficha().energiaForca?.atual).toBeUndefined();
        expect(usarBtn().disabled).toBe(true);
        expect(nomesNoSeletor()).toEqual(['Bia', 'Zed']); // ordenado, sem a própria Ana
        expect(screen.getByRole('button', { name: 'Confirmar Telecinese' }).textContent).toBe('Confirmar (0)');
        expect(screen.getByRole('button', { name: 'Confirmar Telecinese' }).disabled).toBe(true);
    });

    it('Confirmar gasta, chama aplicarEfeitosDaHabilidade com os alvos e manda UMA linha ao Feed com textoMestre', () => {
        montar(comAcesso(SANGRA));
        fireEvent.click(usarBtn());
        fireEvent.click(screen.getByLabelText('Zed'));
        expect(screen.getByRole('button', { name: 'Confirmar Telecinese' }).textContent).toBe('Confirmar (1)');
        fireEvent.click(screen.getByRole('button', { name: 'Confirmar Telecinese' }));
        expect(ficha().energiaForca.atual).toBe(150);
        expect(ficha().forcaConexao.tecnicas[MAE].usos).toBe(1);
        expect(efeitos.aplicarEfeitosDaHabilidade).toHaveBeenCalledTimes(1);
        const arg = efeitos.aplicarEfeitosDaHabilidade.mock.calls[0][0];
        expect(arg.hab).toEqual({ nome: 'Telecinese', tipo: 'ativa', estados: SANGRA });
        expect(arg.poder).toBeNull();
        expect(arg.alvos).toEqual(['Zed']);
        expect(arg.usuario.nome).toBe('Ana');
        expect(typeof arg.usuario.updateFicha).toBe('function');
        expect(typeof arg.usuario.salvar).toBe('function');
        expect(sync.enviarParaFeed).toHaveBeenCalledTimes(1);
        const linha = sync.enviarParaFeed.mock.calls[0][0];
        expect(linha.tipo).toBe('sistema');
        expect(linha.texto).toMatch(/^Ana .*Telecinese.* · Zed ficou Sangrando$/);
        expect(linha.textoMestre).toBe('🎲 Zed rolou 3');
        expect(seletor()).toBeNull();
    });

    it('desmarcar alvo e múltiplos alvos', () => {
        montar(comAcesso(SANGRA));
        fireEvent.click(usarBtn());
        fireEvent.click(screen.getByLabelText('Zed'));
        fireEvent.click(screen.getByLabelText('Bia'));
        fireEvent.click(screen.getByLabelText('Zed'));
        fireEvent.click(screen.getByLabelText('Zed'));
        fireEvent.click(screen.getByRole('button', { name: 'Confirmar Telecinese' }));
        expect(efeitos.aplicarEfeitosDaHabilidade.mock.calls[0][0].alvos.sort()).toEqual(['Bia', 'Zed']);
    });

    it('sem textosMestre: a linha do Feed não leva textoMestre', () => {
        efeitos.aplicarEfeitosDaHabilidade.mockReturnValueOnce({ textos: [], textosMestre: [] });
        montar(comAcesso(SANGRA));
        fireEvent.click(usarBtn());
        fireEvent.click(screen.getByLabelText('Zed'));
        fireEvent.click(screen.getByRole('button', { name: 'Confirmar Telecinese' }));
        expect(sync.enviarParaFeed.mock.calls[0][0]).not.toHaveProperty('textoMestre');
    });

    it('"Usar sem alvo" gasta sem aplicar estados', () => {
        montar(comAcesso(SANGRA));
        fireEvent.click(usarBtn());
        fireEvent.click(screen.getByLabelText('Zed'));
        fireEvent.click(screen.getByRole('button', { name: 'Usar sem alvo' }));
        expect(ficha().energiaForca.atual).toBe(150);
        expect(efeitos.aplicarEfeitosDaHabilidade).not.toHaveBeenCalled();
        expect(sync.enviarParaFeed).toHaveBeenCalledTimes(1);
        expect(seletor()).toBeNull();
    });

    it('Cancelar fecha sem gastar e limpa a escolha', () => {
        montar(comAcesso(SANGRA));
        fireEvent.click(usarBtn());
        fireEvent.click(screen.getByLabelText('Zed'));
        fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
        expect(seletor()).toBeNull();
        expect(ficha().energiaForca?.atual).toBeUndefined();
        expect(sync.enviarParaFeed).not.toHaveBeenCalled();
        fireEvent.click(usarBtn());
        expect(screen.getByLabelText('Zed').checked).toBe(false);
    });

    it('ninguém à vista: aviso, Confirmar desabilitado, "Usar sem alvo" funciona', () => {
        montar(comAcesso(SANGRA), { personagens: {} });
        fireEvent.click(usarBtn());
        expect(screen.getByText('Ninguém à vista para receber os estados.')).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Confirmar Telecinese' }).disabled).toBe(true);
        fireEvent.click(screen.getByRole('button', { name: 'Usar sem alvo' }));
        expect(ficha().energiaForca.atual).toBe(150);
    });

    it('alvo que some da vista com o seletor aberto não recebe (Confirmar conta só os visíveis)', () => {
        montar(comAcesso(SANGRA));
        fireEvent.click(usarBtn());
        fireEvent.click(screen.getByLabelText('Zed'));
        fireEvent.click(screen.getByLabelText('Bia'));
        // Zed fica oculto no Mapa
        React.act(() => { useStore.setState({ cenario: { tokensOcultos: ['Zed'] } }); });
        expect(nomesNoSeletor()).toEqual(['Bia']);
        expect(screen.getByRole('button', { name: 'Confirmar Telecinese' }).textContent).toBe('Confirmar (1)');
        fireEvent.click(screen.getByRole('button', { name: 'Confirmar Telecinese' }));
        expect(efeitos.aplicarEfeitosDaHabilidade.mock.calls[0][0].alvos).toEqual(['Bia']);
    });

    it('filtra fantasmas e ocultos (jogador); Mestre vê ocultos', () => {
        const personagens = { ...OUTROS, [`Eco${MARCA_FANTASMA}`]: { nome: 'Eco' }, Kai: { nome: 'Kai' } };
        montar(comAcesso(SANGRA), { personagens, cenario: { tokensOcultos: ['Kai'] } });
        fireEvent.click(usarBtn());
        expect(nomesNoSeletor()).toEqual(['Bia', 'Zed']);
        cleanup();
        montar(comAcesso(SANGRA), { personagens, cenario: { tokensOcultos: ['Kai'] }, isMestre: true, modo: 'combate' });
        fireEvent.click(usarBtn());
        expect(nomesNoSeletor()).toEqual(['Bia', 'Kai', 'Zed']);
    });

    it('cego (vultos): só o alvo mirado, mostrado como "vulto"; cego (nada): ninguém', () => {
        const cega = { ...comAcesso(SANGRA), condicoes: [{ id: 'cego', stacks: 1 }] };
        montar(cega, { cenario: { percepcaoCegos: { Ana: 'vultos' } }, extra: { alvoSelecionado: idAlvoPersonagem('Zed') } });
        fireEvent.click(usarBtn());
        expect(nomesNoSeletor()).toEqual(['vulto']);
        fireEvent.click(within(seletor()).getByRole('checkbox'));
        fireEvent.click(screen.getByRole('button', { name: 'Confirmar Telecinese' }));
        expect(efeitos.aplicarEfeitosDaHabilidade.mock.calls[0][0].alvos).toEqual(['Zed']);
        cleanup();
        montar({ ...comAcesso(SANGRA), condicoes: [{ id: 'cego', stacks: 1 }] }, { cenario: { percepcaoCegos: { Ana: 'nada' } }, extra: { alvoSelecionado: idAlvoPersonagem('Zed') } });
        fireEvent.click(usarBtn());
        expect(screen.getByText('Ninguém à vista para receber os estados.')).toBeTruthy();
    });

    it('falha ao aplicar estados: o gasto vale e o Feed avisa para aplicar à mão', () => {
        const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
        efeitos.aplicarEfeitosDaHabilidade.mockImplementationOnce(() => { throw new Error('boom'); });
        montar(comAcesso(SANGRA));
        fireEvent.click(usarBtn());
        fireEvent.click(screen.getByLabelText('Zed'));
        fireEvent.click(screen.getByRole('button', { name: 'Confirmar Telecinese' }));
        expect(ficha().energiaForca.atual).toBe(150);
        expect(sync.enviarParaFeed.mock.calls[0][0].texto).toMatch(/Não consegui aplicar os estados: aplique à mão/);
        expect(erro).toHaveBeenCalled();
        erro.mockRestore();
    });

    it('Força insuficiente: Confirmar e "Usar sem alvo" desabilitados no seletor', () => {
        const f = comAcesso(SANGRA);
        montar(f);
        fireEvent.click(usarBtn());
        fireEvent.click(screen.getByLabelText('Zed'));
        React.act(() => { useStore.setState({ minhaFicha: { ...ficha(), energiaForca: { max: 200, atual: 5 } } }); });
        expect(screen.getByRole('button', { name: 'Confirmar Telecinese' }).disabled).toBe(true);
        expect(screen.getByRole('button', { name: 'Usar sem alvo' }).disabled).toBe(true);
    });

    it('Mestre (completo) adiciona, altera e remove estados; jogador e modo combate não veem o editor', () => {
        montar(comAcesso(), { isMestre: true });
        const editor = screen.getByText(/🩸 Estados \(debuffs\)/).closest('details');
        fireEvent.click(within(editor).getByRole('button', { name: '+ Estado' }));
        expect(ficha().forcaConexao.tecnicas[MAE]).toEqual({ maestriaPct: 0, usos: 0, estados: [{ id: 'sangrando', stacks: 1 }] });
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
        expect(within(editor).getByText(/🩸 Estados \(debuffs\) \(1\)/)).toBeTruthy();
        fireEvent.change(within(editor).getByLabelText('Stacks'), { target: { value: '4' } });
        expect(ficha().forcaConexao.tecnicas[MAE].estados).toEqual([{ id: 'sangrando', stacks: 4 }]);
        expect(screen.getByRole('list', { name: 'Estados de Telecinese' })).toBeTruthy();
        fireEvent.click(within(editor).getByRole('button', { name: 'Remover estado' }));
        expect(ficha().forcaConexao.tecnicas[MAE]).toEqual({ maestriaPct: 0, usos: 0 });
        cleanup();
        montar(comAcesso(SANGRA));
        expect(screen.queryByText(/🩸 Estados \(debuffs\)/)).toBeNull();
        cleanup();
        montar(comAcesso(SANGRA), { isMestre: true, modo: 'combate' });
        expect(screen.queryByText(/🩸 Estados \(debuffs\)/)).toBeNull();
    });

    it('Mestre no Grimório de outro personagem: alvos excluem o dono, usuário é o dono', () => {
        const zed = comAcesso(SANGRA);
        useStore.setState({ meuNome: 'GM', minhaFicha: {}, isMestre: true, personagens: { Zed: zed, Bia: { nome: 'Bia' } }, cenario: {} });
        render(<FichaAlvoProvider nome="Zed"><ForcaPainel modo="combate" /></FichaAlvoProvider>);
        fireEvent.click(usarBtn());
        expect(nomesNoSeletor()).toEqual(['Bia']);
        fireEvent.click(screen.getByLabelText('Bia'));
        fireEvent.click(screen.getByRole('button', { name: 'Confirmar Telecinese' }));
        expect(useStore.getState().personagens.Zed.energiaForca.atual).toBe(150);
        expect(efeitos.aplicarEfeitosDaHabilidade.mock.calls[0][0].usuario.nome).toBe('Zed');
        expect(sync.enviarParaFeed.mock.calls[0][0].texto).toMatch(/^Zed /);
    });

    it('integração com o serviço real: estado sem teste entra no alvo remoto via salvarCamposPersonagem', () => {
        efeitos.aplicarEfeitosDaHabilidade.mockImplementationOnce((...a) => h.reais.aplicarEfeitosDaHabilidade(...a));
        montar(comAcesso([{ id: 'sangrando', stacks: 2 }]), { isMestre: true, modo: 'combate' });
        fireEvent.click(usarBtn());
        fireEvent.click(screen.getByLabelText('Zed'));
        fireEvent.click(screen.getByRole('button', { name: 'Confirmar Telecinese' }));
        expect(sync.salvarCamposPersonagem).toHaveBeenCalled();
        const [quem, campos] = sync.salvarCamposPersonagem.mock.calls.find(c => c[0] === 'Zed');
        expect(quem).toBe('Zed');
        expect(JSON.stringify(campos.condicoes)).toMatch(/sangrando/);
    });

    it('integração: um "só em crítico" antigo vira estado normal na Força (Usar não tem crítico) e é aplicado', () => {
        efeitos.aplicarEfeitosDaHabilidade.mockImplementationOnce((...a) => h.reais.aplicarEfeitosDaHabilidade(...a));
        montar(comAcesso([{ id: 'sangrando', stacks: 2, apenasCritico: true }]), { isMestre: true, modo: 'combate' });
        fireEvent.click(usarBtn());
        fireEvent.click(screen.getByLabelText('Zed'));
        fireEvent.click(screen.getByRole('button', { name: 'Confirmar Telecinese' }));
        expect(sync.salvarCamposPersonagem.mock.calls.filter(c => c[0] === 'Zed').length).toBeGreaterThan(0);
    });
});
