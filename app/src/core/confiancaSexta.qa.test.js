import { describe, it, expect } from 'vitest';
import { ehCriadorLogado, nivelDeConfianca, podeAplicarDireto, propostasParaAutoAplicar, TIPOS_DA_FICHA } from './confiancaSexta';

describe('ehCriadorLogado', () => {
    it.each([
        ['Natsu', 'natsu', true], ['Natsu Ackermann', 'natsu', true], ['  NATSU  ', 'Natsu', true],
        ['Natsu', 'outro', false], ['Natsu', '', false], ['Ana', 'natsu', false],
        ['Natsu Dragneel', 'natsu', false], ['Natsu', undefined, false], [undefined, 'natsu', false],
    ])('%s / %s -> %s', (meuNome, nickLogin, esperado) => {
        expect(ehCriadorLogado({ meuNome, nickLogin })).toBe(esperado);
    });
    it('sem argumento nao quebra', () => { expect(ehCriadorLogado()).toBe(false); });
});

describe('nivelDeConfianca', () => {
    it('Mestre e total', () => expect(nivelDeConfianca({ meuNome: 'Ana', isMestre: true })).toBe('total'));
    it('criador logado e total', () => expect(nivelDeConfianca({ meuNome: 'Natsu', nickLogin: 'natsu' })).toBe('total'));
    it('Natsu com outro login e restrita', () => expect(nivelDeConfianca({ meuNome: 'Natsu', nickLogin: 'x' })).toBe('restrita'));
    it('jogador comum e restrita', () => expect(nivelDeConfianca({ meuNome: 'Ana', nickLogin: 'ana' })).toBe('restrita'));
    it('vazio e restrita', () => expect(nivelDeConfianca()).toBe('restrita'));
});

describe('podeAplicarDireto', () => {
    const nat = { meuNome: 'Natsu', nickLogin: 'natsu' };
    it('Mestre aplica qualquer tipo, inclusive npc e tierlist e ficha de outro', () => {
        ['poder', 'npc', 'tierlist', 'combo'].forEach(tipo => expect(podeAplicarDireto({ tipo, alvo: 'Ana' }, { meuNome: 'M', isMestre: true })).toBe(true));
    });
    it.each(TIPOS_DA_FICHA)('criador aplica %s na propria ficha (alvo explicito ou vazio)', (tipo) => {
        expect(podeAplicarDireto({ tipo, alvo: 'Natsu' }, nat)).toBe(true);
        expect(podeAplicarDireto({ tipo }, nat)).toBe(true);
    });
    it('criador nao aplica na ficha de outro, nem npc/tierlist', () => {
        expect(podeAplicarDireto({ tipo: 'poder', alvo: 'Ana' }, nat)).toBe(false);
        expect(podeAplicarDireto({ tipo: 'npc' }, nat)).toBe(false);
        expect(podeAplicarDireto({ tipo: 'tierlist' }, nat)).toBe(false);
    });
    it('jogador comum e Natsu com outro login nao aplicam', () => {
        expect(podeAplicarDireto({ tipo: 'poder', alvo: 'Ana' }, { meuNome: 'Ana', nickLogin: 'ana' })).toBe(false);
        expect(podeAplicarDireto({ tipo: 'poder', alvo: 'Natsu' }, { meuNome: 'Natsu', nickLogin: 'fake' })).toBe(false);
    });
    it('proposta invalida e false', () => {
        [null, undefined, 'x', 5].forEach(p => expect(podeAplicarDireto(p, { isMestre: true })).toBe(false));
    });
    it('alvo comparado sanitizado', () => {
        expect(podeAplicarDireto({ tipo: 'poder', alvo: ' Natsu ' }, nat)).toBe(true);
    });
});

describe('propostasParaAutoAplicar', () => {
    const props = [
        { id: 'a', tipo: 'poder', alvo: 'Natsu', estado: 'nova' },
        { id: 'b', tipo: 'poder', alvo: 'Ana', estado: 'nova' },
        { id: 'c', tipo: 'poder', alvo: 'Natsu', estado: 'aplicada' },
        { id: 'd', tipo: 'npc' },
        { tipo: 'poder' },
        null,
    ];
    it('sem protocoloTotal nada', () => expect(propostasParaAutoAplicar(props, { meuNome: 'Natsu', nickLogin: 'natsu' })).toEqual([]));
    it('sem confianca total nada', () => expect(propostasParaAutoAplicar(props, { meuNome: 'Natsu', nickLogin: 'x', protocoloTotal: true })).toEqual([]));
    it('criador logado: so novas que ele aplicaria', () => {
        expect(propostasParaAutoAplicar(props, { meuNome: 'Natsu', nickLogin: 'natsu', protocoloTotal: true })).toEqual(['a']);
    });
    it('Mestre: todas as novas com id (inclui npc sem estado)', () => {
        expect(propostasParaAutoAplicar(props, { meuNome: 'M', isMestre: true, protocoloTotal: true })).toEqual(['a', 'b', 'd']);
    });
    it('entrada nao array', () => expect(propostasParaAutoAplicar(null, { isMestre: true, protocoloTotal: true })).toEqual([]));
});
