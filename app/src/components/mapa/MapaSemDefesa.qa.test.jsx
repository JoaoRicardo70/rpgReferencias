import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider } from './MapaFormContext';
import { MapaRolagemRapida } from './MapaCombate';
import useStore from '../../stores/useStore';
import { enviarParaFeed, salvarFichaSilencioso } from '../../services/firebase-sync';
import { lerPendentes } from '../../services/escolhaDefesa';

// QA - Ação Rápida do Mapa com as caixas Indesviável/Imbloqueável.
vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../services/imagemFicha', () => ({ imagemParaCenario: vi.fn(() => Promise.resolve('x')) }));
vi.mock('../../services/gatilhosEventos', async (importOriginal) => ({ ...(await importOriginal()), dispararResultadoDoAcerto: vi.fn(() => []) }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), uploadImagem: vi.fn(), salvarCenarioCompleto: vi.fn(), zerarIniciativaGlobal: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(), salvarCamposPersonagem: vi.fn(),
}));

const barra = (b) => ({ base: b, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual: b, regeneracao: 0 });
const fichaBase = (o = {}) => ({
    iniciativa: 10, posicao: { x: 0, y: 0, z: 0, cenaId: 'default' },
    acoes: { padrao: { max: 2, atual: 2 }, bonus: { max: 1, atual: 1 }, reacao: { max: 1, atual: 1 } },
    vida: barra(5000000), mana: barra(1000000), aura: barra(1000000), chakra: barra(1000000), corpo: barra(1000000),
    forca: { base: 1000 }, destreza: { base: 1000 }, inteligencia: { base: 1000 }, sabedoria: { base: 1000 }, energiaEsp: { base: 1000 }, carisma: { base: 1000 }, stamina: { base: 1000 }, constituicao: { base: 1000 },
    divisores: {}, poderes: [], inventario: [], passivas: [], dominios: {}, combate: {}, ...o,
});
let state; let ficha;
function montar({ alvo = 'pj:Vilao', mestre = false, x = 1 } = {}) {
    ficha = fichaBase({ inventario: [{ id: 'a', tipo: 'arma', equipado: true, alcance: 10 }] });
    state = {
        mesaId: 'm', meuNome: mestre ? 'Mestre' : 'Heroi', fichaDono: mestre ? 'Mestre' : 'Heroi', minhaFicha: ficha,
        personagens: { Vilao: fichaBase({ isNPC: true, posicao: { x, y: 0, z: 0, cenaId: 'default' } }), Goblin: fichaBase({ isNPC: true }) },
        atorCombate: mestre ? { nome: 'Goblin' } : null, isMestre: mestre, mesaCriador: 'Mestre', alvoSelecionado: alvo, abaAtiva: 'mapa', divisorPoderMesa: 1,
        updateFicha: vi.fn((cb) => cb(ficha)), feedCombate: [],
        cenario: { ativa: 'default', lista: { default: { nome: 'Cena', escala: 1.5 } }, turnoAtualIndex: 0 },
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<MapaFormProvider><MapaRolagemRapida /></MapaFormProvider>);
}
const caixa = (n) => screen.getByRole('checkbox', { name: n });
const rolar = () => fireEvent.click(screen.getByRole('button', { name: /ROLAR/ }));

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(() => cleanup());

describe.each([['jogador', false], ['Mestre agindo por um NPC', true]])('Ação Rápida - %s', (_, mestre) => {
    it('as caixas valem na rolagem, desmarcam depois e não gravam na ficha', () => {
        montar({ mestre });
        const antes = JSON.stringify(ficha);
        fireEvent.click(caixa('Imbloqueável'));
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        rolar();
        expect(lerPendentes()[0].alvos[0].automatico).toEqual({ evasiva: false, resistencia: true });
        expect(caixa('Imbloqueável').checked).toBe(false);
        expect(JSON.stringify(ficha)).toBe(antes);
        expect(JSON.stringify(state.personagens)).not.toMatch(/indesviavel|imbloqueavel/);
        expect(JSON.stringify(enviarParaFeed.mock.calls)).not.toMatch(/indesvi|imbloq/i);
    });
});

describe('Ação Rápida - quando a marca fica', () => {
    it('sem alvo (rolagem livre)', () => {
        montar({ alvo: null });
        fireEvent.click(caixa('Indesviável'));
        rolar();
        expect(enviarParaFeed).toHaveBeenCalled();
        expect(caixa('Indesviável').checked).toBe(true);
    });
    it('rolagem abortada por alcance', () => {
        montar({ x: 80 });
        fireEvent.click(caixa('Indesviável'));
        rolar();
        expect(window.alert).toHaveBeenCalled();
        expect(enviarParaFeed).not.toHaveBeenCalled();
        expect(caixa('Indesviável').checked).toBe(true);
    });
});
