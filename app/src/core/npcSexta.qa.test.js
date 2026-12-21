import { describe, it, expect } from 'vitest';
import { AMEACAS_NPC, ameacaDoNpc, mediasDoGrupo, numerosDoNpc, montarFichaNpc, resumirNpc, linhasDoNpc, chaveSegura, IDS_AMEACAS_NPC } from './npcSexta';

describe('ameacas', () => {
    it('fatores crescentes e ids', () => {
        const f = AMEACAS_NPC.map(a => a.fator);
        expect([...f].sort((x, y) => x - y)).toEqual(f);
        expect(IDS_AMEACAS_NPC).toEqual(['lacaio', 'comum', 'forte', 'elite', 'chefe', 'calamidade']);
    });
    it('desconhecida cai em forte', () => {
        expect(ameacaDoNpc('xx').id).toBe('forte');
        expect(ameacaDoNpc().id).toBe('forte');
        expect(ameacaDoNpc('chefe').fator).toBe(3);
    });
});

describe('mediasDoGrupo', () => {
    it('media so dos jogadores; ignora NPCs (isNPC e bio.mesa)', () => {
        const m = mediasDoGrupo([
            { forca: { base: 100 }, vida: { base: 1000 } },
            { forca: { base: 300 } },
            { isNPC: true, forca: { base: 99999 } },
            { bio: { mesa: 'npc' }, forca: { base: 99999 } },
            null, 'x',
        ]);
        expect(m.forca).toBe(200);
        expect(m.vida).toBe(1000);
        expect(m.destreza).toBeUndefined();
    });
    it('sem jogadores ou entrada invalida: {}', () => {
        expect(mediasDoGrupo([])).toEqual({});
        expect(mediasDoGrupo(null)).toEqual({});
        expect(mediasDoGrupo([{ isNPC: true, forca: { base: 5 } }])).toEqual({});
    });
    it('ignora bases zero, negativas e nao numericas', () => {
        expect(mediasDoGrupo([{ forca: { base: 0 } }, { forca: { base: -5 } }, { forca: { base: 'abc' } }, { forca: { base: 10 } }]).forca).toBe(10);
    });
});

describe('numerosDoNpc', () => {
    it('explicito > 0 vence; o resto media x fator', () => {
        const { valores, calculados } = numerosDoNpc({ ameaca: 'chefe', explicitos: { forca: 777 }, medias: { forca: 10, destreza: 100 } });
        expect(valores.forca).toBe(777);
        expect(valores.destreza).toBe(300);
        expect(calculados).not.toContain('forca');
        expect(calculados).toContain('destreza');
    });
    it('explicito 0/negativo/NaN e ignorado', () => {
        const { valores } = numerosDoNpc({ ameaca: 'forte', explicitos: { forca: 0, destreza: -3, sabedoria: NaN }, medias: { forca: 50, destreza: 60, sabedoria: 70 } });
        expect([valores.forca, valores.destreza, valores.sabedoria]).toEqual([50, 60, 70]);
    });
    it('sem media: padrao.base x fator; sem nada: 1 x fator (min 1)', () => {
        const a = numerosDoNpc({ ameaca: 'elite', padrao: { forca: { base: 100 } } });
        expect(a.valores.forca).toBe(160);
        const b = numerosDoNpc({ ameaca: 'lacaio' });
        expect(b.valores.forca).toBe(1);
        expect(b.calculados).toHaveLength(13);
    });
    it('clampa explicito gigante', () => {
        expect(numerosDoNpc({ explicitos: { vida: 1e30 } }).valores.vida).toBe(1e18);
    });
    it('sem argumento nao quebra', () => { expect(numerosDoNpc().valores.vida).toBeGreaterThanOrEqual(1); });
});

describe('montarFichaNpc', () => {
    const base = { vida: { base: 1, atual: 1 }, forca: { base: 1 }, bio: { raca: 'X', extra: 'k' }, poderes: [{ id: 9, nome: 'velho' }], avatar: { base: 'a' } };
    const obj = {
        nome: 'Ogro', ameaca: 'chefe', bio: { raca: 'Ogro', classe: 'Brutamontes' }, aparencia: 'Grande', historia: 'Nasceu', elemento: 'Fo.go/x',
        avatar: 'https://x/y.png', numeros: { forca: 500, vida: 9000 },
        poderes: [{ nome: 'Soco' }, { nome: 'Grito' }], magias: [{ nome: 'Chama', elemento: 'Fogo' }], itens: [{ nome: 'Clava' }],
    };
    it('monta ficha NPC completa', () => {
        const f = montarFichaNpc(obj, base, 1000);
        expect(f.isNPC).toBe(true);
        expect(f.criadoPelaSexta).toBe(true);
        expect(f.dataCriacao).toBe(1000);
        expect(f.bio).toMatchObject({ mesa: 'npc', raca: 'Ogro', classe: 'Brutamontes', extra: 'k', afiliacao: 'Sem Clã / Bestas Soltas' });
        expect(f.forca.base).toBe(500);
        expect(f.vida).toEqual({ base: 9000, atual: 9000 });
        expect(f.avatar.base).toBe('https://x/y.png');
        expect(f.poderes[0].nome).toBe('📖 Linhagem & Lore');
        expect(f.poderes[0].descricao).toContain('Ameaça: Chefe');
        expect(f.poderes[0].descricao).toContain('Aparência: Grande');
        expect(f.poderes.map(p => p.nome)).toEqual(['📖 Linhagem & Lore', 'Soco', 'Grito']);
        expect(f.poderes.map(p => p.id)).toEqual([1000, 1001, 1002]);
        expect(f.ataquesElementais[0]).toMatchObject({ nome: 'Chama', id: 1003 });
        expect(f.inventario[0]).toMatchObject({ nome: 'Clava', id: 1004 });
        expect(f.dominios.elementos['Fo_go_x']).toEqual({ nivel: 1, nome: 'Básico' });
        expect(Object.keys(f.dominios.elementos).join('')).not.toMatch(/[.#$[\]/]/);
    });
    it('nao muta a ficha base', () => {
        const copia = JSON.parse(JSON.stringify(base));
        montarFichaNpc(obj, base, 5);
        expect(base).toEqual(copia);
    });
    it('sem elemento: sem dominios; vazio nao quebra', () => {
        const f = montarFichaNpc({ nome: 'A' }, {}, 1);
        expect(f.dominios).toBeUndefined();
        expect(f.poderes).toHaveLength(1);
        expect(f.poderes[0].descricao).toContain('Sem registros.');
        expect(f.avatar.base).toBe('');
        expect(() => montarFichaNpc(undefined, undefined)).not.toThrow();
    });
    it('chaveSegura', () => {
        expect(chaveSegura(' a.b#c$d[e]f/g ')).toBe('a_b_c_d_e_f_g');
        expect(chaveSegura(null)).toBe('');
    });
});

describe('resumirNpc e linhasDoNpc', () => {
    const o = { ameaca: 'elite', bio: { raca: 'Elfo', classe: 'Mago' }, numeros: { vida: 12345, forca: 7 }, calculados: ['forca'], poderes: [{ nome: 'P' }], magias: [{ nome: 'M', elemento: 'Gelo' }, { nome: 'M2' }], itens: [] };
    it('resumo', () => {
        const r = resumirNpc(o);
        expect(r).toContain('Elite');
        expect(r).toContain('Elfo · Mago');
        expect(r).toContain('Vida 12.345');
        expect(r).toContain('1 poder(es), 2 Técnica(s), 0 item(ns)');
        expect(resumirNpc(null)).toBe('');
        expect(resumirNpc({})).toContain('Criatura');
    });
    it('linhas marcam calculados com * e listam itens', () => {
        const l = linhasDoNpc(o);
        expect(l[1]).toContain('FOR 7*');
        expect(l[0]).not.toContain('*');
        expect(l).toContain('⚡ P');
        expect(l).toContain('🔮 M (Gelo)');
        expect(l).toContain('🔮 M2');
        expect(linhasDoNpc(null)).toEqual([]);
    });
});
