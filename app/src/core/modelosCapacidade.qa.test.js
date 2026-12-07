import { describe, it, expect } from 'vitest';
import {
    montarModelo, limparParaModelo, listarModelos, modeloComNome, motivoNaoViraModelo, itemEmBranco, capacidadeDoModelo,
    DONO_MODELO, LIMITE_MODELOS, LIMITE_BYTES_MODELO_GENERICO, LIMITE_NOME_MODELO, LIMITE_DESCRICAO_MODELO,
} from './modelosCapacidade';
import { filtrarCapacidades, jogadorJaTem } from './registroCapacidades';

const poder = (extra = {}) => ({ id: 7, nome: 'Chama', categoria: 'habilidade', descricao: 'Fogo.', efeitos: [{ atributo: 'forca', valor: 2 }], ...extra });
const modelo = (id, item = poder(), tipo = 'poder') => ({ id, tipo, item, criadoEm: 1, atualizadoEm: 1 });
const mapaDe = (...ms) => Object.fromEntries(ms.map(m => [m.id, m]));
const criar = (extra = {}) => montarModelo({ item: poder(), tipo: 'poder', modelos: {}, agora: 100, sorteio: () => 0.5, ...extra });

describe('limparParaModelo - dados do dono saem', () => {
    const doDono = poder({
        armaVinculada: 'arma1', pasta: 'Minha/Pasta', ensinadoPor: 'Heroi', notasIA: 'segredo', maestria: 90, origemBiblioteca: 'x',
        racasAcesso: ['r'], percentualMinimo: 50, ativa: true, equipado: true, racaExcecao: true, bloqueio: true, manipulaDNA: true,
        concedidoEm: 1, formaAtivaId: 'f', configAtivaId: 'c', recargaRestante: 2, estagioAtual: 3, usosRestantes: 1, armado: true, mestreDesligou: true,
        gatilhos: [{ nome: 'g', armado: true, mestreDesligou: true }],
        formas: [{ nome: 'F', gatilhos: [{ armado: true }], configs: [{ gatilhos: [{ mestreDesligou: true }] }] }],
    });
    it.each(['id', 'armaVinculada', 'pasta', 'ensinadoPor', 'notasIA', 'maestria', 'origemBiblioteca', 'racasAcesso', 'percentualMinimo',
        'ativa', 'equipado', 'racaExcecao', 'bloqueio', 'manipulaDNA', 'concedidoEm', 'formaAtivaId', 'configAtivaId', 'recargaRestante',
        'estagioAtual', 'usosRestantes', 'armado', 'mestreDesligou'])('remove %s', (campo) => {
        expect(limparParaModelo(doDono, 'poder')).not.toHaveProperty(campo);
    });
    it('limpa gatilhos (inclusive de Formas e Modos), preserva a mecânica e não altera o original', () => {
        const antes = JSON.stringify(doDono);
        const limpo = limparParaModelo(doDono, 'poder');
        expect(JSON.stringify(limpo)).not.toMatch(/armado|mestreDesligou/);
        expect(limpo.efeitos).toEqual(doDono.efeitos);
        expect(limpo.formas[0].nome).toBe('F');
        expect(JSON.stringify(doDono)).toBe(antes);
    });
    it('poder sem categoria vira "poder"; técnica não ganha categoria', () => {
        expect(limparParaModelo({ nome: 'A' }, 'poder').categoria).toBe('poder');
        expect(limparParaModelo({ nome: 'A' }, 'tecnica')).not.toHaveProperty('categoria');
    });
});

describe('o que não vira modelo', () => {
    it.each([['singularidade'], ['Singularidades'], ['habilidadeRaca'], ['Habilidade Racial']])('categoria %s é recusada', (categoria) => {
        const r = criar({ item: poder({ categoria }) });
        expect(r.ok).toBe(false);
        expect(r.erro).toBeTruthy();
    });
    it.each([[null], [undefined], [{}], [{ nome: '   ' }]])('item %j sem nome é recusado', (item) => {
        expect(criar({ item }).ok).toBe(false);
    });
    it('tipo inválido é recusado', () => {
        expect(motivoNaoViraModelo(poder(), 'magia')).toBe('Tipo inválido.');
        expect(motivoNaoViraModelo(poder(), undefined)).toBe('Tipo inválido.');
    });
    it('chave que o servidor recusa', () => {
        expect(criar({ item: poder({ extra: { 'a.b': 1 } }) }).erro).toMatch(/servidor não aceita/);
    });
});

describe('montarModelo - identidade, duplicados e limites', () => {
    it('cria com id mod_, datas e nome aparado', () => {
        const r = criar({ item: poder({ nome: '  Chama  ' }) });
        expect(r.modelo).toMatchObject({ id: 'mod_100_500000', tipo: 'poder', criadoEm: 100, atualizadoEm: 100 });
        expect(r.modelo.item.nome).toBe('Chama');
    });
    it('atualizar mantém id e criadoEm', () => {
        const anterior = modelo('mod_1');
        const r = criar({ modelos: mapaDe(anterior), anterior, agora: 999 });
        expect(r.modelo).toMatchObject({ id: 'mod_1', criadoEm: 1, atualizadoEm: 999 });
    });
    it('nome repetido (caixa/espaços) é recusado no mesmo tipo e aceito em outro tipo', () => {
        const modelos = mapaDe(modelo('mod_1'));
        expect(criar({ modelos, item: poder({ nome: '  CHAMA ' }) }).erro).toContain('Já existe o modelo "Chama"');
        expect(criar({ modelos, tipo: 'tecnica', item: { nome: 'Chama' } }).ok).toBe(true);
    });
    it('renomear para o nome de OUTRO modelo é recusado', () => {
        const a = modelo('mod_1');
        const b = modelo('mod_2', poder({ nome: 'Gelo' }));
        expect(criar({ modelos: mapaDe(a, b), anterior: b, item: poder({ nome: 'chama' }) }).ok).toBe(false);
    });
    it('nomes longos que só diferem depois do corte contam como repetidos', () => {
        const base = 'x'.repeat(LIMITE_NOME_MODELO);
        const primeiro = criar({ item: poder({ nome: `${base}AAA` }) });
        expect(primeiro.modelo.item.nome).toHaveLength(LIMITE_NOME_MODELO);
        expect(criar({ modelos: mapaDe(primeiro.modelo), item: poder({ nome: `${base}BBB` }) }).ok).toBe(false);
    });
    it('nome cortado não termina em espaço e quem recebe a cópia é reconhecido como dono dela', () => {
        // 59 letras + espaço + resto: o corte em 60 cai logo depois do espaço.
        const r = criar({ item: poder({ nome: `${'x'.repeat(LIMITE_NOME_MODELO - 1)} final` }) });
        const nome = r.modelo.item.nome;
        const fichaComCopia = { poderes: [{ nome: nome.trim() }] };
        expect(jogadorJaTem(fichaComCopia, capacidadeDoModelo(r.modelo))).toBe(true);
        expect(nome).toBe(nome.trim());
    });
    it(`limite de ${LIMITE_MODELOS}: recusa o próximo, mas ainda atualiza`, () => {
        const modelos = mapaDe(...Array.from({ length: LIMITE_MODELOS }, (_, i) => modelo(`mod_${i}`, poder({ nome: `M${i}` }))));
        expect(criar({ modelos }).erro).toContain(`${LIMITE_MODELOS}`);
        expect(criar({ modelos, anterior: modelos.mod_0, item: poder({ nome: 'M0' }) }).ok).toBe(true);
    });
    it('entradas inválidas do servidor não contam no limite', () => {
        const modelos = Object.fromEntries(Array.from({ length: LIMITE_MODELOS + 5 }, (_, i) => [`lixo${i}`, { id: 'x' }]));
        expect(criar({ modelos }).ok).toBe(true);
    });
    it('limite de tamanho', () => {
        expect(criar({ item: poder({ descricao: 'a'.repeat(LIMITE_BYTES_MODELO_GENERICO) }) }).erro).toMatch(/Grande demais/);
        expect(criar({ item: poder({ descricao: 'a'.repeat(LIMITE_BYTES_MODELO_GENERICO - 1000) }) }).ok).toBe(true);
    });
    it('imagem embutida gigante é descartada em vez de recusar o modelo', () => {
        const r = criar({ item: poder({ imagemUrl: `data:image/png;base64,${'A'.repeat(400000)}` }) });
        expect(r.ok).toBe(true);
        expect(r.modelo.item.imagemUrl).toBe('');
    });
});

describe('listarModelos - dados do servidor', () => {
    it.each([[undefined], [null], ['texto'], [42], [{}], [[]]])('mapa %j vira lista vazia', (m) => {
        expect(listarModelos(m)).toEqual([]);
    });
    it('ignora entradas inválidas e ordena por nome', () => {
        const mapa = {
            a: null, b: 'x', c: 5,
            d: modelo('sem_prefixo'), e: modelo('mod_a/b'), f: modelo(`mod_${'a'.repeat(51)}`),
            g: { id: 'mod_g', tipo: 'poder' },
            h: modelo('mod_h', { nome: 123 }),
            i: modelo('mod_i', { nome: '  ' }),
            j: modelo('mod_j', poder(), 'outro'),
            k: modelo('mod_k', poder({ categoria: 'singularidade' })),
            l: modelo('mod_l', poder({ categoria: 'habilidadeRaca' })),
            z: modelo('mod_z', poder({ nome: 'Zeta' })),
            y: modelo('mod_y', poder({ nome: 'Água' })),
        };
        expect(listarModelos(mapa).map(m => m.id)).toEqual(['mod_y', 'mod_z']);
        expect(modeloComNome(mapa, 'poder', 'ZETA').id).toBe('mod_z');
        expect(modeloComNome(mapa, 'tecnica', 'Zeta')).toBeNull();
    });
});

describe('itemEmBranco e capacidadeDoModelo', () => {
    it('corta nome e descrição, aceita apelido de categoria', () => {
        const it_ = itemEmBranco({ nome: 'n'.repeat(100), categoria: 'Infinities', descricao: 'd'.repeat(3000) });
        expect(it_.nome).toHaveLength(LIMITE_NOME_MODELO);
        expect(it_.descricao).toHaveLength(LIMITE_DESCRICAO_MODELO);
        expect(it_.categoria).toBe('infinity');
    });
    it.each([['singularidade'], ['habilidadeRaca'], ['qualquer'], [undefined]])('categoria proibida/desconhecida %s cai em habilidade', (categoria) => {
        expect(itemEmBranco({ nome: 'A', categoria }).categoria).toBe('habilidade');
    });
    it('sem nome é recusado na montagem', () => {
        expect(criar({ item: itemEmBranco({}) }).ok).toBe(false);
    });
    it('formato do catálogo e filtros por origem', () => {
        const cap = capacidadeDoModelo(modelo('mod_1', poder({ descricao: 'd'.repeat(900) })));
        expect(cap).toMatchObject({ chave: 'modelo__mod_1', dono: DONO_MODELO, ehModelo: true, ehNpc: false, copiavel: true, nome: 'Chama' });
        expect(cap.descricao).toHaveLength(600);
        expect(capacidadeDoModelo(modelo('mod_2', { nome: 'T' }, 'tecnica')).rotuloCategoria).toBe('Técnica elemental');
        const lista = [cap, { nome: 'J', dono: 'Heroi', ehNpc: false }, { nome: 'N', dono: 'Vilao', ehNpc: true }];
        expect(filtrarCapacidades(lista, { origem: 'modelo' })).toEqual([cap]);
        expect(filtrarCapacidades(lista, { origem: 'jogador' }).map(c => c.nome)).toEqual(['J']);
        expect(filtrarCapacidades(lista, { origem: 'npc' }).map(c => c.nome)).toEqual(['N']);
        expect(filtrarCapacidades(lista, {})).toHaveLength(3);
    });
});
