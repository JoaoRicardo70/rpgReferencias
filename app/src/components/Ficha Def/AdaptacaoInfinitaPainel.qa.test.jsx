import React from 'react';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()), salvarCamposPersonagem: vi.fn(), enviarParaFeed: vi.fn(),
}));

import useStore from '../../stores/useStore';
import * as sync from '../../services/firebase-sync';
import AdaptacaoInfinitaPainel from './AdaptacaoInfinitaPainel';
import ClassificacaoPanel from './ClassificacaoPanel';
import { irParaCapitulo } from './testeNavegacaoFicha';
import { REGRAS_ADAPTACAO_INFINITA } from '../../core/adaptacaoInfinita';

// QA - AdaptacaoInfinitaPainel (regras da Adaptação Infinita no capítulo Marcadores & Adaptação).

const salvar = vi.fn();
function Harness({ isMestre = false, nome = 'Natsu' }) {
    const ficha = useStore(s => s.minhaFicha);
    const updateFicha = useStore(s => s.updateFicha);
    return <AdaptacaoInfinitaPainel ficha={ficha} updateFicha={updateFicha} salvar={salvar} isMestre={isMestre} nome={nome} />;
}
const regras = (...ids) => Object.fromEntries(ids.map(id => [id, true]));
const fichaBase = (ids = [], combate = {}, extra = {}) => ({ iniciativa: 10, vida: { base: 1000, atual: 1000 }, poderes: [], condicoes: [], acoes: { padrao: { max: 2, atual: 2 }, bonus: { max: 2, atual: 2 }, reacao: { max: 2, atual: 2 } }, combate: { adaptacaoRegras: regras(...ids), ...combate }, ...extra });
function montar(ficha, props = {}) {
    useStore.setState({ meuNome: 'Natsu', minhaFicha: ficha, isMestre: !!props.isMestre, personagens: {}, avisosAcao: [] });
    return render(<Harness {...props} />);
}
const ficha = () => useStore.getState().minhaFicha;
const caixas = () => Array.from(document.querySelectorAll('.adaptacao-infinita input[type="checkbox"]'));

beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, personagens: {}, avisosAcao: [] }); });

describe('visibilidade', () => {
    it('jogador sem regra ligada: nada', () => {
        const { container } = montar(fichaBase([]));
        expect(container.innerHTML).toBe('');
    });
    it('jogador vê só as regras ligadas, sem caixas e sem "Zerar a luta"', () => {
        montar(fichaBase(['acerto', 'queda']));
        expect(screen.getByLabelText('Regras da Adaptação Infinita')).toBeTruthy();
        expect(caixas()).toHaveLength(0);
        const itens = document.querySelectorAll('.adaptacao-infinita-regra');
        expect(itens).toHaveLength(2);
        expect(document.querySelector('.adaptacao-infinita-regras').textContent).toContain('+8 de Acerto por turno');
        expect(document.querySelector('.adaptacao-infinita-regras').textContent).not.toContain('Analisar a luta');
        expect(screen.queryByText('Zerar a luta')).toBeNull();
    });
    it('Mestre vê as seis regras com caixas, mesmo sem nenhuma ligada; sem regra, sem "Zerar a luta"', () => {
        montar(fichaBase([]), { isMestre: true });
        expect(caixas()).toHaveLength(REGRAS_ADAPTACAO_INFINITA.length);
        caixas().forEach(c => expect(c.checked).toBe(false));
        expect(screen.queryByText('Zerar a luta')).toBeNull();
    });
});

describe('Mestre liga e desliga', () => {
    it('marcar a caixa grava a regra e salva; desmarcar tira', () => {
        montar(fichaBase([]), { isMestre: true });
        fireEvent.click(caixas()[1]);
        expect(ficha().combate.adaptacaoRegras).toEqual({ acerto: true });
        expect(salvar).toHaveBeenCalledTimes(1);
        expect(caixas()[1].checked).toBe(true);
        expect(document.querySelectorAll('.adaptacao-infinita-regra.ligada')).toHaveLength(1);
        fireEvent.click(caixas()[1]);
        expect(ficha().combate.adaptacaoRegras).toEqual({});
    });
    it('"Zerar a luta" zera o que a luta rendeu e mantém as regras', () => {
        montar(fichaBase(['acerto', 'resistencia'], { adaptacaoInfinita: { turnos: 3 }, adaptacaoTipos: { marco: 'k', golpes: { fogo: 1 }, niveis: { 'basicos:fogo': 2 }, total: 2 } }), { isMestre: true });
        expect(screen.getByText('+24')).toBeTruthy();
        fireEvent.click(screen.getByText('Zerar a luta'));
        expect(ficha().combate.adaptacaoInfinita).toBeUndefined();
        expect(ficha().combate.adaptacaoTipos).toEqual({ marco: 'k', golpes: { fogo: 1 } });
        expect(ficha().combate.adaptacaoRegras).toEqual({ acerto: true, resistencia: true });
        expect(screen.getByText('+0')).toBeTruthy();
        expect(salvar).toHaveBeenCalled();
    });
});

describe('o que a luta rendeu', () => {
    it('Acerto e Resistência por turno', () => {
        montar(fichaBase(['acerto', 'ca'], { adaptacaoInfinita: { turnos: 1, atingido: 2 } }));
        const st = document.querySelector('.adaptacao-infinita [role="status"]').textContent;
        expect(st).toContain('+8');
        expect(st).toContain('1 turno');
        expect(st).toContain('+16');
        expect(st).toContain('2 turnos atingido');
    });
    it('tabela só com a regra resistencia', () => {
        montar(fichaBase(['acerto']));
        expect(screen.queryByText('Golpes para ficar Resistente e Imune')).toBeNull();
        cleanup();
        montar(fichaBase(['resistencia']));
        expect(screen.getByText('Golpes para ficar Resistente e Imune')).toBeTruthy();
        expect(document.querySelector('.adaptacao-infinita-tabela').textContent).toContain('Destruição, Criação e Cosmos: 6 para Resistência (sem Imunidade)');
    });
    it('sem golpes: aviso; com golpes: estado de cada elemento e condições', () => {
        montar(fichaBase(['resistencia']));
        expect(screen.getByText('Nenhum golpe contado nesta luta ainda.')).toBeTruthy();
        cleanup();
        montar(fichaBase(['resistencia'], { adaptacaoTipos: { marco: 'k', niveis: { 'basicos:fogo': 1, 'basicos:raio': 2, 'primordiais:trevas': 5, 'astrais:vida': 1 }, estados: { queimado: 6, lento: 5, sangrando: 1 } } }));
        const lista = document.querySelector('.adaptacao-infinita-lista').textContent;
        expect(lista).toContain('Fogo: contando (1 golpe, faltam 1)');
        expect(lista).toContain('Raio: Resistente (50%) (2 golpes, faltam 2)');
        expect(lista).toContain('Trevas: Imune (5 golpes)');
        expect(lista).toContain('sem Resistência por golpes');
        expect(lista).toContain('Queimado: Imune (6 vezes)');
        expect(lista).toContain('Lento: vantagem para resistir (5 vezes)');
        expect(lista).toContain('Sangrando: contando (1 vez)');
        expect(document.querySelectorAll('.adaptacao-infinita-imune').length).toBe(1);
    });
    it('queda: textos para não caído, caído e já caiu', () => {
        montar(fichaBase(['queda']));
        expect(screen.getByText(/Ao cair a 0 de Vida, fica imune/)).toBeTruthy();
        cleanup();
        montar(fichaBase(['queda'], { adaptacaoTipos: { marco: 'k', caido: true } }));
        expect(screen.getByText(/Caiu a 0 de Vida: imune/)).toBeTruthy();
        cleanup();
        montar(fichaBase(['queda'], { adaptacaoTipos: { marco: 'k', caido: false, imunesEstados: { lento: true } } }));
        expect(screen.getByText(/Já caiu nesta luta/)).toBeTruthy();
    });
    it('queda sem resistencia: condições contadas não aparecem na lista (só elementos)', () => {
        montar(fichaBase(['queda'], { adaptacaoTipos: { marco: 'k', niveis: { 'basicos:fogo': 1 }, estados: { queimado: 3 } } }));
        const lista = document.querySelector('.adaptacao-infinita-lista').textContent;
        expect(lista).toContain('Fogo');
        expect(lista).not.toContain('Queimado');
    });
    it('continuo: aviso e imunes', () => {
        montar(fichaBase(['continuo'], { adaptacaoInfinita: { imuneDot: { queimado: true } } }));
        expect(screen.getByText(/Dano contínuo sai depois de 2 turnos seus\. Imune a: Queimado\./)).toBeTruthy();
    });
});

describe('análise da luta', () => {
    it('fora da luta: aviso, sem formulário', () => {
        montar(fichaBase(['analise'], {}, { iniciativa: 0 }));
        expect(screen.getByText(/A análise começa quando você entra na luta/)).toBeTruthy();
        expect(screen.queryByText('Começar')).toBeNull();
    });
    it('na luta: Começar fica desligado sem dificuldade válida', () => {
        montar(fichaBase(['analise']));
        const botao = screen.getByText('Começar');
        expect(botao.disabled).toBe(true);
        const campo = document.querySelector('.adaptacao-infinita-analise input[type="number"]');
        fireEvent.change(campo, { target: { value: '0' } });
        expect(botao.disabled).toBe(true);
        fireEvent.change(campo, { target: { value: '-2' } });
        expect(botao.disabled).toBe(true);
        fireEvent.click(botao);
        expect(ficha().combate.adaptacaoAnalise).toBeUndefined();
    });
    it('começa, gasta 1 Ação padrão por clique e manda o Feed ao concluir', () => {
        montar(fichaBase(['analise']));
        const campo = document.querySelector('.adaptacao-infinita-analise input[type="number"]');
        fireEvent.change(campo, { target: { value: '2' } });
        fireEvent.click(screen.getByText('Começar'));
        expect(ficha().combate.adaptacaoAnalise).toEqual({ dificuldade: 2, gastas: 0 });
        expect(screen.getByText('0 de 2 Ações')).toBeTruthy();

        fireEvent.click(screen.getByText('Gastar 1 Ação'));
        expect(ficha().combate.adaptacaoAnalise.gastas).toBe(1);
        expect(ficha().acoes.padrao.atual).toBe(1);
        expect(sync.enviarParaFeed).not.toHaveBeenCalled();
        expect(screen.getByText('1 de 2 Ações')).toBeTruthy();

        fireEvent.click(screen.getByText('Gastar 1 Ação'));
        expect(ficha().acoes.padrao.atual).toBe(0);
        expect(sync.enviarParaFeed).toHaveBeenCalledTimes(1);
        const msg = sync.enviarParaFeed.mock.calls[0][0];
        expect(msg).toMatchObject({ tipo: 'sistema', nome: 'Natsu' });
        expect(msg.texto).toContain('Natsu terminou de analisar a luta (2 Ações)');
        expect(screen.getByText(/Análise concluída \(2 Ações\)/)).toBeTruthy();

        fireEvent.click(screen.getByText('Nova análise'));
        expect(ficha().combate.adaptacaoAnalise).toBeUndefined();
        expect(screen.getByText('Começar')).toBeTruthy();
    });
    it('dificuldade 1: singular no texto do Feed', () => {
        montar(fichaBase(['analise'], { adaptacaoAnalise: { dificuldade: 1, gastas: 0 } }));
        expect(screen.getByText('0 de 1 Ação')).toBeTruthy();
        fireEvent.click(screen.getByText('Gastar 1 Ação'));
        expect(sync.enviarParaFeed.mock.calls[0][0].texto).toContain('(1 Ação)');
    });
    it('sem Ação sobrando: botão desligado com a dica', () => {
        montar(fichaBase(['analise'], { adaptacaoAnalise: { dificuldade: 3, gastas: 1 } }, { acoes: { padrao: { max: 2, atual: 0 }, bonus: { max: 2, atual: 2 }, reacao: { max: 2, atual: 2 } } }));
        const b = screen.getByText('Gastar 1 Ação');
        expect(b.disabled).toBe(true);
        expect(b.getAttribute('title')).toMatch(/Sem Ação sobrando/);
    });
    it('Cancelar apaga a análise em andamento', () => {
        montar(fichaBase(['analise'], { adaptacaoAnalise: { dificuldade: 3, gastas: 1 } }));
        fireEvent.click(screen.getByText('Cancelar'));
        expect(ficha().combate.adaptacaoAnalise).toBeUndefined();
    });
    it('análise em andamento continua visível fora da luta', () => {
        montar(fichaBase(['analise'], { adaptacaoAnalise: { dificuldade: 3, gastas: 1 } }, { iniciativa: 0 }));
        expect(screen.getByText('1 de 3 Ações')).toBeTruthy();
    });
    it('sem nome: Feed usa "Alguém"', () => {
        useStore.setState({ meuNome: '', minhaFicha: fichaBase(['analise'], { adaptacaoAnalise: { dificuldade: 1, gastas: 0 } }), isMestre: false });
        render(<Harness nome="" />);
        fireEvent.click(screen.getByText('Gastar 1 Ação'));
        expect(sync.enviarParaFeed.mock.calls[0][0]).toMatchObject({ nome: 'Alguém' });
    });
});

describe('dentro do ClassificacaoPanel (capítulo Marcadores & Adaptação)', () => {
    function montarPainel(f, { isMestre = false } = {}) {
        useStore.setState({ meuNome: 'Natsu', minhaFicha: f, isMestre, personagens: {}, divisorPoderMesa: 1, avisosAcao: [] });
        return render(<ClassificacaoPanel />);
    }
    it('jogador com Poder Acumulativo e regra ligada vê o painel no capítulo', () => {
        montarPainel({ hierarquia: { poder: true, poderVertente: 'Acumulativo' }, marcadores: [], combate: { adaptacaoRegras: { acerto: true } }, iniciativa: 0 });
        irParaCapitulo('acumulativo');
        const painel = screen.getByLabelText('Regras da Adaptação Infinita');
        expect(within(painel).getByText(/\+8 de Acerto por turno/)).toBeTruthy();
    });
    it('Mestre liga uma regra pelo capítulo do Acumulativo (Poder ainda selado)', () => {
        montarPainel({ hierarquia: { poderVertente: 'Acumulativo' }, marcadores: [], combate: {} }, { isMestre: true });
        irParaCapitulo('acumulativo');
        const painel = screen.getByLabelText('Regras da Adaptação Infinita');
        const caixa = painel.querySelectorAll('input[type="checkbox"]')[0];
        fireEvent.click(caixa);
        expect(ficha().combate.adaptacaoRegras).toEqual({ resistencia: true });
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
    });
    it('jogador sem nada em uso e sem selos: sem capítulo e sem painel', () => {
        montarPainel({ hierarquia: {}, marcadores: [], combate: {} });
        expect(screen.queryByLabelText('Regras da Adaptação Infinita')).toBeNull();
        expect(screen.getByText(/Nada da Hierarquia da Alma liberado ainda/)).toBeTruthy();
    });
    it('jogador com só a regra ligada (sem selos) vê Marcadores & Adaptação no Comum', () => {
        montarPainel({ hierarquia: {}, marcadores: [], combate: { adaptacaoRegras: { queda: true } } });
        expect(screen.getByLabelText('Regras da Adaptação Infinita')).toBeTruthy();
    });
});

describe('"Limpar todos" dos Stacks (PaginaMarcadores)', () => {
    function montarPainel(f, { isMestre = false } = {}) {
        useStore.setState({ meuNome: 'Natsu', minhaFicha: f, isMestre, personagens: {}, divisorPoderMesa: 1, avisosAcao: [] });
        return render(<ClassificacaoPanel />);
    }
    const comLuta = () => ({ hierarquia: { poder: true, poderVertente: 'Acumulativo' }, marcadores: [{ id: 'm1', nome: 'Fúria', alvo: 'acerto', bonus: 2, stacks: 1, aprovado: true }], combate: { adaptacaoRegras: { acerto: true }, adaptacaoInfinita: { turnos: 3 }, adaptacaoTipos: { marco: 'k', niveis: { 'basicos:fogo': 1 } } } });
    it('jogador limpa os Stacks mas não o que a Adaptação Infinita rendeu', () => {
        const conf = vi.spyOn(window, 'confirm').mockReturnValue(true);
        montarPainel(comLuta());
        irParaCapitulo('acumulativo');
        fireEvent.click(screen.getByText('🧹 Limpar todos'));
        expect(ficha().marcadores).toEqual([]);
        expect(ficha().combate.adaptacaoInfinita).toEqual({ turnos: 3 });
        expect(ficha().combate.adaptacaoTipos.niveis).toEqual({ 'basicos:fogo': 1 });
        conf.mockRestore();
    });
    it('Mestre limpa também a Adaptação Infinita (regras ficam)', () => {
        const conf = vi.spyOn(window, 'confirm').mockReturnValue(true);
        montarPainel(comLuta(), { isMestre: true });
        irParaCapitulo('acumulativo');
        fireEvent.click(screen.getByText('🧹 Limpar todos'));
        expect(ficha().combate.adaptacaoInfinita).toBeUndefined();
        expect(ficha().combate.adaptacaoTipos.niveis).toBeUndefined();
        expect(ficha().combate.adaptacaoRegras).toEqual({ acerto: true });
        conf.mockRestore();
    });
    it('cancelar a confirmação não mexe em nada', () => {
        const conf = vi.spyOn(window, 'confirm').mockReturnValue(false);
        montarPainel(comLuta(), { isMestre: true });
        irParaCapitulo('acumulativo');
        fireEvent.click(screen.getByText('🧹 Limpar todos'));
        expect(ficha().marcadores).toHaveLength(1);
        expect(ficha().combate.adaptacaoInfinita).toEqual({ turnos: 3 });
        conf.mockRestore();
    });
});
