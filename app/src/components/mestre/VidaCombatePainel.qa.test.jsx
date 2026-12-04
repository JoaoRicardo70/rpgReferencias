import React from 'react';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import VidaCombatePainel from './VidaCombatePainel';
import useStore from '../../stores/useStore';
import { salvarCenarioCompleto, salvarCamposPersonagem, salvarFichaSilencioso } from '../../services/firebase-sync';
import { medianaVidaJogadores } from '../../core/vidaCombate';

vi.mock('../../services/firebase-sync', () => ({ salvarCenarioCompleto: vi.fn(), salvarCamposPersonagem: vi.fn(), salvarFichaSilencioso: vi.fn() }));

const vital = (base) => ({ base, atual: base, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', reducaoCusto: 0, regeneracao: 0 });
const ficha = (base, extra = {}) => ({ vida: vital(base), poderes: [], inventario: [], passivas: [], ataquesElementais: [], bio: {}, combate: {}, ...extra });
const aviso = vi.fn();
const personagens = () => ({ Ana: ficha(1e8), Bia: ficha(3e8), Boss: ficha(9e8, { isNPC: true }) });
function preparar(extra = {}) {
    useStore.setState({ isMestre: true, meuNome: 'Narrador', minhaFicha: ficha(2e8, { isNPC: true }), personagens: personagens(), cenario: { ativa: 'c1', outra: 'x' }, adicionarAviso: aviso, ...extra });
}
async function abrir() {
    const r = render(<VidaCombatePainel />);
    const d = r.container.querySelector('details');
    await act(async () => { d.open = true; fireEvent(d, new Event('toggle')); });
    return r;
}
const campo = (n) => screen.getByLabelText(n, { selector: 'input, select', exact: false });
const ultimoCenario = () => salvarCenarioCompleto.mock.calls.at(-1)[0];

beforeEach(() => { vi.clearAllMocks(); salvarCenarioCompleto.mockResolvedValue(true); salvarCamposPersonagem.mockResolvedValue(true); });
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, personagens: {}, cenario: {} }); });

describe('VidaCombatePainel', () => {
    it('quem nao e Mestre nao ve nada', () => {
        preparar({ isMestre: false });
        expect(render(<VidaCombatePainel />).container.innerHTML).toBe('');
    });
    it('sem personagens e sem cenario nao quebra', async () => {
        preparar({ personagens: null, cenario: null, minhaFicha: null });
        await abrir();
        expect(screen.getByText(/\(desligada\)/)).toBeTruthy();
    });
    it('ligar grava a configuracao completa, calcula a mediana dos jogadores e preserva o resto do cenario', async () => {
        preparar(); await abrir();
        fireEvent.click(screen.getByLabelText(/Ligar a Vida de Combate/));
        const c = ultimoCenario();
        expect(c.outra).toBe('x');
        expect(c.vidaCombate).toEqual({ ativa: true, quando: 'sempre', golpeReferencia: 4000, golpes: 20, vidaMediana: medianaVidaJogadores(personagens()) });
        expect(c.vidaCombate.vidaMediana).toBeGreaterThan(0);
        expect(useStore.getState().cenario.vidaCombate).toBeUndefined(); // nunca muta o store
    });
    it('mediana existente so muda ao clicar em Recalcular', async () => {
        preparar({ cenario: { vidaCombate: { ativa: true, vidaMediana: 7 } } }); await abrir();
        fireEvent.change(campo('Duração da luta'), { target: { value: 'longa' } });
        expect(ultimoCenario().vidaCombate).toMatchObject({ golpes: 35, vidaMediana: 7 });
        fireEvent.click(screen.getByRole('button', { name: /Recalcular/ }));
        expect(ultimoCenario().vidaCombate.vidaMediana).toBe(medianaVidaJogadores(personagens()));
    });
    it('numeros so gravam ao sair do campo, nunca a cada tecla; invalido volta ao anterior', async () => {
        preparar(); await abrir();
        const g = campo('Golpe de referência');
        fireEvent.change(g, { target: { value: '5' } });
        fireEvent.change(g, { target: { value: '5000' } });
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
        fireEvent.blur(g);
        expect(salvarCenarioCompleto).toHaveBeenCalledTimes(1);
        expect(ultimoCenario().vidaCombate.golpeReferencia).toBe(5000);
        for (const ruim of ['', '0', '-3']) {
            salvarCenarioCompleto.mockClear();
            fireEvent.change(g, { target: { value: ruim } });
            fireEvent.blur(g);
            expect(salvarCenarioCompleto).not.toHaveBeenCalled();
            expect(g.value).toBe('4000');
        }
    });
    it('sair sem mudar nao grava; Enter grava', async () => {
        preparar(); await abrir();
        const g = campo('Golpes que um personagem médio aguenta');
        fireEvent.blur(g);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
        fireEvent.change(g, { target: { value: '12' } });
        fireEvent.keyDown(g, { key: 'Enter' });
        expect(ultimoCenario().vidaCombate.golpes).toBe(12);
    });
    it('NPCs so aparecem ao marcar', async () => {
        preparar(); await abrir();
        expect(screen.queryByLabelText('Regra para Boss')).toBeNull();
        expect(screen.getByLabelText('Regra para Ana')).toBeTruthy();
        fireEvent.click(screen.getByLabelText(/Mostrar NPCs/));
        expect(screen.getByLabelText('Regra para Boss')).toBeTruthy();
    });
    it('modo e ajuste de outro personagem gravam so o campo vidaCombate dele, no blur; ajuste e limitado', async () => {
        preparar(); await abrir();
        fireEvent.change(screen.getByLabelText('Regra para Ana'), { target: { value: 'nao' } });
        expect(salvarCamposPersonagem).toHaveBeenLastCalledWith('Ana', { vidaCombate: { modo: 'nao', ajuste: 1 } });
        const a = screen.getByLabelText('Ajuste de Bia');
        salvarCamposPersonagem.mockClear();
        fireEvent.change(a, { target: { value: '100' } });
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        fireEvent.blur(a);
        expect(salvarCamposPersonagem).toHaveBeenLastCalledWith('Bia', { vidaCombate: { modo: 'auto', ajuste: 20 } });
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });
    it('a minha propria ficha grava via updateFicha + salvamento com debounce', async () => {
        preparar({ meuNome: 'Ana', minhaFicha: ficha(1e8) }); await abrir();
        fireEvent.change(screen.getByLabelText('Regra para Ana'), { target: { value: 'sim' } });
        expect(useStore.getState().minhaFicha.vidaCombate).toEqual({ modo: 'sim', ajuste: 1 });
        expect(salvarFichaSilencioso).toHaveBeenCalled();
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('falha no servidor gera aviso (mesa e personagem)', async () => {
        salvarCenarioCompleto.mockResolvedValue(false); salvarCamposPersonagem.mockResolvedValue(false);
        preparar(); await abrir();
        await act(async () => { fireEvent.click(screen.getByLabelText(/Ligar a Vida de Combate/)); });
        await act(async () => { fireEvent.change(screen.getByLabelText('Regra para Ana'), { target: { value: 'nao' } }); });
        expect(aviso).toHaveBeenCalledTimes(2);
        expect(aviso.mock.calls[1][0]).toContain('Ana');
    });
});
