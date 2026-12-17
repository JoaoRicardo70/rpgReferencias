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
vi.mock('./MapaFormContext', () => ({
    MAP_SIZE: 2,
    urlSeguraParaCss: () => '',
    useMapaForm: () => ctxMock.valor,
}));

import { MapaVisao } from './MapaGrelha';

afterEach(() => { cleanup(); h.props.length = 0; });

function montar(extra = {}) {
    ctxMock.valor = {
        modo3D: true, tamanhoCelula: 40, cenaAtual: { img: '' },
        cells: [], tokenMap: {}, cenaRenderId: 'default',
        tokens3D: [
            { nome: 'Ana', x: 0, y: 0, z: 0, cor: '#0f0' },
            { nome: 'Bia', x: 1, y: 0, z: 0, cor: '#f00' },
            { nome: 'Vulto', x: 1, y: 1, z: 0, cor: '#444', vulto: true },
            { nome: 'Dudu', x: 0, y: 1, z: 0, cor: '#00f' },
        ],
        jogadores: {
            Ana: { condicoes: [{ id: 'queimado', stacks: 3 }, { id: 'lento', stacks: 1 }] },
            Bia: { condicoes: [] },
            Vulto: { condicoes: [{ id: 'sangrando', stacks: 2 }] },
        },
        pedirMovimento: vi.fn(), movimentoPendente: null, confirmarMovimento: vi.fn(), cancelarMovimento: vi.fn(),
        getAvatarInfo: () => ({ img: '' }), meuNome: 'Ana', corDoJogador: () => '#fff',
        overridesCompendio: {}, cenario: {}, isMestre: false, inspecionar: vi.fn(), inspecao: null, alvoSelecionado: null,
        ...extra,
    };
    render(<MapaVisao />);
    return h.props[h.props.length - 1];
}

describe('MapaGrelha - estados nos tokens 3D', () => {
    it('passa estados só a quem os tem; ordem/ícones vêm de estadosDoStandee', () => {
        const p = montar();
        const por = Object.fromEntries(p.tokens.map(t => [t.nome, t]));
        expect(por.Ana.estados.itens.map(e => e.id)).toEqual(['queimado', 'lento']);
        expect(por.Ana.estados.itens[0]).toMatchObject({ icone: '🔥', stacks: 3 });
        expect(por.Ana.estados.resto).toBe(0);
        expect(por.Bia.estados).toBeUndefined(); // sem condições: sem chave
        expect(por.Dudu.estados).toBeUndefined(); // sem ficha em jogadores
    });
    it('vulto nunca recebe estados, mesmo com ficha em jogadores', () => {
        const p = montar();
        expect(p.tokens.find(t => t.nome === 'Vulto').estados).toBeUndefined();
    });
    it('preserva os demais campos do token e a ordem', () => {
        const p = montar();
        expect(p.tokens.map(t => t.nome)).toEqual(['Ana', 'Bia', 'Vulto', 'Dudu']);
        expect(p.tokens[0]).toMatchObject({ nome: 'Ana', x: 0, y: 0, cor: '#0f0' });
    });
    it('jogadores ausente/null não quebra', () => {
        expect(() => montar({ jogadores: undefined })).not.toThrow();
        const p = h.props[h.props.length - 1];
        expect(p.tokens.every(t => t.estados === undefined)).toBe(true);
        h.props.length = 0;
        expect(() => montar({ jogadores: null })).not.toThrow();
    });
    it('tokens3D ausente não quebra (lista vazia)', () => {
        const p = montar({ tokens3D: undefined });
        expect(p.tokens).toEqual([]);
    });
    it('modo 2D não renderiza o Tabuleiro3D (nenhum estado repassado)', () => {
        montar({ modo3D: false, cells: [{ x: 0, y: 0 }], tokenMap: {} });
        expect(h.props).toHaveLength(0);
    });
});
