import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AcertoFormProvider, useAcertoForm } from './AcertoFormContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';

// QA - etapa 5: golpe em area do painel de Acerto nao atinge quem esta em outro plano.

vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../core/engine', () => ({
    calcularAcerto: vi.fn(() => ({ acertoTotal: 15, rolagem: '1d20' })),
    calcularCA: vi.fn(() => 10),
}));
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn() }));

let probe;
function Harness() { probe = useAcertoForm(); return null; }

const PLANO = 'e1|1';
const noPlano = (f) => ({ ...f, combate: { planoExpansao: { chave: PLANO, dono: 'Chefe', nome: 'Alma' } } });
const pos = (x, y) => ({ x, y, z: 0, cenaId: 'cena_x' });
const donoPlano = () => noPlano({ isNPC: true, posicao: pos(40, 40), poderes: [{ id: 'e1', categoria: 'expansao', ativa: true, expansaoAtiva: { plano: PLANO } }] });

function montar({ minha, personagens, isMestre = false, nome = 'Heroi', alvo }) {
    const minhaFicha = { iniciativa: 10, inventario: [{ tipo: 'arma', equipado: true, alcance: 10, areaQuad: 3 }], poderes: [], ataquesElementais: [], posicao: pos(0, 0), ...minha };
    const state = {
        minhaFicha, meuNome: nome, personagens, setAbaAtiva: vi.fn(), updateFicha: vi.fn((cb) => cb(minhaFicha)),
        alvoSelecionado: alvo, isMestre, cenario: { ativa: 'cena_x', lista: { cena_x: { escala: 1.5 } }, zonas: [] },
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<AcertoFormProvider><Harness /></AcertoFormProvider>);
}
const nomes = () => { const f = enviarParaFeed.mock.calls.map(c => c[0]).find(x => x.tipo === 'acerto'); return f ? f.alvosArea.map(a => a.nome).sort() : undefined; };
const npc = (x, y, extra = {}) => ({ isNPC: true, iniciativa: 5, posicao: pos(x, y), ...extra });
const mundo = () => ({ Chefe: donoPlano(), Orc: noPlano(npc(1, 0)), 'Orc (2)': npc(1, 1), 'Orc (3)': noPlano(npc(0, 1)) });

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(() => cleanup());

describe('AcertoFormContext area com plano', () => {
    it('jogador no plano: so atinge quem esta no plano', () => {
        montar({ minha: noPlano({}), personagens: mundo(), alvo: 'pj:Orc' });
        act(() => { probe.rolarAcerto(); });
        expect(nomes()).toEqual(['Heroi', 'Orc', 'Orc (3)']); // o proprio atacante entra na propria area (regra existente)
    });
    it('jogador fora do plano: ignora quem esta dentro', () => {
        const p = mundo(); p.Alvo = npc(2, 0);
        montar({ personagens: p, alvo: 'pj:Alvo' });
        act(() => { probe.rolarAcerto(); });
        expect(nomes()).toEqual(['Alvo', 'Heroi', 'Orc (2)']);
    });
    it('Mestre com a propria ficha atinge todos', () => {
        montar({ nome: 'Mestre', isMestre: true, personagens: mundo(), alvo: 'pj:Orc (2)' });
        act(() => { probe.rolarAcerto(); });
        expect(nomes()).toEqual(['Mestre', 'Orc', 'Orc (2)', 'Orc (3)']);
    });
    it('mira em alguem de outro plano: bloqueado com alerta, sem feed', () => {
        montar({ minha: noPlano({}), personagens: mundo(), alvo: 'pj:Orc (2)' });
        act(() => { probe.rolarAcerto(); });
        expect(window.alert).toHaveBeenCalledWith(expect.stringMatching(/plano/));
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
});
