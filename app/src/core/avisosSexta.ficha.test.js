import { describe, it, expect } from 'vitest';
import { fotoCompleta, avisosNovos, escolherAvisos, resumoDaVez, avisoVencido, juntarAvisos, pedidoDeAvisos, ESPERA_REPETIR } from './avisosSexta.js';
import { FALAS_AVISOS } from './falasAvisosSexta.js';
import { fraseDoAviso } from './personalidadeSexta.js';

const E = { base: 100000, atual: 100000 };
const ficha = (extra = {}) => ({ vida: { base: 1000000, atual: 1000000 }, mana: { ...E }, aura: { ...E }, chakra: { ...E }, corpo: { ...E }, poderes: [], ...extra });
const luta = (extra = {}) => ({ combateAtivo: true, rodadaAtual: 1, turnoAtualIndex: 0, ordem: [{ nome: 'Kage' }, { nome: 'Bia' }, { nome: 'Ana' }], ...extra });
const foto = (extra = {}, resto = {}) => fotoCompleta({ meuNome: 'Ana', minhaFicha: ficha(extra), resumoTurno: luta(), ...resto });
const novos = (a, b, op = {}) => avisosNovos(a, b, { momento: 1, sorteio: () => 0, ...op });
const tipos = (a, b, op) => novos(a, b, op).map(x => x.tipo);
const poder = (o) => ({ id: 1, nome: 'Fênix Verde', categoria: 'forma', ativa: true, efeitos: [], ...o });

describe('minha ficha', () => {
    it('nada mudou: nada a dizer', () => expect(novos(foto(), foto())).toEqual([]));
    it('energia: só ao cruzar 20% para baixo; duas de uma vez viram um aviso', () => {
        const r = novos(foto(), foto({ mana: { base: 100000, atual: 15000 }, aura: { base: 100000, atual: 10000 } }));
        expect(r).toHaveLength(1);
        expect(r[0].texto).toContain('Mana e Aura');
        expect(r[0].texto).toContain('10%');
        expect(tipos(foto({ mana: { base: 100000, atual: 15000 } }), foto({ mana: { base: 100000, atual: 12000 } }))).toEqual([]);
        expect(tipos(foto({ mana: { base: 100000, atual: 5000 } }), foto({ mana: { base: 100000, atual: 15000 } }))).toEqual([]);
    });
    it('Poder que não vai conseguir pagar o próximo turno, com o botão que desliga; só em combate e uma vez', () => {
        const caro = poder({ custoPorTurno: { energia: 'mana', valor: 50, modo: 'percMax' } });
        const a = foto({ poderes: [caro] });
        const b = foto({ poderes: [caro], mana: { base: 100000, atual: 40000 } });
        const r = novos(a, b);
        expect(r.map(x => x.tipo)).toEqual(['vaiDesligar']);
        expect(r[0]).toMatchObject({ nivel: 'atencao', pergunta: 'Desliga Fênix Verde' });
        expect(r[0].texto).toMatch(/Mana.*Fênix Verde/);
        expect(tipos(b, b)).toEqual([]);
        const fora = { resumoTurno: { ordem: [] } };
        expect(tipos(foto({ poderes: [caro] }, fora), foto({ poderes: [caro], mana: { base: 100000, atual: 40000 } }, fora))).toEqual([]);
    });
    it('estado novo, livre de tudo e buff no último turno', () => {
        const com = foto({ condicoes: [{ id: 'sangrando', stacks: 1 }] });
        expect(novos(foto(), com)[0]).toMatchObject({ tipo: 'estado', pergunta: 'O que é Sangrando?' });
        expect(tipos(com, foto())).toEqual(['livre']);
        expect(tipos(foto(), foto({ condicoes: [{ id: 'invisivel', stacks: 1 }] }))).toEqual([]); // não é ruim
        const buff = (restantes) => foto({ buffsTemporarios: [{ id: 'b', nome: 'Bênção', restantes, efeitos: [{ atributo: 'forca', propriedade: 'base', valor: 1 }] }] });
        expect(novos(buff(2), buff(1))[0]).toMatchObject({ tipo: 'acabando' });
        expect(novos(buff(2), buff(1))[0].texto).toContain('Bênção');
        expect(tipos(foto(), buff(1))).toEqual([]); // entrou já no último turno: quem usou sabe
    });
    it('recarga pronta oferece ligar; uso direto só avisa', () => {
        const a = foto({ poderes: [poder({ ativa: false, recargaRestante: 1 })] });
        expect(novos(a, foto({ poderes: [poder({ ativa: false })] }))[0]).toMatchObject({ tipo: 'pronta', pergunta: 'Liga Fênix Verde' });
        const d = foto({ poderes: [poder({ ativa: false, uso: 'direto', recargaRestante: 1 })] });
        expect(novos(d, foto({ poderes: [poder({ ativa: false, uso: 'direto' })] }))[0].pergunta).toBeUndefined();
    });
    it('escudo, Fadiga, volta da quase morte', () => {
        expect(tipos(foto({ escudos: [{ id: 'e', nome: 'Muralha', valor: 10 }] }), foto())).toEqual(['escudo']);
        expect(tipos(foto({ combate: { fadigaExtra: 60 } }), foto({ combate: { fadigaExtra: 75 } }))).toEqual(['fadiga']);
        expect(tipos(foto({ combate: { fadigaExtra: 75 } }), foto({ combate: { fadigaExtra: 60 } }))).toEqual([]);
        expect(tipos(foto({ vida: { base: 1000000, atual: 100000 } }), foto({ vida: { base: 1000000, atual: 700000 } }))).toEqual(['recuperou']);
    });
    it('zerar a Vida avisa mesmo já estando abaixo de 10%', () => {
        const r = novos(foto({ vida: { base: 1000000, atual: 50000 } }), foto({ vida: { base: 1000000, atual: 0 } }));
        expect(r[0]).toMatchObject({ tipo: 'vida', nivel: 'perigo', tom: 'perigo' });
        expect(r[0].texto).toMatch(/zerada/);
    });
    it('sorte e azar: a cada 3 seguidos, só os meus ataques', () => {
        const erro = { nome: 'Ana', acertouAlvo: false };
        const com = (n) => foto({}, { feed: Array(n).fill(erro) });
        expect(tipos(com(2), com(3))).toEqual(['azar']);
        expect(tipos(com(3), com(4))).toEqual([]);
        expect(tipos(foto({}, { feed: [] }), foto({}, { feed: Array(3).fill({ nome: 'Bia', acertouAlvo: false }) }))).toEqual([]);
    });
});

describe('a mesa, só para o Mestre', () => {
    const p = (kage, bia = 1000000) => ({ Kage: ficha({ isNPC: true, vida: { base: 1000000, atual: kage } }), Bia: ficha({ vida: { base: 1000000, atual: bia } }) });
    const mesa = (personagens, isMestre = true) => foto({}, { personagens, isMestre });
    it('jogador nunca recebe a Vida dos outros', () => {
        expect(mesa(p(0), false).grupo).toEqual({});
        expect(tipos(mesa(p(1000000), false), mesa(p(0), false))).toEqual([]);
    });
    it('quase caindo, caiu e ninguém mais de pé', () => {
        const r = novos(mesa(p(1000000)), mesa(p(200000)), { isMestre: true });
        expect(r[0]).toMatchObject({ tipo: 'outroVida', pergunta: 'Como está Kage?', tom: 'mestre' });
        expect(r[0].texto).toMatch(/Kage.*20%/);
        expect(tipos(mesa(p(1000000)), mesa(p(1000000, 0)), { isMestre: true })).toEqual(['outroZero']);
        const fim = novos(mesa(p(200000)), mesa(p(0)), { isMestre: true });
        expect(fim.map(x => x.tipo)).toEqual(['todosCairam']);
        expect(fim[0].pergunta).toBe('Encerra o combate');
        expect(tipos(mesa(p(0)), mesa(p(0, 0)), { isMestre: true })).toEqual(['outroZero']); // não repete o "ninguém de pé"
    });
});

describe('sua vez: o resumo muda com a confiança', () => {
    const ruim = foto({ vida: { base: 1000000, atual: 400000 }, condicoes: [{ id: 'sangrando', stacks: 1 }], mana: { base: 100000, atual: 10000 } });
    it('criador e Mestre recebem tudo; jogador, só o mais urgente', () => {
        expect(resumoDaVez(ruim, 'criador')).toBe('❤️ Vida 40% · ☣️ Sangrando · 🔋 Mana 10%');
        expect(resumoDaVez(ruim, 'jogador')).toBe('❤️ Vida 40%');
        expect(resumoDaVez(foto(), 'criador')).toBe('');
    });
});

describe('de quem é a vez', () => {
    const em = (i, extra = {}) => foto({}, { resumoTurno: luta({ turnoAtualIndex: i, cenaId: 'c1', ...extra }) });
    it('alguém entrar ou sair da ordem no meio do meu turno não repete "sua vez" nem "próximo"', () => {
        const nova = { ordem: [{ nome: 'Kage' }, { nome: 'Zeca' }, { nome: 'Bia' }, { nome: 'Ana' }] };
        expect(tipos(em(2), em(3, nova))).toEqual([]);
        expect(tipos(em(1), em(2, nova))).toEqual([]);
        expect(tipos(em(1), em(2))).toEqual(['vez']);
        expect(tipos(em(0), em(1))).toEqual(['proximo']);
    });
    it('sozinho na ordem: uma vez por rodada', () => {
        const so = (rodadaAtual) => em(0, { ordem: [{ nome: 'Ana' }], rodadaAtual });
        expect(tipos(so(1), so(2))).toEqual(['vez']);
        expect(tipos(so(2), so(2))).toEqual([]);
    });
    it('o Mestre foi ver outra cena e voltou: nada de "começou" nem "sua vez"', () => {
        const outra = foto({}, { resumoTurno: { ordem: [], cenaId: 'c2' } });
        expect(tipos(outra, em(2), { isMestre: true })).toEqual([]);
        expect(tipos(outra, em(2))).toEqual(['vez']); // o jogador levado para a luta fica sabendo
    });
    it('o aviso da vez vence quando a vez passa ou o combate acaba', () => {
        const [vez] = novos(em(1), em(2));
        expect([em(2), em(0), foto({}, { resumoTurno: { ordem: [] } })].map(f => avisoVencido(vez, f))).toEqual([false, true, true]);
    });
});

describe('falas', () => {
    it('todo tipo tem fala para todos os tons, sem marcador sobrando', () => {
        Object.keys(FALAS_AVISOS).forEach(tipo => ['criador', 'mestre', 'jogador', 'perigo'].forEach(tom => ['sexta', 'bb'].forEach((persona) => {
            for (let s = 0; s < 1; s += 0.2) {
                const t = fraseDoAviso(tipo, tom, { persona, pct: 12, sorteio: s, dados: { nome: 'NOME', energia: 'Mana', n: 3 } });
                expect(t.length, `${tipo}/${tom}`).toBeGreaterThan(5);
                expect(t).not.toMatch(/[{}]|undefined/);
            }
        })));
    });
    it('a BB fala do jeito dela com o Mestre, menos no perigo', () => {
        expect(fraseDoAviso('vez', 'mestre', { persona: 'bb', sorteio: 0 })).toContain('Senpai');
        expect(fraseDoAviso('vez', 'perigo', { persona: 'bb', sorteio: 0 })).not.toContain('Senpai');
    });
    it('não repete a fala enquanto houver outra, mesmo com número diferente', () => {
        const a = fraseDoAviso('vida', 'jogador', { pct: 45, sorteio: 0 });
        const b = fraseDoAviso('vida', 'jogador', { pct: 30, sorteio: 0, recentes: [a] });
        expect(b.replace('30', '45')).not.toBe(a);
        expect(fraseDoAviso('livre', 'mestre', { recentes: ['🧼 Livre de tudo, Mestre.'] })).toBe('🧼 Livre de tudo, Mestre.');
    });
});

describe('o que chega à tela', () => {
    const av = (tipo, nivel, chave = tipo) => ({ id: tipo, tipo, nivel, chave });
    it('no máximo 3, ficam os importantes na ordem em que surgiram', () => {
        const l = [av('sorte', 'info'), av('vida', 'perigo'), av('pronta', 'info'), av('vez', 'destaque'), av('energia', 'atencao')];
        expect(escolherAvisos(l, { momento: 1 }).map(a => a.tipo)).toEqual(['vida', 'vez', 'energia']);
    });
    it('essencial, nada e o intervalo para repetir', () => {
        const l = [av('sorte', 'info'), av('vida', 'perigo')];
        expect(escolherAvisos(l, { nivel: 'essencial' }).map(a => a.tipo)).toEqual(['vida']);
        expect(escolherAvisos(l, { nivel: 'nada' })).toEqual([]);
        const vistos = new Map();
        expect(escolherAvisos(l, { vistos, momento: 1000 })).toHaveLength(2);
        expect(escolherAvisos(l, { vistos, momento: 2000 })).toHaveLength(0);
        expect(escolherAvisos(l, { vistos, momento: 1000 + ESPERA_REPETIR })).toHaveLength(2);
    });
    it('três avisos leves não tiram da tela o de perigo', () => {
        const l = juntarAvisos([av('vida', 'perigo'), av('livre', 'info')], [av('sorte', 'info'), av('pronta', 'info')]);
        expect(l.map(a => a.tipo)).toEqual(['vida', 'sorte', 'pronta']);
    });
    it('pedidos por texto', () => {
        expect(['para de me avisar', 'Sexta, só avisa o importante', 'volta a me avisar', 'fala os avisos em voz alta', 'não fala os avisos'].map(pedidoDeAvisos))
            .toEqual([{ nivel: 'nada' }, { nivel: 'essencial' }, { nivel: 'tudo' }, { voz: true }, { voz: false }]);
        expect(['Sexta-Feira, desliga os avisos', 'para com os avisos', 'não precisa me avisar mais', 'não precisa mais me avisar'].map(pedidoDeAvisos)).toEqual(Array(4).fill({ nivel: 'nada' }));
        expect(['não precisa avisar', 'não avisa', 'não me avisa', 'não precisa me avisar'].map(pedidoDeAvisos)).toEqual(Array(4).fill(null)); // resposta de conversa
        expect(['avisa o Bruno que cheguei', 'não precisa', 'me avisa quando ele chegar', 'sem avisos prévios ele atacou', ''].map(pedidoDeAvisos)).toEqual([null, null, null, null, null]);
    });
});
