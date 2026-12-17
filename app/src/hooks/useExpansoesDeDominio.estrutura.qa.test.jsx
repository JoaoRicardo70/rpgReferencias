import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import useStore from '../stores/useStore';
import useExpansoesDeDominio from './useExpansoesDeDominio';
import { enviarParaFeed } from '../services/firebase-sync';
import { criarTotem, removerTotem, apagarTentativasDe } from '../services/expansaoAcoes';
import { equipeDe } from '../core/lados';

// QA - etapa 2: barreira da Fechada e Totem da Aberta no hook useExpansoesDeDominio.

vi.mock('../services/firebase-sync', () => ({
    enviarParaFeed: vi.fn(),
    salvarFichaSilencioso: vi.fn(),
    salvarFichaAlvoSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
}));
vi.mock('../services/expansaoAcoes', () => ({
    criarTotem: vi.fn(() => Promise.resolve(true)),
    removerTotem: vi.fn(() => Promise.resolve(true)),
    apagarTentativasDe: vi.fn(),
}));
vi.mock('../services/habilidadesEfeitos', async (orig) => {
    const real = await orig();
    return { ...real, aplicarEfeitosDaHabilidade: vi.fn(() => ({ textos: [], textosMestre: [] })) };
});
vi.mock('../core/danoProporcional', async (orig) => {
    const real = await orig();
    return { ...real, getVidaMaxExibidaFicha: vi.fn(() => 200) };
});
vi.mock('../core/gavetaNpc', async (orig) => {
    const real = await orig();
    return { ...real, getVidaMaxBrutaNpc: vi.fn(() => 1000) };
});

const item = (tipo, extra = {}) => ({ id: 'e1', nome: 'Dominio', categoria: 'expansao', ativa: true, expansao: { tipo, areaBase: 10 }, ...extra });
const ficha = (x, y, extra = {}) => ({ bio: {}, posicoes: { c1: { x, y, z: 0 } }, poderes: [], ...extra });
const feeds = () => enviarParaFeed.mock.calls.map(c => c[0].texto);
const meu = () => useStore.getState().minhaFicha.poderes.find(p => p.id === 'e1');
const NOME_TOTEM = 'Totem de Heroi (Dominio)';

function preparar({ minha, personagens = {}, isMestre = false }) {
    useStore.setState({ meuNome: 'Heroi', minhaFicha: minha, personagens, cenario: { ativa: 'c1' }, isMestre, userLogado: 'u1', mesaCriador: 'u1', avisosAcao: [] });
}
const comTotem = (extra = {}) => ({ [NOME_TOTEM]: { isNPC: true, vida: { atual: 50, base: 50 }, ...extra } });

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => cleanup());

describe('Fechada: barreira', () => {
    it('abre com barreira baseada na Vida maxima exibida do dono', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item('fechada')] }) });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva.barreira).toEqual({ dentro: { max: 200, atual: 200 }, fora: { max: 100, atual: 100 }, invertida: false });
        expect(criarTotem).not.toHaveBeenCalled();
        expect(meu().expansaoAtiva.totem).toBeUndefined();
    });
    it('invertida: lados trocados', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item('fechada', { expansao: { tipo: 'fechada', invertida: true } })] }) });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva.barreira).toMatchObject({ dentro: { max: 100 }, fora: { max: 200 }, invertida: true });
    });
    it('Vida lado a lado a zero desfaz com "a barreira quebrou"', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item('fechada')] }) });
        renderHook(() => useExpansoesDeDominio());
        act(() => { useStore.getState().updateFicha(f => { f.poderes[0].expansaoAtiva.barreira.fora.atual = 0; }); });
        expect(meu().ativa).toBe(false);
        expect(meu().expansaoAtiva).toBeUndefined();
        expect(feeds().some(t => /se desfez: a barreira quebrou/.test(t))).toBe(true);
        expect(apagarTentativasDe).toHaveBeenCalledWith('Heroi', 'e1');
    });
    it('lado de dentro a zero tambem quebra', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item('fechada')] }) });
        renderHook(() => useExpansoesDeDominio());
        act(() => { useStore.getState().updateFicha(f => { f.poderes[0].expansaoAtiva.barreira.dentro.atual = 0; }); });
        expect(meu().expansaoAtiva).toBeUndefined();
    });
    it('barreira so rachada nao desfaz', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item('fechada')] }) });
        renderHook(() => useExpansoesDeDominio());
        act(() => { useStore.getState().updateFicha(f => { f.poderes[0].expansaoAtiva.barreira.dentro.atual = 1; }); });
        expect(meu().expansaoAtiva).toBeTruthy();
        expect(meu().ativa).toBe(true);
    });
    it('copia remota antiga com a barreira cheia nao desfaz o dano ja visto (so restaura se a area some)', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item('fechada')] }) });
        renderHook(() => useExpansoesDeDominio());
        act(() => { useStore.getState().updateFicha(f => { f.poderes[0].expansaoAtiva.barreira.dentro.atual = 120; }); });
        act(() => { useStore.getState().updateFicha(f => { delete f.poderes[0].expansaoAtiva; }); });
        expect(meu().expansaoAtiva.barreira.dentro.atual).toBe(120);
    });
});

describe('Aberta: Totem', () => {
    it('abre criando o Totem NPC na equipe do dono e registra ativa.totem', () => {
        const minha = ficha(5, 5, { poderes: [item('aberta')] });
        preparar({ minha });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva.totem).toBe(NOME_TOTEM);
        expect(meu().expansaoAtiva.barreira).toBeUndefined();
        expect(criarTotem).toHaveBeenCalledTimes(1);
        const [chave, fichaTotem] = criarTotem.mock.calls[0];
        expect(chave).toBe(NOME_TOTEM);
        expect(fichaTotem).toMatchObject({
            isNPC: true, totemDe: { dono: 'Heroi', poderId: 'e1', nomePoder: 'Dominio' },
            vida: { atual: 500, base: 500 }, posicoes: { c1: { x: 5, y: 5, z: 0 } },
        });
        expect(fichaTotem.combate.equipe).toBe(equipeDe({ bio: {} }, { ativa: "c1" }));
    });
    it('nome ja ocupado: usa sufixo e registra a chave usada', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item('aberta')] }), personagens: comTotem() });
        renderHook(() => useExpansoesDeDominio());
        const a = meu().expansaoAtiva;
        expect(a.totem).toBe(`${NOME_TOTEM} 2`);
        expect(criarTotem.mock.calls[0][0]).toBe(`${NOME_TOTEM} 2`);
    });
    it('nao recria o Totem em re-renders', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item('aberta')] }) });
        const { rerender } = renderHook(() => useExpansoesDeDominio());
        rerender(); rerender();
        expect(criarTotem).toHaveBeenCalledTimes(1);
    });
    it('Totem visto e depois sumido: a Expansao acaba com "o Totem foi destruido"', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item('aberta')] }), personagens: {} });
        renderHook(() => useExpansoesDeDominio());
        act(() => { useStore.setState({ personagens: comTotem() }); });
        expect(meu().expansaoAtiva).toBeTruthy();
        act(() => { useStore.setState({ personagens: {} }); });
        expect(meu().ativa).toBe(false);
        expect(meu().expansaoAtiva).toBeUndefined();
        expect(feeds().some(t => /se desfez: o Totem foi destruído/.test(t))).toBe(true);
        expect(removerTotem).toHaveBeenCalledWith(NOME_TOTEM);
        expect(apagarTentativasDe).toHaveBeenCalledWith('Heroi', 'e1');
    });
    it('Vida do Totem <= 0 destroi', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item('aberta')] }), personagens: {} });
        renderHook(() => useExpansoesDeDominio());
        act(() => { useStore.setState({ personagens: comTotem() }); });
        act(() => { useStore.setState({ personagens: comTotem({ vida: { atual: 0 } }) }); });
        expect(meu().expansaoAtiva).toBeUndefined();
        expect(feeds().some(t => /o Totem foi destruído/.test(t))).toBe(true);
    });
    it('Vida do Totem negativa tambem destroi; vida positiva nao', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item('aberta')] }), personagens: comTotem() });
        renderHook(() => useExpansoesDeDominio());
        const nome = meu().expansaoAtiva.totem;
        act(() => { useStore.setState({ personagens: { [nome]: { isNPC: true, vida: { atual: 1 } } } }); });
        expect(meu().expansaoAtiva).toBeTruthy();
        act(() => { useStore.setState({ personagens: { [nome]: { isNPC: true, vida: { atual: -3 } } } }); });
        expect(meu().expansaoAtiva).toBeUndefined();
    });
    it('Totem nunca visto (ex.: recarregou a pagina): nao desfaz', () => {
        const aberta = { cenaId: 'c1', x: 5, y: 5, z: 0, raio: 20, em: 123, atingidos: ['Heroi'], totem: NOME_TOTEM };
        preparar({ minha: ficha(5, 5, { poderes: [item('aberta', { expansaoAtiva: aberta })] }), personagens: {} });
        const { rerender } = renderHook(() => useExpansoesDeDominio());
        rerender();
        act(() => { useStore.setState({ personagens: { Outro: ficha(50, 50) } }); });
        expect(meu().ativa).toBe(true);
        expect(meu().expansaoAtiva).toBeTruthy();
        expect(removerTotem).not.toHaveBeenCalled();
        expect(feeds().some(t => /se desfez/.test(t))).toBe(false);
    });
    it('Expansao reaberta com o mesmo nome de Totem nao herda o "ja vi" da anterior', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item('aberta')] }), personagens: {} });
        renderHook(() => useExpansoesDeDominio());
        act(() => { useStore.setState({ personagens: comTotem() }); });
        // desliga: limpa a area
        act(() => { useStore.getState().updateFicha(f => { f.poderes[0].ativa = false; }); });
        expect(meu().expansaoAtiva).toBeUndefined();
        expect(removerTotem).toHaveBeenCalledWith(NOME_TOTEM);
        // o Totem antigo some do mesa; religa em outro instante: mesmo nome, nova abertura
        act(() => { useStore.setState({ personagens: {} }); });
        const antes = Date.now();
        vi.spyOn(Date, 'now').mockReturnValue(antes + 5000);
        act(() => { useStore.getState().updateFicha(f => { f.poderes[0].ativa = true; }); });
        expect(meu().expansaoAtiva).toBeTruthy();
        expect(meu().expansaoAtiva.totem).toBe(NOME_TOTEM);
        act(() => { useStore.setState({ personagens: { Outro: ficha(50, 50) } }); });
        expect(meu().ativa).toBe(true);
        expect(meu().expansaoAtiva).toBeTruthy();
        vi.restoreAllMocks();
    });
    it('ao desligar o item, remove o Totem e apaga as tentativas', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item('aberta')] }) });
        renderHook(() => useExpansoesDeDominio());
        act(() => { useStore.getState().updateFicha(f => { f.poderes[0].ativa = false; }); });
        expect(removerTotem).toHaveBeenCalledWith(NOME_TOTEM);
        expect(apagarTentativasDe).toHaveBeenCalledWith('Heroi', 'e1');
    });
    it('ao trocar de cena, remove o Totem e apaga as tentativas', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item('aberta')] }) });
        renderHook(() => useExpansoesDeDominio());
        act(() => { useStore.setState({ cenario: { ativa: 'c2' } }); });
        expect(removerTotem).toHaveBeenCalledWith(NOME_TOTEM);
        expect(apagarTentativasDe).toHaveBeenCalledWith('Heroi', 'e1');
        expect(feeds().some(t => /a cena acabou/.test(t))).toBe(true);
    });
    it('Fechada que acaba nao tenta remover Totem, mas apaga tentativas', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item('fechada')] }) });
        renderHook(() => useExpansoesDeDominio());
        act(() => { useStore.setState({ cenario: { ativa: 'c2' } }); });
        expect(removerTotem).not.toHaveBeenCalled();
        expect(apagarTentativasDe).toHaveBeenCalledWith('Heroi', 'e1');
    });
});

describe('Mestre abrindo a Expansao de um NPC', () => {
    it('Fechada de NPC grava a barreira e o controlador', () => {
        preparar({ minha: ficha(0, 0), isMestre: true, personagens: { Chefe: ficha(8, 8, { isNPC: true, poderes: [item('fechada')] }) } });
        renderHook(() => useExpansoesDeDominio());
        const a = useStore.getState().personagens.Chefe.poderes[0].expansaoAtiva;
        expect(a.barreira.dentro.max).toBe(200);
        expect(a.controlador).toBe('u1');
    });
    it('Aberta de NPC cria Totem de Chefe', () => {
        preparar({ minha: ficha(0, 0), isMestre: true, personagens: { Chefe: ficha(8, 8, { isNPC: true, poderes: [item('aberta')] }) } });
        renderHook(() => useExpansoesDeDominio());
        expect(criarTotem.mock.calls[0][0]).toBe('Totem de Chefe (Dominio)');
        expect(criarTotem.mock.calls[0][1].totemDe.dono).toBe('Chefe');
    });
});
