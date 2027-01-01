import { describe, it, expect } from 'vitest';
import { comecarCriacao, avancarCriacao, argsDaCriacao, perguntaDaCriacao, lerAjuste, lerCriacaoColada, ehCriacaoColada, ajustesRapidos } from './criacaoGuiada.js';
import { pedidoDeTierList, ranksPorPoder, lerGolpes, lerNiveis } from './criacaoCombo.js';
import { lerMecanicas } from './mecanicasTexto.js';
import { normalizarProposta, descreverExtrasProposta } from './sextaFeiraCriacao.js';
import { criacaoPendente, ajusteDoNpc } from './npcGuiado.js';
import { LIMITES } from './combos.js';
import { EMPURRAO_MAXIMO } from './empurrao.js';

const comecar = (t, o = {}) => comecarCriacao(t, { semIA: true, ...o });
const andar = (c, ...respostas) => respostas.reduce((x, r) => avancarCriacao(x, r).criacao, c);

describe('voltar, cancelar e pular', () => {
    it.each(['crie uma espada', 'crie um item', 'crie um combo', 'crie um follow up'])('"%s": cancelar encerra', (t) => {
        expect(avancarCriacao(comecar(t), 'cancelar')).toEqual({ cancelado: true });
    });

    it.each(['crie um item', 'crie um combo', 'crie um follow up'])('"%s": voltar no começo só avisa', (t) => {
        const c = comecar(t);
        const r = avancarCriacao(c, 'voltar');
        expect(r.aviso).toMatch(/começo/);
        expect(r.criacao).toEqual(c);
    });

    it('item: voltar desfaz uma etapa de cada vez', () => {
        const fim = andar(comecar('crie uma espada'), 'Aurora', 'rara', 'forte', 'acerto +2');
        expect(fim.etapa).toBe('efeitos');
        const etapas = [];
        let c = fim;
        for (let i = 0; i < 4; i++) { c = avancarCriacao(c, 'voltar').criacao; etapas.push(c.etapa); }
        expect(etapas).toEqual(['bonus', 'forca', 'raridade', 'nome']);
        expect(c.dados).toMatchObject({ tipoItem: 'arma', armaTipo: 'espada' });
    });

    it('pular todas as etapas de uma arma dá uma arma comum válida', () => {
        let c = comecar('crie um item');
        expect(avancarCriacao(c, 'pular').aviso).toMatch(/arma, armadura ou artefato/);
        c = andar(c, 'arma', 'pular', 'pular', 'pular', 'pular', 'pular');
        const r = avancarCriacao(c, 'pular');
        expect(r.pronto).toBe(true);
        const a = argsDaCriacao(r.criacao);
        expect(a.args).toMatchObject({ tipo: 'arma', armaTipo: 'espada', raridade: 'comum', dadosQtd: 1, dadosFaces: 20 });
        expect(a.args.aoAcertar).toBeUndefined();
        expect(a.args.efeitosPassivos).toBeUndefined();
        expect(normalizarProposta('item', a.args).valido).toBe(true);
    });

    it('Follow Up: pular tudo usa reação, só em Combo e sem níveis', () => {
        const c = andar(comecar('crie um follow up'), 'pular', 'pular', 'pular');
        const r = avancarCriacao(c, 'pular');
        expect(r.pronto).toBe(true);
        expect(argsDaCriacao(r.criacao).args).toMatchObject({ nome: 'Resposta Imediata', acao: 'reacao', quando: 'combo' });
        expect(argsDaCriacao(r.criacao).args.niveis).toBeUndefined();
    });

    it('Combo: não dá para pular os golpes, mas nome e bônus sim', () => {
        const c = comecar('crie um combo');
        expect(avancarCriacao(c, 'pular').aviso).toMatch(/dois golpes/);
        const r = avancarCriacao(andar(c, 'Soco, Chute', 'pular'), 'pular');
        expect(r.pronto).toBe(true);
        expect(argsDaCriacao(r.criacao).args.nome).toBeTruthy();
    });

    it('"criar já" só vale com o mínimo preenchido', () => {
        const semRaridade = comecar('crie uma espada');
        expect(avancarCriacao(semRaridade, 'criar já').pronto).toBeUndefined();
        const comRaridade = andar(semRaridade, 'Aurora', 'rara');
        expect(perguntaDaCriacao(comRaridade).opcoes).toContain('✅ Criar já');
        expect(avancarCriacao(comRaridade, '✅ Criar já').pronto).toBe(true);
    });

    it.each([['nome', []], ['raridade', ['X']], ['forca', ['X', 'rara']], ['bonus', ['X', 'rara', 'forte']], ['efeitos', ['X', 'rara', 'forte', 'nenhum']]])('etapa %s tem pergunta com opções', (etapa, antes) => {
        const c = andar(comecar('crie uma espada'), ...antes);
        expect(c.etapa).toBe(etapa);
        const p = perguntaDaCriacao(c);
        expect(p.texto).toBeTruthy();
        expect(p.opcoes.length).toBeGreaterThan(0);
    });

    it.each([['raridade', ['X'], 'épica'], ['forca', ['X', 'rara'], 'sei lá'], ['bonus', ['X', 'rara', 'forte'], 'sorte infinita'], ['efeitos', ['X', 'rara', 'forte', 'nenhum'], 'fica bonita']])('etapa %s recusa resposta que não entende', (etapa, antes, resposta) => {
        const c = andar(comecar('crie uma espada'), ...antes);
        const r = avancarCriacao(c, resposta);
        expect(r.aviso).toBeTruthy();
        expect(r.criacao).toBe(c);
    });
});

describe('entradas vazias ou de tipo errado', () => {
    it.each(['', null, undefined, '   '])('resposta %j não quebra nem avança o tipo do item', (v) => {
        const r = avancarCriacao(comecar('crie um item'), v);
        expect(r.criacao.etapa).toBe('tipoItem');
        expect(r.aviso).toBeTruthy();
    });

    it.each([null, undefined, '', 42, {}])('leitores aceitam %j', (v) => {
        expect(lerMecanicas(v)).toEqual({});
        expect(lerGolpes(v).golpes.length).toBeLessThanOrEqual(1);
        expect(lerNiveis(v).niveis).toEqual([]);
        expect(ehCriacaoColada(v)).toBeNull();
        expect(pedidoDeTierList(v)).toBeNull();
    });

    it('ajuste sem objeto, tipo desconhecido, pergunta ou texto longo é ignorado', () => {
        expect(lerAjuste('mais forte', 'item', null)).toBeNull();
        expect(lerAjuste('mais forte', 'npc', { nome: 'X' })).toBeNull();
        expect(lerAjuste('mais forte?', 'item', { nome: 'X', tipo: 'arma' })).toBeNull();
        expect(lerAjuste(`adiciona ${'a'.repeat(400)}`, 'combo', { passos: [] })).toBeNull();
    });

    it('ranks por Poder ignoram quem não tem nome ou Poder', () => {
        expect(ranksPorPoder(null)).toEqual([]);
        expect(ranksPorPoder([null, { nome: 'a' }, { poderCalculado: 5 }, { nome: 'b', poderCalculado: -1 }])).toEqual([]);
        expect(ranksPorPoder({ x: { nome: 'z', poderCalculado: 1 } })).toEqual([{ nome: 'z', rank: 'S+' }]);
    });

    it('Combo respeita o limite de golpes e conta o que sobrou', () => {
        const muitos = Array.from({ length: LIMITES.passos + 4 }, (_, i) => `Golpe ${String.fromCharCode(65 + i)}`).join(', ');
        const r = lerGolpes(muitos);
        expect(r.golpes).toHaveLength(LIMITES.passos + 1);
        expect(r.sobrou).toBe(3);
        const c = comecar('crie um combo');
        expect(avancarCriacao(c, muitos).aviso).toMatch(/ficaram de fora/);
    });

    it('item de inventário que não é arma entra no Combo como golpe livre', () => {
        const ficha = { inventario: [{ id: 'a', nome: 'Anel Solar', tipo: 'artefato' }] };
        expect(lerGolpes('Anel Solar, Chute', ficha).golpes[0]).toEqual({ nome: 'Anel Solar', tipo: 'livre', acao: 'padrao' });
    });

    it.each([['empurra 999 casas', EMPURRAO_MAXIMO], ['empurra 0 casas', 1]])('"%s" fica nos limites', (t, casas) => {
        expect(lerMecanicas(t).empurrao.casas).toBe(casas);
    });

    it.each([['rouba 500% de vida', 100], ['executa o alvo abaixo de 99% da vida', 99]])('"%s" fica nos limites', (t, valor) => {
        expect(lerMecanicas(t).aoAcertar[0].valor).toBe(valor);
    });
});

describe('colar de outra IA', () => {
    const json = (itens, formato = 'item-sexta') => JSON.stringify({ formato, itens });

    it('recusa resposta acima do limite e a própria instrução', () => {
        expect(lerCriacaoColada('{'.repeat(80001)).erro).toMatch(/grande demais/);
        expect(lerCriacaoColada('Responda SÓ com um JSON {"nome":"x"}').erro).toMatch(/instrução/);
    });

    it.each([['[]'], ['{}'], [json([1, null, 'a', [], { nome: 5 }, { nome: '  ' }])], ['{"formato":"combo-sexta", nome: sem aspas}']])('JSON inútil %s vira erro, sem lançar', (t) => {
        const r = lerCriacaoColada(t, 'item');
        expect(r.ok).toBe(false);
        expect(r.erro).toBeTruthy();
    });

    it('JSON cortado é dito como cortado', () => {
        expect(lerCriacaoColada('{"formato":"combo-sexta","itens":[{"nome":"X",').erro).toMatch(/cortado/);
    });

    it('lê com texto em volta e vírgula sobrando', () => {
        const r = lerCriacaoColada('Claro!\n```json\n{"formato":"item-sexta","itens":[{"nome":"Orbe",},]}\n```\nBom jogo');
        expect(r).toMatchObject({ ok: true, tipo: 'item', itens: [{ nome: 'Orbe' }] });
    });

    it('corta no máximo de 10 e informa os deixados', () => {
        const r = lerCriacaoColada(json(Array.from({ length: 13 }, (_, i) => ({ nome: `I${i}` }))));
        expect(r.itens).toHaveLength(10);
        expect(r.deixados).toBe(3);
    });

    it('campos de controle, estranhos ou com objeto onde vai texto não passam', () => {
        const r = lerCriacaoColada(json([{ nome: 'X', tipo: { a: 1 }, raridade: ['x'], equipado: true, alvo: 'Bruno', editar: '1', substitui: 'p1', id: 9 }]));
        expect(r.itens).toEqual([{ nome: 'X' }]);
    });

    it('item colado com golpes inválidos em aoAcertar é descartado com aviso', () => {
        const n = normalizarProposta('item', { nome: 'E', tipo: 'arma', aoAcertar: [null, 'x', { tipo: 'nada', valor: 5 }, { tipo: 'curarAtacante', modo: 'percMax', valor: 5 }] });
        expect(n.objeto.aoAcertar).toHaveLength(1);
        expect(n.avisos.join()).toMatch(/3 efeito\(s\) "ao acertar"/);
    });

    it.each([['combo'], ['followup']])('%s com listas de tipo errado não lança', (tipo) => {
        expect(() => normalizarProposta(tipo, { nome: 'X', iniciador: 'a', passos: 'b', niveis: 7 })).not.toThrow();
    });
});

describe('campos novos na normalização', () => {
    it.each([0, -1, 'x', NaN, null])('empurrao %j é ignorado junto com o arremesso', (v) => {
        const { objeto } = normalizarProposta('poder', { nome: 'P', empurrao: v, arremesso: { puxa: true } });
        expect(objeto.empurrao).toBeUndefined();
        expect(objeto.arremesso).toBeUndefined();
    });

    it('empurrao é inteiro, limitado e descrito no cartão (puxa ou empurra)', () => {
        expect(normalizarProposta('poder', { nome: 'P', empurrao: 2.9 }).objeto.empurrao).toBe(2);
        const puxa = normalizarProposta('poder', { nome: 'P', empurrao: '999', arremesso: { puxa: true } }).objeto;
        expect(descreverExtrasProposta(puxa)).toContain(`💨 Puxa ${EMPURRAO_MAXIMO} casa(s)`);
        expect(descreverExtrasProposta({ empurrao: 3 })).toContain('💨 Empurra 3 casa(s)');
    });

    it('magia e arma aceitam aoAcertar com linha no cartão; artefato não', () => {
        const ao = [{ tipo: 'executarAlvo', valor: 10 }];
        for (const [tipo, dados] of [['magia', { nome: 'M', elemento: 'Fogo' }], ['item', { nome: 'E', tipo: 'arma' }]]) {
            const { objeto } = normalizarProposta(tipo, { ...dados, aoAcertar: ao });
            expect(objeto.aoAcertar).toHaveLength(1);
            expect(descreverExtrasProposta(objeto).join('\n')).toMatch(/Ao acertar: executa/);
        }
        expect(normalizarProposta('item', { nome: 'A', tipo: 'artefato', aoAcertar: ao }).objeto.aoAcertar).toBeUndefined();
    });
});

describe('técnica, poder e NPC como antes', () => {
    it.each([['crie uma técnica de fogo', 'magia'], ['crie um poder', 'poder'], ['crie uma habilidade passiva', 'poder'], ['crie uma Forma', 'poder']])('"%s" continua sendo %s', (t, tipo) => {
        expect(comecar(t).tipo).toBe(tipo);
    });

    it('NPC não é pego pela criação de item', () => {
        expect(comecar('crie um npc espadachim')).toBeNull();
    });

    it.each(['item', 'combo', 'followup', 'magia', 'poder', 'npc'])('criação %s pendente é retomada, ignorando recado', (tipo) => {
        const h = [{ role: 'ai', criacao: { tipo, etapa: 'nome', dados: {} } }, { role: 'ai', tipo: 'recado' }];
        expect(criacaoPendente(h)).toMatchObject({ tipo, etapa: 'nome' });
    });

    it('"mais forte" sem cartão de NPC não é ajuste de NPC', () => {
        expect(ajusteDoNpc('mais forte', null)).toBeNull();
        expect(ajusteDoNpc('mais forte', [{ role: 'ai', propostas: [{ tipo: 'item', estado: 'nova' }] }])).toBeNull();
    });

    it('ameaça desconhecida avisa com a lista', () => {
        const h = [{ role: 'ai', npcArgs: { nome: 'K', ameaca: 'comum' }, propostas: [{ id: 'p', tipo: 'npc', estado: 'nova' }] }];
        expect(ajusteDoNpc('ameaça gigantesca', h).aviso).toMatch(/As ameaças são/);
    });

    it('botões rápidos por tipo', () => {
        expect(ajustesRapidos('followup', {})).toEqual([]);
        expect(ajustesRapidos('combo', {})).toHaveLength(2);
        expect(ajustesRapidos('item', { tipo: 'arma', dadosQtd: 1 })).toContain('Sangrando');
    });
});
