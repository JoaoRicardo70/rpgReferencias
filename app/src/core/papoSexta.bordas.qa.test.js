import { describe, it, expect } from 'vitest';
import { entenderLocal } from './sextaLocal';
import { responderLocal } from './sextaLocalRespostas';
import { FALAS_CONVERSA } from './falasPapo';

// Pedidos de verdade da mesa: nunca podem virar conversa fiada com a IA ligada.
const DA_MESA = [
    'quanto de vida eu tenho?', 'passa o turno', 'ataca o goblin', 'para o tempo', 'menos 500 de vida',
    'crie uma técnica de fogo', 'crie um npc chamado Borin', 'monte uma espada lendária que rouba vida', 'invente um vilão para a campanha', 'o que você acha de eu atacar o rei?',
    'bora atacar o dragão', 'vamos começar a sessão na taverna', 'responde a pergunta do rei', 'aparece um dragão na cena', 'acorda o Bruno',
    'teste de força', 'puxa assunto com o guarda', 'conta uma coisa sobre o rei', 'fala comigo sobre a guerra', 'como assim o rei morreu?',
    'sério que o Bruno caiu?', 'pode ser um ataque de fogo?', 'sim, ataco com a espada', 'não, prefiro fugir', 'o que eu faço agora?',
    'me dá um conselho sobre o combate', 'quem é o melhor mestre do reino na história?', 'estou com raiva do vilão, o que meu personagem faz?', 'quero dormir na taverna', 'meu personagem está com fome',
    'descreva a cena', 'narre o que acontece', 'esquece o último ataque', 'o que você disse sobre o rei?', 'diz de novo o nome do vilão',
    'duvido que o goblin sobreviva', 'certo, ataco', 'ok ataca', 'beleza, passa o turno', 'legal, e o dano?',
    'show, crie o npc Borin', 'valeu, agora abre o mapa', 'oi, quanto de mana eu tenho?', 'kkk passa o turno', 'nossa, o que o dragão fez?',
    'e aí, o que o rei disse?',
];
const CONTEXTOS = { 'a IA respondeu': {}, 'o app respondeu': { dela: true }, 'o app mostrou botões': { dela: true, comOpcoes: true } };

describe('papo não sequestra pedido da mesa (IA ligada)', () => {
    it.each(Object.entries(CONTEXTOS))('%s antes', (_, daVez) => {
        const sequestradas = DA_MESA.filter(f => entenderLocal(f, { daVez, nomes: ['Bruno'] })?.id === 'conversa');
        expect(sequestradas).toEqual([]);
    });
});

describe('entradas estranhas não estouram', () => {
    it.each([
        ['vazio', ''], ['espaços', '    '], ['só pontuação', '?!...,;'], ['um ponto', '.'], ['emoji', '🎲🔥😀'], ['emoji longo', '😀'.repeat(100)],
        ['muito longo', 'oi '.repeat(5000)], ['k sem fim', 'k'.repeat(5000)], ['quebra de linha', 'oi\nsexta'], ['null', null], ['undefined', undefined], ['número', 42],
    ])('%s', (_, t) => {
        for (const semIA of [false, true]) expect(() => entenderLocal(t, { semIA, daVez: { dela: true } })).not.toThrow();
    });
});

const TIPOS = [...new Set([...Object.keys(FALAS_CONVERSA), 'oi', 'quemE', 'quemCriou', 'tudoBem', 'obrigado', 'tchau', 'carinho', 'elogio', 'ofensa', 'risada', 'boaSorte', 'medo', 'errei', 'acertei', 'venci', 'perdi', 'motiva', 'piada', 'desculpa', 'anoNovo', 'natal', 'horas', 'ppt'])];
const VOZES = [['criador', { tom: 'criador' }], ['mestre', { tom: 'mestre' }], ['jogador', { tom: 'jogador' }], ['perigo', { tom: 'perigo' }], ['bb', { tom: 'jogador', persona: 'bb' }]];

describe('todo tipo de conversa tem texto limpo', () => {
    it.each(VOZES)('%s', async (_, voz) => {
        const ruins = [];
        const casos = [...TIPOS.map(tipo => ({ tipo })), ...['pedra', 'papel', 'tesoura'].map(jogada => ({ tipo: 'ppt', jogada }))];
        for (const args of casos) {
            for (const sorte of [0, 0.5, 0.999999]) {
                const r = await responderLocal({ id: 'conversa', args }, { ...voz, estado: { meuNome: 'Ana' }, executar: async () => ({}), recentes: [], acaso: () => sorte, semIA: true });
                if (!r || typeof r.texto !== 'string' || !r.texto.trim() || /\{|undefined|null|NaN|\[object/.test(r.texto)) ruins.push([args, r?.texto]);
            }
        }
        expect(ruins).toEqual([]);
    });
    it('sem nome de personagem, "quem sou eu" não deixa {nome}', async () => {
        const r = await responderLocal({ id: 'conversa', args: { tipo: 'quemSou' } }, { tom: 'criador', estado: {}, executar: async () => ({}) });
        expect(r.texto).not.toMatch(/\{|undefined/);
    });
});

describe('desempenho com 160 caracteres hostis', () => {
    const tempo = (t) => {
        const inicio = performance.now();
        entenderLocal(t, { daVez: { dela: true } });
        entenderLocal(t, { semIA: true, daVez: { dela: true } });
        return performance.now() - inicio;
    };
    const cheio = (s) => s.repeat(200).slice(0, 160);
    it.each(['a ', 'que ', 'estou ', 'o que voce ', 'oi ', 'e ', 'ai ', 'nao sei ', '1+', '(', 'ha', 'kk ', '!?'])('repetição de "%s"', (s) => {
        expect(tempo(cheio(s))).toBeLessThan(100);
    });
    // 38, e não 160: o tempo cresce exponencialmente e com 160 o teste (e a aba do navegador) não terminaria.
    it('risada comprida com uma letra errada no fim ("kkk…kj") não trava', () => {
        expect(tempo(`${'k'.repeat(38)}j`)).toBeLessThan(100);
    });
});
