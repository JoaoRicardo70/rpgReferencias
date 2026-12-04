import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn(),
    uploadImagem: vi.fn(), salvarCenarioCompleto: vi.fn(), zerarIniciativaGlobal: vi.fn(),
}));

import { aplicarInicioDeTurno, aplicarDanoDeEstadosNoTurno } from './MapaFormContext';
import useStore from '../../stores/useStore';
import { getVidaMaxBrutaNpc } from '../../core/gavetaNpc';

const F = 1000;
const vital = (base, atual) => ({ base, atual, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', reducaoCusto: 0, regeneracao: 0 });
const ficha = (cura, extra = {}) => ({
    vida: vital(1e8, 1000 * F), mana: vital(1000, 0), aura: vital(1000, 0), chakra: vital(1000, 0), corpo: vital(1000, 0),
    acoes: { padrao: { max: 1, atual: 0 }, bonus: { max: 1, atual: 0 }, reacao: { max: 1, atual: 0 } },
    poderes: cura ? [{ id: 'p', nome: 'Fonte', ativa: true, suporte: { modo: 'passivo', cura } }] : [],
    inventario: [], passivas: [], ataquesElementais: [], bio: {}, combate: {}, ...extra,
});
const MAX = getVidaMaxBrutaNpc(ficha());
const EXIB = MAX / F;
const mesa = { ativa: 'c1', vidaCombate: { ativa: true, golpeReferencia: EXIB / 200, golpes: 20, vidaMediana: EXIB } };

beforeEach(() => { useStore.setState({ cenario: { ativa: 'c1' }, personagens: {} }); });
afterEach(() => { vi.restoreAllMocks(); });

describe('cura passiva por turno com Vida de Combate', () => {
    it('desligada: cura fixa de 5 vale 5 na barra', () => {
        const f = ficha({ fixo: 5 });
        const r = aplicarInicioDeTurno(f, 'Ana');
        expect(f.vida.atual).toBe(1005 * F);
        expect(r.cura).toContain('+5');
    });
    it('ligada: cura fixa de 5 vale 50 na barra e o texto fica em pontos', () => {
        useStore.setState({ cenario: mesa });
        const f = ficha({ fixo: 5 });
        const r = aplicarInicioDeTurno(f, 'Ana');
        expect(f.vida.atual).toBe(1050 * F);
        expect(r.cura).toContain('+5');
        expect(r.cura).not.toContain('+50');
    });
    it('ligada: cura em % da Vida enche a mesma fracao da barra que desligada', () => {
        const a = ficha({ percVida: 10 }); aplicarInicioDeTurno(a, 'Ana');
        useStore.setState({ cenario: mesa });
        const b = ficha({ percVida: 10 }); aplicarInicioDeTurno(b, 'Ana');
        expect(a.vida.atual).toBeGreaterThan(1000 * F);
        expect(b.vida.atual).toBe(a.vida.atual);
    });
    it('NPC no automatico: cura crua', () => {
        useStore.setState({ cenario: mesa });
        const f = ficha({ fixo: 5 }, { isNPC: true });
        aplicarInicioDeTurno(f, 'Boss');
        expect(f.vida.atual).toBe(1005 * F);
    });
    it('dano de estado (dados fixos) entra na barra multiplicado', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0);
        const estados = { condicoes: [{ id: 'queimado', stacks: 1 }] };
        const a = ficha(null, JSON.parse(JSON.stringify(estados)));
        aplicarDanoDeEstadosNoTurno(a, 'Ana');
        const sem = 1000 * F - a.vida.atual;
        expect(sem).toBeGreaterThan(0);
        useStore.setState({ cenario: mesa });
        const b = ficha(null, JSON.parse(JSON.stringify(estados)));
        aplicarDanoDeEstadosNoTurno(b, 'Ana');
        expect(1000 * F - b.vida.atual).toBe(sem * 10);
    });
});
