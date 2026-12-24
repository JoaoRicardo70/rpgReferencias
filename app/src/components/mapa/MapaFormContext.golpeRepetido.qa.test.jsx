import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider, useMapaForm } from './MapaFormContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';
import { calcularAcerto } from '../../core/engine';
import { assinaturaDoGolpe } from '../../core/golpeRepetido';

vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../core/engine', async (importOriginal) => ({ ...(await importOriginal()), calcularAcerto: vi.fn(() => ({ acertoTotal: 50, rolagem: '1d20' })) }));
vi.mock('../../services/imagemFicha', () => ({ imagemParaCenario: vi.fn(() => Promise.resolve('x')) }));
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
let probe; let ficha;
function Harness() { probe = useMapaForm(); return null; }
function montar({ repetido = true, area = 0 } = {}) {
    ficha = fichaBase({ inventario: [{ id: 'a', tipo: 'arma', equipado: true, alcance: 100, ...(area ? { areaQuad: area } : {}) }] });
    const vilao = fichaBase({ posicao: { x: 1, y: 0, z: 0, cenaId: 'default' }, poderes: [{ id: 'd', nome: 'Postura', ativa: true, efeitos: [{ atributo: 'golpe_repetido', propriedade: 'base', valor: 2 }] }] });
    const state = {
        minhaFicha: ficha, meuNome: 'Heroi', personagens: { Vilao: vilao }, atorCombate: null, isMestre: false, mesaCriador: 'Mestre', alvoSelecionado: 'pj:Vilao', abaAtiva: 'mapa', divisorPoderMesa: 1,
        updateFicha: vi.fn((cb) => cb(ficha)),
        feedCombate: repetido ? [{ tipo: 'acerto', nome: 'Heroi', ts: Date.now() - 1000, assinaturaGolpe: assinaturaDoGolpe(ficha), alvosArea: [{ nome: 'Vilao', acertou: true }] }] : [],
        cenario: { ativa: 'default', lista: { default: { nome: 'Cena', escala: 1.5 } }, turnoAtualIndex: 0 },
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<MapaFormProvider><Harness /></MapaFormProvider>);
}
const rolar = () => act(() => { probe.rolarAcertoRapido(); });
const feeds = () => enviarParaFeed.mock.calls.map(c => c[0]);
const aviso = () => feeds().filter(f => String(f.texto || '').includes('🔂'));
const desv = () => calcularAcerto.mock.calls.at(-1)[0].desvantagens;

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(() => cleanup());

describe('MapaFormContext.rolarAcertoRapido - golpe repetido', () => {
    it('golpe novo: assinatura no Feed, sem desvantagem', () => {
        montar({ repetido: false }); rolar();
        expect(feeds().find(f => f.tipo === 'acerto').assinaturaGolpe).toBe(assinaturaDoGolpe(ficha));
        expect(desv()).toBe(0); expect(aviso()).toHaveLength(0);
    });
    it('repetido: desvantagem a mais e aviso', () => {
        montar(); rolar();
        expect(desv()).toBe(2); expect(aviso()).toHaveLength(1);
        expect(aviso()[0].texto).toContain('Vilao já conhece este golpe');
    });
    it('em area: nada disso', () => {
        montar({ area: 3 }); rolar();
        expect(desv()).toBe(0); expect(aviso()).toHaveLength(0);
    });
});
