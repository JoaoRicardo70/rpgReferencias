import { describe, it, expect, vi } from 'vitest';
import { responderLocal, respostaSemIA, limparRegra, limparErro, comentario } from './sextaLocalRespostas';
import { entenderLocal } from './sextaLocal';
import { executarFerramenta, resumoFichaDetalhado } from './sextaFeiraFerramentas';
import { executarAcaoMapa, NOMES_ACOES } from './sextaFeiraAcoes';
import { TEMAS_REGRAS } from './regrasMesaSexta';

const ficha = (extra = {}) => ({
    bio: { raca: 'Humano', classe: 'Guerreiro' },
    vida: { base: 10000000, atual: 4000000 }, mana: { base: 7770000, atual: 7770000 },
    aura: { base: 100000 }, chakra: { base: 100000 }, corpo: { base: 100000 },
    poderes: [], inventario: [], ...extra,
});
const estado = (extra = {}) => ({ meuNome: 'Ana', isMestre: false, minhaFicha: ficha(), personagens: { Bruno: ficha() }, ...extra });
const executor = (est, acoes = {}) => vi.fn((nome, args) => (NOMES_ACOES.includes(nome) ? executarAcaoMapa(nome, args, est, acoes) : executarFerramenta(nome, args, est, {})));
const responder = (plano, est = estado(), o = {}) => responderLocal(plano, { estado: est, executar: executor(est), sorteio: 0.9, ...o });
const perguntar = (texto, est = estado(), o = {}) => responder(entenderLocal(texto, { ficha: est.minhaFicha, nomes: [est.meuNome, ...Object.keys(est.personagens || {})], isMestre: est.isMestre, semIA: !!o.semIA }), est, o);
const numeros = (est, nome, k) => resumoFichaDetalhado(nome, est.personagens[nome], est).vitais[k];

describe('permissões: energias e poder dos outros', () => {
    it.each(['mana', 'aura', 'chakra', 'corpo', 'vida'])('jogador não recebe o número de %s de outro', async (k) => {
        const est = estado();
        const r = await perguntar(`quanto de ${k} o Bruno tem?`, est);
        const v = numeros({ ...est }, 'Bruno', k);
        expect(r.texto).toContain('Bruno');
        expect(r.texto).not.toContain(v.maximo.toLocaleString('pt-BR'));
    });
    it('Mestre recebe os números', async () => {
        const est = estado({ isMestre: true });
        const r = await perguntar('quanto de mana o Bruno tem?', est);
        expect(r.texto).toContain(numeros(est, 'Bruno', 'mana').maximo.toLocaleString('pt-BR'));
    });
    it('poder de outro não aparece para jogador', async () => {
        const r = await perguntar('qual o poder do Bruno');
        expect(r.texto).toBe('O Poder de Bruno só o dono e o Mestre veem.');
    });
    it('resumo de outro para jogador traz só o público', async () => {
        const r = await perguntar('como está o Bruno?');
        expect(r.texto).toContain('Guerreiro');
        expect(r.texto).not.toMatch(/Poder|Fadiga|Mana/);
    });
});

describe('vitais e resumo', () => {
    it('Vida acima do máximo é limitada', async () => {
        const est = estado({ minhaFicha: ficha({ vida: { base: 10000000, atual: 999999999999 } }) });
        const max = resumoFichaDetalhado('Ana', est.minhaFicha, est).vitais.vida.maximo.toLocaleString('pt-BR');
        const r = await perguntar('minha vida', est);
        expect(r.texto).toContain(`**${max}** de ${max} (100%)`);
    });
    it('energias e resumo trazem os itens', async () => {
        expect((await perguntar('minhas energias')).texto).toMatch(/Mana[\s\S]*Aura[\s\S]*Chakra[\s\S]*Corpo/);
        expect((await perguntar('meu status')).texto).toMatch(/\*\*Ana\*\* · Poder/);
    });
    it('vida baixa (perigo) não tem deboche', async () => {
        const r = await perguntar('minha vida', estado(), { tom: 'perigo', sorteio: 0 });
        expect(r.texto.trim().endsWith('%).')).toBe(true);
    });
});

describe('erros das ferramentas', () => {
    const plano = { id: 'vital', args: { vital: 'vida', alvo: 'zzz' } };
    it('com IA devolve null', async () => {
        expect(await responder(plano)).toBeNull();
        expect(await responder({ id: 'distancia', args: { ate: 'bruno' } })).toBeNull();
    });
    it('sem IA vira texto sem nomes de ferramentas', async () => {
        const r = await responder(plano, estado(), { semIA: true });
        expect(r).toMatchObject({ erro: true });
        expect(r.texto).toContain('zzz');
        expect(r.texto).not.toMatch(/[a-z]+_[a-z]+|Use /);
        const d = await responder({ id: 'distancia', args: { ate: 'x' } }, estado({ mapa: { tokens: [] } }), { semIA: true });
        expect(d.texto).not.toMatch(/posicoes_no_mapa/);
    });
    it('ferramenta que lança não derruba', async () => {
        const executar = async () => { throw new Error('x'); };
        expect(await responderLocal({ id: 'vez', args: {} }, { executar })).toBeNull();
        expect((await responderLocal({ id: 'vez', args: {} }, { executar, semIA: true })).texto).toBe('Não achei isso no sistema.');
    });
    it('plano ou executor ausente devolve null', async () => {
        expect(await responderLocal(null, { executar: () => {} })).toBeNull();
        expect(await responderLocal({ id: 'vez' })).toBeNull();
        expect(await responderLocal({ id: 'nao-existe' }, { executar: async () => ({}) })).toBeNull();
    });
    it('ação que falha responde em texto mesmo com IA', async () => {
        const r = await responder({ id: 'marcar', acao: true, args: { alvo: 'bruno' } });
        expect(r.erro).toBe(true);
        expect(r.acao).toBe(true); // continua marcada como ação: nunca é refeita
    });
    it('limparErro', () => {
        expect(limparErro('Não achei. Use listar_personagens para ver.')).toBe('Não achei.');
        expect(limparErro('')).toBe('Não achei isso no sistema.');
    });
});

describe('nome comum não pode virar outro personagem', () => {
    it('"como está o dia?" não responde com a ficha de "Claudia"', async () => {
        const r = await perguntar('como está o dia?', estado({ personagens: { Claudia: ficha() } }));
        expect(r).toBeNull();
    });
});

describe('outros planos', () => {
    it('vez e ordem', async () => {
        const est = estado({ resumoTurnoMapa: { ordem: [{ nome: 'Ana', iniciativa: 20 }, { nome: 'Bruno', iniciativa: 10 }], turnoAtualIndex: 0 } });
        expect((await perguntar('de quem é a vez?', est)).texto).toContain('**sua** vez. Depois vem Bruno');
        expect((await perguntar('ordem de turno', est)).texto).toContain('2. Bruno (10)');
        expect((await perguntar('de quem é a vez?')).texto).toContain('Nenhum combate');
    });
    it('item com descrição', async () => {
        const est = estado({ minhaFicha: ficha({ poderes: [{ nome: 'Fênix Verde', descricao: 'Cura aliados. '.repeat(60), ativa: true }] }) });
        const r = await perguntar('o que faz a fenix verde?', est);
        expect(r.texto).toContain('**Fênix Verde**');
        expect(r.fala.length).toBeLessThanOrEqual(330);
    });
    it('listas vazias e mal formadas', async () => {
        const est = estado({ minhaFicha: ficha({ poderes: [null, {}], inventario: null }) });
        expect((await perguntar('quais meus poderes', est)).texto).toContain('não tem');
        expect((await perguntar('lista meus itens', est)).texto).toContain('não tem');
    });
    it('marcar com sucesso é ação', async () => {
        const est = estado({ mapa: { tokens: [{ nome: 'Bruno', x: 1, y: 1 }] } });
        const marcar = vi.fn(() => ({}));
        const r = await responderLocal({ id: 'marcar', acao: true, args: { alvo: 'bruno' } }, { estado: est, executar: executor(est, { marcar }), sorteio: 0 });
        expect(r).toMatchObject({ acao: true });
        expect(marcar).toHaveBeenCalledTimes(1);
    });
    it('lore sem nada: null com IA, aviso sem IA', async () => {
        const p = { id: 'lore', args: { termo: 'dragao' } };
        expect(await responder(p)).toBeNull();
        expect((await responder(p, estado(), { semIA: true })).texto).toContain('Nada sobre "dragao"');
    });
    it('conversa varia com o tom', async () => {
        const p = { id: 'conversa', args: { tipo: 'oi' } };
        expect((await responder(p, estado(), { tom: 'perigo' })).texto).toContain('Vida baixa'); // quem está em perigo pode ser um jogador: não é chamado de Mestre
        expect((await responder(p, estado(), { persona: 'bb' })).texto).toContain('Senpai');
    });
});

describe('regras: sem instrução para a IA e sem segredo do Mestre', () => {
    const proibido = /\b[a-z]+_[a-z_]+\b|\b(core|components|services)\/|propor_|consultar_|ver_item|ler_aba|buscar_lore/;
    it.each(TEMAS_REGRAS.map(t => [t.id, t]))('tema %s', async (id, t) => {
        for (const isMestre of [false, true]) {
            const r = await responder({ id: 'regra', args: { temas: [id] } }, estado({ isMestre }));
            expect(r).not.toBeNull();
            expect(r.texto).toContain(t.titulo);
            expect(r.texto).not.toMatch(proibido);
            if (!isMestre) {
                expect(r.texto).not.toContain('Só o Mestre sabe');
                if (t.textoMestre) expect(r.texto).not.toContain(limparRegra(t.textoMestre).slice(0, 40));
            }
        }
        expect(limparRegra(t.texto).length).toBeGreaterThan(40);
    });
});

describe('comentario e respostaSemIA', () => {
    it('perigo é sempre vazio', () => {
        ['cheia', 'media', 'minhaVez', 'naoEMinha', 'feito'].forEach((t) => ['sexta', 'bb'].forEach((persona) => expect(comentario(t, { tom: 'perigo', persona, sorteio: 0 })).toBe('')));
    });
    it('metade das vezes só responde; "feito" sempre comenta', () => {
        expect(comentario('media', { sorteio: 0.5 })).toBe('');
        expect(comentario('media', { sorteio: 0.1 })).toBeTruthy();
        expect(comentario('feito', { sorteio: 1 })).toBeTruthy();
        expect(comentario('xyz', { sorteio: 0 })).toBe('');
    });
    it('variações', () => {
        expect(respostaSemIA()).toContain('modo só local');
        expect(respostaSemIA({ motivo: 'semResposta' })).toContain('↻');
        expect(respostaSemIA({ criacao: true })).toContain('ela está desligada');
        expect(respostaSemIA({ criacao: true, motivo: 'semResposta' })).toContain('não me atendeu');
        expect(respostaSemIA({ tom: 'criador' })).toContain(', chefe');
        expect(respostaSemIA({ tom: 'mestre' })).toContain(', Mestre');
        expect(respostaSemIA({ persona: 'bb' })).toContain(', Senpai');
        expect(respostaSemIA({ motivo: 'semResposta' })).not.toMatch(/instável|demorou/i);
    });
});
