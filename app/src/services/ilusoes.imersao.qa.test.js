import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('./firebase-sync', () => ({
    salvarCenarioCompleto: vi.fn(() => Promise.resolve(true)),
    enviarParaFeed: vi.fn(),
    salvarCamposPersonagem: vi.fn(), aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));

import { salvarCenarioCompleto, enviarParaFeed } from './firebase-sync';
import useStore from '../stores/useStore';
import { posicionarEfeitoPorClique, anunciarGolpeNoClone } from './ilusoes';
import { MARCA_FANTASMA } from '../core/ilusoes';

const aviso = vi.fn();
const il = (extra = {}) => ({ id: 'i1', usuario: 'Mestre1', poderId: 'p1', poderNome: 'Miragem', rank: 5, maestria: 0, sentidos: ['visao'], criadoEm: 1, alvos: [{ nome: 'Alice', estado: 'oculta', cd: 10 }], ...extra });
const personagens = { Mestre1: { poderes: [{ id: 'p1', ativa: true }] }, Alice: {}, Bruno: {} };
const gravado = () => salvarCenarioCompleto.mock.calls.at(-1)[0];
let idSeq = 0;
const novoId = () => `Sombra${++idSeq}${MARCA_FANTASMA}`;
const poeFantasma = (id) => ({ i1: il({ mapa: { e3: { id: 'e3', tipo: 'fantasma', nome: id.replace(MARCA_FANTASMA, ''), x: 1, y: 1, cena: 'c1', criadoEm: 3 } } }) });

beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2030-01-01T12:00:00Z'));
    useStore.setState({ isMestre: true, adicionarAviso: aviso, personagens, feedCombate: [], cenario: { ativa: 'c1', ilusoes: { i1: il() } } });
});
afterEach(() => { vi.useRealTimers(); useStore.setState({ isMestre: false, cenario: {}, personagens: {}, feedCombate: [] }); });

describe('posicionarEfeitoPorClique', () => {
    it('Mestre grava fantasma na casa clicada e na cena', async () => {
        const ok = await posicionarEfeitoPorClique({ ilusaoId: 'i1', rascunho: { tipo: 'fantasma', nome: 'Sombra', imitar: 'Bruno' } }, 4, 7, 'c1');
        expect(ok).toBe(true);
        const efs = Object.values(gravado().ilusoes.i1.mapa);
        expect(efs).toHaveLength(1);
        expect(efs[0]).toMatchObject({ tipo: 'fantasma', nome: 'Sombra', imitar: 'Bruno', x: 4, y: 7, cena: 'c1' });
        expect(aviso).toHaveBeenCalledWith(expect.stringContaining('4,7'), 'info');
    });
    it('deslocar grava quem e posicao', async () => {
        expect(await posicionarEfeitoPorClique({ ilusaoId: 'i1', rascunho: { tipo: 'deslocar', quem: 'Bruno' } }, 0, 0, 'c1')).toBe(true);
        expect(Object.values(gravado().ilusoes.i1.mapa)[0]).toMatchObject({ tipo: 'deslocar', quem: 'Bruno', x: 0, y: 0 });
    });
    it('nao-Mestre nao grava nada', async () => {
        useStore.setState({ isMestre: false });
        expect(await posicionarEfeitoPorClique({ ilusaoId: 'i1', rascunho: { tipo: 'fantasma', nome: 'S' } }, 1, 1, 'c1')).toBe(false);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });
    it('rejeita deslocar o proprio enganado', async () => {
        expect(await posicionarEfeitoPorClique({ ilusaoId: 'i1', rascunho: { tipo: 'deslocar', quem: 'Alice' } }, 1, 1, 'c1')).toBe(false);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
        expect(aviso).toHaveBeenCalled();
    });
    it('rejeita ilusao inexistente, pick nulo e campos faltando', async () => {
        expect(await posicionarEfeitoPorClique({ ilusaoId: 'zzz', rascunho: { tipo: 'fantasma', nome: 'S' } }, 1, 1, 'c1')).toBe(false);
        expect(await posicionarEfeitoPorClique(null, 1, 1, 'c1')).toBe(false);
        expect(await posicionarEfeitoPorClique(undefined, 1, 1, 'c1')).toBe(false);
        expect(await posicionarEfeitoPorClique({ ilusaoId: 'i1', rascunho: { tipo: 'fantasma', nome: '  ' } }, 1, 1, 'c1')).toBe(false);
        expect(await posicionarEfeitoPorClique({ ilusaoId: 'i1', rascunho: { tipo: 'deslocar' } }, 1, 1, 'c1')).toBe(false);
        expect(await posicionarEfeitoPorClique({ ilusaoId: 'i1', rascunho: { tipo: 'invalido' } }, 1, 1, 'c1')).toBe(false);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });
    it('falha de gravacao devolve false e avisa', async () => {
        salvarCenarioCompleto.mockResolvedValueOnce(false);
        expect(await posicionarEfeitoPorClique({ ilusaoId: 'i1', rascunho: { tipo: 'fantasma', nome: 'S' } }, 1, 1, 'c1')).toBe(false);
        expect(aviso).toHaveBeenCalledWith(expect.stringContaining('gravar'), 'alerta');
    });
    it('cena ausente cai em default', async () => {
        await posicionarEfeitoPorClique({ ilusaoId: 'i1', rascunho: { tipo: 'fantasma', nome: 'S' } }, 1, 1, undefined);
        expect(Object.values(gravado().ilusoes.i1.mapa)[0].cena).toBe('default');
    });
    it('coordenadas fora da faixa sao limitadas a 0..999', async () => {
        await posicionarEfeitoPorClique({ ilusaoId: 'i1', rascunho: { tipo: 'fantasma', nome: 'S' } }, -5, 5000, 'c1');
        expect(Object.values(gravado().ilusoes.i1.mapa)[0]).toMatchObject({ x: 0, y: 999 });
    });
});

describe('anunciarGolpeNoClone', () => {
    it('enviou entrada PRIVADA com acerto/dano recentes do atacante e avisa quem atacou', () => {
        const id = novoId();
        useStore.setState({
            cenario: { ativa: 'c1', ilusoes: poeFantasma(id) },
            feedCombate: [
                { tipo: 'acerto', nome: 'Alice', ts: Date.now() - 1000, acertoTotal: 18.7 },
                { tipo: 'dano', nome: 'Alice', ts: Date.now() - 500, dano: 250.9 },
                { tipo: 'acerto', nome: 'Bruno', ts: Date.now() - 100, acertoTotal: 99 },
            ],
        });
        expect(anunciarGolpeNoClone({ atacante: 'Alice', idFantasma: id })).toBe(true);
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
        const e = enviarParaFeed.mock.calls[0][0];
        expect(e.privado).toBe(true);
        expect(e.tipo).toBe('sistema');
        expect(e.texto).toContain('Acerto: 18');
        expect(e.texto).toContain('Dano rolado: 250');
        expect(e.texto).not.toContain('99');
        expect(e.rotuloPrivado).toBeTruthy();
        expect(aviso).toHaveBeenCalledWith(expect.stringContaining('Sombra'), 'info');
    });
    it('o aviso ao atacante nao denuncia a ilusao', () => {
        const id = novoId();
        useStore.setState({ cenario: { ativa: 'c1', ilusoes: poeFantasma(id) } });
        anunciarGolpeNoClone({ atacante: 'Alice', idFantasma: id });
        const t = aviso.mock.calls.map(c => c[0]).join(' ').toLowerCase();
        expect(t).not.toMatch(/ilus|falsa|fake|clone|genjutsu/);
    });
    it('ignora entradas com mais de 3 minutos', () => {
        const id = novoId();
        useStore.setState({ cenario: { ativa: 'c1', ilusoes: poeFantasma(id) }, feedCombate: [{ tipo: 'acerto', nome: 'Alice', ts: Date.now() - 4 * 60 * 1000, acertoTotal: 40 }] });
        anunciarGolpeNoClone({ atacante: 'Alice', idFantasma: id });
        expect(enviarParaFeed.mock.calls[0][0].texto).not.toContain('Acerto:');
    });
    it('sem golpes no feed ainda anuncia', () => {
        const id = novoId();
        useStore.setState({ cenario: { ativa: 'c1', ilusoes: poeFantasma(id) } });
        expect(anunciarGolpeNoClone({ atacante: 'Alice', idFantasma: id })).toBe(true);
    });
    it('false para quem nao esta enganado (e nada vai ao feed)', () => {
        const id = novoId();
        useStore.setState({ cenario: { ativa: 'c1', ilusoes: poeFantasma(id) } });
        expect(anunciarGolpeNoClone({ atacante: 'Bruno', idFantasma: id })).toBe(false);
        expect(enviarParaFeed).not.toHaveBeenCalled();
        expect(aviso).not.toHaveBeenCalled();
    });
    it('false para id sem marca, vazio ou inexistente', () => {
        useStore.setState({ cenario: { ativa: 'c1', ilusoes: poeFantasma(novoId()) } });
        expect(anunciarGolpeNoClone({ atacante: 'Alice', idFantasma: 'Bruno' })).toBe(false);
        expect(anunciarGolpeNoClone({ atacante: 'Alice', idFantasma: '' })).toBe(false);
        expect(anunciarGolpeNoClone({ atacante: 'Alice', idFantasma: `Nada${MARCA_FANTASMA}` })).toBe(false);
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('false quando o usuario deixou de segurar o Poder', () => {
        const id = novoId();
        useStore.setState({ cenario: { ativa: 'c1', ilusoes: poeFantasma(id) }, personagens: { ...personagens, Mestre1: { poderes: [{ id: 'p1', ativa: false }] } } });
        expect(anunciarGolpeNoClone({ atacante: 'Alice', idFantasma: id })).toBe(false);
    });
    it('cooldown de 2s por figura; libera depois', () => {
        const id = novoId();
        useStore.setState({ cenario: { ativa: 'c1', ilusoes: poeFantasma(id) } });
        expect(anunciarGolpeNoClone({ atacante: 'Alice', idFantasma: id })).toBe(true);
        expect(anunciarGolpeNoClone({ atacante: 'Alice', idFantasma: id })).toBe(false);
        vi.advanceTimersByTime(1999);
        expect(anunciarGolpeNoClone({ atacante: 'Alice', idFantasma: id })).toBe(false);
        vi.advanceTimersByTime(2);
        expect(anunciarGolpeNoClone({ atacante: 'Alice', idFantasma: id })).toBe(true);
        expect(enviarParaFeed).toHaveBeenCalledTimes(2);
    });
    it('cooldown e independente por figura', () => {
        const a = novoId(); const b = novoId();
        useStore.setState({ cenario: { ativa: 'c1', ilusoes: { i1: il({ mapa: {
            e1: { id: 'e1', tipo: 'fantasma', nome: a.replace(MARCA_FANTASMA, ''), x: 1, y: 1, cena: 'c1' },
            e2: { id: 'e2', tipo: 'fantasma', nome: b.replace(MARCA_FANTASMA, ''), x: 2, y: 2, cena: 'c1' } } }) } } });
        expect(anunciarGolpeNoClone({ atacante: 'Alice', idFantasma: a })).toBe(true);
        expect(anunciarGolpeNoClone({ atacante: 'Alice', idFantasma: b })).toBe(true);
    });
    it('BUG candidato: chamada de quem NAO esta enganado nao deveria gastar o cooldown do enganado', () => {
        const id = novoId();
        useStore.setState({ cenario: { ativa: 'c1', ilusoes: { i1: il({ alvos: [{ nome: 'Alice', estado: 'oculta' }, { nome: 'Carla', estado: 'oculta' }], mapa: { e3: { id: 'e3', tipo: 'fantasma', nome: id.replace(MARCA_FANTASMA, ''), x: 1, y: 1, cena: 'c1' } } }) } }, personagens: { ...personagens, Carla: {} } });
        // Bruno nao esta enganado: false. Em seguida Alice (enganada) deveria conseguir anunciar.
        expect(anunciarGolpeNoClone({ atacante: 'Bruno', idFantasma: id })).toBe(false);
        expect(anunciarGolpeNoClone({ atacante: 'Alice', idFantasma: id })).toBe(true);
    });
    it('BUG candidato: dois enganados na mesma figura dentro de 2s - o segundo e engolido', () => {
        const id = novoId();
        useStore.setState({ cenario: { ativa: 'c1', ilusoes: { i1: il({ alvos: [{ nome: 'Alice', estado: 'oculta' }, { nome: 'Carla', estado: 'oculta' }], mapa: { e3: { id: 'e3', tipo: 'fantasma', nome: id.replace(MARCA_FANTASMA, ''), x: 1, y: 1, cena: 'c1' } } }) } } });
        expect(anunciarGolpeNoClone({ atacante: 'Alice', idFantasma: id })).toBe(true);
        expect(anunciarGolpeNoClone({ atacante: 'Carla', idFantasma: id })).toBe(true);
    });
});
