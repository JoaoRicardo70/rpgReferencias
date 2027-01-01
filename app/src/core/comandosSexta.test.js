import { describe, it, expect } from 'vitest';
import { entenderComando, respostaDaConfirmacao, comandoPendente } from './comandosSexta.js';
import { mudancasDaFicha, desfazerMudancas, camposDasMudancas, paraDesfazer } from './mudancasDaFicha.js';

const ficha = { poderes: [{ id: 1, nome: 'Fênix Verde' }, { id: 2, nome: 'Fênix Azul' }, { id: 3, nome: 'Terra e Mar', ativa: true }, { id: 4, nome: 'Fúria do Dragão' }], inventario: [{ id: 5, nome: 'Kusanagi', tipo: 'arma' }], ataquesElementais: [{ id: 6, nome: 'Bola Ardente' }] };
const personagens = { Bruno: { poderes: [{ id: 9, nome: 'Sombra Real' }] }, Kage: { poderes: [{ id: 8, nome: 'Modo Kage', ativa: true }] }, 'João Silva': {} };
const ler = (t, extra = {}) => entenderComando(t, { ficha, personagens, nomes: ['Natsu', 'Bruno', 'Kage', 'João Silva'], meuNome: 'Natsu', isMestre: true, semIA: true, ...extra });
const curto = (t, extra) => { const r = ler(t, extra); return r && r.ordens ? r.ordens.map(({ op, alvo, nome, energia, qtd, sinal, estados, ids, elemento }) => [op, alvo, nome || energia || (estados && estados.map(e => [e.id, e.stacks, e.duracao || 0])) || ids || elemento, qtd && (qtd.perc !== undefined ? `${qtd.perc}%` : qtd.valor), sinal].filter(x => x !== undefined)) : r; };

describe('entenderComando', () => {
    it.each([
        ['liga a Fênix Verde', [['ligar', 'Natsu', 'Fênix Verde']]], ['liga Fênix Verde e Fênix Azul', [['ligar', 'Natsu', 'Fênix Verde'], ['ligar', 'Natsu', 'Fênix Azul']]], ['desliga Terra e Mar', [['desligar', 'Natsu', 'Terra e Mar']]],
        ['ativa a Fúria do Dragão', [['ligar', 'Natsu', 'Fúria do Dragão']]], ['liga a Fênix Verde e equipa a Kusanagi', [['ligar', 'Natsu', 'Fênix Verde'], ['equipar', 'Natsu', 'Kusanagi']]], ['desliga o Modo Kage do Kage', [['desligar', 'Kage', 'Modo Kage']]],
        ['gasta 10% de mana', [['energia', 'Natsu', 'mana', '10%', -1]]], ['gasta metade da aura', [['energia', 'Natsu', 'aura', '50%', -1]]], ['enche minha mana', [['energia', 'Natsu', 'mana', '100%', 1]]], ['gasta 10% de mana do Kage', [['energia', 'Kage', 'mana', '10%', -1]]],
        ['tomei 1.500 de dano de fogo', [['dano', 'Natsu', 'Fogo', 1500]]], ['tomei 1,5 milhão de dano', [['dano', 'Natsu', 1500000]]], ['levei 2 mil', [['dano', 'Natsu', 2000]]], ['perdi 20% da vida', [['dano', 'Natsu', '20%']]],
        ['dá 300 de dano no Bruno e no Kage', [['dano', 'Bruno', 300], ['dano', 'Kage', 300]]], ['dá 300 de dano verdadeiro no João', [['dano', 'João Silva', 300]]], ['me cura em 20%', [['cura', 'Natsu', '20%']]], ['cura o Bruno em 500', [['cura', 'Bruno', 500]]],
        ['põe sangrando no Bruno e queimado no Kage', [['estado', 'Bruno', [['sangrando', 1, 0]]], ['estado', 'Kage', [['queimado', 1, 0]]]]], ['deixa o Bruno cego por 3 turnos', [['estado', 'Bruno', [['cego', 1, 3]]]]], ['estou sangrando', [['estado', 'Natsu', [['sangrando', 1, 0]]]]],
        ['tira o sangrando do Bruno', [['tirarEstado', 'Bruno', ['sangrando']]]], ['limpa meus estados', [['tirarEstado', 'Natsu', 'todos']]], ['sexta, passa o turno por favor', [['turno']]], ['passo a vez', [['turno']]], ['fim do combate', [['encerrarCombate']]], ['bota veneno no Kage', [['estado', 'Kage', [['envenenado', 1, 0]]]]], ['tira o sangramento do Kage', [['tirarEstado', 'Kage', ['sangrando']]]], ['tomei 500 de dano e perdi 10% de mana', [['dano', 'Natsu', 500], ['energia', 'Natsu', 'mana', '10%', -1]]],
    ])('%s', (t, r) => expect(curto(t)).toEqual(r));
    it.each(['recebi 500', 'tira 300 de vida', 'coloca neve no mapa', 'põe música', 'deixa o Bruno em paz', 'mais forte', 'bota fé', 'me dá uma dica', 'usa a Bola Ardente no Kage', 'guarda na memória: o rei morreu', 'estou bem', 'estou cansado de jogar', 'aumenta a cura', 'liga a Fênix Verde?', 'quanto de mana eu tenho', 'crie uma forma que liga a Fênix', 'eu ganhei a luta', 'liga pra mim depois', 'liga o mapa', 'tira uma dúvida', 'tira a kusanagi da história', 'estou com medo'])('"%s" não é ordem', (t) => expect(ler(t)).toBeNull());
    it('nome que serve para dois: pergunta qual', () => expect(ler('liga a fênix')).toEqual({ aviso: 'Qual deles?', opcoes: ['Liga Fênix Verde', 'Liga Fênix Azul'] }));
    it('não achou: avisa sem a IA; com a IA, deixa para ela', () => { expect(ler('liga o Foguete').aviso).toContain('Foguete'.toLowerCase()); expect(ler('liga o Foguete', { semIA: false })).toBeNull(); });
    it.each(['tira 300 de vida do Kage', 'cura o Bruno em 500', 'desliga o Modo Kage do Kage', 'põe sangrando no Bruno', 'gasta 10% de mana do Kage', 'tomei 500 de dano e dá 300 de dano no Kage'])('jogador: "%s" é recusado', (t) => expect(ler(t, { isMestre: false }).aviso).toContain('só o Mestre'));
    it('verbo de conversa só vale com o nome exato e algo a mudar', () => {
        const f = { poderes: [{ id: 1, nome: 'Fogo' }, { id: 2, nome: 'Guarda de Ferro' }, { id: 3, nome: 'Modo Sábio', ativa: true }], inventario: [] };
        expect(ler('sai do fogo', { ficha: f })).toBeNull();
        expect(ler('entra na guarda', { ficha: f })).toBeNull();
        expect(curto('sai do Modo Sábio', { ficha: f })).toEqual([['desligar', 'Natsu', 'Modo Sábio']]);
        expect(curto('entra na guarda de ferro', { ficha: f })).toEqual([['ligar', 'Natsu', 'Guarda de Ferro']]);
        expect(ler('ativa o modo', { ficha: { poderes: [{ id: 3, nome: 'Modo Sábio' }] } }).duvida).toBe(true);
        expect(ler('tô cego').duvida).toBe(true);
        expect(ler('liga a Fênix Verde').duvida).toBeUndefined();
        expect(ler('desativa a confirmação')).toEqual({ meta: 'confirmarOff' });
    });
    it('desfazer e a preferência de confirmar', () => { expect(ler('↩️ Desfazer')).toEqual({ meta: 'desfazer' }); expect(ler('não precisa confirmar')).toEqual({ meta: 'confirmarOff' }); expect(ler('volta a confirmar')).toEqual({ meta: 'confirmarOn' }); });
});

describe('confirmação', () => {
    it('sim, não e outro assunto', () => expect(['✅ Confirmar', 'sim', 'pode', 'Cancelar', 'não', 'quanto de vida eu tenho'].map(respostaDaConfirmacao)).toEqual([true, true, true, false, false, null]));
    it('formas naturais; com mais alguma coisa na frase, é outro assunto', () => {
        expect(['sim, pode', 'pode sim', 'isso aí', 'faz isso', 'sim por favor', 'manda bala', 'pode mandar'].map(respostaDaConfirmacao)).toEqual(Array(7).fill(true));
        expect(['não, cancela', 'deixa pra lá', 'nao nao', 'cancela isso', 'pode cancelar', 'não precisa'].map(respostaDaConfirmacao)).toEqual(Array(6).fill(false));
        expect(['sim, mas com a azul', 'não, pode fazer', 'para de ligar a música', 'vai chover', 'faz uma técnica'].map(respostaDaConfirmacao)).toEqual(Array(5).fill(null));
    });
    it('vale só para a última mensagem dela e por 5 minutos', () => {
        const m = { role: 'ai', comando: { ordens: [{ op: 'turno' }], em: 1000 } };
        expect(comandoPendente([m], 2000)).toBe(m.comando);
        expect(comandoPendente([m], 1000 + 6 * 60000)).toBeNull();
        expect(comandoPendente([m, { role: 'user', texto: 'x' }, { role: 'ai', texto: 'y' }], 2000)).toBeNull();
    });
});

describe('mudancasDaFicha', () => {
    const antes = { vida: { atual: 10 }, poderes: [{ id: 1, ativa: false }, { id: 2, ativa: true }], condicoes: [] };
    const depois = { vida: { atual: 7 }, poderes: [{ id: 1, ativa: true }, { id: 2, ativa: true }], condicoes: [{ id: 'x' }] };
    it('campo a campo; lista de tamanho diferente é um valor só', () => expect(camposDasMudancas(mudancasDaFicha(antes, depois))).toEqual({ 'vida/atual': 7, 'poderes/0/ativa': true, condicoes: [{ id: 'x' }] }));
    it('desfaz; número que mudou depois volta pela diferença; item que saiu do lugar fica', () => {
        const m = paraDesfazer(antes, depois, mudancasDaFicha(antes, depois));
        const f = JSON.parse(JSON.stringify(depois));
        expect(desfazerMudancas(f, m)).toEqual({ voltaram: 3, ficaram: 0 });
        expect(f).toEqual(antes);
        const g = JSON.parse(JSON.stringify(depois)); g.vida.atual = 5; g.poderes.reverse();
        expect(desfazerMudancas(g, m)).toEqual({ voltaram: 2, ficaram: 1 });
        expect(g.vida.atual).toBe(8);
        expect(g.poderes.map(p => p.ativa)).toEqual([true, true]);
    });
    it('máximo que encolheu e um golpe no meio: a diferença é em pontos, sem zerar', () => {
        const teto = (f) => (f.inventario[0].equipado ? 200 : 100);
        const a = { vida: { atual: 180 }, inventario: [{ id: 1, equipado: true }] };
        const d = { vida: { atual: 100 }, inventario: [{ id: 1, equipado: false }] };
        const f = { vida: { atual: 10 }, inventario: [{ id: 1, equipado: false }] };
        desfazerMudancas(f, paraDesfazer(a, d, mudancasDaFicha(a, d), () => 0), teto);
        expect(f).toEqual({ vida: { atual: 90 }, inventario: [{ id: 1, equipado: true }] });
        const a2 = { vida: { atual: 100 }, inventario: [{ id: 1, equipado: false }] };
        const d2 = { vida: { atual: 100 }, inventario: [{ id: 1, equipado: true }] };
        const g = { vida: { atual: 200 }, inventario: [{ id: 1, equipado: true }] };
        desfazerMudancas(g, paraDesfazer(a2, d2, mudancasDaFicha(a2, d2), () => 0), teto);
        expect(g.vida.atual).toBe(100);
    });
    it('notação da energia mudou (outra potência de 10): o gasto de depois volta na notação de antes', () => {
        const escala = (f) => (f.p ? 1 : 0);
        const a = { mana: { atual: 1000 }, p: false }; const d = { mana: { atual: 100 }, p: true };
        const f = { mana: { atual: 60 }, p: true };
        desfazerMudancas(f, paraDesfazer(a, d, mudancasDaFicha(a, d), escala), () => 1000);
        expect(f.mana.atual).toBe(600);
    });
    it('energia recarregada por outro caminho: desfazer não passa do máximo', () => {
        const a = { mana: { atual: 1000 } }; const d = { mana: { atual: 0 } }; const f = { mana: { atual: 900 } };
        desfazerMudancas(f, paraDesfazer(a, d, mudancasDaFicha(a, d)), () => 1000);
        expect(f.mana.atual).toBe(1000);
    });
    it('estado e prazo voltam juntos, mesmo com outro estado no meio', () => {
        const a = {}; const d = { condicoes: [{ id: 'sangrando', stacks: 1 }], duracaoEstados: { sangrando: 2 } };
        const m = paraDesfazer(a, d, mudancasDaFicha(a, d));
        const f = { condicoes: [{ id: 'sangrando', stacks: 1 }, { id: 'queimado', stacks: 1 }], duracaoEstados: { sangrando: 1 } };
        expect(desfazerMudancas(f, m)).toEqual({ voltaram: 1, ficaram: 0 });
        expect(f).toEqual({ condicoes: [{ id: 'queimado', stacks: 1 }] });
        const g = { condicoes: [{ id: 'sangrando', stacks: 3 }], duracaoEstados: { sangrando: 1 } };
        expect(desfazerMudancas(g, m).ficaram).toBe(1);
        expect(g.duracaoEstados).toEqual({ sangrando: 1 });
    });
});
