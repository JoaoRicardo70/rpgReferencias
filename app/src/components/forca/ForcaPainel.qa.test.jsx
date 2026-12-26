import React from 'react';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()), salvarCamposPersonagem: vi.fn(), enviarParaFeed: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
}));

import useStore from '../../stores/useStore';
import * as sync from '../../services/firebase-sync';
import ForcaPainel from './ForcaPainel';
import { FichaAlvoProvider } from '../Ficha Def/FichaAlvoContext';
import { CATALOGO_FORCA } from '../../core/forcaCatalogo';

const FAIXA = 'luz-limpar-a-mente';
const MAE = 'neutro-telecinese';
const base = (extra = {}) => ({ energiaForca: { max: 200 }, ...extra });
const TUDO = { luz: 100, sombrio: 100, neutro: 100 };
const comAcesso = (ids = [], afinidades = TUDO) => base({ forcaConexao: { acesso: true, afinidades: { ...afinidades }, tecnicas: Object.fromEntries(ids.map(i => [i, { maestriaPct: 0, usos: 0 }])) } });
const barraForca = () => screen.getByRole('meter', { name: 'Força' });
const LADOS = ['Lado da Luz', 'Lado Sombrio', 'Neutro'];
const custoNaTela = () => document.querySelector('.forca-tecnica-custo').textContent;
const montar = (ficha, { isMestre = false, modo = 'completo' } = {}) => {
    useStore.setState({ meuNome: 'Ana', minhaFicha: ficha, isMestre, personagens: {} });
    return render(<ForcaPainel modo={modo} />);
};
const ficha = () => useStore.getState().minhaFicha;
const itens = () => Array.from(document.querySelectorAll('.forca-catalogo-item'));
const filtrar = (rotulo, value) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value } });

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, personagens: {} }); });

describe('QA ForcaPainel', () => {
    it('jogador sem acesso só vê o aviso', () => {
        montar(base());
        expect(screen.getByText(/Sem conexão com a Força/)).toBeTruthy();
        expect(screen.queryByRole('meter')).toBeNull();
        expect(screen.queryByText(/Catálogo da Força/)).toBeNull();
    });
    it('sem ficha não renderiza', () => {
        const { container } = montar(null);
        expect(container.firstChild).toBeNull();
    });
    it('Mestre liga acesso, ajusta afinidade, abre o Catálogo, filtra e ensina', () => {
        montar(base(), { isMestre: true });
        fireEvent.click(screen.getByRole('checkbox'));
        expect(ficha().forcaConexao.acesso).toBe(true);
        filtrar('Afinidade com Lado Sombrio (%)', '70');
        expect(ficha().forcaConexao.afinidades).toEqual({ luz: 0, sombrio: 70, neutro: 0 });
        expect(sync.salvarFichaSilencioso).toHaveBeenCalledTimes(2);

        fireEvent.click(screen.getByText(/Catálogo da Força/));
        expect(itens()).toHaveLength(30);
        fireEvent.click(screen.getByText(`Mostrar mais (${CATALOGO_FORCA.length - 30})`));
        expect(itens()).toHaveLength(60);

        filtrar('Filtrar por Família', 'solar');
        expect(itens()).toHaveLength(CATALOGO_FORCA.filter(t => t.familia === 'solar').length);
        filtrar('Filtrar por tipo', 'ultimate');
        expect(itens()).toHaveLength(6);
        filtrar('Buscar técnica da Força', 'tiro dourado');
        expect(itens()).toHaveLength(1);
        fireEvent.click(within(itens()[0]).getByText('Ensinar'));
        expect(ficha().forcaConexao.tecnicas['solar-tiro-dourado']).toEqual({ maestriaPct: 0, usos: 0 });
        expect(within(itens()[0]).getByText(/Conhecida/)).toBeTruthy();
        expect(screen.getByText(/Técnicas conhecidas \(1\)/)).toBeTruthy();
    });
    it('filtro por Lado, sem Família, busca sem acento e resultado vazio', () => {
        montar(comAcesso(), { isMestre: true });
        filtrar('Filtrar por Família', '-');
        filtrar('Filtrar por Lado', 'neutro');
        expect(itens()).toHaveLength(CATALOGO_FORCA.filter(t => t.lado === 'neutro').length);
        filtrar('Buscar técnica da Força', '  TELECINESE ');
        expect(itens().length).toBeGreaterThan(0);
        filtrar('Buscar técnica da Força', 'zzzzz');
        expect(itens()).toHaveLength(0);
        expect(screen.getByText('Nenhuma técnica com esse filtro.')).toBeTruthy();
    });
    it('técnica com faixa: slider, custo, Usar gasta a Força e manda ao Feed', () => {
        montar(comAcesso([FAIXA]));
        expect(screen.getByText('10% a 50%')).toBeTruthy();
        const slider = screen.getByRole('slider');
        expect([slider.min, slider.max, slider.value]).toEqual(['10', '50', '10']);
        fireEvent.change(slider, { target: { value: '30' } });
        fireEvent.click(screen.getByRole('button', { name: /Usar/ }));
        expect(ficha().energiaForca.atual).toBe(140);
        expect(ficha().forcaConexao.tecnicas[FAIXA].usos).toBe(1);
        expect(barraForca().getAttribute('aria-valuenow')).toBe('70');
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
        expect(sync.enviarParaFeed).toHaveBeenCalledTimes(1);
        expect(sync.enviarParaFeed.mock.calls[0][0]).toMatchObject({ tipo: 'sistema' });
        expect(sync.enviarParaFeed.mock.calls[0][0].texto).toMatch(/^Ana .*Limpar a Mente.*30%/);
    });
    it('Força insuficiente desabilita Usar e mostra o motivo', () => {
        const f = comAcesso([FAIXA]); f.energiaForca.atual = 5;
        montar(f);
        expect(screen.getByRole('button', { name: /Usar/ }).disabled).toBe(true);
        expect(screen.getByText('Força insuficiente.')).toBeTruthy();
    });
    it('falha do Feed não desfaz o gasto', () => {
        sync.enviarParaFeed.mockImplementationOnce(() => { throw new Error('sem rede'); });
        montar(comAcesso([FAIXA]));
        fireEvent.click(screen.getByRole('button', { name: /Usar/ }));
        expect(ficha().energiaForca.atual).toBe(180);
    });
    it('três barras de afinidade; o jogador vê só o %', () => {
        montar(comAcesso([], { luz: 80, sombrio: 30, neutro: 0 }));
        LADOS.forEach((l, i) => expect(screen.getByRole('meter', { name: `Afinidade com ${l}` }).getAttribute('aria-valuenow')).toBe(['80', '30', '0'][i]));
        expect(screen.getByText('80%')).toBeTruthy();
        expect(screen.getByText('30%')).toBeTruthy();
        LADOS.forEach(l => expect(screen.queryByLabelText(`Afinidade com ${l} (%)`)).toBeNull());
    });
    it('Mestre edita as três afinidades, com limite, e a barra acompanha', () => {
        montar(comAcesso(), { isMestre: true });
        filtrar('Afinidade com Lado da Luz (%)', '250');
        filtrar('Afinidade com Neutro (%)', '45');
        expect(ficha().forcaConexao.afinidades).toEqual({ luz: 100, sombrio: 100, neutro: 45 });
        expect(screen.getByRole('meter', { name: 'Afinidade com Neutro' }).getAttribute('aria-valuenow')).toBe('45');
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
    });
    it('custo mostra "afinidade N% (×F)" só quando F > 1, e Usar gasta o valor com o fator', () => {
        montar(comAcesso([FAIXA], { luz: 0, sombrio: 100, neutro: 100 }));
        expect(custoNaTela()).toBe('15% a 75% · afinidade 0% (×1,5)');
        fireEvent.click(screen.getByRole('button', { name: /Usar/ }));
        expect(ficha().energiaForca.atual).toBe(170);
        expect(sync.enviarParaFeed.mock.calls[0][0].texto).toContain('afinidade 0%');
        cleanup();
        montar(comAcesso([FAIXA]));
        expect(custoNaTela()).toBe('10% a 50%');
    });
    it('Mestre ajusta a maestria (número e range) até virar Passiva; custo fixo', () => {
        montar(comAcesso([MAE]), { isMestre: true });
        filtrar('Maestria de Telecinese (%)', '40');
        expect(custoNaTela()).toBe('15%');
        expect(screen.getByRole('meter', { name: 'Maestria de Telecinese' }).getAttribute('aria-valuenow')).toBe('40');
        expect(screen.getByText('Adepto · 40%')).toBeTruthy();
        filtrar('Ajustar maestria de Telecinese', '60');
        expect(ficha().forcaConexao.tecnicas[MAE].maestriaPct).toBe(60);
        expect(custoNaTela()).toBe('10%');
        filtrar('Custo fixo de Telecinese', '12');
        expect(custoNaTela()).toBe('12%');
        filtrar('Maestria de Telecinese (%)', '100');
        expect(custoNaTela()).toBe('Passiva (0%)');
        expect(screen.getByText('Grão-Mestre · 100%')).toBeTruthy();
        expect(screen.queryByRole('button', { name: /Usar/ })).toBeNull();
    });
    it('Esquecer pede confirmação: cancelar mantém, confirmar apaga', () => {
        montar(comAcesso([MAE]), { isMestre: true });
        const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
        fireEvent.click(screen.getByRole('button', { name: /^Esquecer/ }));
        expect(ficha().forcaConexao.tecnicas[MAE]).toBeTruthy();
        confirmar.mockReturnValue(true);
        fireEvent.click(screen.getByRole('button', { name: /^Esquecer/ }));
        confirmar.mockRestore();
        expect(ficha().forcaConexao.tecnicas[MAE]).toBeUndefined();
        expect(screen.getByText(/Técnicas conhecidas \(0\)/)).toBeTruthy();
    });
    it('jogador com acesso não vê Ensinar nem controles de Mestre', () => {
        montar(comAcesso([FAIXA]));
        expect(screen.getByText(/Catálogo da Força/)).toBeTruthy();
        expect(screen.queryByText('Ensinar')).toBeNull();
        expect(screen.queryByRole('checkbox')).toBeNull();
        expect(screen.queryByLabelText(/Afinidade com .* \(%\)/)).toBeNull();
        expect(screen.queryByLabelText(/Maestria de .* \(%\)|Ajustar maestria/)).toBeNull();
        expect(screen.queryByLabelText(/Custo fixo de/)).toBeNull();
        expect(screen.queryByText('Esquecer')).toBeNull();
    });
    it('modo combate: sem Catálogo e sem controles do Mestre, mas usa a técnica', () => {
        montar(comAcesso([FAIXA]), { isMestre: true, modo: 'combate' });
        expect(screen.queryByText(/Catálogo da Força/)).toBeNull();
        expect(screen.queryByRole('checkbox')).toBeNull();
        expect(screen.queryByLabelText(/Afinidade com .* \(%\)/)).toBeNull();
        expect(screen.queryByLabelText(/Maestria de .* \(%\)|Ajustar maestria/)).toBeNull();
        expect(screen.queryByText('Esquecer')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: /Usar/ }));
        expect(ficha().energiaForca.atual).toBe(180);
    });
    it('Mestre no Grimório de outro personagem grava na ficha dele', () => {
        useStore.setState({ meuNome: 'GM', minhaFicha: base(), isMestre: true, personagens: { Zed: comAcesso([FAIXA]) } });
        render(<FichaAlvoProvider nome="Zed"><ForcaPainel /></FichaAlvoProvider>);
        fireEvent.click(screen.getByRole('button', { name: /Usar/ }));
        expect(useStore.getState().personagens.Zed.energiaForca.atual).toBe(180);
        expect(useStore.getState().minhaFicha.energiaForca.atual).toBeUndefined();
        expect(sync.salvarFichaAlvoSilencioso).toHaveBeenCalledWith('Zed');
        expect(sync.enviarParaFeed.mock.calls[0][0].texto).toMatch(/^Zed /);
    });
});
