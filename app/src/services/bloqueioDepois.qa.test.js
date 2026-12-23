import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./firebase-sync', () => ({ salvarCamposPersonagem: vi.fn(), enviarParaFeed: vi.fn() }));

import { usarSuporte } from './suporte';
import { salvarCamposPersonagem, enviarParaFeed } from './firebase-sync';
import { desligarHabilidadesBloqueadas } from './composicaoRacial';
import { aplicarAcoesNoRascunho } from '../core/gatilhosAplicar';
import { iniciarBloqueioDepois, bloqueiosDaFicha } from '../core/bloqueioDepois';

const stat = (atual = 1e12) => ({ base: 100000000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual, regeneracao: 0 });
const fichaBase = (extra = {}) => ({
    vida: stat(10), mana: stat(), aura: stat(), chakra: stat(), corpo: stat(),
    acoes: { padrao: { max: 1, atual: 1 }, bonus: { max: 1, atual: 1 }, reacao: { max: 1, atual: 1 } },
    buffsTemporarios: [], poderes: [], ataquesElementais: [], inventario: [], combate: {}, ...extra,
});
const modo = (extra = {}) => ({ id: 'm1', nome: 'Modo Heroi', ativa: true, efeitos: [], efeitosPassivos: [], bloqueioDepois: { turnos: 3, energias: ['mana'] }, ...extra });

describe('usarSuporte com energia bloqueada', () => {
    beforeEach(() => vi.clearAllMocks());
    const item = (extra = {}) => ({ id: 'cura', nome: 'Cura', suporte: { alvos: 'si', cura: { fixo: 100 }, custoPercentual: 10, energia: 'mana', acao: 'nenhuma', ...extra } });
    const rodar = (f, it) => {
        const updateFicha = vi.fn(); const salvarFichaSilencioso = vi.fn();
        const r = usarSuporte({ item: it, aliados: [], ctx: { meuNome: 'Heroi', minhaFicha: f, personagens: {}, updateFicha, salvarFichaSilencioso } });
        return { r, updateFicha, salvarFichaSilencioso };
    };
    it('custo na energia bloqueada: erro e NADA gravado', () => {
        const f = fichaBase(); iniciarBloqueioDepois(f, modo());
        const { r, updateFicha, salvarFichaSilencioso } = rodar(f, item());
        expect(r.erro).toMatch(/Mana bloqueada por Modo Heroi/);
        expect(updateFicha).not.toHaveBeenCalled();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(enviarParaFeed).not.toHaveBeenCalled();
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('custo em outra energia usa normalmente', () => {
        const f = fichaBase(); iniciarBloqueioDepois(f, modo());
        const { r, updateFicha } = rodar(f, item({ energia: 'aura' }));
        expect(r.erro).toBeUndefined();
        expect(updateFicha).toHaveBeenCalledTimes(1);
    });
    it('suporte SEM custo passa mesmo com a energia bloqueada', () => {
        const f = fichaBase(); iniciarBloqueioDepois(f, modo());
        const { r } = rodar(f, item({ custoPercentual: 0 }));
        expect(r.erro).toBeUndefined();
    });
    it('ficha sem bloqueios: igual a antes', () => {
        const { r } = rodar(fichaBase(), item());
        expect(r.erro).toBeUndefined();
        expect(r.texto).toMatch(/usou Cura/);
    });
});

describe('composicaoRacial: desligar Habilidade de Raca bloqueada NAO cobra o bloqueio pos-uso', () => {
    it('tipo eu: desliga, sem registrar bloqueio', () => {
        const f = fichaBase({ poderes: [modo({ id: 'r1', categoria: 'habilidadeRaca', bloqueio: { ativo: true, motivo: 'x' } })] });
        const c = desligarHabilidadesBloqueadas(f, null, { tipo: 'eu', nome: 'Heroi' });
        expect(c).toEqual([{ poderId: 'r1', campo: 'ativa' }]);
        expect(f.poderes[0].ativa).toBe(false);
        expect(f.combate).not.toHaveProperty('bloqueios');
    });
    it('tipo outro: tambem sem bloqueio', () => {
        const f = fichaBase({ poderes: [modo({ id: 'r1', categoria: 'habilidadeRaca', bloqueio: { ativo: true } })] });
        desligarHabilidadesBloqueadas(f, null, { tipo: 'outro', nome: 'Heroi' });
        expect(f.poderes[0].ativa).toBe(false);
        expect(f.combate).not.toHaveProperty('bloqueios');
    });
    it('cascata de requisitos na desligada de raca tambem nao bloqueia (eu)', () => {
        const f = fichaBase({ poderes: [
            modo({ id: 'r1', categoria: 'habilidadeRaca', bloqueio: { ativo: true }, bloqueioDepois: undefined }),
            modo({ id: 'f1', nome: 'Filha', requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', id: 'r1' } }] }),
        ] });
        desligarHabilidadesBloqueadas(f, null, { tipo: 'eu', nome: 'Heroi' });
        expect(f.poderes[1].ativa).toBe(false);
        expect(f.combate).not.toHaveProperty('bloqueios');
    });
});

describe('gatilhosAplicar: acao desligarPoder', () => {
    it('desligar um poder com bloqueioDepois grava e informa o caminho combate/bloqueios', () => {
        const f = fichaBase({ poderes: [modo()] });
        const r = aplicarAcoesNoRascunho(f, [{ tipo: 'desligarPoder', poderId: 'm1', gatilhoNome: 'G' }], {});
        expect(f.poderes[0].ativa).toBe(false);
        expect(bloqueiosDaFicha(f)).toHaveLength(1);
        expect(r.caminhos).toContain('combate/bloqueios');
        expect(r.caminhos).toContain('poderes/0/ativa');
    });
    it('poder sem bloqueioDepois: nenhum caminho combate/bloqueios novo e nada gravado', () => {
        const f = fichaBase({ poderes: [modo({ bloqueioDepois: undefined })] });
        delete f.poderes[0].bloqueioDepois;
        const r = aplicarAcoesNoRascunho(f, [{ tipo: 'desligarPoder', poderId: 'm1', gatilhoNome: 'G' }], {});
        expect(f.combate).not.toHaveProperty('bloqueios');
        expect(r.caminhos).not.toContain('combate/bloqueios');
    });
    it('poder ja desligado: sem efeito e sem caminho', () => {
        const f = fichaBase({ poderes: [modo({ ativa: false })] });
        const r = aplicarAcoesNoRascunho(f, [{ tipo: 'desligarPoder', poderId: 'm1', gatilhoNome: 'G' }], {});
        expect(r.caminhos).not.toContain('combate/bloqueios');
        expect(f.combate).not.toHaveProperty('bloqueios');
    });
    it('religar via gatilho respeita energia bloqueada e nao liga', () => {
        const f = fichaBase({ poderes: [{ id: 'q', nome: 'Gasta Mana', ativa: false, efeitos: [], efeitosPassivos: [], custoPorTurno: { modo: 'fixo', valor: 5, energia: 'mana' } }] });
        iniciarBloqueioDepois(f, modo());
        const r = aplicarAcoesNoRascunho(f, [{ tipo: 'ligarPoder', poderId: 'q', gatilhoNome: 'G' }], {});
        expect(f.poderes[0].ativa).toBe(false);
        expect(r.textos.join(' ')).toMatch(/Mana bloqueada/);
    });
});
