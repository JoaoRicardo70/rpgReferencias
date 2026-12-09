import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider } from './MapaFormContext';
import { MapaHologramaAcao } from './MapaCombate';
import useStore from '../../stores/useStore';
import { MARCA_FANTASMA } from '../../core/ilusoes';

vi.mock('@react-three/fiber', () => ({ Canvas: () => null, useFrame: () => {}, useThree: () => ({}) }));
vi.mock('../../services/firebase-sync');
vi.mock('../../services/ilusoes', () => ({ anunciarGolpeNoClone: vi.fn(), posicionarEfeitoPorClique: vi.fn() }));
import * as sync from '../../services/firebase-sync';

const FANTASMA = `Sombra${MARCA_FANTASMA}`;
const stat = (b) => ({ base: b, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1, reducaoCusto: 0, regeneracao: 0 });
const ficha = (x, y, extra = {}) => ({ iniciativa: 10, posicoes: { default: { x, y, z: 0 } }, vida: { ...stat(1000), atual: 1000 }, poderes: [], passivas: [], inventario: [], condicoes: [], acoes: { padrao: { max: 1, atual: 1 }, bonus: { max: 1, atual: 1 }, reacao: { max: 1, atual: 1 } }, ...extra });
const ilusao = (efeitos, extra = {}) => ({
    id: 'i1', usuario: 'Mestre1', poderId: 'p1', poderNome: 'Miragem', rank: 5, maestria: 0, sentidos: ['visao'], criadoEm: 1,
    alvos: [{ nome: 'Alice', estado: 'oculta', cd: 10 }],
    mapa: Object.fromEntries(efeitos.map((e, i) => [`v${i}`, { id: `v${i}`, tipo: 'vida', cena: 'default', criadoEm: 2 + i, ...e }])), ...extra,
});
function preparar(efeitos, over = {}) {
    useStore.setState({
        meuNome: 'Alice', fichaDono: 'Alice', isMestre: false, mesaId: 'm', abaAtiva: 'aba-mapa', alvoSelecionado: null, miradoFantasma: null,
        entidadeInspecionada: { tipo: 'jogador', id: 'Bruno' },
        minhaFicha: ficha(1, 1), divisorPoderMesa: 1, feedCombate: [],
        personagens: { Alice: ficha(1, 1), Bruno: ficha(2, 2), Mestre1: ficha(9, 9, { poderes: [{ id: 'p1', ativa: true }] }) },
        cenario: { ativa: 'default', ilusoes: { i1: ilusao(efeitos) } }, ...over,
    });
}
const texto = () => document.body.textContent;
const montar = () => render(<MapaFormProvider><MapaHologramaAcao /></MapaFormProvider>);
beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, entidadeInspecionada: null }); });

describe('MapaHologramaAcao - vida falsa', () => {
    it('sem ilusao de vida: enganado ve a condicao real (Ileso)', () => {
        preparar([]);
        montar();
        expect(texto()).toContain('Ileso');
    });
    it.each([[100, 'Ileso'], [60, 'Ferido'], [30, 'Gravemente ferido'], [10, 'À beira da morte'], [0, 'Caído']])('pct %s -> "%s" para o enganado (vida real 100%)', (pct, rotulo) => {
        preparar([{ quem: 'Bruno', pct }]);
        montar();
        expect(texto()).toContain(rotulo);
    });
    it('vida real baixa, pct 100 -> Ileso (a mentira vale nos dois sentidos)', () => {
        preparar([{ quem: 'Bruno', pct: 100 }], { personagens: { Alice: ficha(1, 1), Bruno: ficha(2, 2, { vida: { ...stat(1000), atual: 50 } }), Mestre1: ficha(9, 9, { poderes: [{ id: 'p1', ativa: true }] }) } });
        montar();
        expect(texto()).toContain('Ileso');
        expect(texto()).not.toContain('À beira da morte');
    });
    it('mais recente vence', () => {
        preparar([{ quem: 'Bruno', pct: 10, criadoEm: 5 }, { quem: 'Bruno', pct: 60, criadoEm: 20 }]);
        montar();
        expect(texto()).toContain('Ferido');
        expect(texto()).not.toContain('beira da morte');
    });
    it('Mestre ve a Vida real (barra HP, sem resumo reduzido)', () => {
        preparar([{ quem: 'Bruno', pct: 0 }], { isMestre: true, meuNome: 'Mestre1', minhaFicha: ficha(9, 9) });
        montar();
        expect(texto()).not.toContain('Caído');
    });
    it('jogador nao enganado (Carla) ve a Vida real', () => {
        preparar([{ quem: 'Bruno', pct: 0 }], { meuNome: 'Carla', minhaFicha: ficha(3, 3), personagens: { Carla: ficha(3, 3), Bruno: ficha(2, 2), Mestre1: ficha(9, 9, { poderes: [{ id: 'p1', ativa: true }] }) } });
        montar();
        expect(texto()).toContain('Ileso');
        expect(texto()).not.toContain('Caído');
    });
    it('efeito para outro personagem nao afeta Bruno', () => {
        preparar([{ quem: 'Mestre1', pct: 0 }]);
        montar();
        expect(texto()).toContain('Ileso');
    });
    it('o dono (enganado) inspecionando a si mesmo ve a propria Vida real', () => {
        preparar([{ quem: 'Alice', pct: 0 }], { entidadeInspecionada: { tipo: 'jogador', id: 'Alice' } });
        montar();
        expect(texto()).not.toContain('Caído');
    });
    it('ilusao quebrada ou usuario sem o Poder: vida real', () => {
        preparar([{ quem: 'Bruno', pct: 0 }], { personagens: { Alice: ficha(1, 1), Bruno: ficha(2, 2), Mestre1: ficha(9, 9, { poderes: [] }) } });
        montar();
        expect(texto()).toContain('Ileso');
        cleanup();
        preparar([{ quem: 'Bruno', pct: 0 }]);
        const st = useStore.getState().cenario;
        useStore.setState({ cenario: { ...st, ilusoes: { i1: { ...st.ilusoes.i1, alvos: [{ nome: 'Alice', estado: 'quebrada', cd: 1 }] } } } });
        montar();
        expect(texto()).toContain('Ileso');
    });
    it('figura falsa: vida falsa segue pct', () => {
        const il = ilusao([{ quem: FANTASMA, pct: 30 }]);
        il.mapa.f = { id: 'f', tipo: 'fantasma', nome: 'Sombra', imitar: 'Bruno', x: 5, y: 5, cena: 'default', criadoEm: 1 };
        preparar([], { entidadeInspecionada: { tipo: 'jogador', id: FANTASMA } });
        useStore.setState({ cenario: { ativa: 'default', ilusoes: { i1: il } } });
        montar();
        expect(texto()).toContain('Gravemente ferido');
    });
    it('nada e gravado: ficha intacta e sem chamadas de salvar/aplicar', () => {
        preparar([{ quem: 'Bruno', pct: 10 }]);
        const antes = JSON.stringify(useStore.getState().personagens);
        const antesMinha = JSON.stringify(useStore.getState().minhaFicha);
        montar();
        expect(JSON.stringify(useStore.getState().personagens)).toBe(antes);
        expect(JSON.stringify(useStore.getState().minhaFicha)).toBe(antesMinha);
        Object.values(sync).filter(f => typeof f === 'function' && f.mock).forEach(f => expect(f).not.toHaveBeenCalled());
    });
    it('vida atual ausente no alvo nao quebra', () => {
        preparar([{ quem: 'Bruno', pct: 50 }], { personagens: { Alice: ficha(1, 1), Bruno: ficha(2, 2, { vida: stat(1000) }), Mestre1: ficha(9, 9, { poderes: [{ id: 'p1', ativa: true }] }) } });
        expect(() => montar()).not.toThrow();
        expect(texto()).toContain('Gravemente ferido');
    });
    it('Vida de maximo grande (multiplas barras) com pct 50 vira Gravemente ferido', () => {
        preparar([{ quem: 'Bruno', pct: 50 }], { personagens: { Alice: ficha(1, 1), Bruno: ficha(2, 2, { vida: { ...stat(900000000), atual: 900000000 } }), Mestre1: ficha(9, 9, { poderes: [{ id: 'p1', ativa: true }] }) } });
        montar();
        expect(texto()).toContain('Gravemente ferido');
    });
});
