import { describe, it, expect } from 'vitest';
import { contraAtaqueDaFicha, contraAtaqueDisponivel, escolhaDoAlvo, escolheuContra, resultadoDoContra, situacaoDoContra } from './contraAtaque.js';
import { opcoesDeReacao } from './reacoes.js';
import { lerPedidos, escolhasDoFeed, todosEscolheram, CONTRA_ATACAR } from './escolhaDefesa.js';
import { efeitoDaEntrada } from './efeitosPoder3D.js';

const ficha = (over = {}) => ({ poderes: [], passivas: [], inventario: [], ataquesElementais: [], ...over });
const efeitoPassivo = (propriedade, atributo = 'reacao_sempre') => ({ atributo, propriedade });
const poder = (propriedade, over = {}) => ({ id: `p-${propriedade}`, nome: `Poder ${propriedade}`, efeitosPassivos: [efeitoPassivo(propriedade)], ...over });
const comContra = (over = {}, propriedade = 'contra_cancelar') => ficha({ poderes: [poder(propriedade)], ...over });
const tecnica = (efeito, over = {}) => ({ id: 't1', nome: 'Tecnica Contra', equipado: true, tipoAcao: 'reacao', reacaoGatilho: 'sempre', reacaoEfeito: efeito, ...over });

// ---------------------------------------------------------------- 1. Efeitos
describe('contraAtaqueDaFicha', () => {
    it('efeito passivo contra_cancelar gasta Reacao (livre false)', () => {
        expect(contraAtaqueDaFicha(comContra())).toEqual({ nome: 'Poder contra_cancelar', livre: false });
    });
    it('efeito passivo contra_cancelar_livre nao gasta (livre true)', () => {
        expect(contraAtaqueDaFicha(comContra({}, 'contra_cancelar_livre'))).toEqual({ nome: 'Poder contra_cancelar_livre', livre: true });
    });
    it('com os dois, o livre tem preferencia, em qualquer ordem', () => {
        const a = ficha({ poderes: [poder('contra_cancelar'), poder('contra_cancelar_livre')] });
        const b = ficha({ poderes: [poder('contra_cancelar_livre'), poder('contra_cancelar')] });
        expect(contraAtaqueDaFicha(a).livre).toBe(true);
        expect(contraAtaqueDaFicha(b).livre).toBe(true);
    });
    it('efeito ativo so vale com o poder ligado', () => {
        const ativoDesligado = { id: 'a', nome: 'Ativo', efeitos: [efeitoPassivo('contra_cancelar')] };
        expect(contraAtaqueDaFicha(ficha({ poderes: [ativoDesligado] }))).toBeNull();
        expect(contraAtaqueDaFicha(ficha({ poderes: [{ ...ativoDesligado, ativa: false }] }))).toBeNull();
        expect(contraAtaqueDaFicha(ficha({ poderes: [{ ...ativoDesligado, ativa: true }] }))).toEqual({ nome: 'Ativo', livre: false });
    });
    it('Tecnica equipada com tipoAcao reacao vale; nao equipada ou outro tipoAcao nao', () => {
        expect(contraAtaqueDaFicha(ficha({ ataquesElementais: [tecnica('contra_cancelar')] }))).toEqual({ nome: 'Tecnica Contra', livre: false });
        expect(contraAtaqueDaFicha(ficha({ ataquesElementais: [tecnica('contra_cancelar_livre')] })).livre).toBe(true);
        expect(contraAtaqueDaFicha(ficha({ ataquesElementais: [tecnica('contra_cancelar', { equipado: false })] }))).toBeNull();
        expect(contraAtaqueDaFicha(ficha({ ataquesElementais: [tecnica('contra_cancelar', { tipoAcao: 'padrao' })] }))).toBeNull();
    });
    it('gatilho aliado nao vale', () => {
        const f = ficha({ poderes: [{ id: 'x', nome: 'Aliado', efeitosPassivos: [efeitoPassivo('contra_cancelar', 'reacao_aliado')] }] });
        expect(contraAtaqueDaFicha(f)).toBeNull();
        expect(contraAtaqueDaFicha(ficha({ ataquesElementais: [tecnica('contra_cancelar', { reacaoGatilho: 'aliado' })] }))).toBeNull();
    });
    it('gatilhos acertou e errou valem (o contra e antes do resultado)', () => {
        const f = ficha({ poderes: [{ id: 'x', nome: 'Acertou', efeitosPassivos: [efeitoPassivo('contra_cancelar', 'reacao_acertou')] }] });
        expect(contraAtaqueDaFicha(f)).toEqual({ nome: 'Acertou', livre: false });
    });
    it('item anulado nao vale (poder e tecnica)', () => {
        const anul = (campo, id) => [{ id: 'an', fonte: 'Vilao', ref: { campo, id } }];
        expect(contraAtaqueDaFicha(comContra({ anulacoes: anul('poderes', 'p-contra_cancelar') }))).toBeNull();
        expect(contraAtaqueDaFicha(ficha({ ataquesElementais: [tecnica('contra_cancelar')], anulacoes: anul('ataquesElementais', 't1') }))).toBeNull();
    });
    it('anulacao de outro item nao afeta', () => {
        expect(contraAtaqueDaFicha(comContra({ anulacoes: [{ id: 'an', ref: { campo: 'poderes', id: 'outro' } }] }))).not.toBeNull();
    });
    it('nome ausente vira Contra-ataque', () => {
        expect(contraAtaqueDaFicha(ficha({ poderes: [{ id: 'x', efeitosPassivos: [efeitoPassivo('contra_cancelar')] }] })).nome).toBe('Contra-ataque');
    });
    it('entradas ruins: null, undefined, poderes nao array, poder nulo, efeito nulo', () => {
        expect(contraAtaqueDaFicha(null)).toBeNull();
        expect(contraAtaqueDaFicha(undefined)).toBeNull();
        expect(contraAtaqueDaFicha({ poderes: 'x', ataquesElementais: 5 })).toBeNull();
        expect(contraAtaqueDaFicha(ficha({ poderes: [null, { id: 'z', efeitosPassivos: [null, {}] }] }))).toBeNull();
    });
    it('outros efeitos de Reacao (redirecionar, contra_ataque) nao contam', () => {
        expect(contraAtaqueDaFicha(ficha({ poderes: [poder('redirecionar'), poder('contra_ataque')] }))).toBeNull();
    });
    it('nao aparecem em opcoesDeReacao (sao oferecidos na escolha da defesa)', () => {
        const f = ficha({ poderes: [poder('contra_cancelar'), poder('contra_cancelar_livre')], ataquesElementais: [tecnica('contra_cancelar')] });
        [{ acertou: true }, { acertou: false }, {}].forEach(ctx => {
            expect(opcoesDeReacao(f, ctx).filter(o => /contra_cancelar/.test(o.efeito))).toEqual([]);
        });
    });
});

// ---------------------------------------------------------------- 2. Disponibilidade
describe('contraAtaqueDisponivel', () => {
    const estado = (id) => ({ condicoes: [{ id, stacks: 1 }] });
    it('com Reacao sobrando', () => {
        expect(contraAtaqueDisponivel(comContra())).toEqual({ nome: 'Poder contra_cancelar', livre: false });
        expect(contraAtaqueDisponivel(comContra({ acoes: { reacao: { atual: 1 } } }))).not.toBeNull();
    });
    it('sem Reacao: o que gasta nao vale, o livre vale', () => {
        const zerada = { acoes: { reacao: { atual: 0 } } };
        expect(contraAtaqueDisponivel(comContra(zerada))).toBeNull();
        expect(contraAtaqueDisponivel(comContra(zerada, 'contra_cancelar_livre'))).toEqual({ nome: 'Poder contra_cancelar_livre', livre: true });
    });
    it('sem o efeito: null', () => {
        expect(contraAtaqueDisponivel(ficha())).toBeNull();
    });
    it.each(['incapacitado', 'paralisado', 'dormindo'])('%s nao pode contra-atacar (nem o livre)', (id) => {
        expect(contraAtaqueDisponivel(comContra(estado(id)))).toBeNull();
        expect(contraAtaqueDisponivel(comContra(estado(id), 'contra_cancelar_livre'))).toBeNull();
    });
    it('so imobilizado PODE contra-atacar', () => {
        expect(contraAtaqueDisponivel(comContra(estado('imobilizado')))).not.toBeNull();
    });
});

// ---------------------------------------------------------------- 3. Pedido e escolhas
describe('escolha contra_atacar e pedidos', () => {
    const pedidoMsg = (extra = {}, over = {}) => ({ tipo: 'sistema', nome: 'Vilao', ts: 1, defesaPedido: { id: 'p1', alvos: ['Heroi'], ...extra }, ...over });
    const esc = (escolha, over = {}) => ({ tipo: 'sistema', nome: 'Heroi', defesaEscolha: { id: 'p1', alvo: 'Heroi', escolha, porMestre: false, ...over } });
    const escolhaDe = (feed) => lerPedidos(feed)[0].escolhas.Heroi;

    it('constante CONTRA_ATACAR', () => { expect(CONTRA_ATACAR).toBe('contra_atacar'); });
    it('contra_atacar e lida como escolha provisoria', () => {
        expect(escolhaDe([pedidoMsg(), esc('contra_atacar')])).toEqual({ escolha: 'contra_atacar', porMestre: false });
    });
    it.each(['evasiva', 'resistencia'])('%s depois do contra substitui', (def) => {
        expect(escolhaDe([pedidoMsg(), esc('contra_atacar'), esc(def)]).escolha).toBe(def);
    });
    it('contra depois de uma defesa e ignorado', () => {
        expect(escolhaDe([pedidoMsg(), esc('evasiva'), esc('contra_atacar')]).escolha).toBe('evasiva');
    });
    it('duas defesas: vale a primeira', () => {
        expect(escolhaDe([pedidoMsg(), esc('contra_atacar'), esc('evasiva'), esc('resistencia')]).escolha).toBe('evasiva');
    });
    it('redirecionar nao substitui o contra', () => {
        expect(escolhaDe([pedidoMsg(), esc('contra_atacar'), esc('redirecionar', { para: 'Aliado' })]).escolha).toBe('contra_atacar');
    });
    it('contra duas vezes continua contra', () => {
        expect(escolhaDe([pedidoMsg(), esc('contra_atacar'), esc('contra_atacar', { porMestre: true })])).toEqual({ escolha: 'contra_atacar', porMestre: false });
    });
    it('escolha invalida nao vira nada', () => {
        expect(lerPedidos([pedidoMsg(), esc('lixo')])[0].escolhas).toEqual({});
    });
    it('escolhasDoFeed (por id): mesmas regras, em qualquer ordem e respeitando o anterior', () => {
        expect(escolhasDoFeed([esc('contra_atacar'), esc('resistencia')], 'p1', ['Heroi']).Heroi.escolha).toBe('resistencia');
        expect(escolhasDoFeed([esc('resistencia'), esc('contra_atacar')], 'p1', ['Heroi']).Heroi.escolha).toBe('resistencia');
        expect(escolhasDoFeed([esc('redirecionar', { para: 'Aliado' })], 'p1', ['Heroi'], { Heroi: { escolha: 'contra_atacar', porMestre: false } }).Heroi.escolha).toBe('contra_atacar');
        expect(escolhasDoFeed([esc('evasiva')], 'p1', ['Heroi'], { Heroi: { escolha: 'contra_atacar', porMestre: false } }).Heroi.escolha).toBe('evasiva');
        expect(escolhasDoFeed([esc('contra_atacar')], 'p1', ['Heroi'], { Heroi: { escolha: 'evasiva', porMestre: false } }).Heroi.escolha).toBe('evasiva');
        expect(escolhasDoFeed([esc('contra_atacar', { id: 'outro' })], 'p1', ['Heroi'])).toEqual({});
    });
    it('escolha de nome com outra caixa/espacos casa com o alvo', () => {
        expect(escolhaDe([pedidoMsg(), esc('contra_atacar', { alvo: ' heroi ' })]).escolha).toBe('contra_atacar');
    });
    it('todosEscolheram nao conta o contra, mas conta defesa e redirecionar', () => {
        const pend = { alvos: [{ nome: 'Heroi', escolher: true }, { nome: 'Vilao', escolher: false }] };
        expect(todosEscolheram(pend, { Heroi: { escolha: 'contra_atacar' } })).toBe(false);
        expect(todosEscolheram(pend, { Heroi: { escolha: 'evasiva' } })).toBe(true);
        expect(todosEscolheram(pend, { Heroi: { escolha: 'redirecionar', para: 'X' } })).toBe(true);
        expect(todosEscolheram(pend, {})).toBe(false);
        expect(todosEscolheram(null, {})).toBe(false);
    });
    it('pedido repostado com contra mantem a escolha; nomes que nao sao alvo sao ignorados', () => {
        const [p] = lerPedidos([pedidoMsg({ contra: ['Heroi', 'Estranho'] })]);
        expect(p.escolhas).toEqual({ Heroi: { escolha: 'contra_atacar', porMestre: false } });
    });
    it('contra pode ser objeto (Firebase guarda arrays como objeto)', () => {
        expect(lerPedidos([pedidoMsg({ contra: { 0: 'Heroi' } })])[0].escolhas.Heroi.escolha).toBe('contra_atacar');
    });
    it('repost com contra e depois defesa: a defesa vence', () => {
        expect(escolhaDe([pedidoMsg({ contra: ['Heroi'] }), esc('evasiva')]).escolha).toBe('evasiva');
    });
    it('pedidos antigos sem os campos novos continuam iguais', () => {
        expect(lerPedidos([pedidoMsg()])).toEqual([{ id: 'p1', atacante: 'Vilao', ts: 1, alvos: ['Heroi'], escolhas: {} }]);
        expect(lerPedidos([pedidoMsg({ area: true, semRedirecionar: true })])[0]).toMatchObject({ area: true, semRedirecionar: true });
        expect(lerPedidos([pedidoMsg(), esc('evasiva')])[0].escolhas.Heroi).toEqual({ escolha: 'evasiva', porMestre: false });
        expect(lerPedidos([pedidoMsg(), esc('redirecionar', { para: 'Aliado' })])[0].escolhas.Heroi).toEqual({ escolha: 'redirecionar', para: 'Aliado', porMestre: false });
    });
    it('contraDe no pedido do Feed vai para o pedido lido; sem ele, nao existe a chave', () => {
        expect(lerPedidos([pedidoMsg({ contraDe: 'p0' })])[0].contraDe).toBe('p0');
        expect('contraDe' in lerPedidos([pedidoMsg()])[0]).toBe(false);
    });
    it('pedido fechado por Acerto ou cancelado some', () => {
        expect(lerPedidos([pedidoMsg(), { tipo: 'acerto', nome: 'Vilao', defesaPedidoId: 'p1' }])).toEqual([]);
        expect(lerPedidos([pedidoMsg(), { tipo: 'sistema', defesaCancelada: { id: 'p1' } }])).toEqual([]);
    });
});

describe('escolhaDoAlvo / escolheuContra', () => {
    it('acha a escolha sem diferenciar caixa', () => {
        expect(escolhaDoAlvo({ escolhas: { Heroi: { escolha: 'evasiva' } } }, 'hEROI')).toEqual({ escolha: 'evasiva' });
    });
    it('sem escolha, pedido nulo ou sem escolhas: null', () => {
        expect(escolhaDoAlvo({ escolhas: {} }, 'Heroi')).toBeNull();
        expect(escolhaDoAlvo(null, 'Heroi')).toBeNull();
        expect(escolhaDoAlvo({}, 'Heroi')).toBeNull();
    });
    it('escolheuContra', () => {
        expect(escolheuContra({ escolha: 'contra_atacar' })).toBe(true);
        expect(escolheuContra({ escolha: 'evasiva' })).toBe(false);
        expect(escolheuContra(null)).toBe(false);
        expect(escolheuContra(undefined)).toBe(false);
    });
});

// ---------------------------------------------------------------- 4. Situacao
describe('situacaoDoContra / resultadoDoContra', () => {
    const P1 = { id: 'p1', atacante: 'Vilao', alvos: ['Heroi'], escolhas: { Heroi: { escolha: 'contra_atacar', porMestre: false } } };
    const pedidoDoContra = { tipo: 'sistema', nome: 'Heroi', ts: 5, defesaPedido: { id: 'p2', alvos: ['Vilao'], contraDe: 'p1' } };
    const acertoContra = (acertou, alvosArea) => ({ tipo: 'acerto', nome: 'Heroi', contraDe: 'p1', defesaPedidoId: 'p2', alvosArea: alvosArea || [{ nome: 'Vilao', acertou }] });

    it('null quando nao escolheu contra-atacar', () => {
        expect(situacaoDoContra([], P1, 'Outro')).toBeNull();
        expect(situacaoDoContra([], { ...P1, escolhas: { Heroi: { escolha: 'evasiva' } } }, 'Heroi')).toBeNull();
        expect(situacaoDoContra([], null, 'Heroi')).toBeNull();
        expect(situacaoDoContra([], { ...P1, escolhas: {} }, 'Heroi')).toBeNull();
    });
    it('esperando: escolheu mas ainda nao rolou', () => {
        expect(situacaoDoContra([], P1, 'Heroi')).toBe('esperando');
        expect(situacaoDoContra(null, P1, 'Heroi')).toBe('esperando');
        expect(situacaoDoContra(undefined, P1, 'Heroi')).toBe('esperando');
    });
    it('rolado: pedido aberto com contraDe do contra-atacante', () => {
        expect(situacaoDoContra([pedidoDoContra], P1, 'Heroi')).toBe('rolado');
    });
    it('esperando: pedido aberto de outro golpe (outro contraDe) nao conta', () => {
        const outro = { ...pedidoDoContra, defesaPedido: { ...pedidoDoContra.defesaPedido, contraDe: 'pX' } };
        expect(situacaoDoContra([outro], P1, 'Heroi')).toBe('esperando');
    });
    it('esperando: pedido do contra feito por outro atacante nao conta', () => {
        const outro = { ...pedidoDoContra, nome: 'Aliado' };
        expect(situacaoDoContra([outro], P1, 'Heroi')).toBe('esperando');
    });
    it('acertou: o Acerto do contra atingiu o atacante', () => {
        expect(situacaoDoContra([pedidoDoContra, acertoContra(true)], P1, 'Heroi')).toBe('acertou');
        expect(resultadoDoContra([acertoContra(true)], P1, 'Heroi')).toBe(true);
    });
    it('errou: o Acerto do contra nao atingiu', () => {
        expect(situacaoDoContra([pedidoDoContra, acertoContra(false)], P1, 'Heroi')).toBe('errou');
        expect(resultadoDoContra([acertoContra(false)], P1, 'Heroi')).toBe(false);
    });
    it('errou: o atacante redirecionou o contra-ataque para outro (atingiu Aliado, nao Vilao)', () => {
        const feed = [acertoContra(true, [{ nome: 'Aliado', acertou: true }])];
        expect(situacaoDoContra(feed, P1, 'Heroi')).toBe('errou');
    });
    it('alvosArea como objeto tambem funciona', () => {
        expect(resultadoDoContra([acertoContra(true, { 0: { nome: 'Vilao', acertou: true } })], P1, 'Heroi')).toBe(true);
    });
    it('Acerto de outro nome, sem contraDe, ou de outro pedido nao conta', () => {
        expect(resultadoDoContra([{ ...acertoContra(true), nome: 'Aliado' }], P1, 'Heroi')).toBeNull();
        expect(resultadoDoContra([{ ...acertoContra(true), contraDe: undefined }], P1, 'Heroi')).toBeNull();
        expect(resultadoDoContra([{ ...acertoContra(true), contraDe: 'pX' }], P1, 'Heroi')).toBeNull();
        expect(resultadoDoContra([{ tipo: 'dano', nome: 'Heroi', contraDe: 'p1' }], P1, 'Heroi')).toBeNull();
    });
    it('resultadoDoContra com feed invalido ou lixo no Feed', () => {
        expect(resultadoDoContra(null, P1, 'Heroi')).toBeNull();
        expect(resultadoDoContra([null, undefined, {}], P1, 'Heroi')).toBeNull();
        expect(resultadoDoContra([{ tipo: 'acerto', nome: 'Heroi', contraDe: 'p1' }], P1, 'Heroi')).toBe(false);
    });
    it('nomes com outra caixa casam', () => {
        expect(resultadoDoContra([{ tipo: 'acerto', nome: 'HEROI', contraDe: 'p1', alvosArea: [{ nome: 'vilao', acertou: true }] }], P1, 'heroi')).toBe(true);
    });
});

// ---------------------------------------------------------------- 9. efeitoDaEntrada
describe('efeitoDaEntrada ignora golpe cancelado', () => {
    const acerto = (over = {}) => ({ tipo: 'acerto', nome: 'Vilao', ts: 1, alvosArea: [{ nome: 'Heroi', acertou: true }], ...over });
    it('golpeCancelado devolve null (acerto e dano)', () => {
        expect(efeitoDaEntrada(acerto({ golpeCancelado: 'Heroi' }))).toBeNull();
        expect(efeitoDaEntrada({ tipo: 'dano', nome: 'Vilao', alvosArea: [{ nome: 'Heroi' }], golpeCancelado: 'Heroi' })).toBeNull();
    });
    it('entrada comum nao e afetada (nao devolve null por engano)', () => {
        expect(efeitoDaEntrada(acerto())).not.toBeNull();
    });
    it('entrada nula ou de outro tipo: null', () => {
        expect(efeitoDaEntrada(null)).toBeNull();
        expect(efeitoDaEntrada({ tipo: 'sistema' })).toBeNull();
    });
});
