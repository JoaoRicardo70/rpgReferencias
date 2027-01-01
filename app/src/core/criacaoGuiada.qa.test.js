import { describe, it, expect, vi } from 'vitest';
import { mecanicasDaCriacao, comecarCriacao, perguntaDaCriacao, avancarCriacao, argsDaCriacao, lerAjuste, ajustesRapidos, itemCitado, cartaoParaAjustar, lerCriacaoColada, ehCriacaoColada, montarPromptCriacao, dadosDaForca, MAX_COLADOS } from './criacaoGuiada';
import { executarFerramenta } from './sextaFeiraFerramentas';
import { ELEMENTOS_CONHECIDOS } from './sextaFeiraCriacao';
import { getNivelLimiteDados } from './limiteDados';
import { faixaCustoDoElemento } from './custoPadrao';

const comecar = (t, o = {}) => comecarCriacao(t, { semIA: true, ...o });
const responder = (c, respostas) => respostas.reduce((acc, r) => {
    expect(acc.pronto).toBeFalsy();
    return avancarCriacao(acc.criacao, r);
}, { criacao: c });
const soTextos = (c) => { expect(typeof c.feitas).toBe('string'); Object.values(c.dados).forEach(v => expect(typeof v).toBe('string')); };
const estado = { meuNome: 'Ana', isMestre: false, minhaFicha: {}, personagens: {} };
const executar = async (criacao) => {
    const { ferramenta, args, avisos } = argsDaCriacao(criacao);
    const registrarProposta = vi.fn(async () => 'p1');
    const r = await executarFerramenta(ferramenta, args, estado, { registrarProposta });
    return { r, args, avisos, objeto: registrarProposta.mock.calls[0]?.[0].objeto };
};

describe('comecarCriacao', () => {
    it.each(['crie uma técnica de fogo', 'quero criar uma Forma', 'faz um poder de gelo', 'faça uma técnica de raio', 'sexta, crie uma magia de água por favor', 'crie uma nova habilidade', 'crie um ataque', 'cria uma passiva'])('é criação: %s', (t) => {
        const c = comecar(t);
        expect(c).not.toBeNull();
        soTextos(c);
    });
    it.each(['', 'faz o golpe', 'faz chover', 'crie um npc', 'crie Shoto', 'crie um item', 'crie uma música', 'como criar uma técnica?', 'crie uma técnica {', `crie uma técnica ${'x'.repeat(700)}`])('não é criação: %s', (t) => {
        expect(comecar(t)).toBeNull();
    });
    it('sem semIA só com "sem ia" no texto', () => {
        expect(comecarCriacao('crie uma técnica de fogo')).toBeNull();
        expect(comecarCriacao('crie uma técnica de fogo sem ia')).toMatchObject({ tipo: 'magia' });
    });
    it('"faz um ataque com a <item da ficha>" é usar, não criar', () => {
        expect(comecar('faz um ataque com a Bola Ardente', { ficha: { ataquesElementais: [{ nome: 'Bola Ardente' }] } })).toBeNull();
    });
    it('nome, pedido, alvo e categoria', () => {
        expect(comecar('crie a técnica Punho de Brasa que queima').dados).toEqual({ nome: 'Punho de Brasa', pedido: 'que queima' });
        expect(comecar('crie uma técnica chamada Lótus Negra com 3d10').dados).toEqual({ nome: 'Lótus Negra', pedido: 'com 3d10' });
        expect(comecar('crie um poder "Olho do Céu"').dados).toMatchObject({ nome: 'Olho do Céu', categoria: 'poder' });
        expect(comecar('invente um jutsu de vento para o Bruno', { nomes: ['Bruno'] }).dados).toMatchObject({ alvo: 'Bruno', pedido: 'de vento' });
        expect(comecar('quero criar uma Forma').dados.categoria).toBe('forma');
        expect(comecar('cria uma passiva').dados).toMatchObject({ categoria: 'habilidade', funcao: 'reforco' });
    });
});

describe('fluxos completos', () => {
    it('técnica: etapas até o cartão', async () => {
        const c = comecar('crie uma técnica');
        expect(perguntaDaCriacao(c).opcoes).toContain('Fogo');
        const p = responder(c, ['Fogo', '⚔️ Ataque', 'Sopro Rubro', 'Forte', 'Alcance 6', 'Queimado', 'Um sopro.']);
        expect(p.pronto).toBe(true);
        soTextos(p.criacao);
        const { r, objeto } = await executar(p.criacao);
        expect(r.ok).toBe(true);
        expect(objeto).toMatchObject({ nome: 'Sopro Rubro', elemento: 'Fogo', alcanceQuad: 6 });
        expect(objeto.aplicaEstados[0].id).toBe('queimado');
        expect(objeto.dadosExtraQtd * objeto.dadosExtraFaces).toBeLessThanOrEqual(50);
    });
    it('poder de golpe: etapas até o cartão', async () => {
        const p = responder(comecar('crie um poder'), ['⚔️ Golpe', 'inventa você', '4d10', 'Corpo a corpo', 'Nenhum', '10% de mana', 'escreve você']);
        expect(p.pronto).toBe(true);
        const { r, objeto } = await executar(p.criacao);
        expect(r.ok).toBe(true);
        expect(objeto).toMatchObject({ dadosQtd: 4, dadosFaces: 10 });
        expect(Number(objeto.custoPercentual)).toBe(10);
        expect(objeto.nome.length).toBeGreaterThan(3);
    });
    it('Forma: bônus e custo por turno', async () => {
        const p = responder(comecar('crie uma forma'), ['Modo Sábio', 'poder x10, acerto +3', '5% de aura por turno', 'pular']);
        expect(p.pronto).toBe(true);
        const { r, args } = await executar(p.criacao);
        expect(r.ok).toBe(true);
        expect(args.efeitos).toEqual(expect.arrayContaining([expect.objectContaining({ atributo: 'poder_direto', propriedade: 'mformas', valor: 10 })]));
        expect(args.custoPorTurno).toEqual([{ modo: 'percMax', valor: 5, energia: 'aura' }]);
    });
    it('cancelar, voltar, pular e "criar já"', () => {
        const c = comecar('crie uma técnica');
        expect(avancarCriacao(c, 'Cancelar')).toEqual({ cancelado: true });
        expect(avancarCriacao(c, 'voltar').aviso).toContain('começo');
        const a = avancarCriacao(c, 'Gelo').criacao;
        expect(a.etapa).toBe('funcao');
        const v = avancarCriacao(a, 'voltar').criacao;
        expect(v.etapa).toBe('elemento');
        expect(v.dados.elemento).toBeUndefined();
        const d = responder(c, ['pular', 'pular', 'pular', 'pular', 'pular', 'pular']);
        expect(d.criacao.dados).toMatchObject({ elemento: 'Neutro', funcao: 'ataque', forca: 'media', alcance: 'pular' });
        const f = responder(c, ['Fogo', 'Ataque']).criacao;
        expect(perguntaDaCriacao(f).opcoes).toContain('✅ Criar já');
        expect(avancarCriacao(f, '✅ Criar já').pronto).toBe(true);
    });
    it('instrução para outra IA e volta às perguntas', () => {
        const c = comecar('crie uma técnica');
        const i = avancarCriacao(c, '📋 Instrução para outra IA');
        expect(i).toMatchObject({ instrucao: true, criacao: { etapa: 'colar' } });
        expect(avancarCriacao(i.criacao, 'perguntas').criacao.etapa).toBe('elemento');
        expect(avancarCriacao(i.criacao, 'blá').aviso).toBeTruthy();
        expect(avancarCriacao(i.criacao, '{"nome":"A","elemento":"Fogo"}').colado.itens).toHaveLength(1);
    });
    it.each([
        [[], 'xuxu', 'elemento'], [['Fogo'], 'sei lá o que', 'funcao'], [['Fogo', 'Ataque', 'N'], 'muito bonito', 'forca'],
        [['Fogo', 'Ataque', 'N', 'Forte'], 'ali', 'alcance'], [['Fogo', 'Ataque', 'N', 'Forte', '6'], 'derretido', 'efeitos'], [['Fogo', 'Reforço', 'N'], 'ficar legal', 'bonus'],
    ])('resposta inválida repete a pergunta (%j + %s)', (antes, ruim, etapa) => {
        const c = responder(comecar('crie uma técnica'), antes).criacao;
        const p = avancarCriacao(c, ruim);
        expect(p.aviso).toBeTruthy();
        expect(p.criacao.etapa).toBe(etapa);
        expect(p.criacao.dados).toEqual(c.dados);
    });
    it('custo inválido no poder repete', () => {
        const c = responder(comecar('crie um poder'), ['Golpe', 'N', 'Forte', '6', 'Nenhum']).criacao;
        expect(avancarCriacao(c, 'sei lá quanto').aviso).toBeTruthy();
        expect(avancarCriacao(c, '15').criacao.dados.custo).toBe('custo 15%');
    });
});

describe('argsDaCriacao passa pela ferramenta real', () => {
    const FUNCOES = ['ataque', 'teste', 'cura', 'escudo', 'reforco'];
    const dados = { nome: 'X y', bonus: 'acerto +3', efeitos: 'queimado', alcance: 'alcance 6', descricao: 'escrever' };
    it.each(ELEMENTOS_CONHECIDOS)('técnica de %s: todas as funções e forças', async (elemento) => {
        const limite = getNivelLimiteDados(elemento)?.limite;
        const faixa = faixaCustoDoElemento(elemento);
        for (const funcao of FUNCOES) for (const forca of ['leve', 'media', 'forte', 'maxima']) {
            const { r, objeto } = await executar({ tipo: 'magia', dados: { ...dados, elemento, funcao, forca } });
            const rot = `${funcao} ${forca}`;
            expect(r.erro, rot).toBeUndefined();
            if (limite) expect((objeto.dadosExtraQtd || 0) * (objeto.dadosExtraFaces || 0), rot).toBeLessThanOrEqual(limite);
            if (['ataque', 'teste'].includes(funcao)) expect(objeto.dadosExtraQtd, rot).toBeGreaterThan(0);
            if (faixa) {
                const custo = objeto.suporte ? objeto.suporte.custoPercentual : objeto.custoValor;
                expect(custo, rot).toBeGreaterThanOrEqual(faixa.min);
                expect(custo, rot).toBeLessThanOrEqual(faixa.max);
            }
        }
    });
    it.each(['habilidade', 'forma', 'poder', 'ocular'])('poder categoria %s', async (categoria) => {
        for (const funcao of FUNCOES) for (const forca of ['leve', 'forte', 'maxima']) {
            const { r, objeto } = await executar({ tipo: 'poder', dados: { ...dados, bonus: 'poder x3, acerto +3', custo: 'custo 10%', categoria, funcao, forca } });
            expect(r.erro, `${funcao} ${forca}`).toBeUndefined();
            expect(objeto.categoria).toBe(categoria);
        }
    });
    it('dados crescem com a força e o poder usa a ficha como régua', () => {
        const n = (d) => d.qtd * d.faces;
        const v = ['leve', 'media', 'forte', 'maxima'].map(f => n(dadosDaForca('Gelo', f)));
        expect([...v].sort((a, b) => a - b)).toEqual(v);
        const { args } = argsDaCriacao({ tipo: 'poder', dados: { nome: 'N', funcao: 'ataque', forca: 'forte' } }, { ficha: { poderes: [{ dadosQtd: 30, dadosFaces: 10 }] } });
        expect(args.dadosQtd * args.dadosFaces).toBe(300);
    });
    it('o que não tem mecânica fica avisado e escrito na descrição', () => {
        const { args, avisos } = argsDaCriacao(comecar('crie uma técnica de fogo que empurra o alvo'));
        expect(avisos.join(' ')).toContain('empurrar');
        expect(args.descricao).toContain('Na mesa:');
    });
});

const magia = { nome: 'Bola Ardente', elemento: 'Fogo', dadosExtraQtd: 3, dadosExtraFaces: 10, alcanceQuad: 6, areaQuad: 0, custoValor: 5, aplicaEstados: [{ id: 'queimado', stacks: 1, duracao: '2' }] };
const poder = { nome: 'Punho', categoria: 'poder', dadosQtd: 5, dadosFaces: 10, alcance: 1, area: 0, custoPercentual: 20 };

describe('lerAjuste', () => {
    it.each([
        ['mais forte', { dadosExtraQtd: 4, dadosExtraFaces: 10 }], ['mais fraca', { dadosExtraQtd: 2 }], ['aumenta o dano em 1d10', { dadosExtraQtd: 4 }], ['diminui o dano em 1d10', { dadosExtraQtd: 2 }],
        ['4d10', { dadosExtraQtd: 4, dadosExtraFaces: 10 }], ['alcance 10', { alcanceQuad: 10 }], ['mais alcance', { alcanceQuad: 10 }], ['menos alcance', { alcanceQuad: 3 }],
        ['em área', { areaQuad: 2 }], ['sem área', { areaQuad: 0 }], ['muda o nome para Sol Negro', { nome: 'Sol Negro' }], ['muda a descrição para um sol', { descricao: 'um sol' }], ['muda o elemento para gelo', { elemento: 'Gelo' }],
    ])('técnica: %s', (t, args) => { expect(lerAjuste(t, 'magia', magia).args).toMatchObject(args); });
    it('estados: soma, tira e troca', () => {
        const ids = (t) => lerAjuste(t, 'magia', magia).args.aplicaEstados.map(e => e.id);
        expect(ids('adiciona sangrando por 2 turnos')).toEqual(['queimado', 'sangrando']);
        expect(ids('tira o queimado')).toEqual([]);
        expect(ids('sem estados')).toEqual([]);
        expect(ids('troca o queimado por sangrando')).toEqual(['sangrando']);
        expect(lerAjuste('tira o lento', 'magia', magia).aviso).toContain('Queimado');
    });
    it('poder: custo, força e bônus', () => {
        expect(lerAjuste('custo 8', 'poder', poder).args).toEqual({ custoPercentual: 8 });
        expect(lerAjuste('mais barata', 'poder', poder).args.custoPercentual).toBe(15);
        expect(lerAjuste('mais cara', 'poder', poder).args.custoPercentual).toBe(26);
        expect(lerAjuste('mais forte', 'poder', poder).args.dadosQtd).toBeGreaterThan(5);
        expect(lerAjuste('acerto +3', 'poder', poder).args.efeitos).toHaveLength(1);
    });
    it('limites: teto de dados e custo automático', () => {
        expect(lerAjuste('mais forte', 'magia', { ...magia, dadosExtraQtd: 5 }).aviso).toContain('teto');
        expect(lerAjuste('aumenta o dano em 2d10', 'magia', { ...magia, dadosExtraQtd: 5 }).aviso).toContain('teto');
        expect(lerAjuste('dano 9999', 'magia', magia).aviso).toBeTruthy();
        expect(lerAjuste('custo 8', 'magia', magia).aviso).toContain('custo padrão');
    });
    it.each(['', 'mais uma técnica de gelo', 'faz uma técnica de gelo', 'mais forte que o dele?', 'abre o mapa', 'muda o clima para chuva', 'coloca música', 'mais', 'faz chover', 'tira 5 de vida', 'sem querer', 'faz o teste', 'bom dia', `mais forte ${'x'.repeat(400)}`])('não é ajuste: %s', (t) => {
        expect(lerAjuste(t, 'magia', magia)).toBeNull();
        expect(lerAjuste(t, 'poder', poder)).toBeNull();
    });
    it('sem objeto ou tipo desconhecido', () => {
        expect(lerAjuste('mais forte', 'magia', null)).toBeNull();
        expect(lerAjuste('mais forte', 'item', magia)).toBeNull();
    });
    it('botões rápidos', () => {
        expect(ajustesRapidos('magia', magia)).toEqual(['Mais forte', 'Mais fraca', 'Mais alcance', 'Em área']);
        expect(ajustesRapidos('poder', {})).toEqual([]);
    });
});

describe('itemCitado e cartaoParaAjustar', () => {
    const ficha = { ataquesElementais: [{ id: 1, nome: 'Bola Ardente' }], poderes: { a: { id: 2, nome: 'Muralha' } } };
    it('acha o item e devolve o resto da frase', () => {
        expect(itemCitado('deixa a Bola Ardente mais forte', ficha)).toMatchObject({ tipo: 'magia', texto: 'deixa mais forte' });
        expect(itemCitado('mais forte a muralha', ficha)).toMatchObject({ tipo: 'poder', texto: 'mais forte' });
        expect(itemCitado('abre a ficha', ficha)).toBeNull();
        expect(itemCitado('mais forte', null)).toBeNull();
    });
    const carta = { id: 'p1', tipo: 'magia', estado: 'nova', objeto: magia };
    const ai = (x) => ({ role: 'ai', ...x });
    it('cartão aberto nas últimas 3 respostas; local só sem resposta da IA depois', () => {
        expect(cartaoParaAjustar([ai({ local: 'x', propostas: [carta] })])).toEqual({ cartao: carta, local: true });
        expect(cartaoParaAjustar([ai({ local: 'x', propostas: [carta] }), ai({})]).local).toBe(false);
        expect(cartaoParaAjustar([ai({ propostas: [carta] }), ai({}), ai({}), ai({})])).toBeNull();
        expect(cartaoParaAjustar([ai({ propostas: [{ ...carta, estado: 'substituida' }] })])).toBeNull();
        expect(cartaoParaAjustar(null)).toBeNull();
    });
});

describe('colado de outra IA', () => {
    const json = (x) => JSON.stringify(x);
    const bom = json({ formato: 'tecnica-sexta', itens: [{ nome: 'A', elemento: 'Fogo', dadosExtraQtd: 2, dadosExtraFaces: 10 }] });
    it('bom, com texto em volta e vírgula sobrando', () => {
        expect(lerCriacaoColada(`Aqui:\n\`\`\`json\n${bom}\n\`\`\``)).toMatchObject({ ok: true, tipo: 'magia', deixados: 0 });
        expect(lerCriacaoColada('{"formato":"poder-sexta","itens":[{"nome":"B",},],}')).toMatchObject({ ok: true, tipo: 'poder', itens: [{ nome: 'B' }] });
        expect(ehCriacaoColada(bom)).toBe('magia');
        expect(ehCriacaoColada('{"formato":"npc-sexta"}')).toBeNull();
    });
    it.each([['cortado', bom.slice(0, -10), 'cortado'], ['sem JSON', 'oi', 'Não achei'], ['sem nome', '{"itens":[{"x":1}]}', 'sem nenhuma'], ['gigante', 'x'.repeat(80001), 'grande']])('%s', (_, t, msg) => {
        const r = lerCriacaoColada(t);
        expect(r.ok).toBe(false);
        expect(r.erro).toContain(msg);
    });
    it('a instrução colada de volta não vira cartão', () => {
        for (const tipo of ['magia', 'poder']) expect(lerCriacaoColada(montarPromptCriacao({ tipo })).erro).toContain('instrução');
    });
    it('campos de controle injetados não passam', () => {
        const r = lerCriacaoColada('{"itens":[{"nome":"A","alvo":"Bruno","editar":"x","substitui":"y","removerHabilidades":["z"],"__proto__":{"alvo":"Bruno"},"constructor":{"a":1},"xyz":1}]}');
        expect(r.itens).toHaveLength(1);
        expect(Object.keys(r.itens[0])).toEqual(['nome']);
        expect(r.itens[0].alvo).toBeUndefined();
        expect({}.alvo).toBeUndefined();
    });
    it('mais de 10 itens: corta e conta', () => {
        const r = lerCriacaoColada(json(Array.from({ length: 13 }, (_, i) => ({ nome: `T${i}` }))));
        expect(r.itens).toHaveLength(MAX_COLADOS);
        expect(r.deixados).toBe(3);
    });
    it('instrução leva nome, elemento, formato e regras', () => {
        const t = montarPromptCriacao({ tipo: 'magia', dados: { nome: 'Sol', pedido: 'de fogo que queima' } });
        ['"tecnica-sexta"', 'chamada "Sol"', 'de Fogo', 'queimado', 'Elementos Básicos'].forEach(x => expect(t).toContain(x));
        expect(montarPromptCriacao({ tipo: 'poder' })).toContain('"poder-sexta"');
    });
});

describe('correções do QA', () => {
    const poder = { nome: 'P', categoria: 'poder', custoPercentual: 20, dadosQtd: 4, dadosFaces: 10 };
    it.each([['aumenta o custo em 5', 25], ['diminui o custo em 5', 15], ['aumenta o custo para 30', 30], ['custo 8%', 8]])('%s → custo %i', (t, custo) => {
        expect(lerAjuste(t, 'poder', poder).args.custoPercentual).toBe(custo);
    });
    it('poder ocular guarda a categoria; "me crie" também vale', () => {
        expect(comecarCriacao('crie um poder ocular chamado Olho', { semIA: true }).dados).toMatchObject({ categoria: 'ocular', nome: 'Olho' });
        expect(comecarCriacao('me crie uma técnica de fogo', { semIA: true })).toMatchObject({ tipo: 'magia' });
    });
    it('"cura recebida" é bônus, não cura', () => {
        expect(mecanicasDaCriacao(comecarCriacao('crie uma habilidade com cura recebida 30%', { semIA: true })).funcao).toBe('reforco');
    });
    it('"com sono" não vira o estado Dormindo', () => { expect(lerAjuste('com sono', 'poder', poder)).toBeNull(); });
});
