import { describe, it, expect, beforeEach } from 'vitest';
import useStore, { fichaPadrao } from '../stores/useStore';
import { definirAcessoForca, definirAfinidade, atualForca, maximoForca, usarTecnicaDaForca, ensinarTecnica } from './forca';

// 🌌 A barra cheia da primeira conexão precisa sobreviver à carga da ficha (carregarDadosFicha mescla com o padrão atual: 0).
describe('Força: primeira conexão sobrevive à recarga da ficha', () => {
    beforeEach(() => { useStore.getState().setMinhaFicha(JSON.parse(JSON.stringify(fichaPadrao))); });

    it('liberar o acesso deixa a barra cheia, e ela continua cheia depois de recarregar', () => {
        const ficha = { energiaForca: { atual: 0, max: 5000 } };
        definirAcessoForca(ficha, true);
        expect(atualForca(ficha)).toBe(5000);
        useStore.getState().carregarDadosFicha(JSON.parse(JSON.stringify(ficha)), 'teste');
        const recarregada = useStore.getState().minhaFicha;
        expect(recarregada.forcaConexao.acesso).toBe(true);
        expect(atualForca(recarregada)).toBe(maximoForca(recarregada));
        expect(atualForca(recarregada)).toBe(5000);
    });

    it('tirar e devolver o acesso não reenche quem já gastou', () => {
        const ficha = { energiaForca: { atual: 0, max: 1000 } };
        definirAcessoForca(ficha, true);
        definirAfinidade(ficha, 'luz', 100); // custo normal (sem o fator da afinidade)
        ensinarTecnica(ficha, 'luz-feixe-de-luz');
        expect(usarTecnicaDaForca(ficha, 'luz-feixe-de-luz', 40).ok).toBe(true);
        expect(atualForca(ficha)).toBe(600);
        definirAcessoForca(ficha, false);
        definirAcessoForca(ficha, true);
        expect(atualForca(ficha)).toBe(600);
    });
});
