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
const comAcesso = (ids = [], lado = 'luz') => base({ forcaConexao: { acesso: true, lado, tecnicas: Object.fromEntries(ids.map(i => [i, { maestria: 0, usos: 0 }])) } });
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
    it('Mestre liga acesso, escolhe Lado, abre o Catálogo, filtra e ensina', () => {
        montar(base(), { isMestre: true });
        fireEvent.click(screen.getByRole('checkbox'));
        expect(ficha().forcaConexao.acesso).toBe(true);
        filtrar('Lado da Força', 'sombrio');
        expect(ficha().forcaConexao.lado).toBe('sombrio');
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
        expect(ficha().forcaConexao.tecnicas['solar-tiro-dourado']).toEqual({ maestria: 0, usos: 0 });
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
        expect(screen.getByRole('meter').getAttribute('aria-valuenow')).toBe('70');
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
    it('Mestre sobe a maestria até virar Passiva sem botão Usar; custo fixo; Esquecer', () => {
        montar(comAcesso([MAE]), { isMestre: true });
        filtrar('Maestria de Telecinese', '2');
        expect(document.querySelector('.forca-tecnica-custo').textContent).toBe('15%');
        filtrar('Custo fixo de Telecinese', '12');
        expect(document.querySelector('.forca-tecnica-custo').textContent).toBe('12%');
        // Na maestria máxima, técnica de maestria vira passiva mesmo com custo fixado pelo Mestre.
        filtrar('Maestria de Telecinese', '5');
        expect(document.querySelector('.forca-tecnica-custo').textContent).toBe('Passiva (0%)');
        expect(screen.queryByRole('button', { name: /Usar/ })).toBeNull();
        filtrar('Custo fixo de Telecinese', '');
        // Esquecer pede confirmação (apaga maestria, usos e custo fixo).
        const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true);
        fireEvent.click(screen.getByRole('button', { name: /^Esquecer/ }));
        expect(confirmar).toHaveBeenCalled();
        confirmar.mockRestore();
        expect(ficha().forcaConexao.tecnicas[MAE]).toBeUndefined();
        expect(screen.getByText(/Técnicas conhecidas \(0\)/)).toBeTruthy();
    });
    it('jogador com acesso não vê Ensinar nem controles de Mestre', () => {
        montar(comAcesso([FAIXA]));
        expect(screen.getByText(/Catálogo da Força/)).toBeTruthy();
        expect(screen.queryByText('Ensinar')).toBeNull();
        expect(screen.queryByRole('checkbox')).toBeNull();
        expect(screen.queryByLabelText('Lado da Força')).toBeNull();
        expect(screen.queryByLabelText(/Maestria de/)).toBeNull();
        expect(screen.queryByLabelText(/Custo fixo de/)).toBeNull();
        expect(screen.queryByText('Esquecer')).toBeNull();
    });
    it('modo combate: sem Catálogo e sem controles do Mestre, mas usa a técnica', () => {
        montar(comAcesso([FAIXA]), { isMestre: true, modo: 'combate' });
        expect(screen.queryByText(/Catálogo da Força/)).toBeNull();
        expect(screen.queryByRole('checkbox')).toBeNull();
        expect(screen.queryByLabelText('Lado da Força')).toBeNull();
        expect(screen.queryByLabelText(/Maestria de/)).toBeNull();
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
