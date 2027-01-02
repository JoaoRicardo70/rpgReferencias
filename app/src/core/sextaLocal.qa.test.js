import { describe, it, expect } from 'vitest';
import { entenderLocal, acharItemPorNome, acharEstado, acharTemas, limparPedido, pareceCriacao } from './sextaLocal';

const ficha = {
    poderes: [{ nome: 'Fênix Verde', categoria: 'habilidade' }, { nome: 'Forma de Luz', categoria: 'Forma' }, null],
    ataquesElementais: { a: { nome: 'Lâmina Solar' }, b: null, c: {} },
    inventario: [{ nome: 'Espada do Alvorecer' }, { nome: 'Anel da Vida' }, { nome: 'Poção de Mana' }, null, {}],
    combos: null, followUps: undefined,
};
const nomes = ['Ana', 'Bruno', 'Carlos', 'João', 'Zé', 'Claudia'];
const ler = (t, o = {}) => entenderLocal(t, { ficha, nomes, ...o });

describe('entenderLocal: pedidos diretos viram plano', () => {
    it.each([
        ['quanto de vida eu tenho?', 'vital', { vital: 'vida', alvo: '' }],
        ['Sexta-Feira, quanto de HP eu tenho?', 'vital', { vital: 'vida', alvo: '' }],
        ['minha mana', 'vital', { vital: 'mana', alvo: '' }],
        ['como tá a minha aura?', 'vital', { vital: 'aura', alvo: '' }],
        ['quanto de chakra eu ainda tenho', 'vital', { vital: 'chakra', alvo: '' }],
        ['qual a vida do Bruno?', 'vital', { vital: 'vida', alvo: 'Bruno' }],
        ['quanto de mana o Bruno tem?', 'vital', { vital: 'mana', alvo: 'Bruno' }],
        ['minhas energias', 'energias', {}],
        ['como eu estou?', 'resumo', { alvo: '' }],
        ['meu status', 'resumo', { alvo: '' }],
        ['como está o Bruno?', 'resumo', { alvo: 'Bruno' }],
        ['qual meu poder?', 'poder', { alvo: '' }],
        ['qual o poder do Bruno', 'poder', { alvo: 'Bruno' }],
        ['minha fadiga', 'fadiga', {}],
        ['de quem é a vez?', 'vez', {}],
        ['é minha vez?', 'vez', {}],
        ['ordem de turno', 'ordem', {}],
        ['iniciativa', 'ordem', {}],
        ['o que aconteceu?', 'feed', {}],
        ['quais estados eu tenho?', 'meusEstados', {}],
        ['quais são meus poderes?', 'listar', { oque: 'poderes' }],
        ['lista meus itens', 'listar', { oque: 'itens' }],
        ['quais magias eu tenho', 'listar', { oque: 'tecnicas' }],
        ['meus follow ups', 'listar', { oque: 'followUps' }],
        ['o que faz a Fênix Verde?', 'item', { item: 'Fênix Verde' }],
        ['o que faz a fenix verde', 'item', { item: 'Fênix Verde' }],
        ['o que faz a minha lamina solar?', 'item', { item: 'Lâmina Solar' }],
        ['o que é Sangrando?', 'estado', { estado: 'sangrando' }],
        ['distância até o Bruno', 'distancia', { ate: 'Bruno' }],
        ['distância entre o Bruno e o Carlos', 'distancia', { de: 'Bruno', ate: 'Carlos' }],
        ['quem está perto de mim?', 'posicoes', {}],
        ['quem é o próximo?', 'vez', {}],
        ['se eu colocar 50 pontos em vida', 'simularPrestigio', { pontos: 50, categoria: 'vida' }],
        ['simula +10 em mana', 'simularPrestigio', { pontos: 10, categoria: 'mana' }],
        ['em quantos turnos eu chego a 100% de fadiga?', 'projetarFadiga', { fadigaAlvo: 100 }],
        ['quanta fadiga vou ter em 5 turnos?', 'projetarFadiga', { turnos: 5 }],
        ['quantos pontos de prestígio eu tenho?', 'pontosPrestigio', {}],
        ['quem está na mesa', 'personagens', {}],
        ['busca dragão na lore', 'lore', { termo: 'dragao' }],
    ])('"%s" → %s', (texto, id, args) => {
        const p = ler(texto);
        expect(p).toMatchObject({ id });
        expect(p.args).toEqual(args);
    });

    it('pergunta de regra vira plano "regra"', () => {
        expect(ler('como funciona o Modo Logia?')).toEqual({ id: 'regra', args: { temas: ['logia'] } });
    });

    it.each([
        ['abre o mapa', { destino: 'mapa' }],
        ['abre a minha ficha', { destino: 'ficha', pagina: 'identidade' }],
        ['vai para o grimório', { destino: 'grimorio', pagina: 'poderes' }],
        ['abre a aba do mestre', { destino: 'mestre' }],
        ['abre a Fênix Verde', { item: 'Fênix Verde' }],
    ])('"%s" abre a tela', (texto, args) => {
        expect(ler(texto)).toEqual({ id: 'abrir', acao: true, args });
    });

    it('marcar no mapa é ação', () => {
        expect(ler('marca o Bruno no mapa')).toEqual({ id: 'marcar', acao: true, args: { alvo: 'Bruno' } });
    });

    it.each([
        ['manda um recado para Bruno: Não esqueça a Poção!', 'Bruno', 'Não esqueça a Poção!'],
        ['Sexta, avisa o João que ATAQUEI pelo flanco', 'João', 'ATAQUEI pelo flanco'],
        ['manda mensagem pro Zé dizendo que "É agora."', 'Zé', 'É agora.'],
    ])('recado mantém caixa e acentos: "%s"', (texto, para, msg) => {
        expect(ler(texto)).toEqual({ id: 'recado', acao: true, args: { para, texto: msg } });
    });

    it('recado longo (acima de 160) continua sendo recado', () => {
        expect(ler(`manda um recado para Bruno: ${'ção '.repeat(80)}`).id).toBe('recado');
    });

    it('clima só para o Mestre', () => {
        expect(ler('muda o clima para chuva', { isMestre: true })).toEqual({ id: 'clima', acao: true, args: { clima: 'chuva' } });
        expect(ler('faça chover na cena', { isMestre: true })).toEqual({ id: 'clima', acao: true, args: { clima: 'chuva' } });
        expect(ler('deixa de noite', { isMestre: true })).toEqual({ id: 'clima', acao: true, args: { hora: 'noite' } });
        expect(ler('muda o clima para chuva')).toBeNull();
        expect(ler('faça chover na cena')).toBeNull();
    });

    it('poder do grupo só para o Mestre', () => {
        expect(ler('qual o poder do grupo', { isMestre: true })).toEqual({ id: 'grupo', args: {} });
        expect(ler('qual o poder do grupo')).toBeNull();
    });
});

describe('entenderLocal: o que deve ir para a IA (null)', () => {
    const frases = [
        'crie um poder de fogo', 'cria um NPC ferreiro', 'faz uma espada lendária para mim', 'inventa um item de cura',
        'o que eu devo fazer agora?', 'qual a melhor estratégia contra ele?', 'vale a pena subir vida?',
        'compara minha vida com a do Bruno', 'qual a diferença entre mana e aura?', 'por que minha vida caiu?', 'porque não consigo atacar?',
        'haha essa foi boa demais', 'você gosta de música?', 'minha vida está um caos essa semana', 'a vida é bela',
        'meu corpo dói muito hoje', 'senti uma aura estranha naquele templo', 'eu viro o mapa de cabeça para baixo',
        'no meu turno eu ataco o dragão com a espada', 'o turno do trabalho foi puxado', 'quero usar minha mana para curar o Bruno',
        'quanto de vida eu tenho? e de mana?', 'quem é ele? onde está?',
        `quanto de vida eu tenho ${'e mais um pouco de conversa '.repeat(8)}`,
        'quanto de vida eu tenho\nabre o mapa', '', '   ',
    ];
    it.each(frases)('"%s"', (texto) => {
        expect(ler(texto)).toBeNull();
        expect(ler(texto, { isMestre: true })).toBeNull();
    });
    it('aceita entrada que não é texto', () => {
        [null, undefined, 0, {}].forEach(v => expect(() => entenderLocal(v)).not.toThrow());
    });
});

describe('planos só sem IA', () => {
    it.each([['quem é o Bruno?', 'quem'], ['ajuda', 'ajuda'], ['me motiva', 'conversa'], ['tô triste', 'conversa']])('"%s"', (texto, id) => {
        expect(ler(texto)).toBeNull();
        expect(ler(texto, { semIA: true })).toMatchObject({ id, soSemIA: true });
    });
    it.each(['oi', 'obrigado', 'boa noite', 'vlw', 'kkkk'])('papo curto "%s" sai na hora mesmo com a IA ligada', (texto) => {
        expect(ler(texto)).toMatchObject({ id: 'conversa', naHora: true });
        expect(ler(texto, { daVez: { iaPerguntou: true } })).toBeNull();
    });
    it.each(['bom dia', 'e aí', 'e aí, Sexta?'])('cumprimento "%s" é reconhecido sem IA', (texto) => {
        expect(ler(texto, { semIA: true })).toMatchObject({ id: 'conversa' });
    });
    it('sem IA um nome solto vira pergunta', () => {
        expect(ler('fênix verde', { semIA: true })).toEqual({ id: 'item', args: { item: 'Fênix Verde' } });
        expect(ler('fênix verde')).toBeNull();
    });
});

describe('ver energia não pode abrir um item de nome parecido', () => {
    it.each([['mostra a mana', 'mana'], ['mostra minha vida', 'vida']])('"%s" mostra a energia', (texto, vital) => {
        expect(ler(texto)).toEqual({ id: 'vital', args: { vital, alvo: '' } });
    });
});

describe('fichas mal formadas', () => {
    it.each([null, undefined, {}, { poderes: null, inventario: 'x', combos: 3 }, { poderes: [null, {}, { nome: '' }, 5, 'a'] }])('não lança: %j', (f) => {
        ['o que faz a fênix verde?', 'abre a fênix verde', 'quais meus poderes', 'fênix'].forEach((t) => {
            expect(() => entenderLocal(t, { ficha: f, semIA: true })).not.toThrow();
        });
        expect(acharItemPorNome(f, 'fênix')).toBeNull();
    });
});

describe('acharItemPorNome', () => {
    const f = { poderes: [{ nome: 'Chama' }], inventario: [{ nome: 'Chama Negra' }, { nome: 'Escudo de Ferro' }, { nome: 'Escudo de Prata' }, { nome: 'Luz' }] };
    it('exato vence o parcial, sem depender de acento/caixa', () => {
        expect(acharItemPorNome(f, 'CHAMA')).toMatchObject({ campo: 'poderes', tipo: 'habilidade', item: { nome: 'Chama' } });
        expect(acharItemPorNome(ficha, 'lamina solar').item.nome).toBe('Lâmina Solar');
    });
    it('parcial único acha; ambíguo devolve null', () => {
        expect(acharItemPorNome(f, 'ferro').item.nome).toBe('Escudo de Ferro');
        expect(acharItemPorNome(f, 'escudo')).toBeNull();
        expect(acharItemPorNome(f, 'ferro', { parcial: false })).toBeNull();
    });
    it('nome com 3 letras ou menos só vale exato', () => {
        expect(acharItemPorNome(ficha, 'luz')).toBeNull();
        expect(acharItemPorNome(f, 'luz').item.nome).toBe('Luz');
    });
    it('nome vazio', () => {
        expect(acharItemPorNome(f, '')).toBeNull();
        expect(acharItemPorNome(f, null)).toBeNull();
    });
});

describe('acharEstado, acharTemas, limparPedido, pareceCriacao', () => {
    it('estados', () => {
        expect(acharEstado('Sangrando').id).toBe('sangrando');
        expect(acharEstado('o que')).toBeNull();
        expect(acharEstado('estado queimado').id).toBe('queimado');
        expect(acharEstado('cego').id).toBe('cego');
        expect(acharEstado('vulnerável').id).toBe('vulneravel');
        expect(acharEstado('')).toBeNull();
        expect(acharEstado(null)).toBeNull();
    });
    it('temas', () => {
        expect(acharTemas('modo logia')).toContain('logia');
        expect(acharTemas('banana frita')).toEqual([]);
        expect(acharTemas('')).toEqual([]);
        expect(acharTemas('de o a')).toEqual([]);
        expect(acharTemas('logia banana')).toEqual([]);
        expect(acharTemas('elemento').length).toBeLessThanOrEqual(2);
    });
    it('limparPedido tira vocativo e cortesia', () => {
        expect(limparPedido('Sexta-Feira, me diz quanto de vida eu tenho, por favor?')).toBe('quanto de vida eu tenho');
        expect(limparPedido('Hey Sexta, você pode me mostrar a ordem?')).toBe('a ordem');
        expect(limparPedido(null)).toBe('');
    });
    it('pareceCriacao', () => {
        expect(pareceCriacao('Sexta, cria um poder')).toBe(true);
        expect(pareceCriacao('você pode criar um item?')).toBe(true);
        expect(pareceCriacao('quanto de vida eu tenho')).toBe(false);
    });
});

describe('só vale quando fala de alguém da mesa', () => {
    it.each(['como está o dia?', 'como está a vida?', 'marca 5 de dano no Bruno', 'marca o dano no Carlos', 'avisa se tiver algo que eu possa usar', 'avisa o pessoal que vou atrasar', 'vida do mestre yoda', 'distância até a lua'])('"%s" vai para a IA', (t) => {
        expect(ler(t)).toBeNull();
    });
    it.each(['coloca neve no dragão', 'faz um golpe noturno', 'faz o NPC atacar de noite no mapa'])('"%s" não muda o clima nem para o Mestre', (t) => {
        expect(ler(t, { isMestre: true })).toBeNull();
    });
    it('acha com e sem acento, e dos dois jeitos de perguntar', () => {
        expect(ler('quanto de vida o joao tem?').args.alvo).toBe('João');
        expect(ler('quanto de vida tem o João?').args.alvo).toBe('João');
        expect(ler('distância entre o Bruno e eu').args).toEqual({ ate: 'Bruno' });
    });
    it.each(['o que é isso?', 'eu ataco com fogo', 'como funciona um motor', 'o que é o amor'])('sem IA, "%s" não vira regra', (t) => {
        expect([undefined, 'conversa']).toContain(ler(t, { semIA: true })?.id);
    });
});
