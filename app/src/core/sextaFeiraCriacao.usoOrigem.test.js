import { describe, it, expect } from 'vitest';
import { DECLARACOES_CRIACAO, TIPOS_ARMA, descreverExtrasProposta, normalizarItem, normalizarPoder } from './sextaFeiraCriacao.js';
import { diferencasProposta } from './revisaoProposta.js';
import { verificarPedidoDeEdicao } from './pedidoEdicao.js';
import { consultarRegrasDaMesa, TEMAS_REGRAS } from './regrasMesaSexta.js';
import { chavesSeguras, dadosParaEditar, enviosDoCartao, montarEdicao } from './edicaoSexta.js';
import { TIPOS_ARMA as DO_ARSENAL } from './requisitosHabilidade.js';

const criar = (d) => normalizarPoder({ nome: 'X', categoria: 'habilidade', ...d });

describe('Sexta-Feira: como se usa, origem e requisitos', () => {
    it('sem os campos, nada muda no item', () => {
        const { objeto } = criar({});
        ['uso', 'direto', 'nasceDe', 'requisitos', 'expansao', 'dominioSimples'].forEach(k => expect(objeto).not.toHaveProperty(k));
    });
    it('uso direto guarda os efeitos e aparece no cartão', () => {
        const { objeto } = criar({ uso: 'direto', direto: { dano: { valor: '4d10' }, alvo: 'varios', maxAlvos: 3 } });
        expect(objeto.direto).toMatchObject({ dano: { valor: '4d10' }, alvo: 'varios', maxAlvos: 3 });
        expect(descreverExtrasProposta(objeto).join('\n')).toContain('4d10');
    });
    it('infusão usa Ação Bônus; uso direto vazio avisa; Forma não aceita', () => {
        expect(criar({ uso: 'infusao' }).objeto).toMatchObject({ uso: 'infusao', tipoAcao: 'bonus' });
        expect(criar({ uso: 'direto' }).avisos.join()).toContain('Uso direto');
        const forma = criar({ categoria: 'forma', uso: 'ataque' });
        expect(forma.objeto.uso).toBeUndefined();
        expect(forma.avisos.join()).toContain('ligar e desligar');
    });
    it('origem e requisitos por nome, sem liberar nada', () => {
        const { objeto, avisos } = criar({
            nasceDe: { tipo: 'tecnica', nome: 'Raio' }, requisitosLiberados: true,
            requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', nome: 'Olho' } }, { tipo: 'armaTipo', valores: ['espada'] }, { tipo: 'nada' }],
        });
        expect(objeto.nasceDe).toEqual({ tipo: 'tecnica', nome: 'Raio' });
        expect(objeto.requisitos).toHaveLength(2);
        expect(objeto.requisitosLiberados).toBeUndefined();
        expect(avisos.join()).toContain('1 requisito');
        expect(descreverExtrasProposta(objeto).join('\n')).not.toContain('não está na ficha');
    });
    it('Expansão só na categoria dela; Domínio Simples fora dela', () => {
        const e = criar({ categoria: 'expansao', expansao: { tipo: 'aberta', areaBase: 12, efeitosInimigos: { estados: [{ id: 'sangrando', stacks: 2 }] } }, dominioSimples: { raio: 3 } }).objeto;
        expect(e.expansao).toMatchObject({ tipo: 'aberta', areaBase: 12 });
        expect(e.expansao.efeitosInimigos.estados).toHaveLength(1);
        expect(e.dominioSimples).toBeUndefined();
        const h = criar({ expansao: { tipo: 'aberta' }, dominioSimples: { raio: 3, absorve: true } });
        expect(h.objeto.expansao).toBeUndefined();
        expect(h.objeto.dominioSimples).toEqual({ raio: 3, absorve: true });
        expect(h.avisos.join()).toContain('categoria "expansao"');
    });
    it('conhece os mesmos tipos de arma do Arsenal', () => {
        expect(TIPOS_ARMA).toEqual(DO_ARSENAL.map(t => t.id));
        expect(normalizarItem({ nome: 'Ceifa', tipo: 'arma', armaTipo: 'foice dupla' }).objeto.armaTipo).toBe('foice dupla');
    });
});

describe('Guia: mecânicas', () => {
    it('cada mecânica é achada pelo próprio id', () => {
        TEMAS_REGRAS.forEach(t => expect(consultarRegrasDaMesa(t.id).regras.map(r => r.id)).toContain(t.id));
    });
    it('o segredo do Mestre só sai para ele', () => {
        const segredos = TEMAS_REGRAS.filter(t => t.textoMestre);
        expect(segredos.length).toBeGreaterThan(0);
        segredos.forEach((t) => {
            expect(JSON.stringify(consultarRegrasDaMesa(t.id))).not.toContain(t.textoMestre.slice(0, 40));
            expect(consultarRegrasDaMesa(t.id, true).regras.find(r => r.id === t.id).texto).toContain(t.textoMestre);
        });
    });
});

describe('Sexta-Feira: editar sem perder o que ela não enxerga', () => {
    const editar = (existente, args) => {
        const norm = (a) => normalizarPoder(dadosParaEditar(existente, a).dados).objeto;
        return montarEdicao(existente, norm(args), Object.keys(args), norm({}), args).final;
    };
    it('direto e Expansão são mesclados; null tira um campo', () => {
        const golpe = { nome: 'X', categoria: 'habilidade', uso: 'direto', direto: { dano: { valor: '1d6', elemento: 'Fogo' }, empurrao: 4, alvo: 'um', estados: [{ id: 'sangrando', stacks: 1, duracao: { turnos: 2 }, teste: { atributo: 'constituicao', cd: 15 } }] } };
        const e = editar(golpe, { direto: { dano: { valor: '2d6' }, estados: [{ id: 'sangrando', stacks: 3 }] } });
        expect(e.direto).toMatchObject({ dano: { valor: '2d6', elemento: 'Fogo' }, empurrao: 4 });
        expect(e.direto.estados[0]).toMatchObject({ stacks: 3, teste: { atributo: 'constituicao', cd: 15 } });
        expect(editar(golpe, { direto: { empurrao: null } }).direto.empurrao).toBeUndefined();
        const dominio = { nome: 'Y', categoria: 'expansao', expansao: { tipo: 'fechada', areaBase: 20, invertida: true, continuaAposDerrota: true, efeitosInimigos: { alvo: 'um', dano: { valor: '5d6' } } } };
        expect(editar(dominio, { expansao: { areaBase: 30 } }).expansao).toMatchObject({ areaBase: 30, invertida: true, continuaAposDerrota: true, efeitosInimigos: { dano: { valor: '5d6' } } });
    });
    it('valor recusado pelo normalizador nunca apaga o campo; vazio explícito tira', () => {
        const base = normalizarPoder({
            nome: 'X', categoria: 'habilidade', auraTurno: { raio: 3, dano: { valor: '2d6' } }, custoPorTurno: [{ modo: 'percMax', valor: 5, energia: 'mana' }], cobrarAoAtivar: true,
            recargaTurnos: '3', nasceDe: { tipo: 'poder', nome: 'Olho' }, requisitos: [{ tipo: 'desarmado' }], tipoInstinto: 'superior', grupoExclusivo: 'Postura',
        }).objeto;
        const invalidos = { auraTurno: { raio: 5 }, custoPorTurno: 'muito', recargaTurnos: 'abc', nasceDe: { tipo: 'poder' }, requisitos: [{ tipo: 'ligado' }], tipoInstinto: 'x' };
        Object.entries(invalidos).forEach(([k, v]) => {
            expect(base[k], k).toBeDefined();
            expect(editar(base, { [k]: v }), k).toEqual(base);
        });
        const vazios = { custoPorTurno: [], recargaTurnos: '0', nasceDe: { tipo: 'poder', nome: '' }, requisitos: [], tipoInstinto: '', grupoExclusivo: '', auraTurno: null };
        Object.entries(vazios).forEach(([k, v]) => expect(editar(base, { [k]: v })[k], k).toBeUndefined());
    });
    it('ajustar um cartão de edição mantém o que ele já mudava e tirava', () => {
        const original = { nome: 'X', categoria: 'habilidade', uso: 'direto', direto: { dano: { valor: '1d6' }, empurrao: 4, alvo: 'um' }, requisitos: [{ tipo: 'desarmado' }] };
        const cartao = { objeto: { nome: 'X', uso: 'direto', direto: { dano: { valor: '9d6' }, alvo: 'um' } }, edicao: { chaves: ['direto', 'requisitos'] } };
        const e = editar(original, enviosDoCartao(original, cartao, { descricao: 'nova', direto: { alvo: 'varios', maxAlvos: 2 } }));
        expect(e).toMatchObject({ descricao: 'nova', direto: { dano: { valor: '9d6' }, alvo: 'varios', maxAlvos: 2 } });
        expect(e.direto.empurrao).toBeUndefined();
        expect(e.requisitos).toBeUndefined();
    });
    it('volta ao padrão e o pedido ao Mestre aceita', () => {
        const item = { nome: 'X', categoria: 'habilidade', uso: 'ataque', requisitos: [{ tipo: 'desarmado' }] };
        const e = editar(item, { uso: 'ligar', requisitos: [] });
        expect(e.uso).toBeUndefined();
        expect(e.requisitos).toBeUndefined();
        expect(chavesSeguras(['uso', 'requisitos', 'id', 'inventada'], { nome: 'X' }, item)).toEqual(['uso', 'requisitos']);
    });
    it('pedido do jogador: tira o campo ausente; valor recusado não apaga', () => {
        const item = { id: 'p1', nome: 'X', categoria: 'habilidade', reflexo: { modo: 'devolver', mult: 100 }, recargaTurnos: 3 };
        const pedir = (objeto, chaves) => verificarPedidoDeEdicao({ tipo: 'poder', objeto, edicao: { id: 'p1', chaves } }, { poderes: [item] });
        const r = pedir({ nome: 'X', categoria: 'habilidade' }, ['reflexo']);
        expect(r.chaves).toEqual(['reflexo']);
        expect(r.depois.reflexo).toBeUndefined();
        expect(diferencasProposta(r.antes, r.depois).join()).toContain('removido');
        expect(pedir({ nome: 'X', categoria: 'habilidade', recargaTurnos: 'abc' }, ['recargaTurnos']).erro).toContain('não muda nada');
    });
    it('o que o cartão tirou de dentro do bloco não volta em ajustes seguidos', () => {
        const original = {
            nome: 'Y', categoria: 'expansao',
            expansao: { tipo: 'fechada', areaBase: 20, invertida: true, efeitosInimigos: { alvo: 'um', dano: { valor: '5d6', elemento: 'Fogo', verdadeiro: true }, efeitoMesa: 'cego', estados: [{ id: 'sangrando', stacks: 1, teste: { atributo: 'constituicao', cd: 15 } }] } },
        };
        const norm = (a) => normalizarPoder(dadosParaEditar(original, a).dados).objeto;
        const passo = (args) => { const e = montarEdicao(original, norm(args), Object.keys(args), norm({}), args); return { objeto: e.final, edicao: { chaves: e.chaves } }; };
        let cartao = passo({ expansao: { efeitosInimigos: { efeitoMesa: null, dano: { elemento: null }, estados: [{ id: 'sangrando', stacks: 1, teste: null }] } } });
        ['um', 'dois'].forEach((descricao) => { cartao = passo(enviosDoCartao(original, cartao, { descricao })); });
        const { invertida, efeitosInimigos: ef } = cartao.objeto.expansao;
        expect(cartao.objeto.descricao).toBe('dois');
        expect(invertida).toBe(true);
        expect(ef.dano).toMatchObject({ valor: '5d6', verdadeiro: true });
        [ef.efeitoMesa, ef.dano.elemento, ef.estados[0].teste].forEach(v => expect(v || undefined).toBeUndefined());
    });
});
