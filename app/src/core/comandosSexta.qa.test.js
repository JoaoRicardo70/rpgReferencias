import { describe, it, expect } from 'vitest';
import { entenderComando, respostaDaConfirmacao, comandoPendente } from './comandosSexta.js';

const ficha = {
    poderes: [{ id: 1, nome: 'Fênix Verde', categoria: 'forma' }, { id: 2, nome: 'Fênix Azul' }, { id: 3, nome: 'Terra e Mar', ativa: true }, { id: 4, nome: 'Fúria do Dragão' }, { id: 7, nome: 'Modo Sábio', ativa: true }, { id: 8, nome: 'Passo das Sombras' }, { id: 10, nome: 'Chamas do Inferno' }, { id: 11, nome: 'Escudo de Gelo' }, { id: 15, nome: 'Forma do Dragão', categoria: 'forma', ativa: true }],
    inventario: [{ id: 5, nome: 'Kusanagi', tipo: 'arma' }, { id: 12, nome: 'Espada de João da Silva', tipo: 'arma' }, { id: 13, nome: 'Armadura de Ossos', tipo: 'armadura', equipado: true }, { id: 16, nome: 'Arma de Pedra', tipo: 'arma', equipado: true }],
    ataquesElementais: [{ id: 6, nome: 'Bola Ardente' }, { id: 14, nome: 'Lança de Raio' }],
};
const personagens = { Bruno: { poderes: [{ id: 9, nome: 'Sombra Real' }] }, Kage: { poderes: [{ id: 8, nome: 'Modo Kage', ativa: true }] }, 'João da Silva': {}, 'Maria Clara': {} };
const ler = (t, extra = {}) => entenderComando(t, { ficha, personagens, nomes: ['Natsu', 'Bruno', 'Kage', 'João da Silva', 'Maria Clara'], meuNome: 'Natsu', isMestre: true, semIA: true, ...extra });
const curto = (t, extra) => {
    const r = ler(t, extra);
    if (!r || !r.ordens) return r;
    return r.ordens.map(({ op, alvo, nome, energia, qtd, sinal, estados, ids, elemento, direto, recebido, verdadeiro, so }) => [
        op, alvo, nome || energia || (estados && estados.map(e => [e.id, e.stacks, e.duracao || 0])) || ids || so,
        qtd && (qtd.perc !== undefined ? `${qtd.perc}%` : qtd.valor), sinal, elemento, direto && 'direto', recebido && 'recebido', verdadeiro && 'verdadeiro',
    ].filter(x => x !== undefined && x !== false));
};
const N = 'Natsu';

describe('frases de mesa: ligar, desligar, equipar', () => {
    it.each([
        ['liga a fenix verde', [['ligar', N, 'Fênix Verde']]],
        ['LIGA A FÊNIX VERDE', [['ligar', N, 'Fênix Verde']]],
        ['Liga Fenix Verde!', [['ligar', N, 'Fênix Verde']]],
        ['sexta, liga a fênix verde', [['ligar', N, 'Fênix Verde']]],
        ['liga a fenix verde por favor', [['ligar', N, 'Fênix Verde']]],
        ['ativa terra e mar', [['ligar', N, 'Terra e Mar']]],
        ['desliga terra e mar', [['desligar', N, 'Terra e Mar']]],
        ['desativa o modo sabio', [['desligar', N, 'Modo Sábio']]],
        ['sai do modo sabio', [['desligar', N, 'Modo Sábio']]],
        ['liga a furia do dragao', [['ligar', N, 'Fúria do Dragão']]],
        ['aciona o passo das sombras', [['ligar', N, 'Passo das Sombras']]],
        ['ativar chamas do inferno', [['ligar', N, 'Chamas do Inferno']]],
        ['liga o escudo de gelo', [['ligar', N, 'Escudo de Gelo']]],
        ['equipa kusanagi', [['equipar', N, 'Kusanagi']]],
        ['saca a kusanagi', [['equipar', N, 'Kusanagi']]],
        ['empunha a espada de joao da silva', [['equipar', N, 'Espada de João da Silva']]],
        ['guarda armadura de ossos', [['guardar', N, 'Armadura de Ossos']]],
        ['prepara a bola ardente', [['equipar', N, 'Bola Ardente']]],
        ['equipa a lança de raio', [['equipar', N, 'Lança de Raio']]],
        ['desliga tudo', [['desligarTudo', N]]],
        ['desliga todas as formas', [['desligarTudo', N, 'formas']]],
        ['desliga tudo do kage', [['desligarTudo', 'Kage']]],
        ['liga a sombra real do bruno', [['ligar', 'Bruno', 'Sombra Real']]],
        ['liga a fenix verde, a fenix azul e a furia do dragao', [['ligar', N, 'Fênix Verde'], ['ligar', N, 'Fênix Azul'], ['ligar', N, 'Fúria do Dragão']]],
    ])('%s', (t, r) => expect(curto(t)).toEqual(r));

    // O nome exato do item, com artigo, e o nome começa por "armadura de" / "arma de" / "forma do".
    it.each([
        ['guarda a armadura de ossos', [['guardar', N, 'Armadura de Ossos']]],
        ['guarda a arma de pedra', [['guardar', N, 'Arma de Pedra']]],
        ['sai da forma do dragao', [['desligar', N, 'Forma do Dragão']]],
    ])('nome exato com artigo: %s', (t, r) => expect(curto(t)).toEqual(r));
});

describe('frases de mesa: energia', () => {
    it.each([
        ['gasta 10 por cento de mana', 'mana', '10%', -1],
        ['gasta 10 % de mana', 'mana', '10%', -1],
        ['gasta 1.5k de mana', 'mana', 1500, -1],
        ['gasta 1,5 mil de mana', 'mana', 1500, -1],
        ['gasta 1.5 k de mana', 'mana', 1500, -1],
        ['gasta 2,5 mi de aura', 'aura', 2500000, -1],
        ['gasta 500 de chakra', 'chakra', 500, -1],
        ['gasta 200 mana', 'mana', 200, -1],
        ['gastei 200 de corpo', 'corpo', 200, -1],
        ['consumi 1k de mana', 'mana', 1000, -1],
        ['paguei 3 mil de aura', 'aura', 3000, -1],
        ['gasta toda a mana', 'mana', '100%', -1],
        ['recupera 30% do chakra', 'chakra', '30%', 1],
        ['recupera toda a mana', 'mana', '100%', 1],
        ['restaura 2,5k de chakra', 'chakra', 2500, 1],
        ['enche a aura', 'aura', '100%', 1],
    ])('%s', (t, energia, qtd, sinal) => expect(curto(t)).toEqual([['energia', N, energia, qtd, sinal]]));
    it.each([
        ['recupera metade da mana do bruno', 'Bruno', '50%', 1],
        ['gasta 10% de mana do joão da silva', 'João da Silva', '10%', -1],
        ['gasta 10% de mana da maria clara', 'Maria Clara', '10%', -1],
    ])('%s', (t, quem, qtd, sinal) => expect(curto(t)).toEqual([['energia', quem, 'mana', qtd, sinal]]));
    it.each(['gasta 0 de mana', 'gasta -10 de mana', 'usa 200 de mana', 'gasta mana'])('"%s" não vira ordem', (t) => expect(ler(t)).toBeNull());
});

describe('frases de mesa: dano e cura', () => {
    it.each([
        ['tomei 1.5k de dano', [['dano', N, 1500, 'recebido']]],
        ['tomei 2,5 mi de dano', [['dano', N, 2500000, 'recebido']]],
        ['TOMEI 500 DE DANO', [['dano', N, 500, 'recebido']]],
        ['tomo 300 de dano', [['dano', N, 300, 'recebido']]],
        ['eu recebi 300 de dano', [['dano', N, 300, 'recebido']]],
        ['levei 500 de dano de gelo', [['dano', N, 500, 'Gelo', 'recebido']]],
        ['sofri 30% de dano', [['dano', N, '30%', 'recebido']]],
        ['tomei 500 de dano verdadeiro', [['dano', N, 500, 'recebido', 'verdadeiro']]],
        ['levei 3 milhões de dano', [['dano', N, 3000000, 'recebido']]],
        ['tomei 1 bilhão de dano', [['dano', N, 1000000000, 'recebido']]],
        ['perdi 2,5k de vida', [['dano', N, 2500, 'direto']]],
        ['perdi 1.000.000 de vida', [['dano', N, 1000000, 'direto']]],
        ['perdi metade da vida', [['dano', N, '50%', 'direto']]],
        ['tira 300 de vida do joao da silva', [['dano', 'João da Silva', 300, 'direto']]],
        ['tira 20% da vida do kage', [['dano', 'Kage', '20%', 'direto']]],
        ['da 1k de dano no bruno', [['dano', 'Bruno', 1000]]],
        ['dá 2,5 mi de dano de fogo no kage', [['dano', 'Kage', 2500000, 'Fogo']]],
        ['causa 500 de dano no joão', [['dano', 'João da Silva', 500]]],
        ['manda 300 de dano no kage de raio', [['dano', 'Kage', 300, 'Raio']]],
        ['aplica 300 de dano no bruno e na maria clara', [['dano', 'Bruno', 300], ['dano', 'Maria Clara', 300]]],
        ['cura o joao da silva em 1.5k', [['cura', 'João da Silva', 1500]]],
        ['cura 500 no bruno e no kage', [['cura', 'Bruno', 500], ['cura', 'Kage', 500]]],
        ['cura a maria clara em 50%', [['cura', 'Maria Clara', '50%']]],
        ['me cura em 2,5 mi', [['cura', N, 2500000]]],
        ['curei 300', [['cura', N, 300]]],
        ['recupera 300 de vida', [['cura', N, 300, 'direto']]],
        ['ganhei 20% de vida', [['cura', N, '20%', 'direto']]],
        ['enche a vida do bruno', [['cura', 'Bruno', '100%', 'direto']]],
        ['recupera a vida do kage em 30%', [['cura', 'Kage', '30%', 'direto']]],
    ])('%s', (t, r) => expect(curto(t)).toEqual(r));
    it('número solto é duvidoso (pede confirmação)', () => {
        expect(ler('levei 500').duvida).toBe(true);
        expect(ler('tomei 500').duvida).toBe(true);
        expect(ler('tomei 500 de dano').duvida).toBeUndefined();
    });
});

describe('frases de mesa: estados, turno, combate e metacomandos', () => {
    it.each([
        ['to queimado', [['estado', N, [['queimado', 1, 0]]]]],
        ['tô cego por 2 turnos', [['estado', N, [['cego', 1, 2]]]]],
        ['estou envenenado', [['estado', N, [['envenenado', 1, 0]]]]],
        ['põe sangrando no joao da silva por 2 rodadas', [['estado', 'João da Silva', [['sangrando', 1, 2]]]]],
        ['poe o kage atordoado', [['estado', 'Kage', [['atordoado', 1, 0]]]]],
        ['põe envenenado no kage', [['estado', 'Kage', [['envenenado', 1, 0]]]]],
        ['coloca queimado no bruno', [['estado', 'Bruno', [['queimado', 1, 0]]]]],
        ['tira o queimado do joão', [['tirarEstado', 'João da Silva', ['queimado']]]],
        ['remove todos os estados do bruno', [['tirarEstado', 'Bruno', 'todos']]],
        ['tira os estados de mim', [['tirarEstado', N, 'todos']]],
        ['nao estou mais sangrando', [['tirarEstado', N, ['sangrando']]]],
    ])('%s', (t, r) => expect(curto(t)).toEqual(r));
    it.each([
        ['passa turno', 'turno'], ['próximo turno', 'turno'], ['fim do turno', 'turno'], ['terminei meu turno', 'turno'], ['acabei a vez', 'turno'], ['passa a vez', 'turno'], ['encerra meu turno agora', 'turno'], ['ok sexta passa o turno', 'turno'],
        ['começa a luta', 'iniciarCombate'], ['começa o combate!', 'iniciarCombate'], ['encerra o combate', 'encerrarCombate'], ['acaba com a luta', 'encerrarCombate'],
    ])('%s', (t, op) => expect(ler(t)).toEqual({ ordens: [{ op }] }));
    it.each([
        ['desfaz', 'desfazer'], ['desfaz isso', 'desfazer'], ['desfazer a última ação', 'desfazer'], ['volta atrás', 'desfazer'],
        ['para de confirmar', 'confirmarOff'], ['sem confirmação', 'confirmarOff'], ['pode pedir confirmação', 'confirmarOn'],
    ])('%s', (t, meta) => expect(ler(t)).toEqual({ meta }));
    it('várias ordens na mesma frase, na ordem falada', () => {
        expect(curto('liga terra e mar e equipa a kusanagi depois passa o turno')).toEqual([['ligar', N, 'Terra e Mar'], ['equipar', N, 'Kusanagi'], ['turno']]);
        expect(curto('gasta 10 de mana e 20 de aura')).toEqual([['energia', N, 'mana', 10, -1], ['energia', N, 'aura', 20, -1]]);
        const r = ler('tomei 500 de dano e estou sangrando');
        expect(r.ordens.map(o => o.op)).toEqual(['dano', 'estado']);
        expect(r.duvida).toBe(true);
    });
    it('sem ficha, só o Mestre manda; os metacomandos continuam valendo', () => {
        expect(ler('passa o turno', { ficha: null, isMestre: false })).toBeNull();
        expect(ler('desfaz', { ficha: null, isMestre: false })).toEqual({ meta: 'desfazer' });
        expect(ler('passa o turno', { ficha: null })).toEqual({ ordens: [{ op: 'turno' }] });
    });
    it('frase longa demais, com pergunta, quebra de linha ou JSON não é ordem', () => {
        expect(ler(`passa o turno ${'x'.repeat(220)}`)).toBeNull();
        expect(ler('passa o turno?')).toBeNull();
        expect(ler('passa o turno\nliga a fenix verde')).toBeNull();
        expect(ler('liga {"nome":"x"}')).toBeNull();
    });
});

describe('conversa, lore e criação NÃO viram ordem (com e sem IA)', () => {
    it.each([
        'a fênix verde é a ave sagrada do reino do sul', 'o bruno ligou para o rei', 'ligado nisso', 'a fúria do dragão desperta em noites de lua', 'o passo das sombras foi criado pelo bruno', 'escudo de gelo', 'fênix verde',
        'crie um poder que liga a fênix', 'crie uma forma chamada fênix dourada', 'cria um npc chamado joão da silva', 'faz um item que dá 300 de dano', 'crie um combo: soco, chute, joelhada', 'quero uma técnica que deixa o alvo sangrando',
        'uma espada que tira 300 de vida', 'o golpe dá 300 de dano no alvo', 'a técnica causa 500 de dano de fogo', 'crie um npc: Nome: Ana; Vida: 500 de dano', 'mais forte', 'deixa a fênix com alcance 10', 'aumenta o dano da fênix', 'muda o nome para fênix roxa', 'adiciona dano de fogo na bola ardente',
        'ela tomou 500 de dano ontem', 'o kage tomou 500 de dano', 'o dragão perdeu metade da vida na lore', 'o rei morreu sangrando', 'me conta a história da kusanagi', 'o que é sangrando', 'como funciona o dano de fogo', 'quanto dano eu dou', 'quanto de mana a fenix gasta',
        'eu vou ligar a fênix depois', 'acho que vou tomar dano', 'se eu tomar 500 de dano eu morro', 'não liga a fênix', 'não desliga o modo sábio', 'nao passa o turno', 'nunca gasta mana', 'ainda não tomei dano',
        'estou pensando', 'estou com fome', 'to de boa', 'tô com sono', 'estou preso no trabalho', 'estou cego de raiva', 'fiquei paralisado de medo quando vi', 'tô lento hoje', 'estou queimando de curiosidade', 'estou queimado de sol',
        'deixa o bruno falar', 'deixa pra lá', 'coloca o bruno na história', 'põe o kage como vilão', 'bota lenha na fogueira', 'aplica a regra de dano', 'tira uma dúvida', 'tira o bruno da lista', 'remove o kage do mapa', 'limpa o chat',
        'guarda esse segredo', 'larga de ser chato', 'vista essa ideia', 'prepara o cenário', 'assume que o rei é mau', 'entra na taverna', 'sai da sala', 'saca só', 'passa o sal', 'passa a bola pro bruno', 'encerra a sessão', 'termina a história', 'começa a aventura', 'inicia a campanha',
        'recupera a conversa', 'recupera a memória do bruno', 'me cura dessa dúvida', 'ganhei 500 moedas', 'ganhei 300 de experiência', 'recebi 500 de ouro', 'perdi 500 reais', 'gastei 300 de ouro', 'perdi 500 de vida social', 'tomei um café', 'levei 2 golpes', 'tomei 500 de dano de amor', 'dá 300 de ouro pro bruno', 'manda um recado para o bruno', 'desfaz o nó da trama', 'me dá um resumo',
    ])('%s', (t) => {
        expect(ler(t)).toBeNull();
        expect(ler(t, { semIA: false })).toBeNull();
    });
    it.each(['liga pra mim depois', 'ativa o som', 'liga a música', 'desliga o microfone', 'liga o mapa'])('com a IA ligada, "%s" segue para ela', (t) => expect(ler(t, { semIA: false })).toBeNull());
});

describe('confirmação: mais formas', () => {
    it.each(['Sim.', 'SIM!', 'Confirmar.', 'confirmado', 'pode fazer', 'ok', 'beleza', 'bora', 'com certeza'])('"%s" confirma', (t) => expect(respostaDaConfirmacao(t)).toBe(true));
    it.each(['Não.', 'nao', 'cancela', 'esquece', 'deixa quieto', 'negativo'])('"%s" cancela', (t) => expect(respostaDaConfirmacao(t)).toBe(false));
    it.each(['sim, e liga a azul', 'pode parar de falar', 'não sei', 'quem é o próximo', ''])('"%s" é outro assunto', (t) => expect(respostaDaConfirmacao(t)).toBeNull());
    it('validade: 4min59 vale, 5min não; recado no meio não atrapalha', () => {
        const m = { role: 'ai', comando: { ordens: [{ op: 'turno' }], em: 0 } };
        expect(comandoPendente([m, { role: 'ai', tipo: 'recado', texto: 'oi' }], 299999)).toBe(m.comando);
        expect(comandoPendente([m], 300000)).toBeNull();
    });
});
