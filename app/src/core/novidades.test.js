import { describe, it, expect } from 'vitest';
import { responderNovidades, novidadesDoApp } from './novidades.js';
import { entenderLocal, sugerirLocal } from './sextaLocal.js';
import { responderLocal, respostaSemIA } from './sextaLocalRespostas.js';
import { lerCommits, juntarNovidades } from '../../novidades-git.js';

const agora = new Date(2027, 0, 2, 12).getTime();
const em = (dias) => new Date(2027, 0, 2 - dias, 10).toISOString();
const lista = [
    { data: em(0), autor: 'natsuackermann', titulo: '⚡ Sexta-Feira avisa sozinha', descricao: 'Vida e turno.' },
    { data: em(1), autor: 'JoaoRicardo70', titulo: '🗺️ Mapa 2D: turno estável' },
    { data: em(1), autor: 'natsuackermann', titulo: 'Segredo da ficha do Kage' },
    { data: em(9), autor: 'JoaoRicardo70', titulo: 'Pactos: valor editável' },
];
const tudo = (args = {}, extra = {}) => responderNovidades(args, { lista, verTudo: true, criador: true, agora, ...extra });
const ctx = { ficha: { poderes: [] }, nomes: ['Natsu', 'Kage'], isMestre: false, semIA: false };
const args = (t) => { const p = entenderLocal(t, ctx); return p && p.id === 'novidades' ? p.args : p; };

describe('o pedido', () => {
    it.each([
        ['quero que cheque as ultimas mudanças', {}], ['Sexta, quais são as novidades?', {}], ['o que mudou?', {}], ['tem novidade?', {}], ['últimas atualizações do app', {}], ['changelog', {}],
        ['o que mudou no mapa hoje', { area: 'mapa', quando: 'hoje' }], ['me mostra as mudanças da semana', { quando: 'semana' }], ['o que mudou na Sexta essa semana?', { area: 'sexta', quando: 'semana' }],
        ['o que meu amigo mudou?', { autor: 'outro' }], ['últimas mudanças do meu amigo', { autor: 'outro' }], ['o que mudou na Sexta?', { area: 'sexta' }], ['novidades da sexta-feira', { area: 'sexta' }], ['oq mudou, Sexta?', {}], ['teve atualização?', {}], ['mudou alguma coisa?', {}], ['o que mudou no mapa desde ontem', { area: 'mapa', quando: 'desdeOntem' }], ['detalha a mudança 3', { item: 3 }], ['detalha a última mudança', { item: 1 }],
    ])('%s', (t, r) => expect(args(t)).toEqual(r));
    it.each(['o que mudou na história?', 'novidades do Kage', 'tem novidade sobre a guerra?', 'mudança de forma', 'o que mudou na minha ficha?', 'quero que o Kage morra', 'me fala da mudança de clima', 'quero que chova'])('"%s" não é sobre o app', (t) => expect(args(t)).toBeNull());
    it('"quero que você cheque..." vale para as outras perguntas também', () => {
        expect(entenderLocal('quero que você cheque a minha vida', ctx)).toMatchObject({ id: 'vital' });
        expect(entenderLocal('checa minha fadiga', ctx)).toMatchObject({ id: 'fadiga' });
        expect(entenderLocal('quero que abra o mapa', ctx)).toMatchObject({ id: 'abrir' });
    });
    it('frase solta sobre mudança vira sugestão', () => expect(sugerirLocal('viu as mudanca que fizeram ali', ctx)).toContain('Quais as últimas mudanças?'));
});

describe('a resposta', () => {
    it('agrupa por dia, numera e diz quem fez', () => {
        expect(tudo().texto).toBe('🆕 Últimas mudanças do app:\n\n**Hoje**\n- 1: Sexta-Feira avisa sozinha · você\n\n**Ontem**\n- 2: Mapa 2D: turno estável · JoaoRicardo70\n- 3: Segredo da ficha do Kage · você\n\n**24/12**\n- 4: Pactos: valor editável · JoaoRicardo70');
        expect(tudo().opcoes).toContain('O que meu amigo mudou?');
        expect(tudo({}, { criador: false }).texto).toContain('natsuackermann');
    });
    it('filtros mantêm o número da lista', () => {
        expect(tudo({ autor: 'outro' }).texto.match(/- \d+/g)).toEqual(['- 2', '- 4']);
        expect(tudo({ area: 'mapa' }).texto.match(/- \d+/g)).toEqual(['- 2']);
        expect(tudo({ quando: 'ontem' }).texto.match(/- \d+/g)).toEqual(['- 2', '- 3']);
        expect(tudo({ quando: 'semana' }).texto.match(/- \d+/g)).toHaveLength(3);
        expect(tudo({ area: 'cura' }).texto).toContain('Nenhuma mudança em Cura');
    });
    it('detalhe, fora da lista e sem lista', () => {
        expect(tudo({ item: 1 }).texto).toContain('Vida e turno.');
        expect(tudo({ item: 2 }).texto).toContain('não deixou descrição');
        expect(tudo({ item: 9 }).erro).toContain('4');
        expect(responderNovidades({}, { lista: [] }).erro).toBeTruthy();
    });
    it('jogador só sabe em que partes mexeram: nenhum título, nem pedindo o detalhe', () => {
        [{}, { item: 3 }, { autor: 'outro' }, { area: 'mapa' }].forEach((a) => {
            const r = responderNovidades(a, { lista, agora });
            expect(r.texto).toMatch(/\*\*3\*\* mudanças.*Sexta-Feira, Mapa, Combate\./);
            expect(JSON.stringify(r)).not.toMatch(/Kage|Ricardo|natsu|avisa sozinha/);
        });
    });
    it('pelo caminho de verdade: quem vê tudo é o criador ou o Mestre', async () => {
        const r = (estado) => responderLocal({ id: 'novidades', args: {} }, { estado, executar: async () => ({}), semIA: true, sorteio: 0.99 });
        const real = novidadesDoApp();
        if (!real.length) return; // sem git neste ambiente
        expect((await r({ meuNome: 'Natsu', nickLogin: 'natsu' })).texto).toContain('- 1:');
        expect((await r({ meuNome: 'Natsu', nickLogin: 'outro' })).texto).not.toContain('- 1:'); // só o nome do personagem não basta
        expect((await r({ meuNome: 'Bia', isMestre: true })).texto).toContain('- 1:');
        expect((await r({ meuNome: 'Bia' })).texto).not.toContain('- 1:');
    });
});

describe('de onde vem', () => {
    it('lê o histórico, tira assinatura e link, corta o texto longo e ignora linha estranha', () => {
        const s = ['2027-01-01T10:00:00-03:00', 'Ana', 'Título | com "aspas"', 'Corpo\nlinha 2\n\nCo-Authored-By: X <x@y.z>\nhttps://a.b/c'].join('\x1f');
        expect(lerCommits(`${s}\x1e\nlixo\x1e\n`)).toEqual([{ data: '2027-01-01T10:00:00-03:00', autor: 'Ana', titulo: 'Título | com "aspas"', descricao: 'Corpo\nlinha 2' }]);
        expect(lerCommits(['2027-01-01T10:00:00Z', 'A', 'T', 'x '.repeat(600)].join('\x1f'))[0].descricao.length).toBeLessThanOrEqual(501);
        expect(lerCommits(undefined)).toEqual([]);
    });
});

describe('o deploy só tem o último commit', () => {
    it('a cópia completa, sem repetir e do mais novo para o mais velho', () => {
        const c = (data, titulo) => ({ data, titulo, autor: 'A' });
        const git = [c('2027-01-02T10:00:00-03:00', 'novo')];
        const copia = [c('2027-01-02T13:00:00Z', 'novo'), c('2027-01-01T10:00:00Z', 'antes')];
        expect(juntarNovidades(git, copia).map(n => n.titulo)).toEqual(['novo', 'antes']);
        expect(juntarNovidades([], copia)).toHaveLength(2);
        expect(juntarNovidades(git, [])).toHaveLength(1);
    });
});

describe('quando a IA não atende', () => {
    it('com sugestões, oferece os botões em vez da lista de exemplos', () => {
        expect(respostaSemIA({ motivo: 'semResposta', sugestoes: true })).toMatch(/↻.*era alguma destas/);
        expect(respostaSemIA({ motivo: 'semResposta' })).toContain('quais as últimas mudanças?');
    });
});
