import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import MarcadosPanel from './Marcados';
import { FichaAlvoProvider } from './FichaAlvoContext';
import useStore from '../../stores/useStore';
import * as fb from '../../services/firebase-sync';
import { calcularDiffFirebase } from '../../core/utils';
import { usosRestantes } from '../../core/usosPoder';

// QA - botao Descansar da Ficha devolve usos limitados e zera recargas (Poderes e Habilidades).
vi.mock('../../stores/useStore', () => ({ default: vi.fn(), sanitizarNome: (s) => String(s || '') }));
vi.mock('../../services/firebase-sync', () => ({
    uploadImagem: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarDivisorPoderMesa: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
    enviarParaFeed: vi.fn(), iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
}));
vi.mock('../../services/gatilhosEventos', () => ({
    dispararEventoEmPersonagem: vi.fn(() => ({ textos: [], caminhos: [] })),
    dispararEventoMeu: vi.fn(() => ({ textos: [], caminhos: [] })),
}));

const ficha = (extra = {}) => ({
    vida: { base: 600 }, mana: { base: 0 }, aura: { base: 0 }, chakra: { base: 0 }, corpo: { base: 0 }, forca: { base: 0 },
    destreza: { base: 0 }, inteligencia: { base: 0 }, sabedoria: { base: 0 }, energiaEsp: { base: 0 }, carisma: { base: 0 },
    stamina: { base: 0 }, constituicao: { base: 0 }, bio: {}, estetica: {}, labels: {}, poderes: [], inventario: [], seresSelados: [],
    ...extra,
});

const poderGasto = () => ({
    id: 'p1', nome: 'Rajada Ficticia', usosMax: 2, usosPor: 'descanso', recargaTurnos: 3, recargaRestante: 2,
    habilidades: [{ id: 'h1', nome: 'Golpe Ficticio', usosMax: 1, usosPor: 'cena', recargaTurnos: 4 }],
});

const gasta = () => ficha({
    poderes: [poderGasto(), { id: 'p2', nome: 'Escudo Ficticio' }, null],
    combate: {
        usosPoderes: { p1: { n: 2, cena: 'default' }, hab_p1_h1: { n: 1, cena: 'default' } },
        recargasHab: { hab_p1_h1: 4 },
        fadigaTurnos: 5, fadigaExtra: 2, fadigaPorTurno: 7, adaptacaoLigada: true,
    },
});

function montar(minha, personagens = {}) {
    const est = {
        minhaFicha: minha, updateFicha: vi.fn((cb) => cb(minha)), meuNome: 'Heroi Teste', importarDaAbaStatus: vi.fn(), personagens,
        updateFichaAlvo: vi.fn((n, cb) => cb(personagens[n])), isMestre: false, divisorPoderMesa: 1, setDivisorPoderMesa: vi.fn(),
    };
    useStore.mockImplementation((sel) => (sel ? sel(est) : est));
    useStore.getState = () => est;
    return est;
}
const descansar = () => fireEvent.click(screen.getByText(/Descansar/i));
const copia = (o) => JSON.parse(JSON.stringify(o));

const conferirRestaurada = (f) => {
    expect(f.combate).not.toHaveProperty('usosPoderes');
    expect(f.combate).not.toHaveProperty('recargasHab');
    expect(f.poderes[0]).not.toHaveProperty('recargaRestante');
    expect(usosRestantes(f, f.poderes[0])).toBe(2);
};

describe('Marcados Descansar: usos limitados e recargas', () => {
    beforeEach(() => { vi.clearAllMocks(); window.confirm = vi.fn(() => true); });
    afterEach(cleanup);

    it('minha ficha: devolve usos e zera recargas de Poderes e Habilidades, e salva pela minha via', async () => {
        const f = gasta();
        montar(f);
        render(<MarcadosPanel />);
        descansar();
        conferirRestaurada(f);
        await vi.waitFor(() => expect(fb.salvarFirebaseImediato).toHaveBeenCalled()); // debounce de 400ms
        expect(fb.salvarFichaAlvoSilencioso).not.toHaveBeenCalled();
    });

    it('preserva a configuracao dos Poderes/Habilidades e os outros campos de combate', () => {
        const f = gasta();
        montar(f);
        render(<MarcadosPanel />);
        descansar();
        const { recargaRestante, ...config } = poderGasto();
        expect(f.poderes[0]).toEqual(config);
        expect(f.poderes[1]).toEqual({ id: 'p2', nome: 'Escudo Ficticio' });
        expect(f.poderes[2]).toBeNull();
        expect(f.combate).toMatchObject({ fadigaTurnos: 0, fadigaExtra: 0, fadigaPorTurno: 7, adaptacaoLigada: true });
    });

    it('o diff enviado ao servidor apaga as chaves removidas (null) e regrava os poderes sem recargaRestante', () => {
        const f = gasta();
        const antes = copia(f);
        montar(f);
        render(<MarcadosPanel />);
        descansar();
        const diff = calcularDiffFirebase(antes, copia(f));
        expect(diff['combate/usosPoderes']).toBeNull();
        expect(diff['combate/recargasHab']).toBeNull();
        expect(diff.poderes[0]).not.toHaveProperty('recargaRestante');
        expect(diff.poderes[0].recargaTurnos).toBe(3);
    });

    it('Mestre editando outra ficha: restaura o alvo, salva pela via do alvo e nao toca a do Mestre', () => {
        const minha = gasta();
        const intacta = copia(minha);
        const alvo = gasta();
        montar(minha, { 'Vilao Teste': alvo });
        render(<FichaAlvoProvider nome="Vilao Teste"><MarcadosPanel /></FichaAlvoProvider>);
        descansar();
        conferirRestaurada(alvo);
        expect(copia(minha)).toEqual(intacta);
        expect(fb.salvarFichaAlvoSilencioso).toHaveBeenCalledWith('Vilao Teste');
        expect(fb.salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(fb.salvarFirebaseImediato).not.toHaveBeenCalled();
    });

    it('cancelado: nada muda e nada e salvo', () => {
        window.confirm = vi.fn(() => false);
        const f = gasta();
        const intacta = copia(f);
        montar(f);
        render(<MarcadosPanel />);
        descansar();
        expect(copia(f)).toEqual(intacta);
        expect(fb.salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(fb.salvarFirebaseImediato).not.toHaveBeenCalled();
    });

    it('ficha sem combate e sem usos: nao quebra nem cria chaves', () => {
        const f = ficha({ poderes: [{ id: 'p2', nome: 'Escudo Ficticio' }] });
        montar(f);
        render(<MarcadosPanel />);
        expect(() => descansar()).not.toThrow();
        expect(f).not.toHaveProperty('combate');
        expect(f.poderes).toEqual([{ id: 'p2', nome: 'Escudo Ficticio' }]);
    });

    it('ficha sem lista de poderes: ainda limpa os contadores de combate', () => {
        const f = ficha({ poderes: undefined, combate: { usosPoderes: { x: { n: 1 } }, recargasHab: { y: 2 } } });
        montar(f);
        render(<MarcadosPanel />);
        descansar();
        expect(f.combate).not.toHaveProperty('usosPoderes');
        expect(f.combate).not.toHaveProperty('recargasHab');
    });

    it('descansar duas vezes seguidas e idempotente', () => {
        const f = gasta();
        montar(f);
        render(<MarcadosPanel />);
        descansar();
        const depois = copia(f.combate);
        descansar();
        expect(f.combate).toEqual(depois);
        conferirRestaurada(f);
    });
});
