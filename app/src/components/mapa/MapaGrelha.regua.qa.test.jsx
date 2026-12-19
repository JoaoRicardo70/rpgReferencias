import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';

const h = vi.hoisted(() => ({ props: [] }));
vi.mock('./Tabuleiro3D', () => ({ default: (p) => { h.props.push(p); return null; } }));
vi.mock('./MapaPalco3D', () => ({ default: ({ children }) => <div>{children}</div> }));
vi.mock('./MapaMundi', () => ({ default: ({ children }) => <div>{children}</div> }));
vi.mock('./MapaVoz', () => ({ MapaSessaoRP: () => null }));
vi.mock('../../App', async () => {
    const R = await import('react');
    return { VoiceContext: R.createContext(null) };
});
const ctxMock = { valor: null };
vi.mock('./MapaFormContext', () => ({ MAP_SIZE: 2, urlSeguraParaCss: () => '', useMapaForm: () => ctxMock.valor }));

import { MapaVisao } from './MapaGrelha';

afterEach(() => { cleanup(); h.props.length = 0; });

function montar(extra = {}) {
    ctxMock.valor = {
        modo3D: true, tamanhoCelula: 40, cenaAtual: { img: '' }, cells: [], tokenMap: {}, cenaRenderId: 'default',
        tokens3D: [{ nome: 'Ana', x: 0, y: 0, z: 0, cor: '#0f0' }],
        jogadores: {}, pedirMovimento: vi.fn(), movimentoPendente: null, confirmarMovimento: vi.fn(), cancelarMovimento: vi.fn(),
        getAvatarInfo: () => ({ img: '' }), meuNome: 'Ana', corDoJogador: () => '#fff',
        overridesCompendio: {}, cenario: {}, isMestre: false, inspecionar: vi.fn(), inspecao: null, alvoSelecionado: null,
        ...extra,
    };
    render(<MapaVisao />);
    return h.props[h.props.length - 1];
}

const FICHA = {
    inventario: [{ equipado: true, tipo: 'arma', alcance: 3 }, { equipado: false, tipo: 'arma', alcance: 20 }],
    poderes: [{ ativa: true, alcance: 8 }, { ativa: false, alcance: 50 }],
    ataquesElementais: [{ equipado: true, alcanceQuad: 5 }],
};

describe('MapaGrelha - alcanceRegua para o Tabuleiro3D', () => {
    it('movendo a mim mesmo: o maior alcance equipado/ativo', () => {
        expect(montar({ minhaFicha: FICHA }).alcanceRegua).toBe(8);
    });
    it('sem alcance declarado ou sem ficha: null (não 1)', () => {
        expect(montar({ minhaFicha: { inventario: [], poderes: [] } }).alcanceRegua).toBeNull();
        expect(montar({ minhaFicha: null }).alcanceRegua).toBeNull();
        expect(montar({}).alcanceRegua).toBeNull();
    });
    it('movendo um NPC (nomeMovimento): null mesmo com ficha com alcance', () => {
        expect(montar({ minhaFicha: FICHA, nomeMovimento: 'Goblin' }).alcanceRegua).toBeNull();
    });
});
