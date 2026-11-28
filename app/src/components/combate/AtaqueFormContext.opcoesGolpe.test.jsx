import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AtaqueFormProvider, useAtaqueForm } from './AtaqueFormContext';
import useStore from '../../stores/useStore';
import { calcularDano } from '../../core/engine';

// Atalho do Mapa: energia, débito e "como Poder" escolhidos valem só para aquele disparo do ataque salvo.

vi.mock('../../stores/useStore');
vi.mock('../../core/engine', async (importOriginal) => ({ ...(await importOriginal()), calcularDano: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    enviarParaFeed: vi.fn(),
    salvarCenarioCompleto: vi.fn(),
    aplicarDanoDireto: vi.fn(),
    aplicarFadigaDireta: vi.fn(),
    aplicarElementoDireto: vi.fn(),
    aplicarElementoNivelDireto: vi.fn(),
}));

let probe; let minhaFicha;
function Harness() { probe = useAtaqueForm(); return null; }

const poder = { id: 1, nome: 'Rajada', ativa: true, custoPercentual: 10, custoPercentualMax: 30, energiaCombustao: 'mana', efeitos: [] };
const salvo = { id: 5, nome: 'Combo', versao: 2, config: { armaStatusUsados: ['forca'], armaEnergiaCombustao: 'mana', armaPercEnergia: 0, poderesIds: [1], magiasIds: [], skillConfigs: { 1: { statusUsados: ['forca'], energiaCombustao: 'mana', comoPoder: false } } } };

function montar({ conjura = false } = {}) {
    minhaFicha = {
        poderes: [{ ...poder }], inventario: [], passivas: [], ataquesElementais: [], hierarquia: {}, iniciativa: 0,
        combate: conjura ? { conjuraComoPoder: true } : {}, mana: { atual: 1000 }, aura: { atual: 1000 },
    };
    const state = {
        minhaFicha, meuNome: 'Heroi', personagens: {}, alvoSelecionado: null,
        updateFicha: vi.fn((cb) => cb(minhaFicha)),
        setAbaAtiva: vi.fn(), abaAtiva: 'aba-ataque', feedCombate: [],
        ignorarTravaAcerto: false, setIgnorarTravaAcerto: vi.fn(), adicionarAviso: vi.fn(),
        cenario: { zonas: [] },
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<AtaqueFormProvider><Harness /></AtaqueFormProvider>);
}

const habilidadeEnviada = () => calcularDano.mock.calls[0][0].configHabilidades[0];

beforeEach(() => {
    vi.clearAllMocks();
    window.alert = vi.fn();
    calcularDano.mockReturnValue({ dano: 1000, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '', drenos: [{ key: 'mana', valor: 100 }] });
});
afterEach(() => cleanup());

describe('rolarAtaqueSalvo com opções do golpe', () => {
    it('sem opções: roda como foi salvo e debita a energia', () => {
        montar();
        act(() => { probe.rolarAtaqueSalvo(salvo); });
        expect(habilidadeEnviada().energiaCombustao).toBe('mana');
        expect(minhaFicha.mana.atual).toBe(900);
    });

    it('energia escolhida troca a combustão da habilidade só neste golpe', () => {
        montar();
        act(() => { probe.rolarAtaqueSalvo(salvo, { energia: 'aura' }); });
        expect(habilidadeEnviada().energiaCombustao).toBe('aura');
        expect(salvo.config.skillConfigs[1].energiaCombustao).toBe('mana');
    });

    it('sem débito: nenhuma energia sai da ficha', () => {
        montar();
        act(() => { probe.rolarAtaqueSalvo(salvo, { debitar: false }); });
        expect(minhaFicha.mana.atual).toBe(1000);
        expect(minhaFicha.aura.atual).toBe(1000);
    });

    it('como Poder "sim" liga na habilidade quando a ficha tem a capacidade', () => {
        montar({ conjura: true });
        act(() => { probe.rolarAtaqueSalvo(salvo, { comoPoder: 'sim', percComoPoder: 20 }); });
        expect(habilidadeEnviada()).toMatchObject({ comoPoder: true, percComoPoder: 20 });
    });

    it('como Poder "sim" não liga sem a capacidade liberada', () => {
        montar({ conjura: false });
        act(() => { probe.rolarAtaqueSalvo(salvo, { comoPoder: 'sim' }); });
        expect(habilidadeEnviada().comoPoder).toBe(false);
    });
});
