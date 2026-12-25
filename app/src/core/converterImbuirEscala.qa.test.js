import { describe, it, expect } from 'vitest';
import { elementoConvertido } from './converterElemento.js';
import { getPassosReducaoDano, textoAtravessadas } from './reducaoDano.js';
import { reduzirDanoNoAlvo } from './alvoCombate.js';
import { calcularDanoRapido } from './danoRapido.js';
import { passosSobDominioSimples } from './dominioSimples.js';
import { normalizarAlvoDoEfeito, campoEscopoDaReducao, textoContraDoEfeito, GRUPOS_ELEMENTO_DESTINO } from './alvoDano.js';
import { ELEMENTOS_SISTEMA } from './elementos.js';
import { imbuirArma } from './imbuirArma.js';
import { somarBuffTemporario, normalizarSuporte, calcularCuraSuporte, curaPassivaDoTurno } from './suporte.js';
import { calcularDano } from './engine.js';
import { normalizarInvoca, montarInvocacoes, nomeDaInvocacao, descreverInvocacao } from './invocacao.js';

const conv = (escopo, extra = {}) => ({ atributo: 'converter_elemento', propriedade: 'base', valor: 1, escopo, ...extra });
const poder = (efeitos, ativa = true) => ({ id: 'pc', nome: 'Conversor', ativa, efeitos });
const heroi = (escopo, extra = {}) => ({ poderes: [poder([conv(escopo)])], inventario: [], ...extra });
const red = (alvo, percentual = 50, nome = `R-${alvo}`) => ({ nome, elementos: [alvo], percentual, tipo: 'passiva' });
const nomes = (p) => p.map(x => x.nome);

describe('converter_elemento: elementoConvertido', () => {
    it('converte golpe elemental de Poder ativo', () => {
        expect(elementoConvertido(heroi('agua'), 'fogo')).toBe('agua');
        expect(elementoConvertido(heroi('agua'), 'Fogo')).toBe('agua');
    });
    it.each(['', 'fisico', 'Físico', 'Neutro', 'Cinético', null, undefined, 42])('não converte golpe %s', (el) => {
        expect(elementoConvertido(heroi('agua'), el)).toBeNull();
    });
    it('não converte quando já é o destino, inclusive Verdadeiro', () => {
        expect(elementoConvertido(heroi('agua'), 'Água')).toBeNull();
        expect(elementoConvertido(heroi('agua'), 'Água Verdadeira')).toBeNull();
    });
    it('Poder desligado, valor 0/negativo, sem escopo, escopo fisico/categoria/polaridade/tipo: nada', () => {
        expect(elementoConvertido({ poderes: [poder([conv('agua')], false)] }, 'fogo')).toBeNull();
        for (const valor of [0, -1, '', 'abc']) expect(elementoConvertido({ poderes: [poder([conv('agua', { valor })])] }, 'fogo')).toBeNull();
        for (const e of [undefined, '', 'fisico', 'todos', 'cat:elementos-basicos', 'pol:yin', 'dano:cortante', 'tipo:golpe', 'inexistente']) {
            expect(elementoConvertido(heroi(e), 'fogo')).toBeNull();
        }
    });
    it('ficha malformada não quebra', () => {
        for (const f of [null, undefined, {}, { poderes: {} }, { poderes: [null] }, { poderes: 'x', inventario: {}, passivas: 3 }, { poderes: [{ ativa: true, efeitos: {} }] }]) {
            expect(() => getPassosReducaoDano(f, 'fogo')).not.toThrow();
            expect(elementoConvertido(f, 'fogo')).toBeNull();
        }
    });
});

describe('converter_elemento: textos e formulário', () => {
    it('normaliza só elementos', () => {
        expect(normalizarAlvoDoEfeito('converter_elemento', 'Água')).toBe('agua');
        expect(normalizarAlvoDoEfeito('converter_elemento', 'fisico')).toBeNull();
        expect(normalizarAlvoDoEfeito('reducao_dano', 'fisico')).toBe('fisico');
        expect(campoEscopoDaReducao('converter_elemento', 'cat:elementos-basicos')).toEqual({});
        expect(campoEscopoDaReducao('converter_elemento', 'Fogo')).toEqual({ escopo: 'fogo' });
        const ids = GRUPOS_ELEMENTO_DESTINO.flatMap(g => g.itens.map(i => i.id));
        expect(ids).not.toContain('fisico');
        expect(ids.every(id => ELEMENTOS_SISTEMA.some(e => e.id === id))).toBe(true);
    });
    it('textoContraDoEfeito', () => {
        expect(textoContraDoEfeito(conv('agua'))).toBe(' em Água');
        expect(textoContraDoEfeito(conv(undefined))).toMatch(/falta escolher o elemento/);
        expect(textoContraDoEfeito({ atributo: 'reducao_dano' })).toBe('');
    });
});

describe('converter_elemento: defesas', () => {
    it('Reduções valem pelo destino, não pela origem', () => {
        const f = heroi('agua', { reducoesDano: [red('agua'), red('fogo')] });
        expect(nomes(getPassosReducaoDano(f, 'fogo'))).toEqual(['R-agua']);
        expect(getPassosReducaoDano(f, 'fogo').convertido).toBe('agua');
    });
    it.each([['imunidades', 'IMUNE', 0], ['resistencias', 'RESISTENTE', 500], ['vulnerabilidades', 'VULNERÁVEL', 2000]])('afinidade %s do destino', (campo, nome, final) => {
        const f = heroi('agua', { afinidades: { [campo]: ['agua'] } });
        const r = reduzirDanoNoAlvo({ isPersonagem: true, ficha: f }, 1000, 'fogo');
        expect(r.final).toBe(final);
        expect(r.texto).toContain(nome);
    });
    it('textoAtravessadas inclui a conversão', () => {
        const p = getPassosReducaoDano(heroi('agua'), 'fogo');
        expect(textoAtravessadas(p, [])).toBe('convertido em Água');
    });
    it('Domínio Simples preserva convertido', () => {
        const s = passosSobDominioSimples(getPassosReducaoDano(heroi('agua', { afinidades: { imunidades: ['agua'] } }), 'fogo'));
        expect(s.convertido).toBe('agua');
        expect(textoAtravessadas(s, [])).toContain('convertido em Água');
        expect(s[0].percentual).toBe(50);
    });
    it('Domínio do destino, inclusive Éter, em reduzirDanoNoAlvo e calcularDanoRapido', () => {
        for (const [destino, nome] of [['agua', 'Água'], ['ether', 'Éter']]) {
            const f = heroi(destino, { dominios: { [nome]: { nivel: 10 }, Fogo: { nivel: 0 } }, vida: { base: 1000, atual: 1e9, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' } });
            const r = reduzirDanoNoAlvo({ isPersonagem: true, ficha: f }, 1000, 'Fogo');
            expect(r.texto).toContain(`Domínio (${nome})`);
            expect(r.final).toBeLessThan(1000);
            const q = calcularDanoRapido({ alvo: 'Heroi', fichaDoAlvo: f, dano: 1000, elemento: 'Fogo' });
            expect(JSON.stringify(q)).toContain(`Domínio (${nome})`);
        }
    });
    it('polaridade segue o destino, para todo elemento com polaridade', () => {
        const falhas = [];
        for (const e of ELEMENTOS_SISTEMA.filter(x => x.id !== 'fisico')) {
            const origem = e.id === 'fogo' ? 'agua' : 'fogo';
            const polReducoes = ['yin', 'yang', 'neutro'].map(p => red(`pol:${p}`, 50, p));
            const direto = nomes(getPassosReducaoDano({ reducoesDano: polReducoes }, e.nome));
            const convertido = nomes(getPassosReducaoDano(heroi(e.id, { reducoesDano: polReducoes }), origem));
            if (JSON.stringify(direto) !== JSON.stringify(convertido)) falhas.push({ id: e.id, direto, convertido });
        }
        expect(falhas).toEqual([]);
    });
    it('Dano Verdadeiro ignora tudo e não converte', () => {
        const p = getPassosReducaoDano(heroi('agua', { afinidades: { imunidades: ['agua'] } }), true);
        expect(p).toHaveLength(0);
        expect(p.convertido).toBeUndefined();
    });
    it('Adaptação por tipo de ataque segue o elemento original', () => {
        const f = { poderes: [poder([conv('agua'), { atributo: 'adaptacao_tipo', propriedade: 'base', valor: 10 }])], combate: { adaptacaoTipos: { golpes: { fogo: 2, agua: 5 } } } };
        const p = getPassosReducaoDano(f, 'fogo');
        expect(p).toHaveLength(1);
        expect(p[0]).toMatchObject({ percentual: 20, origem: 'adaptacao' });
    });
});

// ---------- Imbuir ----------
const arma = { id: 'a1', nome: 'Espada', tipo: 'arma', equipado: true, dadosQtd: 1, dadosFaces: 6, armaTipo: 'espada' };
const fichaImb = (perc = 50, extra = {}, inv = [arma], turnos) => ({
    inventario: inv,
    poderes: [{ id: 'p', nome: 'Afinidade', ativa: true, efeitos: [{ atributo: 'imbuir_arma', propriedade: 'base', valor: perc }, ...(turnos !== undefined ? [{ atributo: 'imbuir_arma_turnos', propriedade: 'base', valor: turnos }] : [])] }],
    ...extra,
});
const hab = (extra = {}) => ({ id: 'h', elemento: 'Fogo', dadosQtd: 10, dadosFaces: 8, ...extra });
const valores = (r) => r.buff.efeitos.map(e => e.valor);

describe('imbuirArma', () => {
    it('gera buff em % até o fim do combate', () => {
        const r = imbuirArma(fichaImb(50), [hab()]);
        expect(valores(r)).toEqual(['5d8']);
        expect(r.buff.duracaoModo).toBe('combate');
        expect(r.texto).toContain('Fogo');
        expect(r.buff.efeitos[0]).toMatchObject({ atributo: 'dano_dados', quando: 'empunhando_arma' });
    });
    it('máximo 100%, mínimo 1 dado, arredonda, dadosExtra juntos', () => {
        expect(valores(imbuirArma(fichaImb(500), [hab()]))).toEqual(['10d8']);
        expect(valores(imbuirArma(fichaImb(1), [hab({ dadosQtd: 3 })]))).toEqual(['1d8']);
        expect(valores(imbuirArma(fichaImb(25), [hab({ dadosExtra: [{ qtd: 8, faces: 6 }, { qtd: 0, faces: 6 }] })]))).toEqual(['3d8', '2d6']);
    });
    it('escolhe a maior média e ignora Neutro/físico/sem elemento', () => {
        const r = imbuirArma(fichaImb(100), [hab({ elemento: 'Neutro', dadosQtd: 99 }), hab({ elemento: 'fisico', dadosQtd: 99 }), hab({ elemento: '', dadosQtd: 99 }), hab({ elemento: 'Água', dadosQtd: 1, dadosFaces: 100 }), hab({ dadosQtd: 3 })]);
        expect(r.texto).toContain('Água');
        expect(imbuirArma(fichaImb(), [hab({ elemento: 'Neutro' })])).toBeNull();
    });
    it.each([[3, 3], [100, 20]])('turnos %s vira %s', (t, esperado) => {
        const r = imbuirArma(fichaImb(50, {}, [arma], t), [hab()]);
        expect(r.buff).toMatchObject({ duracaoModo: 'turnos', duracao: esperado });
    });
    it('sem arma, sem efeito, perc <= 0, entradas vazias: null', () => {
        expect(imbuirArma(fichaImb(50, {}, []), [hab()])).toBeNull();
        expect(imbuirArma(fichaImb(50, {}, [{ ...arma, equipado: false }]), [hab()])).toBeNull();
        expect(imbuirArma(fichaImb(0), [hab()])).toBeNull();
        expect(imbuirArma(fichaImb(-10), [hab()])).toBeNull();
        expect(imbuirArma({ inventario: [arma] }, [hab()])).toBeNull();
        expect(imbuirArma(null, [hab()])).toBeNull();
        expect(imbuirArma(fichaImb(), [])).toBeNull();
        expect(imbuirArma(fichaImb(), undefined)).toBeNull();
        expect(imbuirArma(fichaImb(), [null, hab({ dadosQtd: 0 })])).toBeNull();
    });
    it('Arma Espiritual equipada conta como arma', () => {
        const f = fichaImb(50, { armaEspiritual: { nome: 'EA', acessoArma: true, danoBase: '2d6' } }, []);
        expect(imbuirArma(f, [hab()])).not.toBeNull();
        f.armaEspiritual.equipada = false;
        expect(imbuirArma(f, [hab()])).toBeNull();
    });
    it('elemento novo substitui o anterior', () => {
        const a = imbuirArma(fichaImb(), [hab()]);
        const b = imbuirArma(fichaImb(), [hab({ elemento: 'Água' })]);
        const lista = somarBuffTemporario(somarBuffTemporario([], a.buff), b.buff);
        expect(lista).toHaveLength(1);
        expect(lista[0].efeitos[0].nome).toContain('Água');
        expect(lista[0].ateFimCombate).toBe(true);
    });
    it('buff soma no calcularDano só com arma na mão', () => {
        const buffs = somarBuffTemporario([], imbuirArma(fichaImb(50), [hab()]).buff);
        const vital = (base) => ({ base, atual: 1e9, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' });
        const calc = (inventario, b) => calcularDano({
            minhaFicha: { forca: vital(100), mana: vital(1000), vida: vital(1000), dano: { base: 0, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mPotencial: 1, mUnico: '1.0' }, poderes: [], inventario, buffsTemporarios: b, bio: {}, combate: {} },
            configArma: { statusUsados: [], percEnergia: 0 }, itensEquipados: inventario,
            configHabilidades: [{ id: 'x', nome: 'Soco', dadosQtd: 1, dadosFaces: 6, statusUsados: [], energiaCombustao: 'mana', efeitos: [] }],
        });
        const temBonus = (r) => JSON.stringify(r).includes('Arma imbuída');
        expect(temBonus(calc([arma], buffs))).toBe(true);
        expect(temBonus(calc([], buffs))).toBe(false);
    });
});

// ---------- Cura com escala ----------
const cont = (valor) => ({ contadores: [{ id: 'c1', nome: 'Almas', valor }] });
const cura = (extra = {}, escala = { contadorId: 'c1', perc: 100 }) => ({ cura: { fixo: 100, ...(escala ? { escala } : {}), ...extra } });
const total = (s, ficha, o = {}) => calcularCuraSuporte(s, { fichaDeQuemUsa: ficha, ...o }).total;

describe('cura.escala', () => {
    it.each([[0, 100], [1, 200], [2, 300], [-3, 100]])('%s pontos -> %s', (p, esperado) => expect(total(cura(), cont(p))).toBe(esperado));
    it('combina com eficácia e aparece no detalhe', () => {
        const r = calcularCuraSuporte(cura(), { fichaDeQuemUsa: cont(2), eficacia: 0.5 });
        expect(r.total).toBe(150);
        expect(r.detalhe).toContain('× 3 (Almas)');
    });
    it('contador inexistente, ficha ausente ou malformada = sem aumento', () => {
        expect(total(cura({}, { contadorId: 'zz', perc: 100 }), cont(5))).toBe(100);
        expect(total(cura(), null)).toBe(100);
        expect(total(cura(), { contadores: {} })).toBe(100);
        expect(total(cura(), { contadores: [null] })).toBe(100);
    });
    it('normalização: perc inválido some; teto 10000', () => {
        for (const perc of [0, -5, '', 'abc', null, undefined, NaN]) expect(normalizarSuporte(cura({}, { contadorId: 'c1', perc })).cura.escala).toBeUndefined();
        expect(normalizarSuporte(cura({}, { contadorId: ' ', perc: 5 })).cura.escala).toBeUndefined();
        expect(normalizarSuporte(cura({}, { contadorId: 'c1', perc: 99999 })).cura.escala.perc).toBe(10000);
    });
    it('vale na cura passiva', () => {
        const f = { ...cont(2), poderes: [{ id: 'p', nome: 'Fonte', ativa: true, suporte: { modo: 'passivo', ...cura() } }] };
        expect(curaPassivaDoTurno(f, { vidaMaxExibida: 1000 }).total).toBe(300);
    });
    it('sem escala nada muda (fixo decimal)', () => {
        const r = calcularCuraSuporte(cura({ fixo: 10.5 }, null), { fichaDeQuemUsa: cont(9) });
        expect(r).toEqual({ total: 10, base: 10.5, detalhe: '+10.5' });
    });
    it.each([[100, 15, 1, 115], [100, 10, 1, 110], [1000, 15, 3, 1450], [200, 57.5, 1, 315], [100, 7, 1, 107], [100, 14, 1, 114]])('arredondamento (fixo, % por ponto, pontos, esperado): %s, %s, %s, %s', (fixo, perc, pontos, esperado) => {
        expect(total(cura({ fixo }, { contadorId: 'c1', perc }), cont(pontos))).toBe(esperado);
    });
});

// ---------- Invocação com ficha própria ----------
const dono = () => ({ forca: 1, vida: { max: 10, atual: 1 }, combate: {}, poderes: [] });
const npc = () => ({
    isNPC: true, forca: 77, vida: { max: 500, atual: 3 }, combate: { equipe: 'inimigos', x: 1 }, iniciativa: 12, posicoes: { default: { x: 9, y: 9 } },
    condicoes: [{ id: 'sangrando' }], bio: { nome: 'Espirito' }, poderes: [{ id: 1, direto: { invoca: { quantidade: 1 } }, invoca: {} }],
});
const montar = (extra = {}) => montarInvocacoes({ fichaDono: dono(), fichaBase: npc(), dono: 'Heroi', fonte: { id: 1, nome: 'Chamado' }, invoca: { quem: 'Espirito', quantidade: 5 }, quantidade: 1, ...extra });

describe('invoca.quem', () => {
    it('normaliza: quantidade 1, nome = quem', () => {
        expect(normalizarInvoca({ quem: ' Espirito ', quantidade: '3d6' })).toEqual({ quantidade: 1, nome: 'Espirito', quem: 'Espirito', imunidade: 'nenhuma' });
        expect(normalizarInvoca({ quem: 5 }).quem).toBeUndefined();
    });
    it('usa a ficha do NPC, uma só, vitais cheios, sem herdar combate, sem alterar o original', () => {
        const base = npc(); const copia = JSON.parse(JSON.stringify(base));
        const r = montar({ fichaBase: base });
        expect(r).toHaveLength(1);
        expect(r[0].nome).toBe('Espirito de Heroi');
        const f = r[0].ficha;
        expect(f.forca).toBe(77);
        expect(f.vida.atual).toBe(500);
        expect(f.combate).toEqual({ equipe: 'aliados' });
        expect(f.iniciativa).toBeUndefined();
        expect(f.posicoes).toBeUndefined();
        expect(f.condicoes).toBeUndefined();
        expect(JSON.stringify(f.poderes)).not.toContain('invoca');
        expect(f.bio).toEqual({ nome: 'Espirito de Heroi', mesa: 'npc' });
        expect(base).toEqual(copia);
    });
    it('número só quando o nome já existe', () => {
        expect(montar({ nomesUsados: ['Espirito de Heroi'] })[0].nome).toBe('Espirito 2 de Heroi');
        expect(nomeDaInvocacao('Espirito', null, 'Heroi')).toBe('Espirito de Heroi');
    });
    it('lado do dono inimigo e lado oculto', () => {
        const r = montar({ fichaDono: { ...dono(), isNPC: true, combate: { ladoOculto: true } } });
        expect(r[0].ficha.combate).toEqual({ ladoOculto: true });
    });
    it('sem ficha do NPC não cria nada; descrição', () => {
        expect(montar({ fichaBase: null })).toEqual([]);
        expect(descreverInvocacao({ quem: 'Espirito' }, 1, 'Vilao')).toBe('👻 Espirito entra em campo e ataca Vilao');
    });
    it('cópias comuns seguem como antes', () => {
        const r = montarInvocacoes({ fichaDono: dono(), dono: 'Heroi', fonte: { id: 1 }, invoca: { quantidade: 2 }, quantidade: 2 });
        expect(r.map(x => x.nome)).toEqual(['Sombra 1 de Heroi', 'Sombra 2 de Heroi']);
    });
});
