import { describe, it, expect } from 'vitest';
import { telaEhDeCelular, modoNavegacaoEfetivo, abaValidaNoCelular, destinosDoMais, abaEstaNoMais, ABAS_BARRA_CELULAR, CONSULTA_TELA_CELULAR, MODO_CELULAR, ABA_INICIAL_CELULAR } from './telaCelular';
import { listarDestinos, mapaEstaNaTela } from './navegacao';

const janela = (casa) => ({ matchMedia: (q) => ({ matches: casa, media: q }) });

describe('📱 telaCelular', () => {
    it('detecta a tela pela consulta de mídia, sem quebrar sem window/matchMedia', () => {
        expect(telaEhDeCelular(janela(true))).toBe(true);
        expect(telaEhDeCelular(janela(false))).toBe(false);
        expect(telaEhDeCelular(null)).toBe(false);
        expect(telaEhDeCelular({})).toBe(false);
        expect(telaEhDeCelular({ matchMedia: () => { throw new Error('x'); } })).toBe(false);
        let usada = '';
        telaEhDeCelular({ matchMedia: (q) => { usada = q; return { matches: false }; } });
        expect(usada).toBe(CONSULTA_TELA_CELULAR);
    });
    it('no celular o modo efetivo é sempre a barra de baixo; fora dele vale a escolha', () => {
        ['orbe', 'mesa', 'hub', 'barra'].forEach(m => {
            expect(modoNavegacaoEfetivo(m, true)).toBe(MODO_CELULAR);
            expect(modoNavegacaoEfetivo(m, false)).toBe(m);
        });
    });
    it('modo Mesa salvo não deixa o Mapa "na tela" no celular (o 3D para de desenhar fora da aba)', () => {
        expect(mapaEstaNaTela('aba-Ficha Def', modoNavegacaoEfetivo('mesa', false))).toBe(true);
        expect(mapaEstaNaTela('aba-Ficha Def', modoNavegacaoEfetivo('mesa', true))).toBe(false);
        expect(mapaEstaNaTela('aba-mapa', modoNavegacaoEfetivo('mesa', true))).toBe(true);
    });
    it('o "Mais" tem tudo menos o que já está na barra, e o Painel do Mestre só para o Mestre', () => {
        const jogador = destinosDoMais(listarDestinos({ isMestre: false }));
        const mestre = destinosDoMais(listarDestinos({ isMestre: true }));
        ABAS_BARRA_CELULAR.forEach(a => expect(jogador.some(d => d.id === a.id)).toBe(false));
        expect(jogador.map(d => d.id)).toEqual(expect.arrayContaining(['aba-perfil', 'aba-grimorio', 'aba-comunicacao', 'aba-log', 'aba-compendio', 'aba-oraculo', 'aba-config']));
        expect(jogador.some(d => d.id === 'aba-mestre')).toBe(false);
        expect(mestre.some(d => d.id === 'aba-mestre')).toBe(true);
        expect(destinosDoMais(null)).toEqual([]);
        expect(abaEstaNoMais('aba-grimorio', listarDestinos())).toBe(true);
        expect(abaEstaNoMais('aba-mapa', listarDestinos())).toBe(false);
    });
    it('a tela "Mesa" do Hub (e qualquer aba desconhecida) volta para a Ficha; as outras ficam', () => {
        const mais = destinosDoMais(listarDestinos({ isMestre: false }));
        expect(abaValidaNoCelular('aba-hub', mais)).toBe(ABA_INICIAL_CELULAR);
        expect(abaValidaNoCelular('aba-qualquer', mais)).toBe(ABA_INICIAL_CELULAR);
        expect(abaValidaNoCelular('aba-mestre', mais)).toBe(ABA_INICIAL_CELULAR);
        expect(abaValidaNoCelular('aba-mapa', mais)).toBe('aba-mapa');
        expect(abaValidaNoCelular('aba-grimorio', mais)).toBe('aba-grimorio');
        expect(abaValidaNoCelular('aba-oraculo', null)).toBe(ABA_INICIAL_CELULAR);
    });
});
