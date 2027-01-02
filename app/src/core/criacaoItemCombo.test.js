import { describe, it, expect } from 'vitest';
import { comecarCriacao, avancarCriacao, argsDaCriacao, perguntaDaCriacao, lerAjuste, lerCriacaoColada, ehCriacaoColada, montarPromptCriacao, FORMATOS, FERRAMENTA } from './criacaoGuiada.js';
import { pedidoDeTierList, ranksPorPoder, lerGolpes, lerNiveis } from './criacaoCombo.js';
import { normalizarProposta } from './sextaFeiraCriacao.js';
import { lerMecanicas } from './mecanicasTexto.js';
import { ajusteDoNpc } from './npcGuiado.js';

const ficha = {
    poderes: [{ id: 1, nome: 'Corte Lunar', dadosQtd: 8, dadosFaces: 10, tipoAcao: 'bonus' }], ataquesElementais: [{ id: 2, nome: 'Bola Ardente', elemento: 'Fogo', dadosExtraQtd: 4, dadosExtraFaces: 10 }],
    inventario: [{ id: 3, nome: 'Espada Velha', tipo: 'arma', armaTipo: 'espada', dadosQtd: 1, dadosFaces: 20 }],
};
const TIPO = Object.fromEntries(Object.entries(FERRAMENTA).map(([t, f]) => [f, t]));
function criar(pedido, ...respostas) {
    let c = comecarCriacao(pedido, { semIA: true, ficha });
    respostas.forEach((r) => { if (c.etapa !== 'pronto') c = avancarCriacao(c, r, { ficha }).criacao; });
    const r = argsDaCriacao(c, { ficha });
    return { c, ...r, n: normalizarProposta(TIPO[r.ferramenta], r.args) };
}

describe('item do Arsenal sem a IA', () => {
    it('tudo dito de uma vez: só pergunta a força', () => {
        const c = comecarCriacao('crie uma espada lendária chamada Kusanagi com acerto +3 que rouba 5% de vida', { semIA: true });
        expect(c).toMatchObject({ tipo: 'item', etapa: 'forca', dados: { nome: 'Kusanagi', armaTipo: 'espada', raridade: 'lendaria' } });
        const { n } = criar('crie uma espada lendária chamada Kusanagi com acerto +3 que rouba 5% de vida', 'forte');
        expect(n.valido).toBe(true);
        expect(n.objeto).toMatchObject({ tipo: 'arma', dadosQtd: 156, dadosFaces: 4, aoAcertar: [{ tipo: 'curarAtacante', modo: 'percMax', valor: 5 }], efeitosPassivos: [{ atributo: 'acerto', valor: '3' }] });
    });
    it.each([['crie uma katana', 'espada'], ['crie uma pistola', 'arma de fogo'], ['crie um tridente', 'lança'], ['crie uma kunai', 'arremessável'], ['crie um sabre de luz', 'arma energética']])('%s → %s', (t, tipo) => expect(comecarCriacao(t, { semIA: true }).dados.armaTipo).toBe(tipo));
    it('a palavra do item faz parte do nome', () => expect(comecarCriacao('crie a Espada do Rei Demônio', { semIA: true }).dados.nome).toBe('Espada do Rei Demônio'));
    it('escudo com elemento é técnica; sozinho é a peça', () => {
        expect(comecarCriacao('crie um escudo de gelo que absorve 20%', { semIA: true }).tipo).toBe('magia');
        expect(comecarCriacao('crie um escudo', { semIA: true })).toMatchObject({ tipo: 'item', dados: { armaTipo: 'escudo' } });
    });
    it('artefato: bônus com condição, e avisa o que não cabe', () => {
        const { args, avisos } = criar('crie um anel de fogo que empurra', 'Anel do Vazio', 'rara', 'evasiva +2 em combate');
        expect(args).toMatchObject({ tipo: 'artefato', efeitosPassivos: [{ atributo: 'evasiva', valor: 2, quando: 'em_combate' }] });
        expect(avisos.join()).toMatch(/empurrar.*Fogo/);
    });
    it('poção que cura usa o Suporte do item', () => expect(criar('crie uma poção que cura 20%', 'inventa', 'comum', 'nenhum').n.objeto).toMatchObject({ nome: expect.stringMatching(/^Poção /), suporte: { cura: { percVida: 20 } } }));
    it('voltar desfaz o tipo da arma que veio junto', () => {
        const c = comecarCriacao('crie um item', { semIA: true });
        const a = avancarCriacao(c, 'espada').criacao;
        expect(a.dados).toMatchObject({ tipoItem: 'arma', armaTipo: 'espada' });
        expect(avancarCriacao(a, 'voltar').criacao).toMatchObject({ etapa: 'tipoItem', dados: {} });
    });
    const arma = { nome: 'Kusanagi', tipo: 'arma', raridade: 'rara', dadosQtd: 2, dadosFaces: 20, alcance: 1, efeitosPassivos: [{ atributo: 'acerto', propriedade: 'base', valor: 3 }], aoAcertar: [{ tipo: 'curarAtacante', modo: 'percMax', valor: 5 }] };
    it.each([
        ['mais forte', { dadosQtd: 3, dadosFaces: 20 }], ['raridade lendária', { raridade: 'lendaria' }], ['tira o roubo de vida', { aoAcertar: [] }], ['10 de alcance', { alcance: 10 }],
        ['acerto +5', { efeitosPassivos: [{ nome: 'acerto +5', atributo: 'acerto', propriedade: 'base', valor: 5 }] }],
    ])('ajuste "%s"', (t, args) => expect(lerAjuste(t, 'item', arma)).toEqual({ args }));
    it.each(['em área', 'custo 5', 'empurra 3'])('"%s" não existe em item: avisa', (t) => expect(lerAjuste(t, 'item', arma).aviso).toBeTruthy());
});

describe('Combo e Follow Up sem a IA', () => {
    it('golpes ligados à ficha, com bônus e ação entre parênteses', () => {
        const { n } = criar('crie um combo chamado Tempestade: Soco, Bola Ardente (acerto +2), Corte Lunar e Chute Final (ação bônus, 2d6 de dano extra)');
        expect(n.valido).toBe(true);
        expect(n.objeto.nome).toBe('Tempestade');
        expect(n.objeto.iniciador).toMatchObject({ nome: 'Soco', tipo: 'livre' });
        expect(n.objeto.passos).toMatchObject([{ nome: 'Bola Ardente', tipo: 'tecnica', refId: '2', buffs: [{ atributo: 'acerto', valor: 2 }] }, { nome: 'Corte Lunar', tipo: 'habilidade', acao: 'bonus' }, { nome: 'Chute Final', acao: 'bonus', buffs: [{ atributo: 'dano_dados', valor: '2d6' }] }]);
    });
    it('perguntas: um golpe só não basta; o bônus geral vale em cada golpe', () => {
        const c = comecarCriacao('crie um combo', { semIA: true });
        expect(perguntaDaCriacao(c, { ficha }).texto).toContain('Bola Ardente, Corte Lunar');
        expect(avancarCriacao(c, 'Soco', { ficha }).aviso).toMatch(/dois golpes/);
        const { n } = criar('crie um combo', 'Soco → Chute', 'X', 'acerto +1');
        expect([n.objeto.iniciador, ...n.objeto.passos].every(g => g.buffs.length === 1)).toBe(true);
    });
    it('bônus com condição não entra calado em Combo', () => expect(lerGolpes('Soco (acerto +3 em combate), Chute')).toMatchObject({ golpes: [{ nome: 'Soco' }, { nome: 'Chute' }], fora: ['acerto +3 (em combate)'] }));
    it('ajustes: adiciona, tira o último e não deixa tirar o primeiro', () => {
        const combo = { nome: 'T', iniciador: { nome: 'Soco' }, passos: [{ nome: 'Chute' }, { nome: 'Joelhada' }] };
        expect(lerAjuste('adiciona Golpe Final (acerto +2)', 'combo', combo).args.passos).toHaveLength(3);
        expect(lerAjuste('tira o último golpe', 'combo', combo)).toEqual({ args: { passos: [{ nome: 'Chute' }] } });
        expect(lerAjuste('tira o Soco', 'combo', combo).aviso).toMatch(/inicia/);
    });
    it('Follow Up com níveis por Combos finalizados', () => {
        expect(lerNiveis('acerto +2; com 2 combos acerto +4').niveis.map(x => [x.combos, x.buffs[0].valor])).toEqual([[0, 2], [2, 4]]);
        const { n } = criar('crie um follow up chamado Corte Lunar', 'reação', 'a qualquer momento', 'acerto +2; com 2 combos acerto +4');
        expect(n.objeto).toMatchObject({ nome: 'Corte Lunar', tipo: 'habilidade', refId: '1', acao: 'reacao', quando: 'qualquer', acoesPermitidas: ['reacao'] });
        expect(n.objeto.niveis).toHaveLength(2);
    });
});

describe('Tier List sem a IA', () => {
    const nomes = ['Bruno', 'Ana'];
    it.each([['monte a tier list', { porPoder: true }], ['tier list: Bruno em S, Ana em A+', { ranks: [{ nome: 'Bruno', rank: 'S' }, { nome: 'Ana', rank: 'A+' }] }], ['tier list: S: Bruno; A: Ana', { ranks: [{ nome: 'Bruno', rank: 'S' }, { nome: 'Ana', rank: 'A' }] }],
        ['faz uma tier list com Ana e Bruno em Z-', { ranks: [{ nome: 'Ana', rank: 'Z-' }, { nome: 'Bruno', rank: 'Z-' }] }], ['o que é tier list?', null], ['abre a tier list', null]])('%s', (t, r) => expect(pedidoDeTierList(t, nomes)).toEqual(r));
    it('pelo Poder: o mais forte abre a lista', () => expect(ranksPorPoder([{ nome: 'b', poderCalculado: 50 }, { nome: 'a', poderCalculado: 100 }, { nome: 'c', poderCalculado: 0 }])).toEqual([{ nome: 'a', rank: 'S+' }, { nome: 'b', rank: 'S-' }]));
});

describe('mecânicas que ela passou a ler', () => {
    it.each([
        ['empurra 4 casas', { empurrao: { casas: 4, puxa: false } }], ['puxa o alvo 3 metros', { empurrao: { casas: 2, puxa: true } }], ['rouba 10% de mana', { aoAcertar: [{ tipo: 'drenarEnergiaAlvo', modo: 'percMax', valor: 10, energia: 'mana', roubar: true }] }],
        ['executa o alvo abaixo de 15% da vida', { aoAcertar: [{ tipo: 'executarAlvo', valor: 15 }] }], ['acerto +3 contra alvos sangrando', { bonus: [{ atributo: 'acerto', propriedade: 'base', quando: 'alvo_com_estado:sangrando', valor: 3 }] }],
        ['poder x5 em combate', { bonus: [{ atributo: 'poder_direto', quando: 'em_combate', valor: 5 }] }],
    ])('%s', (t, r) => expect(lerMecanicas(t)).toMatchObject(r));
    it('o estado e o custo da condição não viram efeito do golpe', () => {
        expect(lerMecanicas('acerto +3 contra alvos sangrando').estados).toBeUndefined();
        expect(lerMecanicas('rouba 10% de mana').custo).toBeUndefined();
        expect(lerMecanicas('não empurra').empurrao).toBeUndefined();
    });
    it('a mesma coisa com e sem condição convivem', () => expect(lerMecanicas('acerto +2, acerto +3 contra alvo sangrando').bonus).toHaveLength(2));
    it('poder com golpe, empurrão e bônus; técnica avisa que não empurra', () => {
        const p = criar('crie um poder de ataque que empurra 4 casas e rouba 10% de mana, acerto +2, alcance 3, forte, custo 10%', 'Impacto', 'escreve');
        expect(p.n.objeto).toMatchObject({ empurrao: 4, aoAcertar: [{ tipo: 'drenarEnergiaAlvo' }], efeitos: [{ atributo: 'acerto' }], uso: 'ataque' });
        const t = criar('crie uma técnica de fogo que executa abaixo de 10% e empurra', 'Pira', 'forte', '6', 'escreve');
        expect(t.n.objeto.aoAcertar).toEqual([expect.objectContaining({ tipo: 'executarAlvo', valor: 10 })]);
        expect(t.avisos.join()).toContain('empurrar');
    });
});

describe('colar de outra IA e NPC', () => {
    it.each(Object.keys(FORMATOS))('instrução e leitura de %s', (tipo) => {
        expect(montarPromptCriacao({ tipo, dados: { nome: 'X' } })).toContain(`"formato": "${FORMATOS[tipo]}"`);
        const colado = JSON.stringify({ formato: FORMATOS[tipo], itens: [{ nome: 'X', invalido: 1 }] });
        expect(ehCriacaoColada(colado)).toBe(tipo);
        expect(lerCriacaoColada(colado)).toMatchObject({ ok: true, tipo, itens: [{ nome: 'X' }] });
    });
    it('"mais forte" sobe um nível de ameaça do NPC', () => {
        const h = (ameaca, estado = 'nova') => [{ role: 'ai', npcArgs: { nome: 'Kage', ameaca }, propostas: [{ id: 'p1', tipo: 'npc', estado }] }];
        expect(ajusteDoNpc('mais forte', h('comum'))).toEqual({ args: { nome: 'Kage', ameaca: 'forte' }, substitui: 'p1' });
        expect(ajusteDoNpc('ameaça chefe', h('comum')).args.ameaca).toBe('chefe');
        expect(ajusteDoNpc('mais forte', h('calamidade')).aviso).toMatch(/maior/);
        expect(ajusteDoNpc('mais forte', h('comum', 'aplicada'))).toBeNull();
    });
});

describe('condições, negações e conversa (revisão)', () => {
    it.each(['acerto +5 quando estiver com pouca vida', 'evasiva +3 enquanto estiver voando', 'acerto +5 na primeira rodada', 'acerto +2 por combo', 'acerto +5 contra demônios', 'acerto +5 à noite', 'poder x5 quando estiver com menos de 30% de vida', 'dano extra 2d6 contra dragões', 'contra alvos com mais de 50% de vida, acerto +2'])('"%s": não vira bônus permanente', (t) => {
        const m = lerMecanicas(t);
        expect(m.bonus).toBeUndefined();
        expect(m.debuffs).toBeUndefined();
        expect(m.semMecanica).toContain('um bônus que só vale em certa situação');
        expect(lerAjuste(t, 'poder', { nome: 'P', dadosQtd: 2, dadosFaces: 10 })?.args).toBeUndefined();
    });
    it.each(['acerto +3 enquanto estiver ligado', 'acerto +3 quando ativado', 'acerto +3 contra o inimigo', 'acerto +3 por 2 turnos'])('"%s": vale normal', (t) => expect(lerMecanicas(t).bonus).toEqual([{ atributo: 'acerto', propriedade: 'base', valor: 3 }]));
    it('menos de metade da vida é condição, não debuff', () => expect(lerMecanicas('+2 de acerto quando o alvo tiver menos de metade da vida')).toMatchObject({ bonus: [{ quando: 'alvo_vida_abaixo:50', valor: 2 }] }));
    it('a condição não engole o resto', () => {
        expect(lerMecanicas('acerto +5 contra alvos sangrando e evasiva +2').bonus).toHaveLength(2);
        expect(lerMecanicas('se o alvo estiver paralisado, causa 4d10 e sangrando')).toMatchObject({ dados: { qtd: 4 }, estados: [{ id: 'sangrando' }], semMecanica: ['a condição (o efeito vale sempre)'] });
        expect(lerMecanicas('em combate, acerto +3').bonus[0].quando).toBe('em_combate');
    });
    it.each(['o alvo não pode ser empurrado', 'imune a empurrão', 'puxa a espada e ataca', 'atrai a atenção dos inimigos', 'afasta o mal', 'nunca rouba vida', 'finaliza o combo com uma explosão de 50% do poder', 'um escudo que absorve 30% da vida'])('"%s": nada ao acertar', (t) => { const m = lerMecanicas(t); expect(m.aoAcertar).toBeUndefined(); expect(m.empurrao).toBeUndefined(); });
    it('ordem invertida e custo preservado', () => {
        expect(lerMecanicas('quando acerta, recupera 5% de mana')).toMatchObject({ aoAcertar: [{ tipo: 'energiaAtacante', valor: 5 }] });
        expect(lerMecanicas('ao acertar se cura em 10%').aoAcertar[0].valor).toBe(10);
        expect(lerMecanicas('um golpe que finaliza o inimigo atordoado com 3d10 e 10% de custo').dados).toEqual({ qtd: 3, faces: 10 });
    });
    it('reforço de técnica não guarda condição: fica de fora com aviso', () => {
        const { n, avisos } = criar('crie uma técnica de fogo de cura que dá acerto +3 em combate', 'X', 'média', 'escreve');
        expect(n.objeto.suporte.buffs).toEqual([]);
        expect(avisos.join()).toContain('condição');
    });
    it.each(['puxa vida', 'puxa, que legal', 'empurra com a barriga', 'empurra o Zé', 'rouba a cena'])('conversa "%s" não mexe no cartão', (t) => expect(lerAjuste(t, 'poder', { nome: 'P', dadosQtd: 2, dadosFaces: 10 })).toBeNull());
    it.each(['bota fé', 'coloca mais um turno'])('conversa "%s" não vira golpe', (t) => expect(lerAjuste(t, 'combo', { nome: 'T', iniciador: { nome: 'Soco' }, passos: [{ nome: 'Chute' }] })).toBeNull());
    it('golpes sem o enfeite da frase; alvo do Combo reconhecido', () => {
        const nomes = (t) => { const c = comecarCriacao(t, { semIA: true, nomes: ['Bruno'] }); return [c.dados.alvo, ...lerGolpes(c.dados.golpes).golpes.map(g => g.nome)]; };
        expect(nomes('crie um combo devastador com Punho Rubro e Bola Ardente')).toEqual([undefined, 'Punho Rubro', 'Bola Ardente']);
        expect(nomes('crie um combo para o Bruno com Soco, Chute')).toEqual(['Bruno', 'Soco', 'Chute']);
        expect(nomes('crie um combo com o Soco, o Chute e a Joelhada')).toEqual([undefined, 'Soco', 'Chute', 'Joelhada']);
        expect(comecarCriacao('crie um follow up chamado Revide que gasta reação', { semIA: true }).dados).toMatchObject({ nome: 'Revide', acao: 'reacao' });
    });
    it('peça com elemento pode ser técnica', () => {
        const c = comecarCriacao('crie uma lâmina de vento', { semIA: true });
        expect(perguntaDaCriacao(c).opcoes).toContain('✨ É uma técnica');
        expect(avancarCriacao(c, '✨ É uma técnica').criacao).toMatchObject({ tipo: 'magia', dados: { pedido: 'lâmina de vento' } });
    });
    it('Tier List: minúsculas depois de "em", sem alguém, e comentário não monta', () => {
        expect(pedidoDeTierList('tier list: Bruno em s, Ana em a', ['Bruno', 'Ana']).ranks.map(r => r.rank)).toEqual(['S', 'A']);
        expect(pedidoDeTierList('monta a tier list sem o Bruno', ['Bruno'])).toEqual({ porPoder: true, fora: ['Bruno'] });
        expect(pedidoDeTierList('a tier list ficou ótima', ['Bruno'])).toBeNull();
    });
    it.each(['quando o alvo não estiver sangrando, acerto +3', 'acerto +3 contra alvos sem sangramento', 'contra alvos sangrando ou queimados, acerto +3'])('"%s": nem bônus, nem estado', (t) => {
        const m = lerMecanicas(t);
        expect([m.bonus, m.estados]).toEqual([undefined, undefined]);
        expect(m.semMecanica).toContain('um bônus que só vale em certa situação');
    });
    it('mais frases de Combo e Tier List', () => {
        expect(comecarCriacao('crie um combo forte de fogo com Soco e Chute', { semIA: true }).dados.golpes).toBe('Soco e Chute');
        expect(lerGolpes('A Lâmina, O Fim').golpes.map(g => g.nome)).toEqual(['A Lâmina', 'O Fim']);
        const nomes = ['Bruno', 'Ana', 'Caio'];
        expect(pedidoDeTierList('tier list: Bruno em S, Ana em A, sem o Caio', nomes).ranks).toHaveLength(2);
        expect(pedidoDeTierList('monta a tier list sem o Bruno, a Ana e o Caio', nomes).fora).toHaveLength(3);
        expect(lerMecanicas('enquanto a forma durar, poder x5').bonus).toHaveLength(1);
    });
    it('negação só conta antes do estado', () => {
        expect(lerMecanicas('acerto +3 contra alvo sangrando, sem custo').bonus).toMatchObject([{ quando: 'alvo_com_estado:sangrando' }]);
        expect(lerMecanicas('acerto +3 contra alvo sangrando sem custo').bonus).toMatchObject([{ quando: 'alvo_com_estado:sangrando' }]);
        expect(lerMecanicas('quando o alvo estiver sangrando, sem custo, acerto +3').bonus).toMatchObject([{ quando: 'alvo_com_estado:sangrando' }]);
        expect(lerMecanicas('quando o alvo nunca estiver cego, evasiva +2').bonus).toBeUndefined();
        expect(lerMecanicas('acerto +3 se eu não estiver queimado')).not.toHaveProperty('tirarEstados');
        expect(lerMecanicas('não empurra, puxa 2 casas').empurrao).toEqual({ casas: 2, puxa: true });
    });
    it('Tier List: artigo não é rank; "sem" no meio', () => {
        const nomes = ['Bruno', 'Ana', 'Caio'];
        expect(pedidoDeTierList('tier list: a Ana em S, o Bruno em A', nomes)).toEqual({ ranks: [{ nome: 'Ana', rank: 'S' }, { nome: 'Bruno', rank: 'A' }] });
        expect(pedidoDeTierList('tier list: sem o Caio, Bruno em S', nomes)).toEqual({ ranks: [{ nome: 'Bruno', rank: 'S' }] });
        expect(pedidoDeTierList('tier list: Bruno em S, sem o Caio e Ana em A', nomes).ranks).toHaveLength(2);
    });
    it('estado só em arma', () => expect(lerAjuste('adiciona sangrando', 'item', { nome: 'Anel', tipo: 'artefato' }).aviso).toMatch(/não é arma/));
    it('"empurra" num poder que puxava troca o sentido', async () => {
        const { executarFerramenta } = await import('./sextaFeiraFerramentas.js');
        const poder = { id: 1, nome: 'Impacto', categoria: 'poder', dadosQtd: 5, dadosFaces: 10, alcance: 1, empurrao: 3, arremesso: { puxa: true }, efeitos: [] };
        const f = { poderes: [poder] };
        let cartao = null;
        await executarFerramenta('propor_habilidade', { ...lerAjuste('empurra 4 casas', 'poder', poder).args, editar: 'Impacto' }, { meuNome: 'N', isMestre: true, minhaFicha: f, personagens: { N: f } }, { registrarProposta: async (p) => { cartao = p; return 'x'; } });
        expect(cartao.objeto.empurrao).toBe(4);
        expect(cartao.objeto.arremesso).toBeUndefined();
    });
});
