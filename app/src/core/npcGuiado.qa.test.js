import { describe, it, expect } from 'vitest';
import { comecarNpc, criacaoPendente, perguntaDoNpc, avancarNpc, argsDoNpc, montarPromptNpc, lerNpcColado, ehNpcColado, acharElemento, FORMATO_NPC, LIMITE_COLADO } from './npcGuiado.js';
import { AMEACAS_NPC, IDS_AMEACAS_NPC, MAX_LISTA_NPC, MAX_NOME_NPC } from './npcSexta.js';
import { normalizarProposta } from './sextaFeiraCriacao.js';
import { getNivelLimiteDados } from './limiteDados.js';
import { ELEMENTOS_SISTEMA } from './elementos.js';
import { entenderLocal } from './sextaLocal.js';

const semIA = { semIA: true };
const comecar = (t = 'crie Shoto Todoroki') => comecarNpc(t, semIA);
// Aplica respostas em sequência; devolve o último passo.
const andar = (respostas, criacao = comecar()) => respostas.reduce((p, r) => avancarNpc(p.criacao, r), { criacao });
const normalizar = (args) => normalizarProposta('npc', args, { medias: {}, padrao: {} });

describe('comecarNpc', () => {
    it('preenche nome, ameaça e elementos', () => {
        expect(comecar('crie um npc chefe chamado Shoto Todoroki de gelo e fogo')).toEqual({ tipo: 'npc', etapa: 'nome', dados: { nome: 'Shoto Todoroki', ameaca: 'chefe', elementos: 'Gelo, Fogo' } });
    });
    it('nome solto sem IA', () => expect(comecar().dados).toEqual({ nome: 'Shoto Todoroki' }));
    it('"sem ia" vale com a IA disponível', () => {
        expect(comecarNpc('crie o npc Shoto sem ia').dados).toEqual({ nome: 'Shoto' });
    });
    it('com a IA disponível e sem "sem ia" devolve null', () => {
        expect(comecarNpc('crie o npc Shoto')).toBeNull();
        expect(comecarNpc('crie Shoto Todoroki')).toBeNull();
    });
    it.each(['crie um poder de fogo', 'cria uma história sobre o reino', 'crie poderes para o Bruno', 'crie uma frase de efeito', 'faz um resumo', 'crie um combo', 'quanto de vida eu tenho?', ''])('não é NPC: %s', (t) => {
        expect(comecar(t)).toBeNull();
    });
    it('texto longo, com várias linhas ou JSON: null', () => {
        expect(comecar(`crie o npc ${'a'.repeat(250)}`)).toBeNull();
        expect(comecar('crie o npc Shoto\nde gelo')).toBeNull();
        expect(comecar('crie o npc {Shoto}')).toBeNull();
        expect(comecarNpc(null, semIA)).toBeNull();
        expect(comecarNpc(undefined, semIA)).toBeNull();
    });
    // Comandos de clima do Mestre (core/sextaLocal.js) não podem virar NPC.
    it.each(['faz chover', 'faz chuva', 'faz neve', 'faz noite com chuva'])('comando de clima "%s" não vira NPC', (t) => {
        expect(entenderLocal(t, { isMestre: true, semIA: true })?.id).toBe('clima');
        expect(comecar(t)).toBeNull();
    });
});

describe('fluxo de perguntas', () => {
    it('passo a passo até o fim', () => {
        let p = { criacao: comecar() };
        const etapas = [['📝 Perguntas', 'ameaca'], ['Chefe', 'elementos'], ['gelo, fogo', 'identidade'], ['Humano, Herói', 'tecnicas'], ['Muro de Gelo, Labareda (fogo)', 'arma'], ['Espada Flamejante', 'historia']];
        for (const [resposta, etapa] of etapas) {
            p = avancarNpc(p.criacao, resposta);
            expect(p.criacao.etapa).toBe(etapa);
            expect(p.aviso).toBeUndefined();
        }
        const fim = avancarNpc(p.criacao, 'Filho de um herói.');
        expect(fim.pronto).toMatchObject({ nome: 'Shoto Todoroki', ameaca: 'chefe', elemento: 'Gelo', raca: 'Humano', classe: 'Herói', historia: 'Filho de um herói.' });
        expect(fim.pronto.magias.map(m => [m.nome, m.elemento])).toEqual([['Muro de Gelo', 'Gelo'], ['Labareda', 'Fogo']]);
        expect(fim.pronto.itens[0]).toMatchObject({ nome: 'Espada Flamejante', armaTipo: 'espada' });
    });
    it('pular tudo monta uma ficha padrão', () => {
        const p = andar(['perguntas', 'pular', 'pular', 'pular', 'pular', 'pular', 'pular']);
        expect(p.pronto).toEqual({ nome: 'Shoto Todoroki', ameaca: 'forte' });
    });
    it('voltar desfaz a última resposta', () => {
        const p = andar(['perguntas', 'elite', 'voltar']);
        expect(p.criacao.etapa).toBe('ameaca');
        expect(p.criacao.dados.ameaca).toBeUndefined();
    });
    // Com ameaça/elementos já vindos do pedido, "voltar" deve voltar à pergunta anterior, não apagar o que veio no pedido.
    it('voltar na escolha do modo (ameaça já no pedido) avisa que é o começo e não perde a ameaça', () => {
        const ini = comecar('crie um npc chefe chamado Shoto');
        const volta = avancarNpc(ini, 'voltar');
        expect(volta.aviso).toMatch(/começo/);
        expect(volta.criacao.dados.ameaca).toBe('chefe');
    });
    it.each(['cancelar', 'Cancela!', 'deixa pra lá', 'esquece'])('"%s" cancela em qualquer etapa', (t) => {
        expect(avancarNpc(comecar(), t)).toEqual({ cancelado: true });
        expect(avancarNpc(andar(['instrução']).criacao, t)).toEqual({ cancelado: true });
    });
    it('"✅ Criar já" só depois de ter ameaça', () => {
        const cedo = andar(['criar já']);
        expect(cedo.pronto).toBeUndefined();
        const p = andar(['perguntas', 'Lacaio', '✅ Criar já']);
        expect(p.pronto).toEqual({ nome: 'Shoto Todoroki', ameaca: 'lacaio' });
    });
    it.each([
        [[], 'sei lá o quê'],
        [['perguntas'], 'gigantesco'],
        [['perguntas', 'forte'], 'chocolate'],
    ])('resposta inválida fica na mesma etapa com aviso (%j, %s)', (antes, ruim) => {
        const c = andar(antes).criacao;
        const p = avancarNpc(c, ruim);
        expect(p.criacao.etapa).toBe(c.etapa === 'nome' ? 'nome' : c.etapa);
        expect(p.criacao.dados).toEqual(c.dados);
        expect(p.aviso).toBeTruthy();
    });
    it('sem nome: pergunta o nome e recusa vazio/pular', () => {
        const c = { tipo: 'npc', etapa: 'nome', dados: {} };
        expect(avancarNpc(c, 'pular').aviso).toBeTruthy();
        expect(avancarNpc(c, '   ').aviso).toBeTruthy();
        expect(avancarNpc(c, 'x'.repeat(200)).criacao.dados.nome).toHaveLength(MAX_NOME_NPC);
    });
    it('elemento desconhecido junto de um válido fica de fora com aviso', () => {
        const p = andar(['perguntas', 'forte', 'fogo, queijo']);
        expect(p.criacao.dados.elementos).toBe('Fogo');
        expect(p.aviso).toContain('queijo');
    });
    it('avancarNpc não altera a criação recebida', () => {
        const c = comecar();
        const copia = JSON.parse(JSON.stringify(c));
        avancarNpc(c, 'perguntas');
        avancarNpc(c, 'voltar');
        expect(c).toEqual(copia);
    });
});

describe('chips', () => {
    const estados = [
        comecar(),
        andar(['perguntas']).criacao,
        andar(['perguntas', 'forte']).criacao,
        andar(['perguntas', 'forte', 'fogo']).criacao,
        andar(['perguntas', 'forte', 'fogo', 'pular']).criacao,
        andar(['perguntas', 'forte', 'fogo', 'pular', 'pular']).criacao,
        andar(['perguntas', 'forte', 'fogo', 'pular', 'pular', 'pular']).criacao,
    ];
    it.each(estados.map(c => [JSON.stringify(c.dados), c]))('toda opção é aceita: %s', (_, c) => {
        const { opcoes } = perguntaDoNpc(c);
        expect(opcoes.length).toBeGreaterThan(0);
        for (const o of opcoes) {
            const p = avancarNpc(c, o);
            expect(p.aviso, o).toBeUndefined();
            expect(p.cancelado, o).toBeUndefined();
            expect(p.pronto || p.criacao, o).toBeTruthy();
            if (p.criacao) expect(JSON.stringify(p.criacao), o).not.toBe(JSON.stringify(c));
        }
    });
    it('chips da etapa de colar (Perguntas e Cancelar)', () => {
        const c = andar(['instrução']).criacao;
        expect(c.etapa).toBe('colar');
        expect(avancarNpc(c, 'Perguntas').criacao.etapa).toBe('ameaca');
        expect(avancarNpc(c, 'Cancelar').cancelado).toBe(true);
    });
});

describe('args gerados passam na normalização sem estourar limites', () => {
    const grupos = [['nenhum'], ['Fogo'], ['Gelo', 'Fogo'], ['Luz', 'Trevas', 'Vida'], ['Cinético'], ['Fogo Verdadeiro', 'Caos', 'Criação'], ELEMENTOS_SISTEMA.map(e => e.nome).slice(0, 12)];
    const casos = IDS_AMEACAS_NPC.flatMap(a => grupos.map(g => [a, g.join(', ')]));
    const conferir = (args) => {
        const r = normalizar(args);
        expect(r.valido).toBe(true);
        expect(r.avisos.filter(a => /limite|Raridade|Tipo de arma|Mecânica/i.test(a))).toEqual([]);
        expect(r.objeto.magias.length).toBeLessThanOrEqual(MAX_LISTA_NPC);
        expect(r.objeto.magias.length).toBe((args.magias || []).length);
        r.objeto.magias.forEach((m) => {
            const nivel = getNivelLimiteDados(m.elemento);
            if (nivel) expect(m.dadosExtraQtd * m.dadosExtraFaces).toBeLessThanOrEqual(nivel.limite);
            expect(m.dadosExtraQtd).toBeGreaterThan(0);
        });
    };
    it.each(casos)('%s com %s (técnicas inventadas e arma)', (ameaca, elementos) => {
        conferir(argsDoNpc({ nome: 'X', ameaca, elementos, tecnicas: 'inventar', arma: 'espada|' }));
    });
    it.each(casos)('%s com %s (técnicas escritas)', (ameaca, elementos) => {
        conferir(argsDoNpc({ nome: 'X', ameaca, elementos, tecnicas: 'A, B, C, D, E, F, G, H, I, J', arma: '|Vassoura' }));
    });
    it('todo elemento do sistema é reconhecido pelo nome', () => {
        ELEMENTOS_SISTEMA.forEach(e => {
            expect(acharElemento(e.nome)).toBe(e.nome);
            const p = andar(['perguntas', 'forte', e.nome]);
            expect(p.criacao.dados.elementos).toBe(e.nome);
        });
    });
    it('cada arma dos chips gera item válido', () => {
        ['Espada', 'Arco', 'Lança', 'Adaga', 'Cajado'].forEach((a) => {
            const { criacao } = andar(['perguntas', 'forte', 'nenhum', 'pular', 'nenhuma', a]);
            const args = argsDoNpc(criacao.dados);
            expect(normalizar(args).objeto.itens[0].armaTipo).toBe(a.toLowerCase());
        });
    });
});

describe('criacaoPendente', () => {
    const msg = (criacao) => ({ role: 'ai', texto: 'q', criacao });
    const c = { tipo: 'npc', etapa: 'modo', dados: { nome: 'Z' } };
    it('acha a última, ignorando recados', () => {
        expect(criacaoPendente([msg(c), { tipo: 'recado', role: 'ai' }, { tipo: 'recado', role: 'user' }])).toEqual(c);
    });
    it.each([{ role: 'erro', texto: 'x' }, { role: 'user', texto: 'x' }, { role: 'ai', texto: 'outra' }])('mensagem depois encerra: %j', (m) => {
        expect(criacaoPendente([msg(c), m])).toBeNull();
    });
    it('sobrevive a JSON e devolve cópia dos dados', () => {
        const h = JSON.parse(JSON.stringify([msg(c)]));
        const p = criacaoPendente(h);
        p.dados.nome = 'mudou';
        expect(h[0].criacao.dados.nome).toBe('Z');
    });
    it.each([null, undefined, [], [null], 'x'])('entrada %j', (h) => expect(criacaoPendente(h)).toBeNull());
});

describe('montarPromptNpc', () => {
    const p = montarPromptNpc({ nome: 'Shoto', ameaca: 'elite', elementos: 'Gelo' });
    it('traz formato, nome, o que já se sabe e limites', () => {
        expect(p).toContain(`"formato": "${FORMATO_NPC}"`);
        expect(p).toContain('**Shoto**');
        expect(p).toContain('Ameaça: elite');
        expect(p).toContain('Elementos: Gelo.');
        expect(p).toContain(`No máximo ${MAX_LISTA_NPC}`);
        expect(p).toContain(`até ${MAX_NOME_NPC} caracteres`);
        expect(p).toMatch(/50/);
        expect(p).toMatch(/2500/);
    });
    it('sem dados não quebra', () => {
        expect(montarPromptNpc()).toContain('(escreva o nome aqui)');
        expect(montarPromptNpc(null)).toContain(FORMATO_NPC);
    });
    // A pessoa copia a instrução e, por engano, cola a própria instrução no chat: não pode virar ficha.
    it('a própria instrução colada de volta não vira ficha', () => {
        expect(lerNpcColado(p).ok).toBe(false);
    });
});

describe('lerNpcColado', () => {
    const base = { formato: FORMATO_NPC, nome: 'Shoto', ameaca: 'chefe', elemento: 'Gelo', magias: [{ nome: 'Muro', elemento: 'Gelo', dadosExtraQtd: 3, dadosExtraFaces: 10 }] };
    const json = JSON.stringify(base);
    it.each([['puro', json], ['com cercas', '```json\n' + json + '\n```'], ['com texto em volta', `Claro, aqui está:\n${json}\nQuer ajustes?`], ['array', `[${json}]`], ['{npc:{}}', JSON.stringify({ npc: base })]])('%s', (_, t) => {
        const r = lerNpcColado(t);
        expect(r.ok).toBe(true);
        expect(r.args).toMatchObject({ nome: 'Shoto', ameaca: 'chefe', elemento: 'Gelo' });
        expect(r.args.magias).toHaveLength(1);
    });
    it('texto antes com colchetes não atrapalha', () => {
        expect(lerNpcColado(`Segue a ficha [Shoto Todoroki]:\n${json}`).ok).toBe(true);
    });
    it('cortado', () => expect(lerNpcColado(json.slice(0, 40)).erro).toContain('cortado'));
    it('JSON inválido', () => expect(lerNpcColado("{nome: 'x',}").erro).toContain('erro de escrita'));
    it.each(['', 'não sei', null, undefined, '[]', '[1]', '"x"'])('sem ficha: %j', (t) => {
        const r = lerNpcColado(t);
        expect(r.ok).toBe(false);
        expect(r.erro).toBeTruthy();
    });
    it('grande demais', () => expect(lerNpcColado(`{"nome":"x","historia":"${'a'.repeat(LIMITE_COLADO)}"}`).erro).toContain('grande demais'));
    it('sem nome usa o padrão; sem padrão erra', () => {
        expect(lerNpcColado('{"ameaca":"elite"}', 'Padrão').args.nome).toBe('Padrão');
        expect(lerNpcColado('{"nome":123}').ok).toBe(false);
    });
    it('tipos errados são ignorados', () => {
        const r = lerNpcColado(JSON.stringify({ nome: 'A', ameaca: 7, raca: { x: 1 }, idade: 16, classe: [], magias: 'fogo', poderes: [1, null, 'a', { descricao: 'sem nome' }, { nome: 5 }], itens: {} }));
        expect(r.args).toEqual({ nome: 'A', ameaca: 'forte', idade: '16' });
    });
    it('números, vitais e campos extras são ignorados', () => {
        const r = lerNpcColado(JSON.stringify({ nome: 'A', vida: 1e18, vitais: { vida: 9 }, atributos: { forca: 9 }, avatarUrl: 'http://x', numeros: {} }));
        expect(Object.keys(r.args).sort()).toEqual(['ameaca', 'nome']);
    });
    it('chaves __proto__ não poluem nada', () => {
        const r = lerNpcColado('{"nome":"A","__proto__":{"poluido":1},"constructor":{"prototype":{"poluido":1}},"magias":[{"nome":"m","__proto__":{"poluido":1}}]}');
        expect(r.ok).toBe(true);
        expect(() => normalizar(r.args)).not.toThrow();
        expect({}.poluido).toBeUndefined();
        expect(r.args.poluido).toBeUndefined();
    });
    it('dados acima do limite colados são reduzidos na normalização', () => {
        const r = lerNpcColado(JSON.stringify({ nome: 'A', magias: [{ nome: 'm', elemento: 'Fogo', dadosExtraQtd: 99, dadosExtraFaces: 10, limiteDados: 9999 }] }));
        expect(normalizar(r.args).objeto.magias[0].dadosExtraQtd * 10).toBeLessThanOrEqual(50);
    });
    it('ehNpcColado', () => {
        expect(ehNpcColado(json)).toBe(true);
        expect(ehNpcColado('{ "formato" :  "npc-sexta" }')).toBe(true);
        expect(ehNpcColado('{"formato":"outro"}')).toBe(false);
        expect(ehNpcColado('npc-sexta')).toBe(false);
        expect(ehNpcColado(null)).toBe(false);
    });
});

describe('opções de ameaça', () => {
    it('todos os rótulos são entendidos', () => {
        AMEACAS_NPC.forEach(a => expect(andar(['perguntas', a.rotulo]).criacao.dados.ameaca).toBe(a.id));
    });
});

describe('ajustes da revisão', () => {
    it.each(['faz chover', 'faz isso', 'cria coragem', 'gera iniciativa', 'faz 2 de dano no Bruno', 'crie algo legal'])('"%s" não começa um NPC', (t) => {
        expect(comecarNpc(t, { semIA: true })).toBeNull();
    });
    it('nome em minúsculas vale com "crie"; "Homem de Gelo" fica inteiro', () => {
        expect(comecarNpc('crie shoto todoroki', { semIA: true }).dados.nome).toBe('shoto todoroki');
        expect(comecarNpc('crie o npc Homem de Gelo', { semIA: true }).dados).toEqual({ nome: 'Homem de Gelo' });
    });
    it('ameaça com tipo estranho não derruba a leitura', () => {
        expect(lerNpcColado('{"nome":"X","ameaca":{"toString":1}}').args.ameaca).toBe('forte');
    });
});

describe('ficha colada com defeito', () => {
    const ficha = (fim) => `{"nome":"Shoto","ameaca":"chefe","magias":[{"nome":"Muralha","elemento":"Gelo"}]${fim}`;
    it('vírgula sobrando é perdoada', () => {
        expect(lerNpcColado(ficha(',}')).args.nome).toBe('Shoto');
    });
    it.each([['comentário', ficha(' // oi\n}')], ['cortada', ficha('')], ['cortada no meio', ficha(', "historia": "era uma')]])('%s: pede de novo, nunca vira o NPC "Muralha"', (_, t) => {
        const r = lerNpcColado(t);
        expect(r.ok).toBe(false);
        expect(r.erro).toBeTruthy();
    });
    it('"[Shoto]" antes do JSON não atrapalha', () => {
        expect(lerNpcColado(`Segue a ficha [Shoto]:\n${ficha('}')}`).args.nome).toBe('Shoto');
    });
    it.each(['crie um npc elite de Gelo', 'crie um npc chefe de Gelo', 'crie um npc nível chefe de Gelo'])('"%s": o elemento não vira nome', (t) => {
        const d = comecarNpc(t, { semIA: true }).dados;
        expect(d.nome).toBeUndefined();
        expect(d.elementos).toBe('Gelo');
    });
});
