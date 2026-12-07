import { describe, it, expect } from 'vitest';
import {
    criarEfeitoMapa, criarMensagemIlusao, aplicarVisaoEnganada, mensagensDoAlvo, listarEfeitosMapa, listarMensagensIlusao, ehNomeFantasma, MARCA_FANTASMA
} from './ilusoes';

const poder = { id: 'p1', nome: 'Ilusão', ativa: true, genjutsu: { rank: 3, sentidos: ['visao'] } };
const mesa = (ativa = true) => ({ Kai: { poderes: [{ ...poder, ativa }] } });
const jogadores = () => ({
    Ana: { bio: {}, posicoes: { c1: { x: 1, y: 1, cenaId: 'c1' } } },
    Bia: { bio: { avatar: 'b.png' }, iniciativa: 12, posicoes: { c1: { x: 5, y: 5, cenaId: 'c1' }, c2: { x: 9, y: 9, cenaId: 'c2' } } },
    Kai: { bio: {}, posicoes: { c1: { x: 2, y: 2, cenaId: 'c1' } } }
});
const ilusao = (extra = {}, estado = 'oculta') => ({ x1: { id: 'x1', usuario: 'Kai', poderId: 'p1', rank: 3, maestria: 0, sentidos: ['visao'], alvos: [{ nome: 'Ana', estado }], ...extra } });
const efeito = (e) => ({ [e.id]: e });

describe('Genjutsu etapa 2: efeitos no Mapa', () => {
    it('valida os efeitos', () => {
        expect(criarEfeitoMapa({ tipo: 'esconder' })).toBeNull();
        expect(criarEfeitoMapa({ tipo: 'esconder', quem: 'Bia' })).toMatchObject({ tipo: 'esconder', quem: 'Bia', cena: 'default' });
        expect(criarEfeitoMapa({ tipo: 'deslocar', quem: 'Bia', x: 3 })).toBeNull();
        expect(criarEfeitoMapa({ tipo: 'deslocar', quem: 'Bia', x: 3.4, y: '7', cena: 'c1' })).toMatchObject({ x: 3, y: 7, cena: 'c1' });
        expect(criarEfeitoMapa({ tipo: 'deslocar', quem: 'Bia', x: -5, y: 5000 })).toMatchObject({ x: 0, y: 999 });
        expect(criarEfeitoMapa({ tipo: 'fantasma', nome: '  ', x: 1, y: 1 })).toBeNull();
        expect(criarEfeitoMapa({ tipo: 'fantasma', nome: 'Sombra', x: 1, y: 1 })).toMatchObject({ nome: 'Sombra', x: 1, y: 1 });
        expect(criarEfeitoMapa({ tipo: 'voar', quem: 'a' })).toBeNull();
    });
    it('esconder tira o personagem do Mapa do enganado', () => {
        const e = criarEfeitoMapa({ tipo: 'esconder', quem: 'Bia', cena: 'c1' });
        const r = aplicarVisaoEnganada(jogadores(), { ilusoes: ilusao({ mapa: efeito(e) }), meuNome: 'Ana', cenaId: 'c1', personagens: mesa() });
        expect(r.Bia).toBeUndefined();
        expect(r.Ana).toBeDefined();
    });
    it('deslocar muda só a posição na cena do efeito e não mexe no original', () => {
        const base = jogadores();
        const e = criarEfeitoMapa({ tipo: 'deslocar', quem: 'Bia', x: 8, y: 3, cena: 'c1' });
        const r = aplicarVisaoEnganada(base, { ilusoes: ilusao({ mapa: efeito(e) }), meuNome: 'Ana', cenaId: 'c1', personagens: mesa() });
        expect(r.Bia.posicoes.c1).toMatchObject({ x: 8, y: 3 });
        expect(r.Bia.posicoes.c2).toMatchObject({ x: 9, y: 9 });
        expect(base.Bia.posicoes.c1).toMatchObject({ x: 5, y: 5 });
    });
    it('figura falsa leva a marca invisível, o rosto de quem imita e nunca entra na iniciativa', () => {
        const e = criarEfeitoMapa({ tipo: 'fantasma', nome: 'Aliado', imitar: 'Bia', x: 4, y: 4, cena: 'c1' });
        const r = aplicarVisaoEnganada(jogadores(), { ilusoes: ilusao({ mapa: efeito(e) }), meuNome: 'Ana', cenaId: 'c1', personagens: mesa() });
        const chave = `Aliado${MARCA_FANTASMA}`;
        expect(r[chave].posicoes.c1).toMatchObject({ x: 4, y: 4 });
        expect(r[chave].bio.avatar).toBe('b.png');
        expect(r[chave].iniciativa).toBeUndefined();
        expect(ehNomeFantasma(chave)).toBe(true);
        expect(ehNomeFantasma('Aliado')).toBe(false);
    });
    it('efeito de outra cena não vale nesta', () => {
        const e = criarEfeitoMapa({ tipo: 'esconder', quem: 'Bia', cena: 'c2' });
        const base = jogadores();
        expect(aplicarVisaoEnganada(base, { ilusoes: ilusao({ mapa: efeito(e) }), meuNome: 'Ana', cenaId: 'c1', personagens: mesa() })).toBe(base);
    });
    it('não engana o Mestre, quem não é alvo, quem já percebeu... e só enquanto o Poder está ligado', () => {
        const e = criarEfeitoMapa({ tipo: 'esconder', quem: 'Bia', cena: 'c1' });
        const il = ilusao({ mapa: efeito(e) });
        const base = jogadores();
        expect(aplicarVisaoEnganada(base, { ilusoes: il, meuNome: 'Ana', cenaId: 'c1', personagens: mesa(), isMestre: true })).toBe(base);
        expect(aplicarVisaoEnganada(base, { ilusoes: il, meuNome: 'Bia', cenaId: 'c1', personagens: mesa() })).toBe(base);
        expect(aplicarVisaoEnganada(base, { ilusoes: il, meuNome: 'Ana', cenaId: 'c1', personagens: mesa(false) })).toBe(base);
        expect(aplicarVisaoEnganada(base, { ilusoes: ilusao({ mapa: efeito(e) }, 'quebrada'), meuNome: 'Ana', cenaId: 'c1', personagens: mesa() })).toBe(base);
        expect(aplicarVisaoEnganada(base, { ilusoes: ilusao({ mapa: efeito(e) }, 'pendente'), meuNome: 'Ana', cenaId: 'c1', personagens: mesa() })).toBe(base);
        // detectada ainda vê a mentira
        expect(aplicarVisaoEnganada(base, { ilusoes: ilusao({ mapa: efeito(e) }, 'detectada'), meuNome: 'Ana', cenaId: 'c1', personagens: mesa() }).Bia).toBeUndefined();
    });
    it('deslocar não põe na cena quem não está nela', () => {
        const e = criarEfeitoMapa({ tipo: 'deslocar', quem: 'Bia', x: 1, y: 1, cena: 'c3' });
        const base = jogadores();
        const r = aplicarVisaoEnganada(base, { ilusoes: ilusao({ mapa: efeito(e) }), meuNome: 'Ana', cenaId: 'c3', personagens: mesa() });
        expect(r.Bia.posicoes.c3).toBeUndefined();
    });
    it('esconder ou deslocar o próprio enganado é ignorado', () => {
        const e = criarEfeitoMapa({ tipo: 'esconder', quem: 'Ana', cena: 'c1' });
        const r = aplicarVisaoEnganada(jogadores(), { ilusoes: ilusao({ mapa: efeito(e) }), meuNome: 'Ana', cenaId: 'c1', personagens: mesa() });
        expect(r.Ana).toBeDefined();
    });
});

describe('Genjutsu etapa 2: mensagens dos sentidos', () => {
    it('valida a mensagem', () => {
        expect(criarMensagemIlusao({ texto: '   ' })).toBeNull();
        expect(criarMensagemIlusao({ texto: 'x'.repeat(500), sentido: 'olfato' }).texto).toHaveLength(200);
        expect(criarMensagemIlusao({ texto: 'oi', sentido: 'zzz' }).sentido).toBe('visao');
    });
    it('só o enganado recebe, com o Poder ligado', () => {
        const m = criarMensagemIlusao({ texto: 'Passos atrás de você', sentido: 'audicao' });
        const il = ilusao({ mensagens: { [m.id]: m } });
        expect(mensagensDoAlvo(il, 'Ana', mesa())).toHaveLength(1);
        expect(mensagensDoAlvo(il, 'Ana', mesa())[0]).toMatchObject({ texto: 'Passos atrás de você', sentido: 'audicao' });
        expect(mensagensDoAlvo(il, 'Bia', mesa())).toEqual([]);
        expect(mensagensDoAlvo(il, 'Ana', mesa(false))).toEqual([]);
        expect(mensagensDoAlvo(ilusao({ mensagens: { [m.id]: m } }, 'quebrada'), 'Ana', mesa())).toEqual([]);
    });
    it('lê efeitos e mensagens também como lista', () => {
        expect(listarEfeitosMapa({ mapa: [{ id: 'a', tipo: 'esconder', quem: 'X' }, { id: 'b', tipo: 'lixo' }] })).toHaveLength(1);
        expect(listarMensagensIlusao({ mensagens: { a: { id: 'a', texto: 't', criadoEm: 2 }, b: { id: 'b', texto: 'u', criadoEm: 1 } } }).map(m => m.id)).toEqual(['b', 'a']);
    });
});
