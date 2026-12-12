import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./firebase-sync', () => ({ salvarCaminhosDoCenario: vi.fn(() => Promise.resolve(true)), enviarParaFeed: vi.fn() }));

import useStore from '../stores/useStore';
import { salvarCaminhosDoCenario, enviarParaFeed } from './firebase-sync';
import { pedirEmpurrao } from './empurrao';

const em = (x) => ({ posicao: { x, y: 0, z: 0, cenaId: 'default' } });
const montar = (cenario = {}) => useStore.setState({ meuNome: 'Alice', minhaFicha: em(0), personagens: { Bruno: em(1), Carla: em(2) }, cenario: { ativa: 'default', ...cenario } });
const gravados = () => Object.values(salvarCaminhosDoCenario.mock.calls[0][0]);
const pedir = (extra) => pedirEmpurrao({ atacante: 'Alice', alvos: ['Bruno'], casas: 0, fonte: 'Golpe', ...extra });

beforeEach(() => { vi.clearAllMocks(); montar(); });

describe('pedirEmpurrao - automático ligado', () => {
    it('golpe de 25% entra com auto, casas pelo dano, sem feed', () => {
        expect(pedir({ dados: { Bruno: { pct: 25.04, vantagem: 0, dano: 10 } } })).toEqual(['Bruno']);
        expect(gravados()[0]).toMatchObject({ alvo: 'Bruno', casas: 10, auto: true, pct: 25, vantagem: 0 });
        expect(gravados()[0]).not.toHaveProperty('empurra');
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('golpe fraco não entra', () => {
        expect(pedir({ dados: { Bruno: { pct: 24.9, vantagem: 1, dano: 10 } } })).toEqual([]);
        expect(salvarCaminhosDoCenario).not.toHaveBeenCalled();
    });
    it('sem dados e sem Empurra: nada', () => {
        expect(pedir()).toEqual([]);
    });
    it('Poder em dobro com dano entra com o mínimo de 2 casas; sem dano não', () => {
        expect(pedir({ dados: { Bruno: { pct: 1, vantagem: 2, dano: 1 } } })).toEqual(['Bruno']);
        expect(gravados()[0]).toMatchObject({ casas: 2, vantagem: 2 });
        vi.clearAllMocks();
        expect(pedir({ dados: { Bruno: { pct: 0, vantagem: 2, dano: 0 } } })).toEqual([]);
    });
    it('Empurra marca empurra=true e usa as casas da técnica', () => {
        pedir({ casas: 4 });
        expect(gravados()[0]).toMatchObject({ casas: 4, empurra: true, auto: true, pct: 0, vantagem: 0 });
    });
    it('golpe anulado não entra, mesmo com Empurra', () => {
        expect(pedir({ casas: 4, dados: { Bruno: { anulado: true } } })).toEqual([]);
    });
    it('área: só quem o golpe arremessa', () => {
        expect(pedir({ alvos: ['Bruno', 'Carla'], dados: { Bruno: { pct: 5, dano: 1 }, Carla: { pct: 60, dano: 1 } } })).toEqual(['Carla']);
        expect(gravados()).toHaveLength(1);
    });
});

describe('pedirEmpurrao - automático desligado', () => {
    beforeEach(() => montar({ arremessoManual: true }));
    it('golpe forte sem Empurra não gera pedido', () => {
        expect(pedir({ dados: { Bruno: { pct: 90, vantagem: 2, dano: 9 } } })).toEqual([]);
        expect(salvarCaminhosDoCenario).not.toHaveBeenCalled();
    });
    it('Empurra gera pedido manual e aviso privado', () => {
        expect(pedir({ casas: 3 })).toEqual(['Bruno']);
        expect(gravados()[0]).not.toHaveProperty('auto');
        expect(gravados()[0]).not.toHaveProperty('pct');
        expect(enviarParaFeed.mock.calls[0][0].privado).toBe(true);
    });
    it('o aviso ao Mestre não cita alvo cujo golpe foi anulado', () => {
        expect(pedir({ casas: 3, alvos: ['Bruno', 'Carla'], dados: { Carla: { anulado: true } } })).toEqual(['Bruno']);
        expect(enviarParaFeed.mock.calls[0][0].texto).not.toContain('Carla');
    });
});
