// QA: limites exatos, vários avisos juntos, fichas estranhas, Mestre x jogador, sequência nos dados, falas e pedidos por texto.
import { describe, it, expect } from 'vitest';
import { fotoCompleta, avisosNovos, escolherAvisos, pedidoDeAvisos, textoFaladoDoAviso, MAX_AVISOS } from './avisosSexta.js';
import { FALAS_AVISOS } from './falasAvisosSexta.js';
import { fraseDoAviso } from './personalidadeSexta.js';
import { comentario } from './falasSexta.js';

const M = 1000000;
const E = { base: 100000, atual: 100000 };
const ficha = (extra = {}) => ({ vida: { base: M, atual: M }, mana: { ...E }, aura: { ...E }, chakra: { ...E }, corpo: { ...E }, poderes: [], ...extra });
const luta = (extra = {}) => ({ combateAtivo: true, rodadaAtual: 1, turnoAtualIndex: 0, ordem: [{ nome: 'Kage' }, { nome: 'Bia' }, { nome: 'Ana' }], ...extra });
const PAZ = { resumoTurno: { ordem: [] } };
const foto = (extra = {}, resto = {}) => fotoCompleta({ meuNome: 'Ana', minhaFicha: ficha(extra), resumoTurno: luta(), ...resto });
const novos = (a, b, op = {}) => avisosNovos(a, b, { momento: 1, sorteio: () => 0, ...op });
const tipos = (a, b, op) => novos(a, b, op).map(x => x.tipo);
const vidaEm = (atual) => ({ vida: { base: M, atual } });
const manaEm = (atual) => ({ mana: { base: 100000, atual } });
const fad = (n) => ({ combate: { fadigaExtra: n } });
const esc = (valor) => ({ escudos: valor ? [{ id: 'e', nome: 'Muralha', valor }] : [] });
const poder = (o) => ({ id: 1, nome: 'Fênix', categoria: 'forma', ativa: false, efeitos: [], ...o });
const buff = (id, nome, restantes) => ({ id, nome, restantes, efeitos: [{ atributo: 'forca', propriedade: 'base', valor: 1 }] });

describe('limites exatos', () => {
    it('Vida: 25% exato é perigo com botão; 26% não avisa nada novo', () => {
        const r = novos(foto(vidaEm(260000)), foto(vidaEm(250000)));
        expect(r).toHaveLength(1);
        expect(r[0]).toMatchObject({ tipo: 'vida', nivel: 'perigo', tom: 'perigo', chave: 'vida|25', pergunta: 'Como estou?' });
        expect(tipos(foto(vidaEm(270000)), foto(vidaEm(260000)))).toEqual([]);
        expect(tipos(foto(vidaEm(250000)), foto(vidaEm(240000)))).toEqual([]);
    });
    it('energia: 20% exato avisa; saindo de 20% exato não repete', () => {
        const r = novos(foto(manaEm(20001)), foto(manaEm(20000)));
        expect(r.map(x => x.tipo)).toEqual(['energia']);
        expect(r[0].texto).toContain('Mana');
        expect(r[0].texto).toContain('20%');
        expect(tipos(foto(manaEm(20000)), foto(manaEm(19999)))).toEqual([]);
        expect(tipos(foto(manaEm(30000)), foto(manaEm(20001)))).toEqual([]);
    });
    it('Fadiga: 70 e 90 exatos; 69/89 não; pular os dois vira um aviso só', () => {
        expect(tipos(foto(fad(60)), foto(fad(69)))).toEqual([]);
        expect(novos(foto(fad(69)), foto(fad(70)))[0]).toMatchObject({ tipo: 'fadiga', chave: 'fadiga|70' });
        expect(tipos(foto(fad(70)), foto(fad(89)))).toEqual([]);
        expect(novos(foto(fad(89)), foto(fad(90)))[0]).toMatchObject({ tipo: 'fadiga', chave: 'fadiga|90' });
        const r = novos(foto(fad(10)), foto(fad(95)));
        expect(r.map(x => x.chave)).toEqual(['fadiga|90']);
        expect(r[0].texto).toContain('95%');
    });
    it('escudo: só quando chega a zero, e só em combate', () => {
        expect(tipos(foto(esc(10)), foto(esc(1)))).toEqual([]);
        expect(tipos(foto(esc(1)), foto(esc(0)))).toEqual(['escudo']);
        expect(tipos(foto(esc(0)), foto(esc(0)))).toEqual([]);
        expect(tipos(foto(esc(1), PAZ), foto(esc(0), PAZ))).toEqual([]);
    });
    it('recarga: 2→1 nada; 1→0 avisa; fora de combate não', () => {
        const r = (n, resto) => foto({ poderes: [poder(n ? { recargaRestante: n } : {})] }, resto);
        expect(tipos(r(2), r(1))).toEqual([]);
        expect(novos(r(1), r(0))[0]).toMatchObject({ tipo: 'pronta', pergunta: 'Liga Fênix' });
        expect(tipos(r(1, PAZ), r(0, PAZ))).toEqual([]);
        expect(tipos(r(0), r(0))).toEqual([]);
    });
    it('último turno: 3→2 nada; 2→1 avisa; 1→1 não repete', () => {
        const r = (n) => foto({ buffsTemporarios: [buff('b', 'Bênção', n)] });
        expect(tipos(r(3), r(2))).toEqual([]);
        expect(tipos(r(2), r(1))).toEqual(['acabando']);
        expect(tipos(r(1), r(1))).toEqual([]);
    });
    it('recuperou: 25%→50% sim; 25%→49%, 26%→50% e vindo de zero não', () => {
        expect(tipos(foto(vidaEm(250000)), foto(vidaEm(500000)))).toEqual(['recuperou']);
        expect(tipos(foto(vidaEm(250000)), foto(vidaEm(490000)))).toEqual([]);
        expect(tipos(foto(vidaEm(260000)), foto(vidaEm(500000)))).toEqual([]);
        expect(tipos(foto(vidaEm(0)), foto(vidaEm(M)))).toEqual([]);
    });
});

describe('vários de uma vez e prioridade', () => {
    const antes = () => foto({ ...esc(10), ...manaEm(50000), buffsTemporarios: [buff('b', 'Bênção', 2)] }, { resumoTurno: luta({ turnoAtualIndex: 1 }) });
    const depois = () => foto({ ...esc(0), ...manaEm(10000), ...vidaEm(100000), buffsTemporarios: [buff('b', 'Bênção', 1)], condicoes: [{ id: 'sangrando', stacks: 1 }] }, { resumoTurno: luta({ turnoAtualIndex: 2 }) });
    it('tudo surge numa comparação, com ids e chaves únicos', () => {
        const r = novos(antes(), depois());
        expect(r.map(x => x.tipo)).toEqual(['vida', 'vez', 'escudo', 'estado', 'energia', 'acabando']);
        expect(new Set(r.map(x => x.id)).size).toBe(6);
        expect(new Set(r.map(x => x.chave)).size).toBe(6);
        expect(r[1].detalhe).toContain('Vida 10%');
    });
    it('na tela ficam perigo, destaque e o primeiro de atenção', () => {
        const r = escolherAvisos(novos(antes(), depois()), { momento: 1 });
        expect(r).toHaveLength(MAX_AVISOS);
        expect(r.map(x => x.tipo)).toEqual(['vida', 'vez', 'escudo']);
    });
    it('essencial corta estado, energia e buff', () => {
        const r = escolherAvisos(novos(antes(), depois()), { nivel: 'essencial', momento: 1 });
        expect(r.map(x => x.tipo)).toEqual(['vida', 'vez', 'escudo']);
    });
});

describe('fichas e mesas incompletas ou estranhas', () => {
    const estranhas = [null, undefined, {}, { vida: null }, { vida: {} }, { vida: { base: 'x', atual: NaN } },
        { vida: { base: M, atual: null }, poderes: {}, escudos: {}, condicoes: {}, buffsTemporarios: {}, combate: null },
        { poderes: [null, {}, { nome: 'Sem id' }], escudos: [null], condicoes: [null], buffsTemporarios: [null] }];
    it.each(estranhas.map((f, i) => [i, f]))('ficha %i não lança nem vaza NaN/undefined nos textos', (_, f) => {
        const a = fotoCompleta({ meuNome: 'Ana', minhaFicha: ficha(), resumoTurno: luta() });
        const b = fotoCompleta({ meuNome: 'Ana', minhaFicha: f, resumoTurno: luta() });
        [...novos(a, b), ...novos(b, a), ...novos(b, b)].forEach(x => expect(`${x.texto} ${x.detalhe || ''} ${x.pergunta || ''}`).not.toMatch(/NaN|undefined|null|\[object/));
        expect(novos(b, b)).toEqual([]);
    });
    it.each([[null], [{}], [{ ordem: {} , combateAtivo: true }], [{ ordem: [null, undefined], combateAtivo: true }], [{ ordem: [{}], combateAtivo: true, turnoAtualIndex: NaN }]])('resumo de turno %j', (resumo) => {
        const a = fotoCompleta({ meuNome: 'Ana', minhaFicha: ficha(), resumoTurno: resumo, personagens: null, feed: {}, isMestre: true });
        expect(a.grupo).toEqual({});
        expect(a.vezDe || null).toBeNull();
        expect(novos(a, a, { isMestre: true })).toEqual([]);
    });
});

describe('Mestre com vários NPCs; jogador sem vazamento', () => {
    const npc = (atual) => ficha({ isNPC: true, vida: { base: M, atual } });
    const resumo = luta({ ordem: [{ nome: 'Goblin' }, { nome: 'Goblin' }, { nome: 'Orc' }, { nome: 'Bia' }, { nome: 'Ana' }, { nome: 'Fantasma' }] });
    const mesa = (g, o, b = M, isMestre = true) => foto({}, { resumoTurno: resumo, isMestre, personagens: { Goblin: npc(g), Orc: npc(o), Bia: ficha(vidaEm(b)) } });
    it('nome repetido na ordem aparece uma vez só', () => {
        const r = novos(mesa(M, M), mesa(100000, M), { isMestre: true });
        expect(r.map(x => x.tipo)).toEqual(['outroVida']);
        expect(r[0].texto.match(/Goblin/g)).toHaveLength(1);
        expect(r[0].pergunta).toBe('Como está Goblin?');
    });
    it('25% exato de outro avisa; 26% não; de 25% para baixo não repete', () => {
        expect(tipos(mesa(270000, M), mesa(260000, M), { isMestre: true })).toEqual([]);
        expect(tipos(mesa(260000, M), mesa(250000, M), { isMestre: true })).toEqual(['outroVida']);
        expect(tipos(mesa(250000, M), mesa(240000, M), { isMestre: true })).toEqual([]);
    });
    it('dois caindo e um quase: um aviso de cada, sem botão para lista', () => {
        const r = novos(mesa(M, M), mesa(0, M, 100000), { isMestre: true });
        expect(r.map(x => x.tipo)).toEqual(['outroZero', 'outroVida']);
        const dois = novos(mesa(M, M), mesa(100000, 200000), { isMestre: true })[0];
        expect(dois.texto).toContain('Goblin e Orc');
        expect(dois.pergunta).toBeUndefined();
    });
    it('todos os NPCs e um aliado caindo juntos: zero do aliado + fim', () => {
        const r = novos(mesa(1, 1), mesa(0, 0, 0), { isMestre: true });
        expect(r.map(x => x.tipo)).toEqual(['outroZero', 'todosCairam']);
        expect(r[0].texto).toContain('Bia');
        expect(r[0].texto).not.toMatch(/Goblin|Orc/);
    });
    it('fora de combate o Mestre não recebe nada dos outros', () => {
        const f = (v) => foto({}, { ...PAZ, isMestre: true, personagens: { Goblin: npc(v) } });
        expect(f(0).grupo).toEqual({});
        expect(tipos(f(M), f(0), { isMestre: true })).toEqual([]);
    });
    it('jogador: nenhum dado, nome ou sorte de outro, em nenhum aviso', () => {
        const a = mesa(M, M, M, false);
        const b = foto({}, { resumoTurno: { ...resumo, turnoAtualIndex: 4 }, personagens: { Goblin: npc(0), Orc: npc(1), Bia: ficha(vidaEm(0)) }, feed: Array(3).fill({ nome: 'Bia', acertouAlvo: false }) });
        expect(b.grupo).toEqual({});
        const r = novos(a, b);
        expect(r.map(x => x.tipo)).toEqual(['vez']);
        expect(r.map(x => `${x.texto} ${x.detalhe || ''} ${x.pergunta || ''}`).join(' ')).not.toMatch(/Goblin|Orc|Bia|Fantasma/); // a chave é interna
    });
    it('foto de Mestre comparada como jogador não solta aviso da mesa', () => {
        expect(tipos(mesa(M, M), mesa(0, 0, 0), { isMestre: false })).toEqual([]);
    });
});

describe('sequência nos dados: 3, 6, 9', () => {
    const meu = (ok) => ({ nome: 'Ana', acertouAlvo: ok });
    const rodar = (feed, ok) => {
        const avisos = [];
        let antes = foto({}, { feed: [] });
        for (let i = 1; i <= feed.length; i++) {
            const agora = foto({}, { feed: feed.slice(0, i) });
            novos(antes, agora).filter(x => x.tipo === (ok ? 'sorte' : 'azar')).forEach(x => avisos.push(Number(x.chave.split('|')[1])));
            antes = agora;
        }
        return avisos;
    };
    it.each([[false], [true]])('só eu no feed (acertou=%s)', (ok) => expect(rodar(Array(10).fill(meu(ok)), ok)).toEqual([3, 6, 9]));
    it('um resultado contrário reinicia a conta', () => {
        expect(rodar([meu(false), meu(false), meu(true), meu(false), meu(false), meu(false)], false)).toEqual([3]);
    });
    it('na mesa cheia (2 eventos de outros entre os meus) ainda conta 3 e 6', () => {
        const feed = Array.from({ length: 6 }, () => [{ nome: 'Bia', acertouAlvo: true }, { nome: 'Kage', texto: 'x' }, meu(false)]).flat();
        expect(rodar(feed, false)).toEqual([3, 6]);
    });
    it('na mesa cheia (5 eventos de outros entre os meus) três erros seguidos são avisados', () => {
        const feed = Array.from({ length: 3 }, () => [...Array(5).fill({ nome: 'Bia', acertouAlvo: true }), meu(false)]).flat();
        expect(rodar(feed, false)).toEqual([3]);
    });
});

const DADOS = (nome, energia) => ({ nome, energia, n: 3 });
const todasAsFalas = (persona, tom, dados = DADOS('NOME', 'Mana')) => Object.keys(FALAS_AVISOS).flatMap(tipo => {
    const pool = (persona === 'bb' && tom !== 'perigo' && FALAS_AVISOS[tipo].bb) || FALAS_AVISOS[tipo][tom] || FALAS_AVISOS[tipo].jogador || FALAS_AVISOS[tipo].mestre;
    return pool.map((_, i) => ({ tipo, t: fraseDoAviso(tipo, tom, { persona, pct: 12, dados, sorteio: (i + 0.5) / pool.length }) }));
});
// Avisos da mesa só saem para o Mestre (tom criador ou mestre).
const DA_MESA = ['outroVida', 'outroZero', 'todosCairam'];

describe('falas: tratamento e concordância', () => {
    it.each(['criador', 'mestre', 'jogador', 'perigo'])('tom %s: sem marcador e sem tratamento trocado', (tom) => {
        todasAsFalas('sexta', tom).filter(x => !(DA_MESA.includes(x.tipo) && !['criador', 'mestre'].includes(tom))).forEach(({ tipo, t }) => {
            const onde = `${tipo}/${tom}: ${t}`;
            expect(t, onde).not.toMatch(/[{}]|undefined/);
            expect(t, onde).not.toMatch(/Senpai|BB-chan/);
            if (tom !== 'criador') expect(t, onde).not.toMatch(/\bchefe\b/i);
            if (tom !== 'mestre') expect(t, onde).not.toMatch(/, Mestre\b/);
        });
    });
    it.each(['criador', 'mestre'])('BB (tom %s), nos avisos que saem fora do perigo: nunca "chefe" nem ", Mestre"', (tom) => {
        todasAsFalas('bb', tom).filter(x => x.tipo !== 'zero').forEach(({ tipo, t }) => expect(t, `${tipo}: ${t}`).not.toMatch(/\bchefe\b|, Mestre\b/i));
    });
    it('no singular a fala leva o nome e não sobra marcador', () => {
        ['criador', 'mestre', 'jogador', 'perigo'].forEach(tom => todasAsFalas('sexta', tom, DADOS('Fênix', 'Aura')).forEach(({ t }) => expect(t).not.toMatch(/[{}]/)));
    });
    it('no plural ({nome} é lista) nenhuma fala concorda no singular com ele', () => {
        const erradas = new Set();
        ['sexta', 'bb'].forEach(persona => ['criador', 'mestre', 'jogador', 'perigo'].forEach(tom => todasAsFalas(persona, tom, DADOS('Fênix e Lobo', 'Mana')).forEach(({ t }) => {
            if (/Fênix e Lobo:? (apaga|desliga|caiu|acaba|pronto|de volta)\b|Pronto de novo, Mestre: Fênix e Lobo/.test(t)) erradas.add(t);
        })));
        expect([...erradas]).toEqual([]);
    });
    it('falado: nenhum emoji sobra em nenhuma fala', () => {
        ['sexta', 'bb'].forEach(persona => ['criador', 'mestre', 'jogador', 'perigo'].forEach(tom => todasAsFalas(persona, tom).forEach(({ t }) => {
            expect(textoFaladoDoAviso(t), t).not.toMatch(/[\p{Extended_Pictographic}\u200d]/u);
        })));
    });
});

describe('falas das ordens (comentario)', () => {
    const TIPOS = ['ordemLigar', 'ordemEquipar', 'ordemDano', 'ordemCura', 'ordemEnergia', 'ordemEstado', 'ordemTurno', 'desfeito', 'desistiu'];
    const casos = TIPOS.flatMap(t => [['criador', 'sexta'], ['mestre', 'sexta'], ['jogador', 'sexta'], ['mestre', 'bb'], ['criador', 'bb']].map(([tom, p]) => [t, tom, p]));
    it.each(casos)('%s / %s / %s', (tipo, tom, persona) => {
        const ditas = [0, 0.1, 0.2, 0.3, 0.4, 0.49].map(s => comentario(tipo, { tom, persona, sorteio: s }));
        ditas.forEach((t) => {
            expect(t.length).toBeGreaterThan(3);
            expect(t).not.toMatch(/[{}]|undefined/);
            if (persona === 'bb') { expect(t).not.toMatch(/\bchefe\b|Mestre/i); }
            else {
                expect(t).not.toMatch(/Senpai/);
                if (tom !== 'criador') expect(t).not.toMatch(/\bchefe\b/i);
                if (tom !== 'mestre') expect(t).not.toMatch(/Mestre/);
            }
        });
        expect(comentario(tipo, { tom, persona, sorteio: 0.5 })).toBe('');
    });
    it.each(TIPOS)('%s: no perigo ela fica calada', (tipo) => expect(comentario(tipo, { tom: 'perigo', sorteio: 0 })).toBe(''));
});

describe('pedidoDeAvisos não pega conversa', () => {
    it.each([
        'avisa o Bruno que cheguei', 'me avisa quando for minha vez', 'me avise se o Kage cair', 'avisa a mesa que vou sair',
        'não precisa', 'não precisa confirmar', 'não precisa mais', 'não', 'para', 'pare de falar', 'para de atacar',
        'para de me zoar', 'para de avisar o Bruno', 'não avisa o Mestre', 'não me avisou por quê?', 'sem avisos o inimigo atacou',
        'o aviso sumiu', 'quais são os avisos?', 'o que são os avisos importantes do mapa?', 'liga os avisos de incêndio na cena',
        'fala os avisos que o rei deu', 'leia o aviso na porta', 'avisa tudo que você sabe sobre o Kage', 'volta a avisar o guarda',
        'só avisa o importante para o grupo', 'me avisa só o que ele disse', 'desliga o escudo', 'desliga a voz',
        'fala em voz alta o que está escrito', 'quero um aviso de perigo na taverna', 'ele avisou que era importante', 'avisos',
        'sexta', 'sexta feira 13 é importante',
    ])('"%s"', (t) => expect(pedidoDeAvisos(t)).toBeNull());
    it.each([
        ['Sexta, para de me avisar', { nivel: 'nada' }],
        ['sexta feira, para de me avisar', { nivel: 'nada' }],
        ['Sexta-Feira, para de me avisar', { nivel: 'nada' }],
        ['BB-chan, só avisa o importante', { nivel: 'essencial' }],
        ['para de me avisar, por favor!', { nivel: 'nada' }],
        ['PODE VOLTAR A AVISAR TUDO.', { nivel: 'tudo' }],
        ['desliga os avisos', { nivel: 'nada' }],
        ['ativa os avisos', { nivel: 'tudo' }],
        ['desliga a voz dos avisos', { voz: false }],
        ['liga a voz nos avisos', { voz: true }],
    ])('"%s" é pedido', (t, esperado) => expect(pedidoDeAvisos(t)).toEqual(esperado));
});
