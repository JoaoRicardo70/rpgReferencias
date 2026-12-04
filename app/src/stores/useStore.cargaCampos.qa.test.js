import { describe, it, expect, beforeEach } from 'vitest';
import useStore, { fichaPadrao, preservarCamposSemPadrao } from './useStore';

const st = () => useStore.getState();
const carregar = (d, dono = 'Ana') => { st().carregarDadosFicha(d, dono); return st().minhaFicha; };

describe('carregarDadosFicha: bordas dos campos sem padrao', () => {
    beforeEach(() => { st().setMinhaFicha(JSON.parse(JSON.stringify(fichaPadrao))); });

    it('preserva isNPC e valores falsos (false, 0, "", null) sem compartilhar referencia', () => {
        const d = { isNPC: true, a1: false, a2: 0, a3: '', a4: null, vidaCombate: { modo: 'sim', ajuste: 3 } };
        const f = carregar(d);
        expect(f).toMatchObject({ isNPC: true, a1: false, a2: 0, a3: '', a4: null, vidaCombate: { modo: 'sim', ajuste: 3 } });
        d.vidaCombate.ajuste = 99;
        expect(st().minhaFicha.vidaCombate.ajuste).toBe(3);
    });
    it('aceita dados congelados e o resultado continua editavel via updateFicha', () => {
        const d = Object.freeze({ vidaCombate: Object.freeze({ modo: 'nao' }) });
        carregar(d);
        st().updateFicha((f) => { f.vidaCombate.modo = 'sim'; });
        expect(st().minhaFicha.vidaCombate.modo).toBe('sim');
        expect(d.vidaCombate.modo).toBe('nao');
    });
    it('dados nulos nao mexem; recarregar sem o campo o remove; campos padrao continuam', () => {
        carregar({ vidaCombate: { modo: 'nao' } });
        st().carregarDadosFicha(null);
        expect(st().minhaFicha.vidaCombate).toEqual({ modo: 'nao' });
        const f = carregar({});
        expect(f.vidaCombate).toBeUndefined();
        Object.keys(fichaPadrao).forEach((k) => expect(f[k]).toBeDefined());
        expect(f.statusPoolUnidadeV2).toBe(true);
    });
    it('preservarCamposSemPadrao tolera atual ausente e nao muta as entradas', () => {
        expect(preservarCamposSemPadrao({ a: 1 }, null)).toEqual({ a: 1 });
        const atual = { escudos: [{ v: 1 }] }; const nova = {};
        const r = preservarCamposSemPadrao(nova, atual);
        r.escudos[0].v = 2;
        expect(atual.escudos[0].v).toBe(1);
        expect(nova).toEqual({});
    });
});
