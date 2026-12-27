import { describe, it, expect, vi } from 'vitest';
import { executarLerAba, ABAS_LEITURA, IDS_ABAS_LEITURA, enxugar, caber, LIMITE_RESPOSTA_ABA } from './abasSexta.js';
import { MECANICA_CLASSE } from './classesMecanicas.js';

const ficha = (over = {}) => ({ bio: { raca: 'Humano', classe: 'Saber' }, vida: { base: 5000000, atual: 5000000 }, poderes: [], inventario: [], ataquesElementais: [], ...over });
const est = (over = {}) => ({ meuNome: 'Ana', isMestre: false, minhaFicha: ficha(), personagens: { Bruno: ficha() }, ...over });
const registro = {
    modelos: {
        mod_1: { id: 'mod_1', tipo: 'poder', criadoEm: 1, item: { nome: 'Aura Livre', categoria: 'habilidade' } },
        mod_2: { id: 'mod_2', tipo: 'tecnica', criadoEm: 1, item: { nome: 'Bola de Fogo', elemento: 'Fogo' } },
        mod_3: { id: 'mod_3', tipo: 'tecnica', criadoEm: 1, item: { nome: 'Segredo Proibido' } },
    },
    liberacoes: { modelo__mod_1: { todos: true }, modelo__mod_2: { para: { Ana: true } }, modelo__mod_3: { para: { Bruno: true } } },
    pedidos: {},
};
const carregar = { carregarRegistro: async () => registro };

describe('permissões', () => {
    it('todas as abas respondem para o Mestre', async () => {
        for (const aba of IDS_ABAS_LEITURA) {
            const r = await executarLerAba({ aba }, est({ isMestre: true }), carregar);
            expect(r.erro, aba).toBeUndefined();
            expect(r.aba).toBe(ABAS_LEITURA[aba].rotulo);
        }
    });
    it('jogador: ficha própria sim, de outro não (inclusive nome parcial)', async () => {
        expect((await executarLerAba({ aba: 'poderes' }, est())).personagem).toBe('Ana');
        for (const nome of ['Bruno', 'bru']) expect((await executarLerAba({ aba: 'identidade', nome }, est())).erro).toMatch(/só do dono/);
    });
    it('aba mestre só para o Mestre, sem carregar o registro para o jogador', async () => {
        const c = vi.fn();
        expect((await executarLerAba({ aba: 'mestre' }, est(), { carregarRegistro: c })).erro).toMatch(/só do Mestre/);
        expect(c).not.toHaveBeenCalled();
    });
    it('supremo: jogador só vê o liberado (todos / para ele)', async () => {
        const r = await executarLerAba({ aba: 'supremo' }, est(), carregar);
        expect(r.conteudo.total).toBe(2);
        expect(JSON.stringify(r)).not.toContain('Segredo Proibido');
        expect((await executarLerAba({ aba: 'supremo', busca: 'segredo' }, est(), carregar)).conteudo.modelos.achados).toBe(0);
    });
    it('supremo: Mestre vê tudo; sem registro ou com falha dá erro', async () => {
        expect((await executarLerAba({ aba: 'supremo' }, est({ isMestre: true }), carregar)).conteudo.total).toBe(3);
        expect((await executarLerAba({ aba: 'supremo' }, est(), { carregarRegistro: async () => { throw new Error('x'); } })).erro).toBeTruthy();
        expect((await executarLerAba({ aba: 'supremo' }, est())).erro).toBeTruthy();
    });
    it('aba inválida e args ausentes', async () => {
        expect((await executarLerAba({ aba: 'xpto' }, est())).erro).toMatch(/identidade/);
        expect((await executarLerAba(undefined, est())).erro).toBeTruthy();
    });
});

describe('privacidade de Raça', () => {
    const cenario = { racas: { vamp: { id: 'vamp', nome: 'Vampiro' }, hum: { id: 'hum', nome: 'Humano' } } };
    const minha = () => ficha({
        bio: { raca: 'Vampiro', racaId: 'vamp', historia: 'Nasci Vampiro.', racaVisibilidade: { vamp: 'secreta' }, composicaoRacialHistorico: [{ racaId: 'vamp' }], composicaoRacial: [{ racaId: 'vamp', percentual: 50 }, { racaId: 'hum', percentual: 50 }] },
        notas: 'Sou Vampiro',
    });
    it('jogador não recebe nada da Raça secreta nem o mapa/histórico', async () => {
        const r = await executarLerAba({ aba: 'identidade' }, est({ minhaFicha: minha(), cenario }));
        const s = JSON.stringify(r.conteudo);
        expect(s).not.toMatch(/Vampiro|vamp"/);
        expect(r.conteudo.bio.racaVisibilidade).toBeUndefined();
        expect(r.conteudo.bio.composicaoRacialHistorico).toBeUndefined();
    });
    it('Mestre vê tudo', async () => {
        const r = await executarLerAba({ aba: 'identidade', nome: 'Ana' }, est({ isMestre: true, minhaFicha: minha(), cenario }));
        expect(r.conteudo.bio.raca).toBe('Vampiro');
        expect(r.conteudo.bio.racaVisibilidade).toEqual({ vamp: 'secreta' });
    });
    it('busca: itens completos sem racasAcesso para jogador, com para o Mestre', async () => {
        const f = ficha({ poderes: [{ nome: 'Mordida', racasAcesso: ['vamp'] }], ataquesElementais: [{ nome: 'Sangue', racasAcesso: ['vamp'] }] });
        for (const [aba, k, b] of [['poderes', 'poderes', 'Mordida'], ['elementos', 'tecnicas', 'Sangue']]) {
            const j = await executarLerAba({ aba, busca: b }, est({ minhaFicha: f }));
            expect(j.conteudo[k].itens[0].racasAcesso).toBeUndefined();
            const m = await executarLerAba({ aba, busca: b }, est({ isMestre: true, minhaFicha: f }));
            expect(m.conteudo[k].itens[0].racasAcesso).toEqual(['vamp']);
        }
    });
});

describe('enxugar / caber / busca', () => {
    it('tira data: URLs em qualquer lugar e chaves de imagem com URL longa', () => {
        const r = enxugar({ avatar: 'data:image/png;base64,AAA', img: `http://x/${'a'.repeat(300)}`, lista: ['data:xx'], texto: 'data:zz', ok: 'http://curta', vazio: '', n: 0, f: () => 1 });
        expect(r).toEqual({ lista: ['[imagem]'], texto: '[imagem]', ok: 'http://curta', n: 0 });
    });
    it('corta texto, lista e profundidade; null/undefined passam', () => {
        expect(enxugar('x'.repeat(600))).toHaveLength(501);
        expect(enxugar(Array(70).fill(1)).at(-1)).toBe('… mais 10');
        let o = 'fim'; for (let i = 0; i < 12; i++) o = { o };
        expect(JSON.stringify(enxugar(o))).toContain('[…]');
        expect(enxugar(null)).toBeNull();
        expect(enxugar(undefined)).toBeUndefined();
    });
    it('caber respeita o teto', () => {
        expect(caber({ a: 1 })).toEqual({ conteudo: { a: 1 } });
        const grande = {}; for (let i = 0; i < 500; i++) grande[`k${i}`] = 'y'.repeat(400);
        const r = caber(grande);
        expect(r.conteudoTexto.length).toBeLessThanOrEqual(LIMITE_RESPOSTA_ABA + 1);
        expect(r.resumido).toBeTruthy();
    });
    it('busca ignora acento/caixa, detalha no máximo 5 e lista os outros', async () => {
        const f = ficha({ poderes: Array.from({ length: 8 }, (_, i) => ({ nome: `Chama Ígnea ${i}`, imagemUrl: 'data:image/png;base64,QQ' })) });
        const r = await executarLerAba({ aba: 'poderes', busca: 'IGNEA' }, est({ minhaFicha: f }));
        expect(r.conteudo.poderes).toMatchObject({ total: 8, achados: 8 });
        expect(r.conteudo.poderes.itens).toHaveLength(5);
        expect(r.conteudo.poderes.outros).toHaveLength(3);
        expect(JSON.stringify(r)).not.toContain('base64');
    });
});

describe('compêndio', () => {
    it('sem seção traz as cinco; seção inválida vira resumo', async () => {
        for (const secao of [undefined, 'zzz']) {
            const r = await executarLerAba({ aba: 'compendio', secao }, est());
            expect(Object.keys(r.conteudo)).toEqual(expect.arrayContaining(['classes', 'condicoes', 'elementos', 'regras']));
        }
    });
    it('grands: titular, candidatos, classe só com candidatos, _icone fora', async () => {
        const f = ficha({ compendioOverrides: { grands: { saber_presente: 'Artur', saber_presente_candidatos: ['Gawain'], archer_presente_candidatos: ['Emiya'], saber_presente_icone: 'data:image/png;base64,QQ', lancer_presente_icone: 'data:x' } } });
        const r = await executarLerAba({ aba: 'compendio', secao: 'grands' }, est({ minhaFicha: f }));
        expect(r.conteudo.total).toBe(2);
        expect(r.conteudo.itens).toEqual([
            { grand: 'saber_presente', titular: 'Artur', candidatos: ['Gawain'] },
            { grand: 'archer_presente', candidatos: ['Emiya'] },
        ]);
        expect(JSON.stringify(r)).not.toContain('base64');
    });
    it('efeito da Classe vem do código, mesmo com override', async () => {
        const f = ficha({ compendioOverrides: { classes: { saber: { efeito: 'TEXTO VELHO' } } } });
        const r = await executarLerAba({ aba: 'compendio', secao: 'classes', busca: 'Saber' }, est({ minhaFicha: f }));
        const saber = r.conteudo.itens.find(i => i.id === 'saber');
        expect(saber.efeito).toBe(enxugar(MECANICA_CLASSE.saber, { limiteTexto: 1200 }));
    });
    it('overrides: apagado some, novo entra', async () => {
        const personagens = { Bruno: ficha({ compendioOverrides: { regras: { limites: { deletado: true }, nova: { titulo: 'Regra Nova' } } } }) };
        const r = await executarLerAba({ aba: 'compendio', secao: 'regras' }, est({ personagens }));
        const nomes = r.conteudo.itens.map(i => i.nome);
        expect(nomes).toContain('Regra Nova');
        expect(nomes).not.toContain('Limites Físicos');
    });
});

describe('painel do mestre', () => {
    it('separa jogadores de NPCs e lista pedidos', async () => {
        const e = est({ isMestre: true, personagens: { Bruno: ficha(), Orc: ficha({ isNPC: true }) }, sextaFeiraPendentes: { a: { tipo: 'poder', alvo: 'Bruno', objeto: { nome: 'X' }, solicitante: 'Bruno' } } });
        const r = await executarLerAba({ aba: 'mestre' }, e);
        expect(r.conteudo.npcs).toEqual(['Orc']);
        expect(r.conteudo.jogadores.map(j => j.nome)).toEqual(['Bruno']);
        expect(r.conteudo.pedidosDaSexta).toHaveLength(1);
        expect(r.conteudo.pedidosDoSupremo).toBe('não carregado');
    });
    it('a vida dos jogadores vem na escala exibida no app (÷1000), como em consultar_ficha', async () => {
        const r = await executarLerAba({ aba: 'mestre' }, est({ isMestre: true }));
        expect(r.conteudo.jogadores[0].vida).toBe(5000);
    });
});
