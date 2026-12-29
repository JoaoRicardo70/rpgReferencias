import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import AtaquePanel from './AtaquePanel';
import useStore from '../../stores/useStore';
import { enviarParaFeed, salvarFichaSilencioso } from '../../services/firebase-sync';
import { calcularDano } from '../../core/engine';

vi.mock('../../stores/useStore');
vi.mock('../../core/engine', async (importOriginal) => ({ ...(await importOriginal()), calcularDano: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(), salvarCamposPersonagem: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));

const VIDA = 100000000;
const stat = (v) => ({ base: v, atual: v, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1 });
let ficha; let state;
function montar({ extra = {}, estado = {} } = {}) {
    ficha = { poderes: [], inventario: [], passivas: [], ataquesElementais: [], hierarquia: {}, combate: {}, vida: stat(VIDA), mana: stat(100000), ...extra };
    state = {
        minhaFicha: ficha, meuNome: 'Ana', personagens: {}, alvoSelecionado: null, isMestre: false,
        updateFicha: vi.fn((cb) => cb(ficha)), setAbaAtiva: vi.fn(), abaAtiva: 'aba-ataque', feedCombate: [],
        ignorarTravaAcerto: false, setIgnorarTravaAcerto: vi.fn(), cenario: { zonas: [] }, adicionarAviso: vi.fn(), ...estado,
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    return render(<AtaquePanel />);
}
const feedDano = () => enviarParaFeed.mock.calls.map(c => c[0]).filter(f => f.tipo === 'dano').at(-1);
const formula = () => screen.getByLabelText('Fórmula customizada');
const detalhes = (titulo) => screen.getByText(titulo).closest('details');

beforeEach(() => {
    vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true);
    calcularDano.mockReturnValue({ dano: 1000, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '' });
});
afterEach(() => cleanup());

describe('Ataque - elemento pelo seletor', () => {
    it('padrao e o Cinetico; escolher em Todos muda o elemento do golpe', () => {
        montar();
        fireEvent.click(screen.getByRole('button', { name: /ROLAR DANO/ }));
        expect(feedDano().elemento).toBe('fisico');
        fireEvent.click(screen.getByRole('button', { name: /Todos \(/ }));
        fireEvent.click(screen.getByRole('button', { name: /Gelo$/ }));
        fireEvent.click(screen.getByRole('button', { name: /ROLAR DANO/ }));
        expect(feedDano().elemento).toBe('gelo');
    });
    it('atalho do elemento inato muda o elemento', () => {
        montar({ extra: { hierarquia: { poder: true, poderVertente: 'Elemental', poderElemento: 'fogo' } } });
        fireEvent.click(screen.getByRole('button', { name: '🔥 Fogo' }));
        expect(screen.getByRole('button', { name: '🔥 Fogo' }).getAttribute('aria-pressed')).toBe('true');
        fireEvent.click(screen.getByRole('button', { name: /ROLAR DANO/ }));
        expect(feedDano().elemento).toBe('fogo');
    });
});

describe('Ataque - Critico recolhido', () => {
    it('fechado, com resumo e campos editaveis que vao para Salvar Config', () => {
        montar({ extra: { ataqueConfig: { criticoNormalMin: 19, criticoNormalMax: 20, criticoFatalMin: 20, criticoFatalMax: 20 } } });
        expect(detalhes('Configuração de Crítico').open).toBe(false);
        expect(screen.getByText(/⚡ 19–20 · 🔥 20/)).toBeTruthy();
        fireEvent.change(screen.getByLabelText('⚡ CRÍTICO NORMAL: de'), { target: { value: '17' } });
        fireEvent.change(screen.getByLabelText('🔥 CRÍTICO FATAL: de'), { target: { value: '18' } });
        expect(screen.getByText(/⚡ 17–20 · 🔥 18–20/)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Salvar Config' }));
        expect(ficha.ataqueConfig).toMatchObject({ criticoNormalMin: 17, criticoFatalMin: 18 });
    });
    it('Forcar Ativacao abre, marca "ativo" e o golpe sai critico', () => {
        montar();
        const [normal] = screen.getAllByLabelText(/Forçar Ativação/);
        fireEvent.click(normal);
        expect(normal.checked).toBe(true);
        expect(detalhes('Configuração de Crítico').open).toBe(true);
        expect(screen.getByText(/· ativo/)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: /ROLAR DANO/ }));
        expect(calcularDano).toHaveBeenCalled();
        expect(JSON.stringify(calcularDano.mock.calls.at(-1))).toContain('true');
    });
    it('desmarcar Forcar Ativacao NAO fecha o painel que o jogador abriu', () => {
        montar();
        const d = detalhes('Configuração de Crítico');
        d.open = true; // o jogador clicou no titulo
        const [normal] = screen.getAllByLabelText(/Forçar Ativação/);
        fireEvent.click(normal);
        fireEvent.click(normal);
        expect(d.open).toBe(true);
    });
});

describe('Ataque - arma', () => {
    const arma = { id: 'a1', nome: 'Lanca', tipo: 'arma', equipado: true };
    it('chips de status alternam com aria-pressed e vao para Salvar Config', () => {
        montar({ extra: { inventario: [arma] } });
        const chip = screen.getByRole('button', { name: 'Destreza' });
        expect(chip.getAttribute('aria-pressed')).toBe('false');
        expect(screen.getByRole('button', { name: 'Forca' }).getAttribute('aria-pressed')).toBe('true');
        fireEvent.click(chip);
        expect(chip.getAttribute('aria-pressed')).toBe('true');
        fireEvent.click(screen.getByRole('button', { name: 'Forca' }));
        fireEvent.click(screen.getByRole('button', { name: 'Salvar Config' }));
        expect(ficha.ataqueConfig.armaStatusUsados).toEqual(['destreza']);
    });
    it('energia e porcentagem da arma gravam', () => {
        montar({ extra: { inventario: [arma] } });
        fireEvent.change(screen.getByLabelText('Porcentagem de energia da arma'), { target: { value: '15' } });
        fireEvent.click(screen.getByRole('button', { name: 'Salvar Config' }));
        expect(ficha.ataqueConfig.armaPercEnergia).toBe(15);
    });
});

describe('Ataque - Modo Deus', () => {
    const salva = { id: 7, nome: 'Meteoro', formula: '2000', letalidade: 3, energiaTipo: 'mana', energiaCusto: 1, versao: 2 };
    it('sem formulas comeca fechado; digitar e salvar grava na ficha', () => {
        montar();
        expect(detalhes(/Modo Deus/).open).toBe(false);
        window.prompt = vi.fn(() => ' Raio ');
        fireEvent.change(formula(), { target: { value: '500x2' } });
        fireEvent.click(screen.getByRole('button', { name: 'Salvar esta fórmula' }));
        expect(ficha.ataqueConfig.formulasSalvas[0]).toMatchObject({ nome: 'Raio', formula: '500x2' });
        expect(salvarFichaSilencioso).toHaveBeenCalled();
    });
    it('ROLAR usa a formula digitada', () => {
        montar();
        fireEvent.change(formula(), { target: { value: '500x2' } });
        fireEvent.click(screen.getByRole('button', { name: '🎲 ROLAR' }));
        expect(feedDano().dano).toBe(1000);
    });
    it('com formula salva abre sozinho; rolar, editar e apagar', () => {
        montar({ extra: { ataqueConfig: { formulasSalvas: [salva] } } });
        expect(detalhes(/Modo Deus/).open).toBe(true);
        expect(screen.getByText('1 salva')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: /▶ Meteoro/ }));
        expect(feedDano().dano).toBe(2000);
        fireEvent.click(screen.getByRole('button', { name: 'Editar Meteoro' }));
        expect(formula().value).toBe('2000');
        expect(screen.getByLabelText('Custo de energia (%)').value).toBe('1');
        fireEvent.click(screen.getByRole('button', { name: 'Apagar Meteoro' }));
        expect(ficha.ataqueConfig.formulasSalvas).toEqual([]);
    });
    it('apagar o texto para redigitar NAO fecha o painel aberto pelo jogador', () => {
        montar();
        const d = detalhes(/Modo Deus/);
        d.open = true; // o jogador clicou no titulo
        fireEvent.change(formula(), { target: { value: '5' } });
        fireEvent.change(formula(), { target: { value: '' } });
        expect(d.open).toBe(true);
    });
});

describe('Ataque - Debito do Modo Deus', () => {
    it('energia debitada e custo ficam num grupo proprio e sao gravados na formula salva', () => {
        montar();
        window.prompt = vi.fn(() => 'X');
        fireEvent.change(formula(), { target: { value: '10' } });
        fireEvent.change(screen.getByLabelText('Energia debitada'), { target: { value: 'aura' } });
        fireEvent.change(screen.getByLabelText('Custo de energia (%)'), { target: { value: '5' } });
        expect(screen.getByRole('group', { name: /Débito/ })).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Salvar esta fórmula' }));
        expect(ficha.ataqueConfig.formulasSalvas[0]).toMatchObject({ energiaTipo: 'aura', energiaCusto: 5 });
    });
});

describe('Ataque - botoes e trava', () => {
    it('Salvar Ataque grava o ataque montado', () => {
        montar();
        window.prompt = vi.fn(() => 'Combo A');
        fireEvent.click(screen.getByRole('button', { name: '💾 Salvar Ataque' }));
        expect(ficha.ataqueConfig.ataquesSalvos[0].nome).toBe('Combo A');
    });
    const alvo = { alvoSelecionado: 'pj:Bia', personagens: { Bia: { vida: stat(VIDA), isNPC: true, poderes: [] } }, cenario: { zonas: [] } };
    it('com alvo sem acerto: desabilitado; Ignorar Trava aciona o setter', () => {
        montar({ estado: alvo });
        expect(screen.getByRole('button', { name: 'ACERTO NECESSARIO' }).disabled).toBe(true);
        fireEvent.click(screen.getByLabelText(/Ignorar Trava de Acerto/));
        expect(state.setIgnorarTravaAcerto).toHaveBeenCalledWith(true);
    });
    it('com a trava ignorada o botao libera', () => {
        montar({ estado: { ...alvo, ignorarTravaAcerto: true } });
        expect(screen.getByRole('button', { name: 'ATACAR BIA' }).disabled).toBe(false);
    });
});
