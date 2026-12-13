import { describe, it, expect } from 'vitest';
import { ABAS_HOTBAR, SLOTS_POR_PAGINA, TECLAS_HOTBAR, ID_LUGAR_HOTBAR, slotsDaAba, contagemPorAba, abaInicial, totalDePaginas, paginaDeSlots, acaoDoSlot, indiceDaTecla } from './hotbar3D';

const ficha = (extra = {}) => ({ ...extra });

describe('hotbar3D constantes', () => {
    it('tem 5 abas e 10 teclas', () => {
        expect(ABAS_HOTBAR.map(a => a.id)).toEqual(['ataques', 'grimorio', 'armas', 'formas', 'combos']);
        expect(SLOTS_POR_PAGINA).toBe(10);
        expect(TECLAS_HOTBAR).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']);
        expect(ID_LUGAR_HOTBAR).toBe('mapa-3d-hud-baixo');
    });
});

describe('slotsDaAba - geral', () => {
    it('ficha nula ou aba desconhecida devolve []', () => {
        expect(slotsDaAba(null, 'ataques')).toEqual([]);
        expect(slotsDaAba(undefined, 'armas')).toEqual([]);
        expect(slotsDaAba(ficha(), 'xyz')).toEqual([]);
        expect(slotsDaAba(ficha(), 'ataques')).toEqual([]);
    });
    it('filtra entradas lixo e nao quebra com tipos errados', () => {
        const f = ficha({ ataquesElementais: [null, 3, 'x', { id: 'm1', nome: 'Bola' }], inventario: 'nao-lista', poderes: { a: 1 }, combos: 5 });
        expect(slotsDaAba(f, 'grimorio')).toHaveLength(1);
        expect(slotsDaAba(f, 'armas')).toEqual([]);
        expect(slotsDaAba(f, 'formas')).toEqual([]);
        expect(slotsDaAba(f, 'combos')).toEqual([]);
    });
});

describe('slotsDaAba - ataques', () => {
    const base = () => ficha({
        poderes: [{ id: 'p1', nome: 'Golpe Forte' }, { id: 'p2', nome: 'Aura' }],
        ataquesElementais: [{ id: 'm1', nome: 'Fogo' }],
        ataqueConfig: {
            ataquesSalvos: [{ id: 's1', nome: 'Combo Fogo', versao: 2, config: { poderesIds: ['p1', 'p2'], magiasIds: ['m1'], armaStatusUsados: ['forca', 'destreza'], skillConfigs: { p1: { comoPoder: true } } } }],
            formulasSalvas: [{ id: 'f1', nome: 'Rajada', formula: '2d6+3', versao: 2 }],
        },
    });
    it('salvos vem antes das formulas', () => {
        const s = slotsDaAba(base(), 'ataques');
        expect(s.map(x => x.chave)).toEqual(['as1', 'ff1']);
        expect(s[0]).toMatchObject({ tipo: 'salvo', rotuloTipo: 'Ataque salvo', icone: 'raio', nome: 'Combo Fogo' });
        expect(s[1]).toMatchObject({ tipo: 'formula', rotuloTipo: 'Fórmula salva', icone: 'espada', aviso: '' });
        expect(s[1].detalhes).toEqual(['Dano: 2d6+3']);
    });
    it('detalhes do salvo: arma, itens, como Poder e inativa; aviso de faltando', () => {
        const ctx = { armaEquipada: { nome: 'Katana' }, poderesAtivos: [{ id: 'p1' }], magiasOfensivas: [] };
        const [a] = slotsDaAba(base(), 'ataques', ctx);
        expect(a.detalhes).toEqual([
            'Arma: Katana (Força + Destreza)',
            'Habilidade: Golpe Forte · como Poder',
            'Habilidade: Aura (inativa)',
            'Técnica: Fogo (inativa)',
        ]);
        expect(a.aviso).toBe('2 habilidade(s) desligada(s)');
    });
    it('sem arma, tudo ativo: sem aviso e sem linha de arma', () => {
        const ctx = { poderesAtivos: [{ id: 'p1' }, { id: 'p2' }], magiasOfensivas: [{ id: 'm1' }] };
        const [a] = slotsDaAba(base(), 'ataques', ctx);
        expect(a.aviso).toBe('');
        expect(a.detalhes.some(d => d.startsWith('Arma:'))).toBe(false);
    });
    it('arma sem atributos nao mostra parenteses', () => {
        const f = base(); f.ataqueConfig.ataquesSalvos[0].config.armaStatusUsados = [];
        const [a] = slotsDaAba(f, 'ataques', { armaEquipada: { nome: 'Adaga' } });
        expect(a.detalhes[0]).toBe('Arma: Adaga');
    });
    it('salvo sem config nao quebra (sem detalhes)', () => {
        const f = ficha({ ataqueConfig: { ataquesSalvos: [{ id: 'x' }] } });
        const [a] = slotsDaAba(f, 'ataques');
        expect(a.detalhes).toEqual([]);
        expect(a.aviso).toBe('');
        expect(a.nome).toBe('Ataque sem nome');
    });
    it('formula desatualizada (sem versao) avisa; sem texto de formula nao tem detalhe', () => {
        const f = ficha({ ataqueConfig: { formulasSalvas: [{ id: 'f9', nome: 'Velha', formula: '1d4' }, { id: 'f8' }] } });
        const s = slotsDaAba(f, 'ataques');
        expect(s[0].aviso).toContain('Fórmula antiga');
        expect(s[1].nome).toBe('Fórmula sem nome');
        expect(s[1].detalhes).toEqual([]);
    });
    it('formula longa e truncada em 60 no detalhe', () => {
        const f = ficha({ ataqueConfig: { formulasSalvas: [{ id: 'f', nome: 'L', versao: 2, formula: 'x'.repeat(200) }] } });
        const d = slotsDaAba(f, 'ataques')[0].detalhes[0];
        expect(d.length).toBe('Dano: '.length + 60);
        expect(d.endsWith('…')).toBe(true);
    });
});

describe('slotsDaAba - grimorio', () => {
    it('equipado vira ativo; custo, alcance e descricao viram detalhes', () => {
        const f = ficha({ ataquesElementais: [
            { id: 'a', nome: 'Raio', elemento: 'Fogo', equipado: true, custoValor: 5, alcanceQuad: 3, descricao: 'Queima' },
            { id: 'b', nome: 'Barreira', tipoMecanica: 'suporte', alcanceQuad: 1 },
        ] });
        const [a, b] = slotsDaAba(f, 'grimorio');
        expect(a).toMatchObject({ chave: 'ma', tipo: 'tecnica', rotuloTipo: 'Técnica elemental · Fogo', icone: 'chama', ativo: true, aviso: '' });
        expect(a.detalhes).toEqual(['Custo 5', 'Alcance 3 casas', 'Queima']);
        expect(b).toMatchObject({ icone: 'escudo', ativo: false, aviso: 'Não memorizada', rotuloTipo: 'Técnica elemental' });
        expect(b.detalhes).toEqual(['Alcance 1 casa']);
    });
    it('nome ausente usa padrao; custo invalido ignorado; descricao longa truncada', () => {
        const f = ficha({ ataquesElementais: [{ id: 'z', custoValor: 'abc', descricao: 'd'.repeat(300) }] });
        const [z] = slotsDaAba(f, 'grimorio');
        expect(z.nome).toBe('Técnica sem nome');
        expect(z.detalhes).toHaveLength(1);
        expect(z.detalhes[0].length).toBe(140);
        expect(z.detalhes[0].endsWith('…')).toBe(true);
    });
});

describe('slotsDaAba - armas', () => {
    it('so tipo arma, com linha de dado e equipado', () => {
        const f = ficha({ inventario: [
            { id: 'i1', tipo: 'arma', nome: 'Espada', armaTipo: 'Corte', dadosQtd: 2, dadosFaces: 8, alcance: 1, raridade: 'Rara', equipado: true },
            { id: 'i2', tipo: 'item', nome: 'Pocao' },
            { id: 'i3', tipo: 'arma' },
        ] });
        const s = slotsDaAba(f, 'armas');
        expect(s).toHaveLength(2);
        expect(s[0]).toMatchObject({ chave: 'wi1', rotuloTipo: 'Arma · Corte', ativo: true, aviso: '', icone: 'espada' });
        expect(s[0].detalhes).toEqual(['Dano 2d8', 'Alcance 1 casa', 'Raridade: Rara']);
        expect(s[1]).toMatchObject({ nome: 'Arma sem nome', ativo: false, aviso: 'Não equipada', rotuloTipo: 'Arma', detalhes: [] });
    });
    it('dado incompleto nao mostra linha de dano', () => {
        const f = ficha({ inventario: [{ id: 'q', tipo: 'arma', dadosQtd: 2, dadosFaces: 0 }] });
        expect(slotsDaAba(f, 'armas')[0].detalhes).toEqual([]);
    });
});

describe('slotsDaAba - formas', () => {
    it('categoria singular; forma usa mascara, outras livro', () => {
        const f = ficha({ poderes: [
            { id: '1', nome: 'Super', categoria: 'forma', ativa: true, descricao: 'Poderosa' },
            { id: '2', nome: 'Olho', categoria: 'ocular' },
            { id: '3', nome: 'Sem cat' },
            { id: '4', categoria: 'inexistente' },
        ] });
        const s = slotsDaAba(f, 'formas');
        expect(s[0]).toMatchObject({ rotuloTipo: 'Forma', icone: 'mascara', ativo: true, aviso: '', detalhes: ['Poderosa'] });
        expect(s[1]).toMatchObject({ rotuloTipo: 'Poder Ocular', icone: 'livro', ativo: false, aviso: 'Desligada' });
        expect(s[2].rotuloTipo).toBe('Habilidade');
        expect(s[3]).toMatchObject({ rotuloTipo: 'Habilidade', nome: 'Sem nome' });
    });
});

describe('slotsDaAba - combos', () => {
    it('conta golpes e monta a corrente com setas', () => {
        const f = ficha({ combos: [{ id: 'c1', nome: 'Trio', descricao: 'Bonito', iniciador: { nome: 'Soco' }, passos: [{ nome: 'Chute' }, { nome: 'Voadora' }] }] });
        const [c] = slotsDaAba(f, 'combos');
        expect(c).toMatchObject({ chave: 'cc1', tipo: 'combo', rotuloTipo: 'Combo', icone: 'raio', aviso: '' });
        expect(c.detalhes).toEqual(['3 golpe(s)', 'Soco → Chute → Voadora', 'Bonito']);
    });
    it('combo sem golpes nomeados: sem corrente; nome padrao', () => {
        const f = ficha({ combos: [{ id: 'c2' }] });
        const [c] = slotsDaAba(f, 'combos');
        expect(c.nome).toBe('Combo sem nome');
        expect(c.detalhes).toEqual(['1 golpe(s)']);
    });
});

describe('contagemPorAba e abaInicial', () => {
    it('contagem de todas as abas', () => {
        expect(contagemPorAba(null)).toEqual({ ataques: 0, grimorio: 0, armas: 0, formas: 0, combos: 0 });
        const f = ficha({ ataquesElementais: [{ id: 'a' }, { id: 'b' }], combos: [{ id: 'c' }] });
        expect(contagemPorAba(f)).toEqual({ ataques: 0, grimorio: 2, armas: 0, formas: 0, combos: 1 });
    });
    it('abaInicial', () => {
        expect(abaInicial({ ataques: 2, grimorio: 3 }, 'grimorio')).toBe('grimorio');
        expect(abaInicial({ ataques: 0, grimorio: 0, armas: 1, formas: 4 }, 'ataques')).toBe('armas');
        expect(abaInicial({ ataques: 0 }, 'formas')).toBe('formas');
        expect(abaInicial({}, undefined)).toBe('ataques');
        expect(abaInicial(null, 'combos')).toBe('combos');
    });
});

describe('paginacao', () => {
    const mk = (n) => Array.from({ length: n }, (_, i) => ({ chave: 'k' + i }));
    it('totalDePaginas', () => {
        expect(totalDePaginas(0)).toBe(1);
        expect(totalDePaginas(10)).toBe(1);
        expect(totalDePaginas(11)).toBe(2);
        expect(totalDePaginas(25)).toBe(3);
        expect(totalDePaginas(NaN)).toBe(1);
        expect(totalDePaginas(undefined)).toBe(1);
    });
    it('completa com null ate 10', () => {
        const r = paginaDeSlots(mk(3), 0);
        expect(r.itens).toHaveLength(10);
        expect(r.itens.slice(3).every(x => x === null)).toBe(true);
        expect(r).toMatchObject({ pagina: 0, total: 1 });
    });
    it('lista vazia ou nula', () => {
        expect(paginaDeSlots([], 0).itens).toEqual(Array(10).fill(null));
        expect(paginaDeSlots(null, 3)).toMatchObject({ pagina: 0, total: 1 });
    });
    it('segunda pagina traz o resto', () => {
        const r = paginaDeSlots(mk(13), 1);
        expect(r.itens.slice(0, 3).map(x => x.chave)).toEqual(['k10', 'k11', 'k12']);
        expect(r.itens[3]).toBeNull();
        expect(r).toMatchObject({ pagina: 1, total: 2 });
    });
    it('corrige pagina negativa, grande, NaN e fracionaria', () => {
        expect(paginaDeSlots(mk(25), -4).pagina).toBe(0);
        expect(paginaDeSlots(mk(25), 99).pagina).toBe(2);
        expect(paginaDeSlots(mk(25), NaN).pagina).toBe(0);
        expect(paginaDeSlots(mk(25), 'abc').pagina).toBe(0);
        expect(paginaDeSlots(mk(25), 1.9).pagina).toBe(1);
        expect(paginaDeSlots(mk(25), undefined).pagina).toBe(0);
    });
    it('exatamente 10 itens: uma pagina cheia sem null', () => {
        const r = paginaDeSlots(mk(10), 5);
        expect(r.itens.every(Boolean)).toBe(true);
        expect(r.total).toBe(1);
    });
});

describe('chaves sem id', () => {
    it('itens sem id usam o indice e nao colidem', () => {
        const f = ficha({
            ataqueConfig: { ataquesSalvos: [{ nome: 'A' }, { nome: 'B' }], formulasSalvas: [{ nome: 'F1' }, { nome: 'F2' }] },
            ataquesElementais: [{ nome: 'M1' }, { nome: 'M2' }],
            inventario: [{ tipo: 'arma' }, { tipo: 'arma' }],
            poderes: [{ nome: 'P1' }, { nome: 'P2' }],
        });
        for (const aba of ['ataques', 'grimorio', 'armas', 'formas']) {
            const chaves = slotsDaAba(f, aba).map(s => s.chave);
            expect(chaves.length).toBeGreaterThanOrEqual(2);
            expect(new Set(chaves).size).toBe(chaves.length);
            chaves.forEach(c => expect(c).not.toMatch(/undefined/));
        }
        expect(slotsDaAba(f, 'ataques').map(s => s.chave)).toEqual(['ai0', 'ai1', 'fi0', 'fi1']);
    });
    it('id 0 e preservado (nao cai no indice)', () => {
        const f = ficha({ ataquesElementais: [{ id: 0, nome: 'Z' }] });
        expect(slotsDaAba(f, 'grimorio')[0].chave).toBe('m0');
    });
});

describe('acaoDoSlot', () => {
    it('slot nulo/indefinido: nada e bloqueado', () => {
        for (const v of [null, undefined]) {
            expect(acaoDoSlot(v)).toEqual({ tipo: 'nada', bloqueado: true, dica: '' });
            expect(acaoDoSlot(v, { liberado: true }).bloqueado).toBe(true);
        }
    });
    it('tipo desconhecido: nada e bloqueado', () => {
        expect(acaoDoSlot({ tipo: 'xyz' }, { liberado: true })).toEqual({ tipo: 'nada', bloqueado: true, dica: '' });
    });
    it('sem segundo argumento liberado vale false', () => {
        expect(acaoDoSlot({ tipo: 'salvo' }).bloqueado).toBe(true);
    });
    it.each(['salvo', 'formula'])('%s: opcoes; bloqueado so sem liberado', (tipo) => {
        const lib = acaoDoSlot({ tipo }, { liberado: true });
        expect(lib).toMatchObject({ tipo: 'opcoes', bloqueado: false });
        expect(lib.dica).toContain('Shift+clique');
        const bloq = acaoDoSlot({ tipo }, { liberado: false });
        expect(bloq).toMatchObject({ tipo: 'opcoes', bloqueado: true });
        expect(bloq.dica).toContain('Acerte o alvo');
    });
    it.each([true, false])('tecnica (liberado=%s): memorizar nunca bloqueia; dica depende de ativo', (liberado) => {
        expect(acaoDoSlot({ tipo: 'tecnica', ativo: false }, { liberado })).toEqual({ tipo: 'memorizar', bloqueado: false, dica: 'Clique: memorizar a técnica' });
        expect(acaoDoSlot({ tipo: 'tecnica', ativo: true }, { liberado })).toEqual({ tipo: 'memorizar', bloqueado: false, dica: 'Clique: esquecer a técnica' });
    });
    it.each([true, false])('arma nao equipada (liberado=%s): equipar, nunca bloqueia', (liberado) => {
        expect(acaoDoSlot({ tipo: 'arma', ativo: false }, { liberado })).toEqual({ tipo: 'equipar', bloqueado: false, dica: 'Clique: equipar esta arma' });
        expect(acaoDoSlot({ tipo: 'arma' }, { liberado }).tipo).toBe('equipar');
    });
    it('arma equipada: atacarArma, bloqueada sem liberado', () => {
        expect(acaoDoSlot({ tipo: 'arma', ativo: true }, { liberado: true })).toEqual({ tipo: 'atacarArma', bloqueado: false, dica: 'Clique: atacar com a arma · Shift+clique: desequipar' });
        const b = acaoDoSlot({ tipo: 'arma', ativo: true }, { liberado: false });
        expect(b).toMatchObject({ tipo: 'atacarArma', bloqueado: true });
        expect(b.dica).toBe('Acerte o alvo primeiro (ou marque "Ignorar trava") · Shift+clique: desequipar');
    });
    it.each([true, false])('poder (liberado=%s): ligar nunca bloqueia; dica depende de ativo', (liberado) => {
        expect(acaoDoSlot({ tipo: 'poder', ativo: false }, { liberado })).toEqual({ tipo: 'ligar', bloqueado: false, dica: 'Clique: ligar (gasta a Ação dela)' });
        expect(acaoDoSlot({ tipo: 'poder', ativo: true }, { liberado })).toEqual({ tipo: 'ligar', bloqueado: false, dica: 'Clique: desligar' });
    });
    it.each([true, false])('combo (liberado=%s): fixar', (liberado) => {
        expect(acaoDoSlot({ tipo: 'combo' }, { liberado })).toEqual({ tipo: 'fixar', bloqueado: false, dica: 'Clique: fixar o cartão' });
    });
    it('funciona com slots reais de slotsDaAba', () => {
        const f = { ataquesElementais: [{ id: 'm1', nome: 'Fogo', equipado: true }], inventario: [{ id: 'w', tipo: 'arma', nome: 'E', equipado: true }] };
        expect(acaoDoSlot(slotsDaAba(f, 'grimorio')[0]).tipo).toBe('memorizar');
        expect(acaoDoSlot(slotsDaAba(f, 'armas')[0], { liberado: true }).tipo).toBe('atacarArma');
    });
});

describe('indiceDaTecla', () => {
    it("'1'..'9' -> 0..8 e '0' -> 9", () => {
        for (let n = 1; n <= 9; n++) expect(indiceDaTecla(String(n))).toBe(n - 1);
        expect(indiceDaTecla('0')).toBe(9);
    });
    it('aceita numero', () => {
        expect(indiceDaTecla(1)).toBe(0);
        expect(indiceDaTecla(0)).toBe(9);
    });
    it('outras teclas -> -1', () => {
        for (const t of ['a', 'Enter', 'Escape', '', ' ', '10', '-1', 'F1', 'Numpad1', undefined, null]) expect(indiceDaTecla(t)).toBe(-1);
    });
});
