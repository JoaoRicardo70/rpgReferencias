import React from 'react';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AtaqueFormProvider, useAtaqueForm } from './AtaqueFormContext';
import { AtaqueElementoSelector } from './AtaqueSubComponents';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';
import { calcularDano } from '../../core/engine';

// QA - Ataque: elemento automático do golpe e vantagem elemental no alvo.

vi.mock('../../stores/useStore');
vi.mock('../../core/engine', async (importOriginal) => ({ ...(await importOriginal()), calcularDano: vi.fn() }));
vi.mock('../../core/disputaPoder', async (importOriginal) => ({
    ...(await importOriginal()),
    calcularDisputaPoder: vi.fn(() => ({ ativa: false })),
    aplicarDisputaAoDano: vi.fn((dano) => dano),
}));
vi.mock('../../core/danoProporcional', async (importOriginal) => ({ ...(await importOriginal()), escalarDanoPelaVida: vi.fn((dano) => dano) }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(), salvarCamposPersonagem: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));

let probe; let state;
function Harness() { probe = useAtaqueForm(); return null; }
const VIDA = 100000000;
const stat = (atual) => ({ base: VIDA, atual, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1 });
const goblin = () => ({ vida: stat(VIDA), mana: stat(100000), iniciativa: 10, destreza: { base: 50 }, poderes: [] });
const marca = (elemento) => ({ id: elemento, nome: 'Goblin', elemento, onde: 'si' });
const cenaCom = (marcas, extra = {}) => ({ zonas: [], vantagensElementais: { marcas, ...extra } });
const tec = (elemento, extra = {}) => ({ id: elemento, nome: `Golpe de ${elemento}`, elemento, equipado: true, tipoMecanica: 'ataque', ...extra });

function montar({ ficha = {}, cenario = { zonas: [] }, filho = null } = {}) {
    const minhaFicha = { poderes: [], inventario: [], passivas: [], ataquesElementais: [], hierarquia: {}, combate: {}, iniciativa: 10, vida: stat(VIDA), ...ficha };
    state = {
        minhaFicha, meuNome: 'Heroi', personagens: { Goblin: goblin() }, alvoSelecionado: 'pj:Goblin', isMestre: false,
        updateFicha: vi.fn((cb) => cb(minhaFicha)), setAbaAtiva: vi.fn(), abaAtiva: 'aba-ataque', feedCombate: [],
        ignorarTravaAcerto: false, setIgnorarTravaAcerto: vi.fn(), cenario, adicionarAviso: vi.fn(),
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<AtaqueFormProvider><Harness />{filho}</AtaqueFormProvider>);
}
const ultimo = () => enviarParaFeed.mock.calls.map(c => c[0]).filter(f => f.tipo === 'dano').at(-1);
const rolar = () => act(() => { probe.rolarDano(); });
const livre = () => { act(() => { probe.setCustomFormula('1000'); }); act(() => { probe.rolarDanoCustomizado(); }); };

beforeEach(() => {
    vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true);
    calcularDano.mockReturnValue({ dano: 1000, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '' });
});
afterEach(() => cleanup());

describe('Ataque - elemento automático', () => {
    it('sem Técnica: físico, sem vantagem', () => {
        montar({ cenario: cenaCom([marca('vento')]) }); rolar();
        expect(ultimo().elemento).toBe('fisico');
        expect(ultimo().danoAplicado).toBe(1000);
    });
    it('usa o elemento da Técnica equipada e aplica a vantagem UMA vez', () => {
        montar({ ficha: { ataquesElementais: [tec('Fogo')] }, cenario: cenaCom([marca('vento')]) });
        expect(probe.elementoAtivo).toBe('fogo');
        rolar();
        expect(ultimo().elemento).toBe('fogo');
        expect(ultimo().danoAplicado).toBe(1500);
    });
    it('Técnica Verdadeira: elemento Verdadeiro, vence o normal', () => {
        montar({ ficha: { ataquesElementais: [tec('Água Verdadeira')] }, cenario: cenaCom([marca('fogo verdadeiro')]) }); rolar();
        expect(ultimo().elemento).toBe('agua verdadeira');
        expect(ultimo().danoAplicado).toBe(1500);
    });
    it('Técnica não equipada não define elemento', () => {
        montar({ ficha: { ataquesElementais: [tec('Fogo', { equipado: false })] } });
        expect(probe.elementoAtivo).toBe('fisico');
    });
    it('escolha manual prevalece e persiste; voltar ao automático', () => {
        montar({ ficha: { ataquesElementais: [tec('Fogo')] }, cenario: cenaCom([marca('vento')]), filho: <AtaqueElementoSelector /> });
        expect(screen.getByText(/Automático: segue a Técnica/)).toBeTruthy();
        act(() => { probe.setElementoAtivo('raio'); });
        rolar();
        expect(ultimo().elemento).toBe('raio');
        // Vento > Terra > Raio: Raio contra Vento é neutro.
        expect(ultimo().danoAplicado).toBe(1000);
        fireEvent.click(screen.getByRole('button', { name: /Voltar ao elemento automático/ }));
        expect(probe.elementoAtivo).toBe('fogo');
    });
    it('Dano Verdadeiro e desligado pelo Mestre ignoram', () => {
        montar({ ficha: { ataquesElementais: [tec('Fogo')] }, cenario: cenaCom([marca('vento')]) });
        act(() => { probe.setDanoVerdadeiro(true); }); rolar();
        expect(ultimo().danoAplicado).toBe(1000);
        cleanup(); vi.mocked(enviarParaFeed).mockClear();
        montar({ ficha: { ataquesElementais: [tec('Fogo')] }, cenario: cenaCom([marca('vento')], { ligado: false }) }); rolar();
        expect(ultimo().danoAplicado).toBe(1000);
    });
    it('meu Domínio maior reduz a minha desvantagem', () => {
        montar({ ficha: { ataquesElementais: [tec('Fogo')], dominios: { Fogo: { nivel: 2 } } }, cenario: cenaCom([marca('agua')]) }); rolar();
        expect(ultimo().danoAplicado).toBe(750);
    });
    it('fórmula livre: sem escolha não tem elemento; com escolha aplica', () => {
        montar({ ficha: { ataquesElementais: [tec('Fogo')] }, cenario: cenaCom([marca('vento')]) });
        livre();
        expect(ultimo().elemento).toBe('fisico');
        expect(ultimo().danoAplicado).toBe(1000);
        act(() => { probe.setElementoAtivo('fogo'); });
        livre();
        expect(ultimo().elemento).toBe('fogo');
        expect(ultimo().danoAplicado).toBe(1500);
    });
});
