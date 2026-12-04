import React from 'react';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider, useMapaForm } from './MapaFormContext';
import { MapaMestreDanoRapido } from './MapaFerramentasMestre';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';

vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), uploadImagem: vi.fn(), salvarCenarioCompleto: vi.fn(), zerarIniciativaGlobal: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(), salvarCamposPersonagem: vi.fn(),
}));

const VIDA = 5000000;
const barra = (b) => ({ base: b, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual: b });
const ficha = (extra = {}) => ({
    iniciativa: 0, posicao: { x: 0, y: 0, z: 0 }, vida: barra(VIDA), mana: barra(1e6), aura: barra(1e6), chakra: barra(1e6), corpo: barra(1e6),
    forca: { base: 1e6 }, destreza: { base: 1e6 }, inteligencia: { base: 1e6 }, sabedoria: { base: 1e6 }, energiaEsp: { base: 1e6 }, carisma: { base: 1e6 }, stamina: { base: 1e6 }, constituicao: { base: 1e6 },
    divisores: {}, poderes: [], inventario: [], passivas: [], dominios: {}, combate: {},
    reducoesDano: [{ id: 'c', nome: 'Placas', percentual: 40, elementos: ['dano:cortante'], tipo: 'passiva' }], ...extra,
});
let probe; let state;
function Harness() { probe = useMapaForm(); return null; }
function montar({ f = ficha(), filho = null, mods = [] } = {}) {
    state = {
        minhaFicha: f, meuNome: 'Mestre', personagens: {}, updateFicha: vi.fn((cb) => cb(f)), feedCombate: [], isMestre: true, mesaCriador: 'Mestre', alvoSelecionado: null, abaAtiva: 'mapa',
        cenario: { ativa: 'default', lista: { default: { nome: 'Cena', escala: 1.5, modificadoresDano: mods } }, turnoAtualIndex: 0 },
    };
    useStore.mockImplementation((s) => (typeof s === 'function' ? s(state) : state));
    useStore.getState = () => state;
    render(<MapaFormProvider><Harness />{filho}</MapaFormProvider>);
    return f;
}
const aplicar = (f, extras, verdadeiro) => act(() => { probe.aplicarDanoRapido({ nome: 'Mestre', ficha: f }, 1000, null, null, 0, null, false, verdadeiro, extras); });
const perdeu = (f) => (VIDA - f.vida.atual) / 1000;
const ultimo = () => enviarParaFeed.mock.calls.at(-1)[0];
beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true); });
afterEach(() => cleanup());

describe('Dano Rapido - Tipos, ajuste e Cena', () => {
    it('chamada antiga (sem extras) fica igual', () => {
        const f = montar(); aplicar(f, undefined);
        expect(perdeu(f)).toBe(1000);
        expect(ultimo().texto).toContain('aplicou 1000 de dano');
    });
    it('Tipos + Cena aplicam uma vez', () => {
        const f = montar({ mods: [{ id: 'a', nome: 'Chuva', alvo: 'dano:cortante', bonus: 100 }] });
        aplicar(f, { tiposDano: ['cortante'] });
        expect(perdeu(f)).toBe(1200);
        expect(ultimo().texto).toContain('Chuva');
    });
    it('com ajuste os numeros vao so para textoMestre', () => {
        const f = montar(); aplicar(f, { ajuste: 50 });
        expect(perdeu(f)).toBe(1500);
        expect(ultimo().texto).not.toMatch(/\d|%|Circunst/);
        expect(ultimo().textoMestre).toMatch(/1500[\s\S]*Circunstância/);
    });
    it('Dano Verdadeiro ignora Tipos, Cena e ajuste', () => {
        const f = montar({ mods: [{ id: 'a', nome: 'Chuva', alvo: 'todos', bonus: 100 }] });
        aplicar(f, { tiposDano: ['cortante'], ajuste: 50 }, true);
        expect(perdeu(f)).toBe(1000);
    });
    it('UI: marcar tipo e ajuste, aplicar, e os campos zeram', () => {
        const f = montar({ filho: <MapaMestreDanoRapido /> });
        const alvoSel = screen.getAllByRole('combobox').find(s => [...s.options].some(o => /Mestre/.test(o.textContent)));
        fireEvent.change(alvoSel, { target: { value: [...alvoSel.options].find(o => /Mestre/.test(o.textContent)).value } });
        fireEvent.change(screen.getAllByRole('spinbutton')[0], { target: { value: '1000' } });
        fireEvent.click(screen.getByRole('button', { name: /Cortante/ }));
        fireEvent.change(screen.getByLabelText(/Ajuste de circunstância/), { target: { value: '100' } });
        const btn = screen.getAllByRole('button').find(b => /aplicar/i.test(b.textContent));
        fireEvent.click(btn);
        expect(perdeu(f)).toBe(1200);
        expect(screen.getByRole('button', { name: /Cortante/ }).getAttribute('aria-pressed')).toBe('false');
        expect(screen.getByLabelText(/Ajuste de circunstância/).value).toBe('');
    });
});
