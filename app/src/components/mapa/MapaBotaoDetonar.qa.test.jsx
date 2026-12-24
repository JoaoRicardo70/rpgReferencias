import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { MapaTecnicasRapidas } from './MapaCombate';
import { PoderesFormProvider } from '../poderes/PoderesFormContext';
import useStore from '../../stores/useStore';

vi.mock('../../stores/useStore', () => ({ default: vi.fn(), sanitizarNome: (n) => String(n || '') }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()), enviarParaFeed: vi.fn(),
    salvarCamposPersonagem: vi.fn(), uploadImagem: vi.fn(), salvarCenarioCompleto: vi.fn(), zerarIniciativaGlobal: vi.fn(),
}));

const aura = (extra = {}) => ({ raio: 3, fixa: true, age: 'detonar', efeitos: { dano: { valor: '10' } }, ...extra });
const poder = (id, nome, extra = {}) => ({ id, nome, categoria: 'habilidade', ativa: true, efeitos: [], efeitosPassivos: [], tipoAcao: 'livre', ...extra });
function montar(poderes) {
    const minha = { poderes, inventario: [], passivas: [], combate: {}, acoes: {} };
    const st = {
        minhaFicha: minha, meuNome: 'Heroi', personagens: {}, feedCombate: [], cenario: { ativa: 'default' }, updateFicha: vi.fn(),
        efeitosTemp: [], setEfeitosTemp: vi.fn(), efeitosTempPassivos: [], setEfeitosTempPassivos: vi.fn(), poderEditandoId: null, setPoderEditandoId: vi.fn(),
        pastasFechadasMapaTecnicas: {}, setPastasFechadasMapaTecnicas: vi.fn(),
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(st) : st));
    useStore.getState = () => st;
    return render(<PoderesFormProvider><MapaTecnicasRapidas /></PoderesFormProvider>);
}
afterEach(() => cleanup());

describe('botao Detonar no painel do Mapa', () => {
    it('aparece so no item com a area de detonar no Mapa', () => {
        montar([
            poder(1, 'Mina', { auraTurno: aura(), auraNoChao: { cenaId: 'default' } }),
            poder(2, 'Comum', {}),
            poder(3, 'Bolha', { auraTurno: aura({ age: undefined }), auraNoChao: { cenaId: 'default' } }),
            poder(4, 'Semlugar', { auraTurno: aura() }),
        ]);
        expect(screen.getByRole('button', { name: 'Detonar Mina' })).toBeTruthy();
        expect(screen.queryAllByRole('button', { name: /^Detonar/ })).toHaveLength(1);
    });
});
