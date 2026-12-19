import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';

const h = vi.hoisted(() => ({ props: [], enviar: vi.fn() }));
vi.mock('./Tabuleiro3D', () => ({ default: (p) => { h.props.push(p); return null; } }));
vi.mock('./MapaPalco3D', () => ({ default: ({ children }) => <div>{children}</div> }));
vi.mock('./MapaMundi', () => ({ default: ({ children }) => <div>{children}</div> }));
vi.mock('./MapaVoz', () => ({ MapaSessaoRP: () => null }));
vi.mock('../../services/ping', () => ({ enviarPing: (...a) => h.enviar(...a) }));
vi.mock('../../App', async () => {
    const R = await import('react');
    return { VoiceContext: R.createContext(null) };
});
const ctxMock = { valor: null };
vi.mock('./MapaFormContext', () => ({ MAP_SIZE: 2, urlSeguraParaCss: () => '', useMapaForm: () => ctxMock.valor }));

import { MapaVisao } from './MapaGrelha';

afterEach(() => { cleanup(); h.props.length = 0; h.enviar.mockReset(); });

const PINGS = { ana: { id: 'p1', autor: 'Ana', x: 1, y: 1 } };
function montar(extra = {}) {
    const cor = () => '#abc';
    ctxMock.valor = {
        modo3D: true, tamanhoCelula: 40, cenaAtual: { img: '' }, cells: [], tokenMap: {}, cenaRenderId: 'cena7',
        tokens3D: [{ nome: 'Ana', x: 0, y: 0, z: 0, cor: '#0f0' }],
        jogadores: {}, pedirMovimento: vi.fn(), movimentoPendente: null, confirmarMovimento: vi.fn(), cancelarMovimento: vi.fn(),
        getAvatarInfo: () => ({ img: '' }), meuNome: 'Ana', corDoJogador: cor,
        overridesCompendio: {}, cenario: { pings: PINGS }, isMestre: false, inspecionar: vi.fn(), inspecao: null, alvoSelecionado: null,
        ...extra,
    };
    render(<MapaVisao />);
    return { p: h.props.at(-1), cor };
}

describe('MapaGrelha - ping para o Tabuleiro3D', () => {
    it('repassa pings, corDe e cenaId', () => {
        const { p, cor } = montar();
        expect(p.pings).toBe(PINGS);
        expect(p.corDe).toBe(cor);
        expect(p.cenaId).toBe('cena7');
    });
    it('aoPingar chama enviarPing com x, y, z e a cena renderizada', () => {
        const { p } = montar();
        p.aoPingar(3, 4, 2.5);
        expect(h.enviar).toHaveBeenCalledWith({ x: 3, y: 4, z: 2.5, cenaId: 'cena7' });
    });
    it('cego (qualquer nível): pings null', () => {
        expect(montar({ cegueira: 0 }).p.pings).toBeNull();
        expect(montar({ cegueira: 1 }).p.pings).toBeNull();
    });
    it('sem cenario ou sem pings: undefined/null, sem estourar', () => {
        expect(montar({ cenario: null }).p.pings ?? null).toBeNull();
        expect(montar({ cenario: {} }).p.pings ?? null).toBeNull();
    });
});
