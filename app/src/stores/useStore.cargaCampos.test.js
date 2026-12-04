import { describe, it, expect, beforeEach } from 'vitest';
import useStore, { fichaPadrao, preservarCamposSemPadrao } from './useStore';
import { calcularDiffFirebase } from '../core/utils';

const carregar = (dados, dono = 'Ana') => { useStore.getState().carregarDadosFicha(dados, dono); return useStore.getState().minhaFicha; };

describe('carregarDadosFicha: campos fora da ficha padrão', () => {
    beforeEach(() => { useStore.getState().setMinhaFicha(JSON.parse(JSON.stringify(fichaPadrao))); });

    const extras = {
        escudos: [{ id: 'e', nome: 'E', valor: 10, tipo: 'escudo' }],
        buffsTemporarios: [{ id: 'b', nome: 'B', efeitos: [] }],
        ganhosPermanentes: { poder: 10 },
        posicoes: { c1: { x: 1, y: 2 } },
        vidaCombate: { modo: 'nao', ajuste: 2 },
    };

    it('são preservados e o salvamento seguinte não os apaga', () => {
        const f = carregar(extras);
        Object.keys(extras).forEach((k) => expect(f[k]).toEqual(extras[k]));
        const diff = calcularDiffFirebase(extras, JSON.parse(JSON.stringify(f)));
        Object.keys(extras).forEach((k) => expect(Object.keys(diff).some(c => (c === k || c.startsWith(k + '/')) && diff[c] === null)).toBe(false));
    });

    it('não vazam de um personagem para outro', () => {
        carregar(extras);
        const f = carregar({ posicoes: { c2: { x: 0, y: 0 } } }, 'Bia');
        expect(f.escudos).toBeUndefined();
        expect(f.vidaCombate).toBeUndefined();
        expect(f.posicoes).toEqual({ c2: { x: 0, y: 0 } });
    });
});

describe('importar/restaurar uma ficha', () => {
    it('o que a ficha nova não traz continua como na atual; o que ela traz vale', () => {
        const atual = { escudos: [1], isNPC: true, vidaCombate: { modo: 'nao' }, poderes: [{ id: 1 }] };
        const r = preservarCamposSemPadrao({ vidaCombate: { modo: 'sim' } }, atual);
        expect(r).toEqual({ vidaCombate: { modo: 'sim' }, escudos: [1], isNPC: true });
    });
});
