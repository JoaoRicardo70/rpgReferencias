import React from 'react';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaMagiasElementais } from './MapaCombate';
import { ElementosFormProvider } from '../arsenal/ElementosFormContext';
import useStore from '../../stores/useStore';

// QA — Livro de Combate (MapaMagiasElementais): selo de energia nos chips memorizados ("⇄ Mana" / "🔒 Chakra") e o ⚙️.

vi.mock('../../stores/useStore');
vi.mock('../../core/engine', () => ({ calcularDano: vi.fn(() => ({ dano: 10, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '' })) }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    enviarParaFeed: vi.fn(),
    salvarCenarioCompleto: vi.fn(),
    uploadImagem: vi.fn(() => Promise.resolve('https://exemplo.com/img.png')),
}));

let mockState;
function montar(magias, extraFicha = {}) {
    mockState = {
        minhaFicha: { combate: {}, mana: { base: 1 }, aura: { base: 1 }, chakra: { base: 1 }, ataquesElementais: magias, ...extraFicha },
        meuNome: 'Heroi', isMestre: true, personagens: {},
        updateFicha: vi.fn((cb) => cb(mockState.minhaFicha)),
        setAbaAtiva: vi.fn(), abaAtiva: 'aba-mapa', feedCombate: [], alvoSelecionado: null,
        elemEditandoId: null, setElemEditandoId: vi.fn(),
        pastasFechadasMapaTecnicas: {},
        setPastasFechadasMapaTecnicas: vi.fn(),
    };
    useStore.mockImplementation((selector) => (typeof selector === 'function' ? selector(mockState) : mockState));
    useStore.getState = () => mockState;
    return render(<ElementosFormProvider><MapaMagiasElementais /></ElementosFormProvider>);
}

const tec = (extra = {}) => ({ id: 1, nome: 'Rajada', elemento: 'Fogo', equipado: true, custoValor: 5, energiaCombustao: 'flexivel', ...extra });
const chip = (c, nome) => [...c.querySelectorAll('.mapa-tecnica-chip')].find(b => b.textContent.includes(nome));
const selo = (c, nome) => chip(c, nome)?.querySelector('.mapa-chip-energia');
const engrenagem = (c, nome) => chip(c, nome)?.parentElement.querySelector('.mapa-tecnica-opcoes');

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(() => cleanup());

describe('Livro de Combate — selo de energia nos chips', () => {
    it('flexível memorizada: "⇄ Mana" com a classe --flex', () => {
        const { container } = montar([tec()]);
        const s = selo(container, 'Rajada');
        expect(s.textContent).toBe(' · ⇄ Mana');
        expect(s.className).toContain('mapa-chip-energia--flex');
    });
    it('flexível com escolha gravada: mostra a escolha', () => {
        const { container } = montar([tec({ energiaEscolhida: 'aura' })]);
        expect(selo(container, 'Rajada').textContent).toBe(' · ⇄ Aura');
    });
    it('Kekkei memorizada: "🔒 Chakra" sem --flex', () => {
        const { container } = montar([tec({ id: 2, nome: 'Mokuton', elemento: 'Elemento Madeira', energiaCombustao: 'chakra' })]);
        const s = selo(container, 'Mokuton');
        expect(s.textContent).toBe(' · 🔒 Chakra');
        expect(s.className).not.toContain('--flex');
    });
    it('demais categorias: só o rótulo', () => {
        const { container } = montar([tec({ id: 3, nome: 'Kame', elemento: 'Ki', energiaCombustao: 'aura' })]);
        expect(selo(container, 'Kame').textContent).toBe(' · Aura');
    });
    it('não memorizada e suporte não ganham selo', () => {
        const { container } = montar([tec({ id: 4, nome: 'Guardada', equipado: false }), tec({ id: 5, nome: 'Escudo', tipoMecanica: 'suporte' })]);
        expect(selo(container, 'Guardada')).toBeFalsy();
        expect(selo(container, 'Escudo')).toBeFalsy();
    });
});

describe('Livro de Combate — ⚙️ da técnica', () => {
    it('flexível: título fala da escolha e trocar grava energiaEscolhida (a marca fica)', () => {
        const magias = [tec()];
        const { container, getByLabelText } = montar(magias);
        const btn = engrenagem(container, 'Rajada');
        expect(btn.getAttribute('title')).toMatch(/Técnica flexível/);
        fireEvent.click(btn);
        const select = getByLabelText(/Energia da combustão/);
        expect(select.disabled).toBe(false);
        fireEvent.change(select, { target: { value: 'chakra' } });
        expect(magias[0]).toMatchObject({ energiaCombustao: 'flexivel', energiaEscolhida: 'chakra' });
    });
    it('Fogo gravado em mana (legado): ao abrir a ficha vira flexível mantendo Mana; selo "⇄ Mana"', () => {
        const magias = [tec({ energiaCombustao: 'mana' })];
        const { container } = montar(magias);
        expect(magias[0]).toMatchObject({ energiaCombustao: 'flexivel', energiaEscolhida: 'mana' });
        expect(selo(container, 'Rajada').textContent).toBe(' · ⇄ Mana');
    });
    it('Kekkei: seletor travado e a energia não muda', () => {
        const magias = [tec({ id: 2, nome: 'Mokuton', elemento: 'Elemento Madeira', energiaCombustao: 'chakra' })];
        const { container, getByLabelText } = montar(magias);
        const btn = engrenagem(container, 'Mokuton');
        expect(btn.getAttribute('title')).not.toMatch(/flexível/);
        fireEvent.click(btn);
        const select = getByLabelText(/Energia da combustão/);
        expect(select.disabled).toBe(true);
        fireEvent.change(select, { target: { value: 'mana' } });
        expect(magias[0].energiaCombustao).toBe('chakra');
        expect(magias[0]).not.toHaveProperty('energiaEscolhida');
    });
});
