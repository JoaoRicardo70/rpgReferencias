// QA: regras puras do Sistema Nervoso (core/sistemaNervoso.js e core/nervos.js).
import { describe, it, expect } from 'vitest';
import {
    sistemaNervosoDe, semNervos, ganhosDoFeed, aplicarGanhos, turnosDoNervo, comandoPorId, comandoGratis, motivoDoComando,
    ligacaoDepoisDoComando, saiReduzido, custoDeManter, danoQueVolta, ligacoesOrfas, inicioDeTurnoDosNervos, limparNervos, grauSemControle, ligacoesDoDono,
} from './sistemaNervoso';
import { ligacoesDaFicha, ligacaoCom, instintoFalhaContra, fichaSemInstintoContra, bracoMortoContra, tipoDoInstinto, nervosDe } from './nervos';
import { instintoContraGolpe, forcaDoInstinto } from './instintoSuperior';
import { resolverEfeitosEntidade } from './efeitos-resolver';
import { motivoItemAnulado } from './anulacao';
import { motivoDeNaoPerceber } from './sentirPresenca';
import { dispararEventoNaFicha } from './gatilhosAplicar';
import { normalizarPoder } from './sextaFeiraCriacao';
import { resolverEstadosNoAlvo } from './estadosGolpe';

const ef = (atributo, valor = 1, propriedade = 'base') => ({ atributo, propriedade, valor });
const forma = (teto = 3, extra = []) => ({ id: 'forma', nome: 'Forma Raio', ativa: true, efeitos: [ef('sistema_nervoso', teto), ...extra] });
const instinto = (over = {}) => ({ id: 'inst', nome: 'Instinto', ativa: true, tipoInstinto: 'superior', efeitos: [ef('instinto_superior', 2)], ...over });
const dono = (over = {}) => ({ iniciativa: 10, poderes: [forma(), instinto()], combate: { sistemaNervoso: { dono: 'Heroi', marco: 'k0' } }, ...over });
const lig = (n, over = {}) => ({ dono: 'Heroi', n, lado: 'aliados', ...over });
const alvo = (l, over = {}) => ({ iniciativa: 8, isNPC: true, poderes: [instinto()], combate: l ? { nervos: { Heroi: l } } : {}, ...over });
const golpe = (over = {}) => ({ tipo: 'dano', nome: 'Heroi', dano: 100, elemento: 'Raio', alvoNome: 'Vilao', danoAplicado: 100, _chave: 'k1', ...over });
const livre = { teto: 3, livre: true };
const um = { teto: 3, livre: false };
const aplicar = (fichas, ganhos, { sistema = um, rodada = 2, pode = {} } = {}) => aplicarGanhos({
    ganhos, dono: 'Heroi', sistema, rodada,
    alvos: Object.fromEntries(Object.entries(fichas).map(([n, f]) => [n, { ficha: f, pode: pode[n] !== false }])),
});
const g = (nome, por = 'golpe', chave = 'k1') => ({ alvo: nome, por, chave, dano: por === 'golpe' ? 100 : 0, elemento: 'Raio' });

describe('R1: teto e requisitos', () => {
    it.each([1, 2, 3])('teto %i vale', (t) => expect(sistemaNervosoDe(dono({ poderes: [forma(t), instinto()] }))).toEqual({ teto: t, livre: false }));
    it('valor acima de 3 fica em 3', () => expect(sistemaNervosoDe(dono({ poderes: [forma(9), instinto()] })).teto).toBe(3));
    it('sem Instinto Superior ligado: desligado', () => {
        expect(sistemaNervosoDe(dono({ poderes: [forma()] }))).toBeNull();
        expect(sistemaNervosoDe(dono({ poderes: [forma(), instinto({ ativa: false })] }))).toBeNull();
    });
    it('Forma desligada: desligado', () => expect(sistemaNervosoDe(dono({ poderes: [{ ...forma(), ativa: false }, instinto()] }))).toBeNull());
    it('livre não muda o teto', () => expect(sistemaNervosoDe(dono({ poderes: [forma(2, [ef('sistema_nervoso_livre')]), instinto()] }))).toEqual({ teto: 2, livre: true }));
});

describe('R2: ganhar Nervos', () => {
    it.each(['Raio', 'Raio Verdadeiro', 'Energia', 'Energia Verdadeira'])('golpe de %s gera ganho', (elemento) => {
        expect(ganhosDoFeed([golpe({ elemento })], 'k0', 'Heroi').map(x => x.alvo)).toEqual(['Vilao']);
    });
    it.each(['Fogo', 'Água', '', undefined])('elemento %s não gera', (elemento) => expect(ganhosDoFeed([golpe({ elemento })], 'k0', 'Heroi')).toEqual([]));
    it('golpe sem dano, dano tirado 0 ou alvo em alvosSemDano não gera', () => {
        expect(ganhosDoFeed([golpe({ dano: 0 })], 'k0', 'Heroi')).toEqual([]);
        expect(ganhosDoFeed([golpe({ danoAplicado: 0 })], 'k0', 'Heroi')).toEqual([]);
        expect(ganhosDoFeed([golpe({ alvoNome: undefined, danoAplicado: undefined, alvosAplicados: ['Vilao', 'Goblin'], alvosSemDano: { 0: 'Vilao' } })], 'k0', 'Heroi').map(x => x.alvo)).toEqual(['Goblin']);
    });
    it('antes do marco, sem marco ou de outro atacante: nada', () => {
        expect(ganhosDoFeed([golpe()], 'k5', 'Heroi')).toEqual([]);
        expect(ganhosDoFeed([golpe()], '', 'Heroi')).toEqual([]);
        expect(ganhosDoFeed([golpe({ nome: 'Goblin' })], 'k0', 'Heroi')).toEqual([]);
    });
    it('contra-ataque que cancela gera; desvio por Nervos não', () => {
        const c = { tipo: 'acerto', nome: 'Vilao', golpeCancelado: 'Heroi', _chave: 'k2' };
        expect(ganhosDoFeed([c], 'k0', 'Heroi')).toEqual([{ alvo: 'Vilao', por: 'contra', dano: 0, chave: 'k2' }]);
        expect(ganhosDoFeed([{ ...c, porNervos: true }], 'k0', 'Heroi')).toEqual([]);
    });
    it('no máximo 1 por rodada por alvo pelo golpe; contra soma 1 além', () => {
        const r = aplicar({ Vilao: alvo(null) }, [g('Vilao'), g('Vilao', 'golpe', 'k2'), g('Vilao', 'contra', 'k3'), g('Vilao', 'contra', 'k4')]);
        expect(r.mudou.Vilao.n).toBe(2);
    });
    it('rodada nova permite outro', () => {
        expect(aplicar({ Vilao: alvo(lig(1, { golpeRodada: 1 })) }, [g('Vilao')]).mudou.Vilao.n).toBe(2);
        expect(aplicar({ Vilao: alvo(lig(1, { golpeRodada: 2 })) }, [g('Vilao')]).mudou.Vilao.n).toBeUndefined();
    });
    it('livre tira o limite por rodada, mas não o teto', () => {
        const ganhos = [1, 2, 3, 4, 5].map(i => g('Vilao', 'golpe', `k${i}`));
        expect(aplicar({ Vilao: alvo(null) }, ganhos, { sistema: livre }).mudou.Vilao.n).toBe(3);
        expect(aplicar({ Vilao: alvo(null) }, ganhos, { sistema: { teto: 2, livre: true } }).mudou.Vilao.n).toBe(2);
    });
    it('um inimigo por vez: ligar outro solta o anterior', () => {
        const r = aplicar({ Vilao: alvo(lig(2)), Goblin: alvo(null) }, [g('Goblin')]);
        expect(r.mudou.Goblin.n).toBe(1);
        expect(r.soltos).toEqual(['Vilao']);
    });
    it('área que também acerta o já ligado não troca', () => {
        for (const ordem of [['Vilao', 'Goblin'], ['Goblin', 'Vilao']]) {
            const r = aplicar({ Vilao: alvo(lig(1, { golpeRodada: 1 })), Goblin: alvo(null) }, ordem.map(n => g(n)));
            expect(r.soltos).toEqual([]);
            expect(r.mudou.Goblin).toBeUndefined();
            expect(r.mudou.Vilao.n).toBe(2);
        }
    });
    it('área em dois novos liga só um', () => {
        const r = aplicar({ Vilao: alvo(null), Goblin: alvo(null) }, [g('Vilao'), g('Goblin')]);
        expect(Object.keys(r.mudou)).toEqual(['Vilao']);
    });
    it('livre: vários inimigos ligados', () => {
        const r = aplicar({ Vilao: alvo(lig(1)), Goblin: alvo(null) }, [g('Goblin')], { sistema: livre });
        expect(r.soltos).toEqual([]);
        expect(r.mudou.Goblin.n).toBe(1);
    });
    it('aliado ligado não conta no limite de inimigos', () => {
        const r = aplicar({ Aliado: alvo(lig(1, { aliado: true })), Vilao: alvo(null) }, [g('Vilao')]);
        expect(r.mudou.Vilao.n).toBe(1);
        expect(r.soltos).toEqual([]);
    });
    it('alvo que não pode receber não solta o anterior', () => {
        const r = aplicar({ Vilao: alvo(lig(2)), Goblin: alvo(null) }, [g('Goblin')], { pode: { Goblin: false } });
        expect(r).toEqual({ mudou: {}, soltos: [] });
    });
    it('[limite da rodada] alvo ligado e solto no mesmo lote mantém o registro do que já ganhou na rodada', () => {
        // Vilao ganha 1 (rodada 2) e, no mesmo passo, o dono liga Goblin (solta Vilao). O limite de Vilao na rodada 2 precisa ficar gravado.
        const r = aplicar({ Vilao: alvo(lig(1, { golpeRodada: 1 })), Goblin: alvo(null) }, [g('Vilao', 'golpe', 'k1'), g('Goblin', 'golpe', 'k2')]);
        expect(r.soltos).toEqual(['Vilao']);
        const gravadoRodada = r.mudou.Vilao?.golpeRodada ?? 1; // o que o serviço grava; sem registro, fica o antigo
        expect(gravadoRodada).toBe(2);
    });
});

describe('R3: Nervos 1 e 2', () => {
    const outroDoLado = { combate: {}, iniciativa: 5 };
    it('1 Nervo: Instinto falha só contra o dono', () => {
        const a = alvo(lig(1));
        expect(instintoFalhaContra(a, dono())).toBe(true);
        expect(instintoContraGolpe({ fichaDefensor: a, fichaAtacante: dono({ poderes: [] }) })).toEqual({ desvantagens: 0, vencido: 'nervos' });
        expect(instintoFalhaContra(a, outroDoLado)).toBe(false);
    });
    it('2 Nervos: também contra o lado do dono, não contra o outro lado', () => {
        const a = alvo(lig(2));
        expect(instintoFalhaContra(a, outroDoLado)).toBe(true);
        expect(instintoFalhaContra(a, { combate: { equipe: 'inimigos' } })).toBe(false);
    });
    it('Nervo de aliado não atrapalha o Instinto', () => expect(instintoFalhaContra(alvo(lig(1, { aliado: true })), dono())).toBe(false));
    it('fichaSemInstintoContra tira só os Instintos', () => {
        const a = alvo(lig(1), { poderes: [instinto(), { id: 'x', nome: 'Outro', efeitos: [] }] });
        expect(fichaSemInstintoContra(a, dono()).poderes.map(p => p.id)).toEqual(['x']);
        expect(a.poderes).toHaveLength(2);
    });
    it('2 Nervos: bônus do item de Instinto cai à metade; outros itens não', () => {
        const efeitos = [{ atributo: 'acerto', propriedade: 'base', valor: 10 }, { atributo: 'forca', propriedade: 'mgeral', valor: 20 }, { atributo: 'acerto', propriedade: 'base', valor: -4 }];
        const item = instinto({ efeitos });
        const outro = { id: 'x', nome: 'Outro', efeitos };
        const com2 = alvo(lig(2));
        expect(resolverEfeitosEntidade(item, com2).efeitos.map(e => Number(e.valor))).toEqual([5, 10.5, -4]);
        expect(resolverEfeitosEntidade(outro, com2).efeitos.map(e => Number(e.valor))).toEqual([10, 20, -4]);
        expect(resolverEfeitosEntidade(item, alvo(lig(1))).efeitos.map(e => Number(e.valor))).toEqual([10, 20, -4]);
    });
    it('2 Nervos: estados de golpe de Raio/Energia do dono +1 turno', () => {
        expect(turnosDoNervo(alvo(lig(2)), 'Heroi', 'Raio Verdadeiro')).toBe(1);
        expect(turnosDoNervo(alvo(lig(2)), 'Heroi', 'Energia')).toBe(1);
        expect(turnosDoNervo(alvo(lig(1)), 'Heroi', 'Raio')).toBe(0);
        expect(turnosDoNervo(alvo(lig(2)), 'Heroi', 'Fogo')).toBe(0);
        expect(turnosDoNervo(alvo(lig(2)), 'Goblin', 'Raio')).toBe(0);
        expect(turnosDoNervo(null, 'Heroi', 'Raio')).toBe(0);
    });
    it('o resolvedor de estados usa o campo duracao (o mesmo que o +1 turno soma)', () => {
        const r = resolverEstadosNoAlvo([{ id: 'incapacitado', stacks: 1, duracao: 2 }], null);
        expect(r.aplicados[0].duracao).toBe(2);
    });
    // Quem passa a ignorar os Nervos depois de ligado: ver services/sistemaNervoso.qa.test.js (o app do dono solta a ligação).
    it('quem carrega Nervo do alvo não se esconde dele', () => expect(nervosDe(alvo(lig(1)), dono())).toBe(1));
});

describe('R4: regras dos comandos', () => {
    const base = (id, l = {}, extra = {}) => motivoDoComando({ comando: comandoPorId(id), ligacao: { n: 3, ...l }, fichaDono: dono(), rodada: 2, reacoes: 1, ...extra });
    it('precisa dos Nervos do grau', () => {
        expect(base('braco', { n: 1 })).toMatch(/Faltam/);
        expect(base('curto', { n: 2 })).toMatch(/Faltam/);
        expect(base('espasmo', { n: 1 })).toBe('');
    });
    it('aliado não recebe comando; fora do combate também não', () => {
        expect(base('espasmo', { aliado: true })).not.toBe('');
        expect(base('espasmo', {}, { rodada: 0 })).not.toBe('');
    });
    it('1 por rodada por alvo', () => expect(base('espasmo', { comandoRodada: 2 })).toMatch(/1 comando/));
    it('Nervo 3: 1 por cena', () => expect(base('passo', { usouN3: true })).toMatch(/já foi usado/));
    it('Romper só com Instinto', () => expect(base('romper', {}, { temInstinto: false })).toMatch(/Instinto/));
    it('sem Reação: Nervo 3 bloqueia; grátis do Nervo 1/2 só com 3 Nervos e uma vez por rodada', () => {
        expect(base('passo', {}, { reacoes: 0 })).toMatch(/Reação/);
        expect(base('espasmo', {}, { reacoes: 0 })).toBe('');
        expect(base('espasmo', { n: 2 }, { reacoes: 0 })).toMatch(/Reação/);
        expect(comandoGratis({ comando: comandoPorId('braco'), ligacao: { n: 3 }, fichaDono: dono({ combate: { sistemaNervoso: { gratisRodada: 2 } } }), rodada: 2 })).toBe(false);
    });
    it('Nervo 3 zera; 1/2 não', () => {
        expect(ligacaoDepoisDoComando(comandoPorId('romper'), 4)).toEqual({ comandoRodada: 4, n: 0, usouN3: true });
        expect(ligacaoDepoisDoComando(comandoPorId('braco'), 4)).toEqual({ comandoRodada: 4 });
    });
    it('R5: empate no teste é do alvo; Poder igual ou menor nunca reduz', () => {
        expect(saiReduzido({ poderDono: 100, poderAlvo: 150, testeDono: 10, testeAlvo: 10 })).toBe(true);
        expect(saiReduzido({ poderDono: 100, poderAlvo: 150, testeDono: 11, testeAlvo: 10 })).toBe(false);
        expect(saiReduzido({ poderDono: 100, poderAlvo: 100, testeDono: 1, testeAlvo: 20 })).toBe(false);
    });
    it('Romper: itens de Instinto ficam anulados e o Instinto some', () => {
        const a = alvo(null, { combate: { instintoRompido: { de: 'Heroi' } } });
        expect(forcaDoInstinto(a)).toBe(0);
        expect(motivoItemAnulado(a, 'poderes', instinto())).toMatch(/rompido até o fim do combate/);
    });
});

describe('R7: Aura e dor que volta', () => {
    it('2% da Aura máxima por Nervo', () => expect(custoDeManter(1000, [{ n: 3 }, { n: 1 }])).toBe(80));
    it('5% por Nervo, teto pela Vida do dono, nunca derruba', () => {
        expect(danoQueVolta({ perdido: 1000, nervos: 2, vidaMaxDono: 100000, vidaDono: 100000, piso: 1 })).toBe(100);
        expect(danoQueVolta({ perdido: 1e9, nervos: 3, vidaMaxDono: 1000, vidaDono: 1000, piso: 1 })).toBe(150);
        expect(danoQueVolta({ perdido: 1e9, nervos: 3, vidaMaxDono: 1000, vidaDono: 40, piso: 1 })).toBe(39);
        expect(danoQueVolta({ perdido: 1e9, nervos: 3, vidaMaxDono: 1000, vidaDono: 1, piso: 1 })).toBe(0);
        expect(danoQueVolta({ perdido: -5, nervos: 3, vidaMaxDono: 1000, vidaDono: 1000 })).toBe(0);
    });
});

describe('R11: sem controle', () => {
    const copiador = (over = {}) => ({ iniciativa: 3, vida: { atual: 1e6 }, poderes: [forma(3, [ef('nervos_sem_controle')]), instinto()], combate: {}, ...over });
    it('não cria Nervos', () => expect(sistemaNervosoDe(copiador())).toBeNull());
    it('turnos seguidos: dano, membro inutilizado, Incapacitado', () => {
        const f = copiador();
        const danos = [];
        const causarDano = (x, bruto) => { danos.push(bruto); return ['vida/atual']; };
        inicioDeTurnoDosNervos(f, { causarDano });
        expect(f.combate.nervosFritos).toBe(1);
        expect(f.condicoes || []).toHaveLength(0);
        inicioDeTurnoDosNervos(f, { causarDano });
        expect(f.condicoes.map(c => c.id)).toEqual(['membroinutil']);
        inicioDeTurnoDosNervos(f, { causarDano });
        expect(f.condicoes.map(c => c.id)).toContain('incapacitado');
        inicioDeTurnoDosNervos(f, { causarDano });
        expect(f.combate.nervosFritos).toBe(3);
        expect(danos).toHaveLength(4);
    });
    it('desligar volta ao zero', () => {
        const f = copiador({ combate: { nervosFritos: 2 } });
        f.poderes[0].ativa = false;
        const r = inicioDeTurnoDosNervos(f, {});
        expect(f.combate.nervosFritos).toBeUndefined();
        expect(r.caminhos).toContain('combate/nervosFritos');
        f.poderes[0].ativa = true;
        expect(grauSemControle(f)).toBe(1);
    });
});

describe('R12: fim da luta e órfãs', () => {
    const campos = ['nervos', 'sistemaNervoso', 'acoesCortadas', 'bracoMorto', 'instintoRompido', 'nervosFritos'];
    const cheia = () => ({ combate: Object.fromEntries(campos.map(c => [c, { x: 1 }])) });
    it('limparNervos tira todos e não repete', () => {
        const f = cheia();
        expect(limparNervos(f)).toHaveLength(6);
        expect(f.combate).toEqual({});
        expect(limparNervos(f)).toEqual([]);
    });
    it('evento fimDeLuta limpa e devolve os caminhos para gravar', () => {
        const f = cheia();
        const r = dispararEventoNaFicha(f, { tipo: 'fimDeLuta' }, {});
        campos.forEach(c => { expect(f.combate[c]).toBeUndefined(); expect(r.caminhos).toContain(`combate/${c}`); });
    });
    it('órfãs: fora da luta apaga tudo; na luta só as sem dono mantendo; dono desconhecido não é julgado', () => {
        const a = alvo(lig(2));
        expect(ligacoesOrfas(a, false, () => null)).toMatchObject([{ apagar: true }]);
        expect(ligacoesOrfas(a, true, () => ({ combate: {} }))).toMatchObject([{ apagar: false }]);
        expect(ligacoesOrfas(a, true, () => dono())).toEqual([]);
        expect(ligacoesOrfas(a, true, () => null)).toEqual([]);
        expect(ligacoesOrfas(alvo(lig(0, { usouN3: true })), true, () => ({ combate: {} }))).toEqual([]);
    });
});

describe('R13: Braço Morto', () => {
    it('sem soContra vale contra qualquer um; reduzido só contra o dono', () => {
        expect(bracoMortoContra({ combate: { bracoMorto: { de: 'Heroi' } } }, 'Goblin')).toBeTruthy();
        const red = { combate: { bracoMorto: { de: 'Heroi', soContra: true } } };
        expect(bracoMortoContra(red, 'Heroi')).toBeTruthy();
        expect(bracoMortoContra(red, 'Goblin')).toBeNull();
        expect(bracoMortoContra(red, '')).toBeNull();
    });
});

describe('R15: dados ruins', () => {
    const ruins = [null, undefined, {}, { combate: null }, { combate: { nervos: 'x' } }, { combate: { nervos: { a: null, b: 5, c: { n: 'abc' } } } }, { combate: { nervos: [null, { n: -3 }] } }];
    it('leituras não quebram', () => {
        ruins.forEach((f) => {
            expect(() => { ligacoesDaFicha(f); ligacaoCom(f, 'Heroi'); nervosDe(f, 'Heroi'); sistemaNervosoDe(f); semNervos(f); instintoFalhaContra(f, f); bracoMortoContra(f, 'x'); turnosDoNervo(f, 'Heroi', 'Raio'); grauSemControle(f); limparNervos(f && JSON.parse(JSON.stringify(f))); inicioDeTurnoDosNervos(f && JSON.parse(JSON.stringify(f))); }).not.toThrow();
        });
        expect(() => { ganhosDoFeed(null, 'k0', 'Heroi'); ganhosDoFeed({ a: golpe() }, 'k0', 'Heroi'); ganhosDoFeed([null, {}], 'k0', 'Heroi'); ligacoesDoDono(null, 'Heroi'); ligacoesDoDono({ a: null }, 'Heroi'); aplicarGanhos({ sistema: um, dono: 'Heroi' }); }).not.toThrow();
    });
    it('n negativo/string/enorme é normalizado', () => {
        expect(ligacoesDaFicha({ combate: { nervos: { a: { n: -2 }, b: { n: '2' }, c: { n: 99 }, d: { n: NaN } } } }).map(l => l.n)).toEqual([0, 2, 3, 0]);
    });
    it('tipoInstinto: normaliza e reconhece pelo efeito', () => {
        expect(tipoDoInstinto({ tipoInstinto: ' Bestial ' })).toBe('bestial');
        expect(tipoDoInstinto({ tipoInstinto: 'xyz' })).toBe('');
        expect(tipoDoInstinto({ efeitosPassivos: [ef('instinto_superior')] })).toBe('superior');
        expect(normalizarPoder({ nome: 'I', tipoInstinto: 'BESTIAL' }).objeto?.tipoInstinto ?? normalizarPoder({ nome: 'I', tipoInstinto: 'BESTIAL' }).tipoInstinto).toBe('bestial');
    });
});

describe('R15: listas devolvidas como objeto pelo Firebase', () => {
    it('ficha com poderes como objeto e 2 Nervos não quebra', () => {
        const a = alvo(lig(2), { poderes: { 1: instinto() } });
        expect(() => fichaSemInstintoContra(a, dono())).not.toThrow();
    });
});
