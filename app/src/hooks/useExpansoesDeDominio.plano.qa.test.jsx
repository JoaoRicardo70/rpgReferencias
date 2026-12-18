import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import useStore from '../stores/useStore';
import useExpansoesDeDominio from './useExpansoesDeDominio';
import { enviarParaFeed } from '../services/firebase-sync';
import { marcarNoPlano } from '../services/expansaoAcoes';
import { aplicarEfeitosDaHabilidade } from '../services/habilidadesEfeitos';

// QA - etapa 5: Expansao Especial "Alma" (plano) no hook.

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
    marcarNoPlano: vi.fn(() => Promise.resolve(true)),
}));
vi.mock('../services/habilidadesEfeitos', async (orig) => {
    const real = await orig();
    return { ...real, aplicarEfeitosDaHabilidade: vi.fn(() => ({ textos: ['ok'], textosMestre: [] })) };
});
vi.mock('../core/danoProporcional', async (orig) => {
    const real = await orig();
    return { ...real, getVidaMaxExibidaFicha: vi.fn(() => 200) };
});
vi.mock('../core/gavetaNpc', async (orig) => {
    const real = await orig();
    return { ...real, getVidaMaxBrutaNpc: vi.fn(() => 1000) };
});
vi.mock('../core/disputaPoder', async (orig) => {
    const real = await orig();
    return { ...real, getPoderDeEntidade: vi.fn((f) => (f && f.__p !== undefined ? f.__p : null)) };
});

const FANTASMA = String.fromCharCode(0x200b);
const item = (cfg = {}, extra = {}) => ({ id: 'e1', nome: 'Alma', categoria: 'expansao', ativa: true, expansao: { tipo: 'especial', areaBase: 10, ...cfg }, ...extra });
const ficha = (x, y, extra = {}) => ({ bio: {}, posicoes: { c1: { x, y, z: 0 } }, poderes: [], ...extra });
const npc = (x, y, extra = {}) => ficha(x, y, { isNPC: true, ...extra });
const comEquipe = (equipe, x, y, extra = {}) => ficha(x, y, { combate: { equipe }, ...extra });
const marca = (chave) => ({ combate: { planoExpansao: { chave, dono: 'X', nome: 'N' } } });
const feeds = () => enviarParaFeed.mock.calls.map(c => c[0].texto);
const meu = () => useStore.getState().minhaFicha.poderes.find(p => p.id === 'e1');
const marcasPara = (n) => marcarNoPlano.mock.calls.filter(c => c[0] === n);
const aberta = (extra = {}, itemExtra = {}) => item({}, {
    expansaoAtiva: { cenaId: 'c1', x: 5, y: 5, z: 0, raio: 10, em: 2, atingidos: ['Heroi'], plano: 'e1|2', isolados: ['Heroi', 'Vilao'], ...extra }, ...itemExtra,
});

function preparar({ minha, personagens = {}, isMestre = false }) {
    useStore.setState({ meuNome: 'Heroi', minhaFicha: minha, personagens, cenario: { ativa: 'c1' }, isMestre, userLogado: 'u1', mesaCriador: 'u1', avisosAcao: [] });
}

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('Especial: abertura define quem vai para o plano', () => {
    it('plano = chave da Expansao e o dono sempre esta nos isolados', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item()] }) });
        renderHook(() => useExpansoesDeDominio());
        const a = meu().expansaoAtiva;
        expect(a.plano).toBe(`e1|${a.em}`);
        expect(a.isolados).toEqual(['Heroi']);
        expect(feeds().join('\n')).toMatch(/Ninguém foi levado junto/);
    });
    it('inimigo dentro entra; inimigo fora nao', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item()] }), personagens: { Vilao: npc(6, 6), Chefe: npc(90, 90) } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva.isolados).toEqual(['Heroi', 'Vilao']);
    });
    it('aliado so com levarAliados', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item()] }), personagens: { Aliado: ficha(6, 6) } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva.isolados).toEqual(['Heroi']);
        cleanup();
        preparar({ minha: ficha(5, 5, { poderes: [item({ levarAliados: true })] }), personagens: { Aliado: ficha(6, 6) } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva.isolados).toEqual(['Heroi', 'Aliado']);
    });
    it('neutro so com levarNeutros (levarAliados nao basta)', () => {
        const neutro = () => comEquipe('neutros', 6, 6);
        preparar({ minha: ficha(5, 5, { poderes: [item({ levarAliados: true })] }), personagens: { Neutro: neutro() } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva.isolados).toEqual(['Heroi']);
        cleanup();
        preparar({ minha: ficha(5, 5, { poderes: [item({ levarNeutros: true })] }), personagens: { Neutro: neutro() } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva.isolados).toEqual(['Heroi', 'Neutro']);
    });
    it('levarNeutros nao leva aliado', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item({ levarNeutros: true })] }), personagens: { Aliado: ficha(6, 6) } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva.isolados).toEqual(['Heroi']);
    });
    it('aliado/neutro fora da area nao vao mesmo com as opcoes', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item({ levarAliados: true, levarNeutros: true })] }), personagens: { Aliado: ficha(90, 90), Neutro: comEquipe('neutros', 90, 90) } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva.isolados).toEqual(['Heroi']);
    });
    it('fantasma de ilusao nunca vai', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item({ levarAliados: true, levarNeutros: true })] }), personagens: { [`Vilao${FANTASMA}`]: npc(6, 6) } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva.isolados).toEqual(['Heroi']);
    });
    it('Totem nunca vai', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item({ levarAliados: true, levarNeutros: true })] }), personagens: { Totem: npc(6, 6, { totemDe: 'Chefe' }) } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva.isolados).toEqual(['Heroi']);
    });
    it('quem ja esta em outro plano ABERTO nao e puxado', () => {
        const dono = npc(90, 90, { poderes: [aberta({ plano: 'z|9', isolados: ['Chefe', 'Vilao'], x: 90, y: 90 }, { id: 'z' })] });
        preparar({ minha: ficha(5, 5, { poderes: [item()] }), personagens: { Chefe: dono, Vilao: npc(6, 6, marca('z|9')), Outro: npc(7, 7) } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva.isolados).toEqual(['Heroi', 'Outro']);
    });
    it('marca VELHA (plano ja fechado) nao impede de ser levado', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item()] }), personagens: { Vilao: npc(6, 6, marca('velho|1')) } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva.isolados).toContain('Vilao');
    });
    it('Mestre abrindo pelo NPC: Heroi (jogador) e hostil ao NPC e entra', () => {
        preparar({ minha: ficha(50, 50), isMestre: true, personagens: { Chefe: npc(5, 5, { poderes: [item()] }), Heroi2: ficha(6, 6), Longe: ficha(90, 90) } });
        renderHook(() => useExpansoesDeDominio());
        const a = useStore.getState().personagens.Chefe.poderes[0].expansaoAtiva;
        expect(a.isolados).toEqual(['Chefe', 'Heroi2']);
    });
    it('nao grava plano em Fechada/Aberta', () => {
        ['fechada', 'aberta'].forEach((tipo) => {
            cleanup();
            preparar({ minha: ficha(5, 5, { poderes: [item({ tipo })] }), personagens: { Vilao: npc(6, 6) } });
            renderHook(() => useExpansoesDeDominio());
            expect(meu().expansaoAtiva.plano).toBeUndefined();
            expect(meu().expansaoAtiva.isolados).toBeUndefined();
        });
        expect(marcarNoPlano).not.toHaveBeenCalled();
    });
});

describe('Especial: marcas e feed na abertura', () => {
    it('chama marcarNoPlano com a marca para cada isolado, dono incluido', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item({ levarAliados: true })] }), personagens: { Vilao: npc(6, 6), Aliado: ficha(7, 7) } });
        renderHook(() => useExpansoesDeDominio());
        const plano = meu().expansaoAtiva.plano;
        const esperada = { chave: plano, dono: 'Heroi', nome: 'Alma' };
        ['Heroi', 'Vilao', 'Aliado'].forEach((n) => {
            expect(marcarNoPlano).toHaveBeenCalledWith(n, esperada);
        });
        expect(marcasPara('Chefe')).toHaveLength(0);
    });
    it('feed cita quem foi levado', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item()] }), personagens: { Vilao: npc(6, 6) } });
        renderHook(() => useExpansoesDeDominio());
        const t = feeds().find(x => /abriu/.test(x));
        expect(t).toMatch(/Heroi abriu a Expansão de Domínio: Alma!/);
        expect(t).toMatch(/Vilao foi\(ram\) levado\(s\) para outro plano junto com Heroi/);
        expect(t).not.toMatch(/Heroi, /);
    });
    it('nao abre duas vezes em re-renders (um aviso, mesmo plano)', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item()] }), personagens: { Vilao: npc(6, 6) } });
        const { rerender } = renderHook(() => useExpansoesDeDominio());
        const plano = meu().expansaoAtiva.plano;
        rerender(); rerender();
        expect(feeds().filter(t => /abriu/.test(t))).toHaveLength(1);
        expect(meu().expansaoAtiva.plano).toBe(plano);
    });
    it('Especial nao faz pre-checagem de disputa de area (abre mesmo dentro de area bem mais forte)', () => {
        const forte = npc(6, 6, { __p: 1e6, poderes: [{ id: 'x1', nome: 'Cemiterio', categoria: 'expansao', ativa: true, expansao: { tipo: 'fechada' }, expansaoAtiva: { cenaId: 'c1', x: 5, y: 5, z: 0, raio: 10, em: 2, poder: 1e6, atingidos: [] } }] });
        preparar({ minha: ficha(5, 5, { __p: 100, poderes: [item()] }), personagens: { Chefe: forte } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().ativa).toBe(true);
        expect(meu().expansaoAtiva.plano).toBeTruthy();
        expect(feeds().some(t => /tentou abrir/.test(t))).toBe(false);
    });
    it('Fechada continua com a pre-checagem de disputa (controle)', () => {
        const forte = npc(6, 6, { __p: 1e6, poderes: [{ id: 'x1', nome: 'Cemiterio', categoria: 'expansao', ativa: true, expansao: { tipo: 'fechada' }, expansaoAtiva: { cenaId: 'c1', x: 5, y: 5, z: 0, raio: 10, em: 2, poder: 1e6, atingidos: [] } }] });
        preparar({ minha: ficha(5, 5, { __p: 100, poderes: [item({ tipo: 'fechada' })] }), personagens: { Chefe: forte } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().ativa).toBe(false);
    });
    it('Especial aberta nao e sobrepujada depois por uma area forte cruzando (fica fora da disputa)', () => {
        const forte = npc(6, 6, { __p: 1e6, poderes: [{ id: 'x1', nome: 'Cemiterio', categoria: 'expansao', ativa: true, expansao: { tipo: 'fechada' }, expansaoAtiva: { cenaId: 'c1', x: 5, y: 5, z: 0, raio: 10, em: 3, poder: 1e6, atingidos: [] } }] });
        preparar({ minha: ficha(5, 5, { __p: 100, poderes: [aberta({ poder: 100, isolados: ['Heroi'] })] }), personagens: { Chefe: forte } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().ativa).toBe(true);
        expect(feeds().some(t => /sobrepujada/.test(t))).toBe(false);
    });
});

describe('Especial: fim limpa as marcas', () => {
    it('ao se desfazer (usuario derrotado) tira a marca de todos com a chave do plano', () => {
        preparar({ minha: ficha(5, 5, { vida: { atual: 0, max: 10 }, poderes: [aberta({ isolados: ['Heroi', 'Vilao', 'Aliado'] })] }), personagens: { Vilao: npc(6, 6, marca('e1|2')) } });
        renderHook(() => useExpansoesDeDominio());
        ['Heroi', 'Vilao', 'Aliado'].forEach(n => expect(marcarNoPlano).toHaveBeenCalledWith(n, null, 'e1|2'));
        expect(meu().expansaoAtiva).toBeUndefined();
        expect(feeds().join('\n')).toMatch(/se desfez/);
    });
    it('cena acabou: tambem limpa', () => {
        preparar({ minha: ficha(5, 5, { poderes: [aberta({ cenaId: 'c9' })] }), personagens: {} });
        renderHook(() => useExpansoesDeDominio());
        expect(marcarNoPlano).toHaveBeenCalledWith('Vilao', null, 'e1|2');
    });
    it('desligar o Poder (ativa=false) limpa as marcas e o registro', () => {
        preparar({ minha: ficha(5, 5, { poderes: [aberta({}, { ativa: false })] }), personagens: { Vilao: npc(6, 6, marca('e1|2')) } });
        renderHook(() => useExpansoesDeDominio());
        expect(marcarNoPlano).toHaveBeenCalledWith('Heroi', null, 'e1|2');
        expect(marcarNoPlano).toHaveBeenCalledWith('Vilao', null, 'e1|2');
        expect(meu().expansaoAtiva).toBeUndefined();
    });
    it('desligada sem plano (Fechada) nao chama marcarNoPlano', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item({ tipo: 'fechada' }, { ativa: false, expansaoAtiva: { cenaId: 'c1', x: 5, y: 5, z: 0, raio: 10, em: 2, atingidos: [] } })] }) });
        renderHook(() => useExpansoesDeDominio());
        expect(marcarNoPlano).not.toHaveBeenCalled();
    });
    it('Expansao viva e saudavel nao limpa nada', () => {
        preparar({ minha: ficha(5, 5, { poderes: [aberta()] }), personagens: { Vilao: npc(6, 6, marca('e1|2')) } });
        renderHook(() => useExpansoesDeDominio());
        expect(marcarNoPlano.mock.calls.some(c => c[1] === null)).toBe(false);
    });
});

describe('Especial: reconciliacao das marcas', () => {
    it('membro da lista sem marca recebe a marca; quem ja tem nao', () => {
        preparar({ minha: ficha(5, 5, { ...marca('e1|2'), poderes: [aberta()] }), personagens: { Vilao: npc(90, 90) } });
        renderHook(() => useExpansoesDeDominio());
        expect(marcarNoPlano).toHaveBeenCalledWith('Vilao', { chave: 'e1|2', dono: 'Heroi', nome: 'Alma' });
        expect(marcasPara('Heroi')).toHaveLength(0);
    });
    it('no maximo uma vez a cada 5 s por pessoa', () => {
        vi.useFakeTimers(); vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
        preparar({ minha: ficha(5, 5, { ...marca('e1|2'), poderes: [aberta()] }), personagens: { Vilao: npc(90, 90) } });
        const { rerender } = renderHook(() => useExpansoesDeDominio());
        expect(marcasPara('Vilao')).toHaveLength(1);
        rerender();
        act(() => { useStore.setState({ personagens: { Vilao: npc(90, 90) } }); });
        vi.setSystemTime(new Date('2026-01-01T00:00:04.900Z'));
        act(() => { useStore.setState({ personagens: { Vilao: npc(91, 90) } }); });
        expect(marcasPara('Vilao')).toHaveLength(1);
        vi.setSystemTime(new Date('2026-01-01T00:00:05.100Z'));
        act(() => { useStore.setState({ personagens: { Vilao: npc(92, 90) } }); });
        expect(marcasPara('Vilao')).toHaveLength(2);
    });
    it('nao puxa de volta quem ja esta no plano de OUTRA Expansao aberta', () => {
        const outroDono = npc(90, 90, { poderes: [aberta({ plano: 'z|9', isolados: ['Chefe', 'Vilao'] }, { id: 'z' })] });
        preparar({ minha: ficha(5, 5, { ...marca('e1|2'), poderes: [aberta()] }), personagens: { Chefe: outroDono, Vilao: npc(90, 90, marca('z|9')) } });
        renderHook(() => useExpansoesDeDominio());
        expect(marcasPara('Vilao')).toHaveLength(0);
    });
    it('membro ausente da mesa (ficha ainda nao chegou) e ignorado e marcado quando chega', () => {
        vi.useFakeTimers(); vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
        preparar({ minha: ficha(5, 5, { ...marca('e1|2'), poderes: [aberta()] }), personagens: {} });
        renderHook(() => useExpansoesDeDominio());
        expect(marcasPara('Vilao')).toHaveLength(0);
        act(() => { useStore.setState({ personagens: { Vilao: npc(90, 90) } }); });
        expect(marcasPara('Vilao')).toHaveLength(1);
    });
    it('marca velha em membro e tratada como sem marca (re-marca)', () => {
        preparar({ minha: ficha(5, 5, { ...marca('e1|2'), poderes: [aberta()] }), personagens: { Vilao: npc(90, 90, marca('velho|1')) } });
        renderHook(() => useExpansoesDeDominio());
        expect(marcasPara('Vilao')).toHaveLength(1);
    });
});

describe('Especial: efeitos de entrada alcancam o plano, onde estiver o token', () => {
    const cfg = { efeitosInimigos: { dano: { valor: '10' } } };
    it('hostil no plano longe da area recebe; hostil no centro fora do plano nao', () => {
        const minha = ficha(5, 5, { ...marca('e1|2'), poderes: [aberta({}, { expansao: { tipo: 'especial', areaBase: 10, ...cfg } })] });
        preparar({ minha, personagens: { Vilao: npc(90, 90, marca('e1|2')), Chefe: npc(5, 5) } });
        renderHook(() => useExpansoesDeDominio());
        expect(aplicarEfeitosDaHabilidade).toHaveBeenCalledTimes(1);
        expect(aplicarEfeitosDaHabilidade.mock.calls[0][0].alvos).toEqual(['Vilao']);
        expect(meu().expansaoAtiva.atingidos).toEqual(expect.arrayContaining(['Heroi', 'Vilao']));
        expect(meu().expansaoAtiva.atingidos).not.toContain('Chefe');
        expect(feeds().join('\n')).toMatch(/atingiu Vilao/);
    });
    it('aliado no plano nao recebe efeitos de inimigo', () => {
        const minha = ficha(5, 5, { ...marca('e1|2'), poderes: [aberta({ isolados: ['Heroi', 'Aliado'] }, { expansao: { tipo: 'especial', areaBase: 10, levarAliados: true, ...cfg } })] });
        preparar({ minha, personagens: { Aliado: ficha(90, 90, marca('e1|2')) } });
        renderHook(() => useExpansoesDeDominio());
        expect(aplicarEfeitosDaHabilidade).not.toHaveBeenCalled();
    });
    it('efeito nao e reaplicado em re-render', () => {
        const minha = ficha(5, 5, { ...marca('e1|2'), poderes: [aberta({}, { expansao: { tipo: 'especial', areaBase: 10, ...cfg } })] });
        preparar({ minha, personagens: { Vilao: npc(90, 90, marca('e1|2')) } });
        const { rerender } = renderHook(() => useExpansoesDeDominio());
        rerender();
        act(() => { useStore.setState({ personagens: { Vilao: npc(91, 90, marca('e1|2')) } }); });
        expect(aplicarEfeitosDaHabilidade).toHaveBeenCalledTimes(1);
    });
});
