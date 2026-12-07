import { describe, it, expect } from 'vitest';
import {
    normalizarGenjutsu, ehGenjutsu, forcaBaseGenjutsu, forcaBaseDeteccao, bonusDePoder, cdDoTeste, chanceManterAoLevarDano, getDeteccoesIlusao,
    disputarDeteccao, criarIlusao, resolverTeste, aoAlvoLevarDano, resolverDesconfianca, revelarAlvo, quebrarAlvo, quebrarTodos, ilusaoAcabou,
    ilusaoMantida, avisosDoAlvo, normalizarMapaIlusoes
} from './ilusoes';
import { normalizarTiposDano, ehGolpeSemFisico } from './tiposDano';
import { getPassosReducaoDano } from './reducaoDano';

const poderGenjutsu = (extra = {}) => ({ id: 'p1', nome: 'Ilusão Sombria', maestria: 50, ativa: true, genjutsu: { rank: 5, sentidos: ['visao', 'audicao'] }, ...extra });
const instinto = (atributo, valor, extra = {}) => ({ id: 'i', nome: 'Instinto', ativa: false, efeitos: [{ atributo, propriedade: 'base', valor }], ...extra });

describe('Genjutsu: dados da técnica', () => {
    it('normaliza rank e sentidos', () => {
        expect(normalizarGenjutsu({ rank: 99, sentidos: ['visao', 'xx', 'tato'] })).toEqual({ rank: 10, sentidos: ['visao', 'tato'] });
        expect(normalizarGenjutsu({ rank: -3 }).rank).toBe(1);
        expect(normalizarGenjutsu(null)).toBeNull();
        expect(normalizarGenjutsu([])).toBeNull();
        expect(ehGenjutsu(poderGenjutsu())).toBe(true);
        expect(ehGenjutsu({ nome: 'x' })).toBe(false);
    });
    it('Dano Psíquico não é físico e não casa com Reduções físicas', () => {
        expect(normalizarTiposDano(['psiquico', 'zz'])).toEqual(['psiquico']);
        expect(ehGolpeSemFisico(['psiquico'])).toBe(true);
        expect(ehGolpeSemFisico(['psiquico', 'cortante'])).toBe(false);
    });
});

describe('Dano Psíquico e Reduções', () => {
    const ficha = {
        reducoesDano: [
            { nome: 'Golpes', elementos: ['tipo:golpe'], percentual: 50 },
            { nome: 'Fisico', elementos: ['fisico'], percentual: 40 },
            { nome: 'Psi', elementos: ['dano:psiquico'], percentual: 30 },
            { nome: 'Tudo', elementos: ['todos'], percentual: 20 }
        ]
    };
    const nomes = (tipos) => getPassosReducaoDano(ficha, null, '', 'golpe', tipos).map(p => p.nome);
    it('golpe Psíquico só sofre Redução de Psíquico ou de Todo dano', () => {
        expect(nomes(['psiquico'])).toEqual(['Psi', 'Tudo']);
    });
    it('sem Psíquico nada muda', () => {
        expect(nomes([])).toEqual(['Golpes', 'Fisico', 'Tudo']);
    });
});

describe('Genjutsu: forças', () => {
    it('Rank e Maestria somam na força; Poder maior do usuário ajuda', () => {
        expect(forcaBaseGenjutsu(5, 50)).toBe(75);
        expect(forcaBaseGenjutsu(99, 500)).toBe(150);
        expect(forcaBaseDeteccao(3, 100)).toBe(80);
        expect(bonusDePoder(1000, 100)).toBeCloseTo(15);
        expect(bonusDePoder(1e9, 1)).toBe(30);
        expect(bonusDePoder(1, 1e9)).toBe(-30);
        expect(bonusDePoder(null, 10)).toBe(0);
    });
    it('CD do teste fica entre 8 e 30', () => {
        expect(cdDoTeste(0)).toBe(8);
        expect(cdDoTeste(10)).toBe(8);
        expect(cdDoTeste(150)).toBe(30);
        expect(cdDoTeste(1000)).toBe(30);
    });
    it('chance de manter ao levar Dano depende de Rank e Maestria', () => {
        expect(chanceManterAoLevarDano(10, 100)).toBe(95);
        expect(chanceManterAoLevarDano(1, 0)).toBe(5);
        expect(chanceManterAoLevarDano(5, 50)).toBe(50);
    });
});

describe('Genjutsu: detecção do alvo', () => {
    it('efeito ativo só vale ligado; Maestria 100% vale sempre; passivo vale sempre', () => {
        expect(getDeteccoesIlusao({ poderes: [instinto('detectar_ilusao', 5)] }).imediata).toBeNull();
        expect(getDeteccoesIlusao({ poderes: [instinto('detectar_ilusao', 5, { ativa: true })] }).imediata.nivel).toBe(5);
        const dominio = getDeteccoesIlusao({ poderes: [instinto('detectar_ilusao_dano', 4, { maestria: 100 })] }).aposDano;
        expect(dominio).toMatchObject({ nivel: 4, passiva: true });
        const passivo = { id: 'z', nome: 'Passiva', efeitosPassivos: [{ atributo: 'detectar_ilusao', valor: 2 }] };
        expect(getDeteccoesIlusao({ poderes: [passivo] }).imediata.nivel).toBe(2);
    });
    it('imediata e após Dano são independentes; valor 0 ou inválido é ignorado', () => {
        const d = getDeteccoesIlusao({ poderes: [instinto('detectar_ilusao', 0, { ativa: true }), instinto('detectar_ilusao_dano', 'abc', { ativa: true })] });
        expect(d).toEqual({ imediata: null, aposDano: null });
    });
    it('ilusão mais forte passa despercebida; mais fraca é detectada', () => {
        const deteccoes = getDeteccoesIlusao({ poderes: [instinto('detectar_ilusao', 5, { ativa: true, maestria: 50 })] });
        const forte = disputarDeteccao({ rank: 9, maestria: 90, poderUsuario: 100, poderAlvo: 100, deteccoes });
        const fraca = disputarDeteccao({ rank: 2, maestria: 10, poderUsuario: 100, poderAlvo: 100, deteccoes });
        expect(forte.imediata.detecta).toBe(false);
        expect(fraca.imediata.detecta).toBe(true);
        const semRecurso = disputarDeteccao({ rank: 1, maestria: 0, deteccoes: { imediata: null, aposDano: null } });
        expect(semRecurso.imediata).toBeNull();
    });
    it('Poder muito maior do usuário vence a mesma detecção', () => {
        const deteccoes = getDeteccoesIlusao({ poderes: [instinto('detectar_ilusao', 6, { ativa: true, maestria: 50 })] });
        const igual = disputarDeteccao({ rank: 6, maestria: 50, poderUsuario: 1, poderAlvo: 1, deteccoes });
        const muitoMais = disputarDeteccao({ rank: 6, maestria: 50, poderUsuario: 1e6, poderAlvo: 1, deteccoes });
        expect(igual.imediata.detecta).toBe(true);
        expect(muitoMais.imediata.detecta).toBe(false);
    });
});

describe('Genjutsu: a ilusão em andamento', () => {
    const alvoSemRecurso = { nome: 'Ana', ciente: false, poder: 100, deteccoes: { imediata: null, aposDano: null } };
    it('alvo que não sabe cai sozinho, sem disputa', () => {
        const il = criarIlusao({ usuario: 'Kai', poder: poderGenjutsu(), poderUsuario: 100, alvos: [alvoSemRecurso] });
        expect(il.alvos[0].estado).toBe('oculta');
        expect(il).toMatchObject({ usuario: 'Kai', rank: 5, maestria: 50, poderId: 'p1' });
    });
    it('alvo que sabe da tentativa começa pendente e o teste decide', () => {
        const il = criarIlusao({ usuario: 'Kai', poder: poderGenjutsu(), poderUsuario: 100, alvos: [{ ...alvoSemRecurso, ciente: true }] });
        expect(il.alvos[0].estado).toBe('pendente');
        expect(resolverTeste(il, 'Ana', true).alvos[0].estado).toBe('resistiu');
        expect(resolverTeste(il, 'Ana', false).alvos[0].estado).toBe('oculta');
        expect(resolverTeste(resolverTeste(il, 'Ana', true), 'Ana', false).alvos[0].estado).toBe('resistiu');
    });
    it('estilo Instinto Superior: percebe na hora quando a detecção vence', () => {
        const deteccoes = getDeteccoesIlusao({ poderes: [instinto('detectar_ilusao', 10, { ativa: true, maestria: 100 })] });
        const il = criarIlusao({ usuario: 'Kai', poder: poderGenjutsu({ genjutsu: { rank: 2, sentidos: [] } }), poderUsuario: 100, alvos: [{ ...alvoSemRecurso, deteccoes }] });
        expect(il.alvos[0]).toMatchObject({ estado: 'detectada', via: 'instinto' });
    });
    it('estilo Instinto Bestial: oculta até levar Dano', () => {
        const deteccoes = getDeteccoesIlusao({ poderes: [instinto('detectar_ilusao_dano', 10, { ativa: true, maestria: 100 })] });
        const il = criarIlusao({ usuario: 'Kai', poder: poderGenjutsu({ genjutsu: { rank: 2, sentidos: [] } }), poderUsuario: 100, alvos: [{ ...alvoSemRecurso, deteccoes }] });
        expect(il.alvos[0].estado).toBe('oculta');
        const depois = aoAlvoLevarDano(il, 'Ana');
        expect(depois.alvos[0]).toMatchObject({ estado: 'detectada', via: 'dano' });
        expect(aoAlvoLevarDano(il, 'Outro')).toBe(il);
    });
    it('Dano não revela quem não tem detecção, nem quem a ilusão supera', () => {
        const il = criarIlusao({ usuario: 'Kai', poder: poderGenjutsu(), poderUsuario: 100, alvos: [alvoSemRecurso] });
        expect(aoAlvoLevarDano(il, 'Ana')).toBe(il);
        const fraca = getDeteccoesIlusao({ poderes: [instinto('detectar_ilusao_dano', 1, { ativa: true })] });
        const il2 = criarIlusao({ usuario: 'Kai', poder: poderGenjutsu({ genjutsu: { rank: 10, sentidos: [] }, maestria: 100 }), poderUsuario: 100, alvos: [{ ...alvoSemRecurso, deteccoes: fraca }] });
        expect(aoAlvoLevarDano(il2, 'Ana')).toBe(il2);
    });
    it('desconfiança, revelar e quebrar', () => {
        const il = criarIlusao({ usuario: 'Kai', poder: poderGenjutsu(), poderUsuario: 100, alvos: [alvoSemRecurso, { ...alvoSemRecurso, nome: 'Bia' }] });
        expect(resolverDesconfianca(il, 'Ana', false)).toBe(il);
        expect(resolverDesconfianca(il, 'Ana', true).alvos[0]).toMatchObject({ estado: 'detectada', via: 'percepcao' });
        expect(revelarAlvo(il, 'Bia').alvos[1].via).toBe('mestre');
        const quebrada = quebrarAlvo(il, 'Ana');
        expect(quebrada.alvos[0].estado).toBe('quebrada');
        expect(quebrarAlvo(quebrada, 'Ana')).toBe(quebrada);
        expect(ilusaoAcabou(il)).toBe(false);
        expect(ilusaoAcabou(quebrarTodos(il))).toBe(true);
    });
    it('sem alvos válidos ou técnica que não é Genjutsu não cria ilusão', () => {
        expect(criarIlusao({ usuario: 'Kai', poder: poderGenjutsu(), alvos: [] })).toBeNull();
        expect(criarIlusao({ usuario: 'Kai', poder: { id: 1, nome: 'x' }, alvos: [alvoSemRecurso] })).toBeNull();
    });
    it('a ilusão só dura com o Poder ligado', () => {
        const il = criarIlusao({ usuario: 'Kai', poder: poderGenjutsu(), poderUsuario: 100, alvos: [alvoSemRecurso] });
        expect(ilusaoMantida(il, { poderes: [poderGenjutsu()] })).toBe(true);
        expect(ilusaoMantida(il, { poderes: [poderGenjutsu({ ativa: false })] })).toBe(false);
        expect(ilusaoMantida(il, { poderes: [] })).toBe(false);
        expect(ilusaoMantida(il, null)).toBe(false);
    });
});

describe('Genjutsu: o que o alvo enxerga', () => {
    it('só quem percebeu recebe aviso, e sem detalhes', () => {
        const il = criarIlusao({ usuario: 'Kai', poder: poderGenjutsu(), poderUsuario: 100, alvos: [{ nome: 'Ana', ciente: false, poder: 100, deteccoes: {} }, { nome: 'Bia', ciente: false, poder: 100, deteccoes: {} }] });
        const mapa = { [il.id]: revelarAlvo(il, 'Bia') };
        const mesa = { Kai: { poderes: [poderGenjutsu()] } };
        expect(avisosDoAlvo(mapa, 'Ana', mesa)).toEqual([]);
        expect(avisosDoAlvo(mapa, 'Bia', mesa)).toEqual([{ id: il.id }]);
        expect(avisosDoAlvo(null, 'Bia', mesa)).toEqual([]);
        // o usuário desligou o Poder: a ilusão acabou, o aviso some
        expect(avisosDoAlvo(mapa, 'Bia', { Kai: { poderes: [poderGenjutsu({ ativa: false })] } })).toEqual([]);
        expect(avisosDoAlvo(mapa, 'Bia', {})).toEqual([]);
    });
    it('mapa vindo do Firebase (alvos como objeto) é lido sem quebrar', () => {
        const m = normalizarMapaIlusoes({ a: { alvos: { 0: { nome: 'Ana', estado: 'oculta' }, 1: { nome: 'X', estado: 'lixo' } }, sentidos: ['visao', 'zz'] }, b: 5 });
        expect(m.a.alvos).toHaveLength(1);
        expect(m.a.sentidos).toEqual(['visao']);
        expect(m.b).toBeUndefined();
        expect(normalizarMapaIlusoes([1])).toEqual({});
    });
});
