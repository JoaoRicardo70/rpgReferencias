import { describe, it, expect } from 'vitest';
import {
    capacidadesDoGolpe, golpesParaOArquivo, registrarVisto, confirmarEntrada, descartarEntrada, adicionarEntradaLivre,
    resolverItemDaEntrada, podeDesbloquear, desbloquearEntrada, arquivoDaSingularidade, entradaJaDesbloqueada,
    categoriaDaEntrada, rotuloCategoriaEntrada, LIMITE_ARQUIVO, LIMITE_PENDENTES, LIMITE_CAPACIDADES_GOLPE, resumoDespertares,
} from './singularidade.js';
import { prepararItemEnsinado } from './ensinar.js';

const natsu = (acesso = 10, extra = {}) => ({ nome: 'Natsu', hierarquia: { singularidade: '0', singularidadeAcesso: acesso }, poderes: [], ataquesElementais: [], ...extra });
const visto = (f, dados, ts = 1000) => registrarVisto(f, { dono: 'Goku', tipo: 'poder', id: 'p1', nome: 'Instinto Superior', categoria: 'habilidade', ...dados }, ts);

describe('capacidadesDoGolpe', () => {
    it('lista poderes e técnicas com tipo, id, nome e categoria', () => {
        const r = capacidadesDoGolpe(
            [{ id: 'a', nome: ' Instinto ', categoria: 'Infinities' }, { id: 'b', nome: 'Kaioken' }],
            [{ id: 'm', nome: 'Kamehameha' }],
        );
        expect(r).toEqual([
            { tipo: 'poder', id: 'a', nome: 'Instinto', categoria: 'infinity' },
            { tipo: 'poder', id: 'b', nome: 'Kaioken', categoria: 'poder' },
            { tipo: 'tecnica', id: 'm', nome: 'Kamehameha', categoria: 'tecnica' },
        ]);
    });
    it('ignora sem nome, aceita objetos e limita quantidade e nome', () => {
        const muitos = Array.from({ length: 20 }, (_, i) => ({ nome: `P${i}` }));
        expect(capacidadesDoGolpe(muitos, [])).toHaveLength(LIMITE_CAPACIDADES_GOLPE);
        expect(capacidadesDoGolpe([{ nome: '' }, null, { nome: '   ' }], { x: { nome: 'T' } })).toEqual([{ tipo: 'tecnica', id: '', nome: 'T', categoria: 'tecnica' }]);
        expect(capacidadesDoGolpe([{ nome: 'x'.repeat(300) }], [])[0].nome).toHaveLength(120);
        expect(capacidadesDoGolpe(undefined, null)).toEqual([]);
    });
});

describe('golpesParaOArquivo', () => {
    const cap = [{ tipo: 'poder', nome: 'X' }];
    const feed = {
        k3: { _chave: '003', tipo: 'dano', nome: 'Goku', capacidadesUsadas: cap },
        k1: { _chave: '001', tipo: 'dano', nome: 'Vegeta', capacidadesUsadas: cap },
        k2: { _chave: '002', tipo: 'dano', nome: 'Natsu', capacidadesUsadas: cap },
        k4: { _chave: '004', tipo: 'cura', nome: 'Goku', capacidadesUsadas: cap },
        k5: { _chave: '005', tipo: 'dano', nome: 'Goku', capacidadesUsadas: cap, privado: true },
        k6: { _chave: '006', tipo: 'dano', nome: 'Goku', capacidadesUsadas: [] },
        k7: { _chave: '007', tipo: 'dano', nome: 'Goku' },
        k8: { tipo: 'dano', nome: 'Goku', capacidadesUsadas: cap },
        k9: { _chave: '009', tipo: 'dano', nome: '', capacidadesUsadas: cap },
        k10: { _chave: '010', tipo: 'dano', nome: 'Piccolo', capacidadesUsadas: cap, privado: false },
    };
    it('só dano, público, de outro, com capacidades, em ordem de _chave', () => {
        expect(golpesParaOArquivo(feed, '', 'Natsu').map(e => e._chave)).toEqual(['001', '003', '010']);
    });
    it('só depois do marco', () => {
        expect(golpesParaOArquivo(feed, '001', 'Natsu').map(e => e._chave)).toEqual(['003', '010']);
        expect(golpesParaOArquivo(feed, '010', 'Natsu')).toEqual([]);
    });
    it('compara o próprio nome sanitizado', () => {
        const f = [{ _chave: '1', tipo: 'dano', nome: 'Na.tsu', capacidadesUsadas: cap }];
        expect(golpesParaOArquivo(f, '', 'Na_tsu')).toEqual([]);
    });
    it('feed vazio/ausente', () => {
        expect(golpesParaOArquivo(null, '', 'Natsu')).toEqual([]);
        expect(golpesParaOArquivo([], '', 'Natsu')).toEqual([]);
    });
});

describe('registrarVisto', () => {
    it('cria entrada pendente com os dados da fonte', () => {
        const f = natsu();
        const e = visto(f);
        expect(e).toMatchObject({ origem: 'visto', estado: 'pendente', dono: 'Goku', tipo: 'poder', itemId: 'p1', nome: 'Instinto Superior', categoria: 'habilidade', ts: 1000 });
        expect(e.id).toMatch(/^v/);
        expect(arquivoDaSingularidade(f)).toHaveLength(1);
    });
    it('não duplica a mesma fonte (por itemId; sem itemId, pelo nome sem caixa)', () => {
        const f = natsu();
        visto(f);
        expect(visto(f, { nome: 'Outro nome' })).toBeNull();
        expect(visto(f, { dono: 'Go.ku' })).not.toBeNull(); // dono diferente depois de sanitizar ('Go_ku')
        const g = natsu();
        visto(g, { id: '' });
        expect(visto(g, { id: '', nome: 'instinto superior' })).toBeNull();
        expect(visto(g, { id: '', nome: 'instinto superior', tipo: 'tecnica' })).not.toBeNull();
    });
    it('mesmo nome de outro dono entra', () => {
        const f = natsu();
        visto(f);
        expect(visto(f, { dono: 'Vegeta' })).not.toBeNull();
    });
    it('tipo inválido vira poder; técnica sem categoria vira "tecnica"; poder sem categoria vira "habilidade"', () => {
        const f = natsu();
        expect(visto(f, { tipo: 'xyz', id: 'a', categoria: '' }).tipo).toBe('poder');
        expect(arquivoDaSingularidade(f)[0].categoria).toBe('habilidade');
        expect(visto(f, { tipo: 'tecnica', id: 'b', categoria: '' }).categoria).toBe('tecnica');
    });
    it('só para Grau 0 e com nome/dono', () => {
        expect(visto({ hierarquia: { singularidade: '1' } })).toBeNull();
        expect(visto({})).toBeNull();
        expect(visto(null)).toBeNull();
        expect(visto(natsu(), { nome: '  ' })).toBeNull();
        expect(visto(natsu(), { dono: '' })).toBeNull();
    });
    it('respeita LIMITE_PENDENTES', () => {
        const f = natsu();
        for (let i = 0; i < LIMITE_PENDENTES; i++) expect(visto(f, { id: `p${i}`, nome: `N${i}` })).not.toBeNull();
        expect(visto(f, { id: 'extra', nome: 'Extra' })).toBeNull();
        confirmarEntrada(f, arquivoDaSingularidade(f)[0].id);
        expect(visto(f, { id: 'extra', nome: 'Extra' })).not.toBeNull();
    });
    it('respeita LIMITE_ARQUIVO', () => {
        const f = natsu();
        f.singularidade = { arquivo: Array.from({ length: LIMITE_ARQUIVO }, (_, i) => ({ id: `l${i}`, nome: `L${i}`, origem: 'livre', estado: 'conhecido' })) };
        expect(visto(f)).toBeNull();
        expect(adicionarEntradaLivre(f, { nome: 'Mais uma' })).toBeNull();
    });
    it('arquivo como objeto do Firebase vira lista', () => {
        const f = natsu(10, { singularidade: { arquivo: { a: { id: 'x', nome: 'Velho', origem: 'livre', estado: 'conhecido' }, b: { id: '', nome: 'sem id' } } } });
        visto(f);
        expect(Array.isArray(f.singularidade.arquivo)).toBe(true);
        expect(f.singularidade.arquivo.map(e => e.nome)).toEqual(['Velho', 'Instinto Superior']);
    });
});

describe('confirmarEntrada / descartarEntrada', () => {
    it('confirma uma pendente', () => {
        const f = natsu();
        const e = visto(f);
        expect(confirmarEntrada(f, e.id)).toBe(true);
        expect(arquivoDaSingularidade(f)[0].estado).toBe('conhecido');
        expect(confirmarEntrada(f, 'nao-existe')).toBe(false);
        expect(confirmarEntrada({}, 'x')).toBe(false);
    });
    it('descarta, mas não descarta entrada já desbloqueada', () => {
        const f = natsu();
        const a = visto(f, { id: 'a', nome: 'A' });
        const b = visto(f, { id: 'b', nome: 'B' });
        f.poderes.push({ nome: 'B', despertarSingularidade: { entradaId: b.id, em: 1 } });
        expect(descartarEntrada(f, b.id)).toBe(false);
        expect(descartarEntrada(f, a.id)).toBe(true);
        expect(arquivoDaSingularidade(f).map(e => e.id)).toEqual([b.id]);
        expect(descartarEntrada(f, 'zzz')).toBe(false);
        expect(descartarEntrada({}, 'zzz')).toBe(false);
    });
});

describe('adicionarEntradaLivre', () => {
    it('entra já conhecida, com categoria canônica e extrauniversal', () => {
        const f = natsu();
        const e = adicionarEntradaLivre(f, { nome: ' Portões ', categoria: 'Infinities', descricao: 'abre', extrauniversal: true }, 5);
        expect(e).toMatchObject({ origem: 'livre', estado: 'conhecido', tipo: 'poder', nome: 'Portões', categoria: 'infinity', descricao: 'abre', extrauniversal: true, ts: 5 });
        expect(e.id).toMatch(/^l/);
    });
    it('categoria desconhecida vira habilidade; extrauniversal só com true', () => {
        const e = adicionarEntradaLivre(natsu(), { nome: 'X', categoria: 'banana', extrauniversal: 'sim' });
        expect(e.categoria).toBe('habilidade');
        expect(e.extrauniversal).toBe(false);
    });
    it('limita descrição e recusa sem nome/sem Grau 0', () => {
        expect(adicionarEntradaLivre(natsu(), { nome: 'X', descricao: 'a'.repeat(5000) }).descricao).toHaveLength(2000);
        expect(adicionarEntradaLivre(natsu(), { nome: '' })).toBeNull();
        expect(adicionarEntradaLivre({ hierarquia: { singularidade: '2' } }, { nome: 'X' })).toBeNull();
        expect(adicionarEntradaLivre(null, { nome: 'X' })).toBeNull();
    });
});

describe('resolverItemDaEntrada', () => {
    const personagens = {
        Goku: { poderes: [{ id: 'p1', nome: 'Instinto Superior' }, { id: 'p2', nome: 'Kaioken' }], ataquesElementais: { t: { id: 't1', nome: 'Kamehameha' } } },
        'Go_han': { poderes: [{ id: 'g1', nome: 'Besta' }] },
    };
    it('acha por itemId, senão pelo nome', () => {
        expect(resolverItemDaEntrada({ dono: 'Goku', tipo: 'poder', itemId: 'p2', nome: 'qualquer' }, personagens).nome).toBe('Kaioken');
        expect(resolverItemDaEntrada({ dono: 'Goku', tipo: 'poder', itemId: 'sumiu', nome: 'instinto superior' }, personagens).id).toBe('p1');
        expect(resolverItemDaEntrada({ dono: 'Goku', tipo: 'tecnica', itemId: '', nome: 'Kamehameha' }, personagens).id).toBe('t1');
    });
    it('usa o dono sanitizado', () => {
        expect(resolverItemDaEntrada({ dono: 'Go.han', tipo: 'poder', itemId: 'g1', nome: 'Besta' }, personagens).id).toBe('g1');
    });
    it('null para livre, dono inexistente, item sumido ou entradas vazias', () => {
        expect(resolverItemDaEntrada({ origem: 'livre', nome: 'X' }, personagens)).toBeNull();
        expect(resolverItemDaEntrada({ dono: 'Ninguém', tipo: 'poder', nome: 'X' }, personagens)).toBeNull();
        expect(resolverItemDaEntrada({ dono: 'Goku', tipo: 'poder', itemId: 'zz', nome: 'Nada' }, personagens)).toBeNull();
        expect(resolverItemDaEntrada(null, personagens)).toBeNull();
        expect(resolverItemDaEntrada({ dono: 'Goku', tipo: 'poder', nome: 'Kaioken' }, null)).toBeNull();
    });
});

describe('podeDesbloquear', () => {
    const item = { id: 'p1', nome: 'Instinto Superior', categoria: 'habilidade' };
    const conhecida = (f, dados) => { const e = visto(f, dados); confirmarEntrada(f, e.id); return arquivoDaSingularidade(f).find(x => x.id === e.id); };

    it('ok com Despertar livre', () => {
        const f = natsu(10);
        expect(podeDesbloquear(f, conhecida(f), item)).toEqual({ ok: true, motivo: '' });
    });
    it('não Grau 0', () => {
        const f = natsu(10);
        const e = conhecida(f);
        f.hierarquia.singularidade = '1';
        expect(podeDesbloquear(f, e, item).motivo).toMatch(/Grau 0/);
    });
    it('entrada ausente', () => {
        expect(podeDesbloquear(natsu(), null, item)).toMatchObject({ ok: false, motivo: 'Entrada não encontrada.' });
    });
    it('pendente', () => {
        const f = natsu(10);
        expect(podeDesbloquear(f, visto(f), item).motivo).toMatch(/Mestre ainda não confirmou/);
    });
    it('já desbloqueado', () => {
        const f = natsu(50);
        const e = conhecida(f);
        f.poderes.push({ nome: 'x', despertarSingularidade: { entradaId: e.id, em: 1 } });
        expect(entradaJaDesbloqueada(f, e.id)).toBe(true);
        expect(podeDesbloquear(f, e, item).motivo).toBe('Já desbloqueado.');
    });
    it('fonte sumiu', () => {
        const f = natsu(10);
        expect(podeDesbloquear(f, conhecida(f), null).motivo).toMatch(/ficha de origem não tem mais/);
    });
    it('marco: Infinity < 50 (pela categoria do item original); Singularidade < 75; extrauniversal < 75', () => {
        const f = natsu(45);
        const e = conhecida(f);
        expect(podeDesbloquear(f, e, { ...item, categoria: 'infinity' }).motivo).toMatch(/Infinities só a partir de 50%/);
        expect(podeDesbloquear(f, e, { ...item, categoria: 'singularidade' }).motivo).toMatch(/75%/);
        const livre = adicionarEntradaLivre(f, { nome: 'Fora', extrauniversal: true });
        expect(podeDesbloquear(f, livre, null).motivo).toMatch(/extrauniversais/);
        f.hierarquia.singularidadeAcesso = 50;
        expect(podeDesbloquear(f, e, { ...item, categoria: 'infinity' }).ok).toBe(true);
        f.hierarquia.singularidadeAcesso = 75;
        expect(podeDesbloquear(f, livre, null).ok).toBe(true);
        expect(podeDesbloquear(f, e, { ...item, categoria: 'singularidade' }).ok).toBe(true);
    });
    it('sem Despertar livre', () => {
        const f = natsu(5);
        f.poderes.push({ nome: 'gasto', despertarSingularidade: { entradaId: 'outra', em: 1 } });
        expect(podeDesbloquear(f, conhecida(f), item).motivo).toMatch(/Sem Despertar livre.*\+5%/);
        expect(podeDesbloquear(natsu(0), conhecida(natsu(0)), item).ok).toBe(false);
    });
    it('categoriaDaEntrada e rotuloCategoriaEntrada', () => {
        expect(categoriaDaEntrada({ tipo: 'tecnica' }, { categoria: 'infinity' })).toBe('tecnica');
        expect(categoriaDaEntrada({ tipo: 'poder', categoria: 'habilidade' }, { categoria: 'forma' })).toBe('forma');
        expect(categoriaDaEntrada({ tipo: 'poder', categoria: 'banana' }, null)).toBe('habilidade');
        expect(rotuloCategoriaEntrada({ tipo: 'tecnica' })).toBe('Técnica elemental');
        expect(rotuloCategoriaEntrada({ tipo: 'poder', categoria: 'infinity' })).toBe('Infinity');
        expect(rotuloCategoriaEntrada(null)).toBe('Habilidade');
    });
});

describe('desbloquearEntrada', () => {
    const conhecida = (f, dados) => { const e = visto(f, dados); confirmarEntrada(f, e.id); return arquivoDaSingularidade(f).find(x => x.id === e.id); };

    it('copia o item sem id/estado, mantém categoria, marca e gasta 1 Despertar', () => {
        const f = natsu(10);
        const e = conhecida(f);
        const original = { id: 'p1', nome: 'Instinto Superior', categoria: 'habilidade', ativa: true, equipado: true, recargaRestante: 3, formaAtivaId: 'z', despertarSingularidade: { entradaId: 'alheio' } };
        const novo = desbloquearEntrada(f, e, original, 'novo1', 77);
        expect(novo).toBeTruthy();
        expect(novo.id).toBe('novo1');
        expect(novo.ativa).toBe(false);
        expect(novo.recargaRestante).toBeUndefined();
        expect(novo.formaAtivaId).toBeUndefined();
        expect(novo.categoria).toBe('habilidade');
        expect(novo.despertarSingularidade).toEqual({ entradaId: e.id, em: 77, de: 'Goku' });
        expect(novo.notasIA).toMatch(/Desbloqueado pela Singularidade \(visto em Goku\)/);
        expect(f.poderes).toContain(novo);
        expect(original.ativa).toBe(true); // não mexe no original
        expect(original.id).toBe('p1');
        expect(resumoDespertares(f)).toMatchObject({ usados: 1, livres: 1 });
        // mesma entrada de novo → já desbloqueado
        expect(desbloquearEntrada(f, e, original, 'novo2')).toBeNull();
    });
    it('item sem categoria recebe a categoria do Poder (poder)', () => {
        const f = natsu(10);
        const novo = desbloquearEntrada(f, conhecida(f), { id: 'p1', nome: 'Antigo' }, 'n');
        expect(novo.categoria).toBe('poder');
    });
    it('Habilidade de Raça ganha racaExcecao (vista)', () => {
        const f = natsu(10);
        const novo = desbloquearEntrada(f, conhecida(f), { id: 'p1', nome: 'Zenkai', categoria: 'habilidadeRaca', racasAcesso: ['saiyajin'], racaExcecao: false }, 'n');
        expect(novo.racaExcecao).toBe(true);
    });
    it('Habilidade de Raça ganha racaExcecao (LIVRE) e notas sem "visto em"', () => {
        const f = natsu(10);
        const livre = adicionarEntradaLivre(f, { nome: 'Zenkai Livre', categoria: 'habilidadeRaca', descricao: 'd' });
        const novo = desbloquearEntrada(f, livre, null, 'n', 9);
        expect(novo).toMatchObject({ nome: 'Zenkai Livre', descricao: 'd', categoria: 'habilidadeRaca', ativa: false, racaExcecao: true });
        expect(novo.despertarSingularidade).toEqual({ entradaId: livre.id, em: 9 });
        expect(novo.notasIA).toBe('🌌 Desbloqueado pela Singularidade');
    });
    it('livre extrauniversal leva a marca extrauniversal', () => {
        const f = natsu(75);
        const livre = adicionarEntradaLivre(f, { nome: 'Fora', extrauniversal: true });
        expect(desbloquearEntrada(f, livre, null, 'n').despertarSingularidade.extrauniversal).toBe(true);
    });
    it('Habilidade comum não ganha racaExcecao', () => {
        const f = natsu(10);
        expect(desbloquearEntrada(f, conhecida(f), { id: 'p1', nome: 'X', categoria: 'habilidade' }, 'n').racaExcecao).toBeUndefined();
    });
    it('técnica vai para ataquesElementais, desequipada', () => {
        const f = natsu(10, { ataquesElementais: { a: { nome: 'Velha' } } });
        const e = conhecida(f, { tipo: 'tecnica', id: 't1', nome: 'Kamehameha', categoria: 'tecnica' });
        const novo = desbloquearEntrada(f, e, { id: 't1', nome: 'Kamehameha', equipado: true, notasIA: 'forte' }, 'nt');
        expect(Array.isArray(f.ataquesElementais)).toBe(true);
        expect(f.ataquesElementais.map(t => t.nome)).toEqual(['Velha', 'Kamehameha']);
        expect(novo.equipado).toBe(false);
        expect(novo.notasIA).toBe('🌌 Desbloqueado pela Singularidade (visto em Goku). forte');
        expect(f.poderes).toHaveLength(0);
    });
    it('poderes como objeto viram lista', () => {
        const f = natsu(10, { poderes: { a: { nome: 'Velho' } } });
        desbloquearEntrada(f, conhecida(f), { id: 'p1', nome: 'X' }, 'n');
        expect(f.poderes.map(p => p.nome)).toEqual(['Velho', 'X']);
    });
    it('não desbloqueia quando podeDesbloquear diz não', () => {
        const f = natsu(10);
        const e = visto(f); // pendente
        expect(desbloquearEntrada(f, e, { id: 'p1', nome: 'X' }, 'n')).toBeNull();
        expect(f.poderes).toHaveLength(0);
    });
});

describe('prepararItemEnsinado (ensinar.js)', () => {
    it('apaga despertarSingularidade da cópia sem mexer no original', () => {
        const original = { id: 'a', nome: 'X', despertarSingularidade: { entradaId: 'e', em: 1 } };
        const copia = prepararItemEnsinado(original);
        expect(copia.despertarSingularidade).toBeUndefined();
        expect(copia.id).toBeUndefined();
        expect(original.despertarSingularidade).toEqual({ entradaId: 'e', em: 1 });
    });
    it('item vazio não quebra', () => {
        expect(prepararItemEnsinado(undefined)).toMatchObject({ ativa: false, equipado: false });
    });
});
