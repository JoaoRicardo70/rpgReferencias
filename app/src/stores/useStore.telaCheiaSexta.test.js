import { describe, it, expect, beforeEach } from 'vitest';
import useStore from './useStore';

beforeEach(() => { useStore.setState({ sextaGavetaAberta: false, telaCheia3D: false }); });

describe('useStore - setters da gaveta da Sexta e da tela cheia 3D', () => {
    it('valores iniciais false', () => {
        const s = useStore.getState();
        expect(s.sextaGavetaAberta).toBe(false);
        expect(s.telaCheia3D).toBe(false);
    });
    it('setSextaGavetaAberta converte para booleano', () => {
        const { setSextaGavetaAberta } = useStore.getState();
        setSextaGavetaAberta(1);
        expect(useStore.getState().sextaGavetaAberta).toBe(true);
        setSextaGavetaAberta('');
        expect(useStore.getState().sextaGavetaAberta).toBe(false);
        setSextaGavetaAberta({});
        expect(useStore.getState().sextaGavetaAberta).toBe(true);
        setSextaGavetaAberta(undefined);
        expect(useStore.getState().sextaGavetaAberta).toBe(false);
    });
    it('setTelaCheia3D converte para booleano', () => {
        const { setTelaCheia3D } = useStore.getState();
        setTelaCheia3D('sim');
        expect(useStore.getState().telaCheia3D).toBe(true);
        setTelaCheia3D(null);
        expect(useStore.getState().telaCheia3D).toBe(false);
        setTelaCheia3D(true);
        setTelaCheia3D(0);
        expect(useStore.getState().telaCheia3D).toBe(false);
    });
});
