import { describe, it, expect } from 'vitest';
import natsuPoderes from './pacotes/natsuPoderes.json';
import {
    PACOTES_PODERES, poderesDoPacote, chavePoder, planoDeEntrega, adicionarPoderesNaFicha, itemParaModelo,
    passivasQueValemJa, semVazios, poderesForaDosModelos, modelosDesatualizados,
} from './pacotesPoderes';
import { montarModelo } from './modelosCapacidade';
import { ehExpansao } from './expansaoDominio';

const porId = (id) => poderesDoPacote(PACOTES_PODERES.find(p => p.id === id));
const todos = () => PACOTES_PODERES.flatMap(poderesDoPacote);
const achar = (nome) => todos().find(p => p.nome === nome);
const dominio = () => achar('Réquiem da Singularidade');
const copia = (v) => JSON.parse(JSON.stringify(v));
const criarModelos = (poderes) => poderes.reduce((mapa, p, i) => {
    const m = montarModelo({ item: itemParaModelo(p), tipo: 'poder', modelos: mapa, agora: 1000 + i });
    if (!m.ok) throw new Error(`${p.nome}: ${m.erro}`);
    return { ...mapa, [m.modelo.id]: m.modelo };
}, {});

const custosDaFenixNegra = (p) => ['Custo das habilidades Yin -1/4', 'Rukh Negro: custo de Morte e Yin pela metade', 'Imune a elementos primordiais Yin'].map(n => p.efeitosPassivos.find(e => e.nome === n));

describe('PACOTES_PODERES / poderesDoPacote', () => {
    it('3 pacotes com 9, 13 e 3 itens', () => {
        expect(PACOTES_PODERES.map(p => [p.id, p.bruto.length, poderesDoPacote(p).length])).toEqual([
            ['natsu-fenix', 9, 9], ['natsu-oculares', 13, 13], ['natsu-dominio', 3, 3],
        ]);
    });
    it('os 3 pacotes repartem todo o JSON sem repetir', () => {
        const nomes = PACOTES_PODERES.flatMap(p => p.bruto.map(b => b.nome));
        expect(nomes.slice().sort()).toEqual(natsuPoderes.poderes.map(p => p.nome).sort());
        expect(new Set(nomes.map(chavePoder)).size).toBe(nomes.length);
    });
    it('todos sem id, com nome e descrição; habilidades de dentro não são perdidas (viram habilidades ou formas)', () => {
        todos().forEach((p) => {
            expect(p.id).toBeUndefined();
            expect(p.descricao.trim()).not.toBe('');
            const bruto = natsuPoderes.poderes.find(b => b.nome === p.nome);
            expect([p.nome, (p.habilidades || []).length + (p.formas || []).length]).toEqual([p.nome, (bruto.subHabilidades || []).length]);
        });
    });
    it('mantém pasta, aliases e antigos', () => {
        expect(achar('Fênix Negra').pasta).toBe('Fênix');
        expect(achar('Sharingan 4T').aliases).toContain('Sharingan 4 Tomões');
        expect(dominio().antigos).toEqual(['Domínio Absoluto da Morte', 'Domínio da Morte']);
    });
    it('as Expansões são Expansões de Domínio', () => {
        porId('natsu-dominio').forEach(p => expect([p.nome, ehExpansao(p)]).toEqual([p.nome, true]));
    });
    it.each([null, undefined, {}, { bruto: null }, { bruto: [null, {}, { nome: '   ' }] }])('pacote inválido %j = []', (p) => {
        expect(poderesDoPacote(p)).toEqual([]);
    });
});

describe('chavePoder', () => {
    it.each([
        ['Fênix Negra', 'fenix negra'],
        ['FENIX  NEGRA ', 'fenix negra'],
        ['Sharingan 4T "Choku tomoe” (Olho direito)', 'sharingan 4t'],
        ['Rinnegan (Olho esquerdo):', 'rinnegan'],
        ['Susano\'o', 'susano o'],
        [null, ''], [undefined, ''], ['', ''],
    ])('%j -> %j', (a, b) => expect(chavePoder(a)).toBe(b));
    it('não confunde Rinnegan com Rinnegan Supremo', () => expect(chavePoder('Rinnegan')).not.toBe(chavePoder('Rinnegan Supremo')));
});

describe('planoDeEntrega / adicionarPoderesNaFicha', () => {
    it('ficha vazia: todos entram desligados, ids únicos, sem aliases/antigos; 2ª vez nada muda', () => {
        const f = {};
        expect(adicionarPoderesNaFicha(f, todos(), 5000)).toEqual({ novos: 25, completados: 0, renomeados: 0, atualizados: 0 });
        expect(f.poderes.every(p => p.ativa === false)).toBe(true);
        expect(new Set(f.poderes.map(p => p.id)).size).toBe(25);
        expect(f.poderes.some(p => 'aliases' in p || 'antigos' in p)).toBe(false);
        const antes = copia(f);
        expect(adicionarPoderesNaFicha(f, todos(), 9000)).toEqual({ novos: 0, completados: 0, renomeados: 0, atualizados: 0 });
        expect(f).toEqual(antes);
    });
    it('2ª entrega depois do round trip do Firebase (sem vazios) também não muda nada', () => {
        const f = {};
        adicionarPoderesNaFicha(f, todos(), 5000);
        const volta = semVazios(f);
        const antes = copia(volta);
        expect(adicionarPoderesNaFicha(volta, todos(), 9000)).toEqual({ novos: 0, completados: 0, renomeados: 0, atualizados: 0 });
        expect(volta).toEqual(antes);
    });
    it('alias conta como existente ("Sharingan 4 Tomões")', () => {
        const f = { poderes: [{ id: 1, nome: 'Sharingan 4 Tomões', descricao: 'meu' }] };
        const plano = planoDeEntrega(f, [achar('Sharingan 4T')]);
        expect({ novos: plano.novos, completar: plano.completar, renomear: plano.renomear }).toEqual({ novos: [], completar: [], renomear: [] });
        expect(plano.atualizar.map(a => a.naFicha)).toEqual([f.poderes[0]]);
        expect(adicionarPoderesNaFicha(f, [achar('Sharingan 4T')])).toEqual({ novos: 0, completados: 0, renomeados: 0, atualizados: 1 });
        expect(f.poderes).toHaveLength(1);
        expect(f.poderes[0].descricao).toBe('meu');
    });
    it('existente sem texto ganha descrição e habilidades que faltam, sem tocar efeitos/multiplicadores', () => {
        const p = achar('Fênix Negra');
        const minha = { id: 'h1', nome: 'POEIRA NEGRA', descricao: 'à mão' };
        const f = { poderes: [{ id: 7, nome: 'Fenix Negra', descricao: '  ', ativa: true, efeitos: [{ atributo: 'forca', propriedade: 'base', valor: 1 }], efeitosPassivos: [{ atributo: 'acerto', propriedade: 'base', valor: 3 }], multiplicadorDano: 7, habilidades: [minha] }] };
        expect(adicionarPoderesNaFicha(f, [p], 5000)).toEqual({ novos: 0, completados: 1, renomeados: 0, atualizados: 1 });
        const alvo = f.poderes[0];
        expect(alvo).toMatchObject({ id: 7, nome: 'Fenix Negra', ativa: true, multiplicadorDano: 7, descricao: p.descricao });
        expect(alvo.efeitos).toEqual([{ atributo: 'forca', propriedade: 'base', valor: 1 }]);
        // os do jogador ficam como estavam; do pacote só entram as mecânicas (Redução de Custo), nunca Acerto/CA/Poder direto.
        expect(alvo.efeitosPassivos).toEqual([{ atributo: 'acerto', propriedade: 'base', valor: 3 }, ...custosDaFenixNegra(p)]);
        expect(alvo.habilidades).toHaveLength(p.habilidades.length);
        expect(alvo.habilidades[0]).toBe(minha);
        expect(new Set(alvo.habilidades.map(h => h.id)).size).toBe(alvo.habilidades.length);
    });
    it('existente COM texto não é completado', () => {
        const f = { poderes: [{ id: 7, nome: 'Fênix Negra', descricao: 'minha', habilidades: [] }] };
        const antes = copia(f);
        const p = achar('Fênix Negra');
        expect(adicionarPoderesNaFicha(f, [p])).toEqual({ novos: 0, completados: 0, renomeados: 0, atualizados: 1 });
        expect(f).toEqual({ poderes: [{ ...antes.poderes[0], efeitosPassivos: custosDaFenixNegra(p) }] });
    });
    it('gatilhos só entram se a ficha não tem nenhum (como opcionais)', () => {
        const p = achar('Fênix');
        const vazia = { poderes: [{ id: 1, nome: 'Fênix' }] };
        adicionarPoderesNaFicha(vazia, [p]);
        expect(vazia.poderes[0].gatilhos).toEqual(p.gatilhos);
        expect(vazia.poderes[0].gatilhos.every(g => g.modo !== 'automatico')).toBe(true);
        const meu = { id: 'g', nome: 'meu' };
        const cheia = { poderes: [{ id: 1, nome: 'Fênix', gatilhos: [meu] }] };
        adicionarPoderesNaFicha(cheia, [p]);
        expect(cheia.poderes[0].gatilhos).toEqual([meu]);
    });
    it('formas só entram se a ficha não tem nenhuma, com ids únicos', () => {
        const pacote = { nome: 'X', descricao: 'd', formas: [{ nome: 'F1' }, { nome: 'F2' }] };
        const vazia = { poderes: [{ id: 3, nome: 'X' }] };
        adicionarPoderesNaFicha(vazia, [pacote], 100);
        const ids = vazia.poderes[0].formas.flatMap(fo => [fo.id, fo.configs[0].id]);
        expect(vazia.poderes[0].formas.map(fo => fo.nome)).toEqual(['F1', 'F2']);
        expect(new Set(ids).size).toBe(4);
        const cheia = { poderes: [{ id: 3, nome: 'X', formas: [{ id: 'm', nome: 'minha' }] }] };
        adicionarPoderesNaFicha(cheia, [pacote], 100);
        expect(cheia.poderes[0].formas).toEqual([{ id: 'm', nome: 'minha' }]);
    });
    it.each(['Domínio Absoluto da Morte', 'Domínio da Morte', 'dominio absoluto da morte'])('renomeia "%s" mantendo o resto', (nome) => {
        const original = { id: 9, nome, descricao: 'minha', categoria: 'expansao', ativa: true, efeitos: [{ atributo: 'forca', propriedade: 'base', valor: 2 }], habilidades: [{ id: 'h', nome: 'x' }], expansaoAtiva: { cenaId: 'c' } };
        const f = { poderes: [copia(original)] };
        expect(adicionarPoderesNaFicha(f, [dominio()])).toEqual({ novos: 0, completados: 0, renomeados: 1, atualizados: 1 });
        const mecanicas = ['Todos são críticos', 'Dobro de ataques', 'Custo zero no Yin', 'Inimigos com desvantagem dupla nos testes de resistência'].map(n => dominio().efeitos.find(e => e.nome === n));
        expect(f.poderes).toEqual([{ ...original, nome: 'Réquiem da Singularidade', efeitos: [...original.efeitos, ...mecanicas] }]);
        expect(adicionarPoderesNaFicha(f, [dominio()])).toEqual({ novos: 0, completados: 0, renomeados: 0, atualizados: 0 });
    });
    it('nome antigo e sem texto: completa E renomeia o mesmo item', () => {
        const f = { poderes: [{ id: 9, nome: 'Domínio Absoluto da Morte' }] };
        adicionarPoderesNaFicha(f, [dominio()], 10);
        expect(f.poderes).toHaveLength(1);
        expect(f.poderes[0]).toMatchObject({ id: 9, nome: 'Réquiem da Singularidade', descricao: dominio().descricao });
    });
    it('ficha nula e poderes inválidos não quebram', () => {
        expect(adicionarPoderesNaFicha(null, todos())).toEqual({ novos: 0, completados: 0, renomeados: 0, atualizados: 0 });
        expect(planoDeEntrega({}, null)).toEqual({ novos: [], completar: [], renomear: [], atualizar: [] });
    });
});

describe('passivasQueValemJa', () => {
    it('lista soma com + e multiplicador com x; ignora quem não tem passiva', () => {
        expect(passivasQueValemJa([
            { nome: 'A', efeitosPassivos: [{ nome: 'CA', atributo: 'evasiva', propriedade: 'base', valor: 60 }, { atributo: 'poder_direto', propriedade: 'mabs', valor: 40 }, null, {}] },
            { nome: 'B', efeitos: [{ atributo: 'acerto', valor: 1 }] },
        ])).toEqual([{ nome: 'A', efeitos: ['CA (evasiva) +60', 'poder_direto x40'] }]);
        expect(passivasQueValemJa(null)).toEqual([]);
    });
    it('no pacote da Fênix há passivas; no domínio não', () => {
        expect(passivasQueValemJa(porId('natsu-fenix')).length).toBeGreaterThan(0);
        expect(passivasQueValemJa(porId('natsu-dominio'))).toEqual([]);
    });
});

describe('semVazios', () => {
    it('tira null/[]/{} em qualquer nível, mantém 0, false e ""', () => {
        expect(semVazios({ b: 0, a: false, c: '', d: [], e: {}, f: null, g: [{ h: [] }], i: undefined })).toEqual({ a: false, b: 0, c: '' });
        expect(Object.keys(semVazios({ z: 1, a: 1 }))).toEqual(['a', 'z']);
        expect(semVazios([])).toBeUndefined();
    });
});

describe('modelos: poderesForaDosModelos / modelosDesatualizados', () => {
    it('os 25 viram modelos; round trip do Firebase dá 0 desatualizados e 0 de fora', () => {
        const volta = semVazios(criarModelos(todos()));
        expect(Object.keys(volta)).toHaveLength(25);
        expect(modelosDesatualizados(todos(), volta).map(d => d.poder.nome)).toEqual([]);
        expect(poderesForaDosModelos(todos(), volta)).toEqual([]);
    });
    it('ids estáveis: duas leituras do mesmo pacote dão os mesmos poderes', () => {
        expect(todos()).toEqual(todos());
    });
    it('modelo editado aparece como desatualizado', () => {
        const atual = achar('Byakugan');
        const mapa = criarModelos([atual]);
        Object.values(mapa)[0].item.descricao = 'outra';
        expect(modelosDesatualizados([atual], mapa).map(d => d.poder.nome)).toEqual(['Byakugan']);
    });
    it.each(['Domínio Absoluto da Morte', 'Domínio da Morte'])('modelo com nome antigo "%s": conta como existente e é oferecido para atualizar', (nome) => {
        const atual = dominio(); // a mesma leitura do pacote (não depende dos ids sorteados; ver o teste de ids estáveis)
        const mapa = criarModelos([{ ...atual, nome, antigos: undefined }]);
        expect(poderesForaDosModelos([atual], mapa)).toEqual([]);
        const d = modelosDesatualizados([atual], mapa);
        expect(d.map(x => [x.poder.nome, x.modelo.item.nome])).toEqual([['Réquiem da Singularidade', nome]]);
        const novo = montarModelo({ item: itemParaModelo(d[0].poder), tipo: 'poder', modelos: mapa, anterior: d[0].modelo });
        expect(novo.ok).toBe(true);
        expect(modelosDesatualizados([atual], { [novo.modelo.id]: novo.modelo })).toEqual([]);
    });
    it('itemParaModelo leva as notas para a descrição uma vez só, sem aliases/antigos e sem mutar', () => {
        const p = { nome: 'X', descricao: 'd', notasIA: 'nota', aliases: ['a'], antigos: ['b'] };
        const m = itemParaModelo(p);
        expect(m.descricao).toContain('📝 nota');
        expect(itemParaModelo(m).descricao).toBe(m.descricao);
        expect(m.aliases).toBeUndefined();
        expect(m.antigos).toBeUndefined();
        expect(p.descricao).toBe('d');
    });
});
