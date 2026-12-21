import { describe, it, expect } from 'vitest';
import {
    terminaEmPergunta, prometeuCartao, ehRecusa, precisaInsistir, podeNaInsistencia,
    LEITURA_NA_INSISTENCIA, mensagemInsistir, textoDoErro, avisoSemCartao,
} from './cartaoPrometido';

const PRODUCAO = 'Dá uma olhada no cartão que acabei de disparar… Quer que eu libere o resto? 🖤🔥⚡';

describe('terminaEmPergunta', () => {
    it.each([
        'Dano ou suporte?', PRODUCAO, 'Qual?  ', '**Qual elemento?**', '_Qual?_ ✨', 'Pode ser? ⚡️', 'Vamos? 👩‍💻', 'Qual?\n\n',
    ])('true: %j', (t) => expect(terminaEmPergunta(t)).toBe(true));
    it.each(['', null, undefined, 'Pronto.', 'Quer mais? Me avisa.', 'Feito 🔥'])('false: %j', (t) => expect(terminaEmPergunta(t)).toBe(false));
});

describe('prometeuCartao', () => {
    it.each([
        PRODUCAO,
        'Preparei o cartão! Quer que eu ajuste algo?',
        'Aqui está o cartão.',
        'Aqui esta o cartão.',
        'PREPAREI O CARTÃO.',
        'Preparei os cartões.',
        'Os cartoes estão prontos.',
        'Os cartões foram criados.',
        'Montei o rascunho na sua ficha.',
        'Os rascunhos estão montados.',
        'O cartão está abaixo.',
        'Confira o cartão.',
        'DÁ UMA OLHADA no cartão.',
        'Acabei de gerar o cartão, curtiu?',
    ])('true: %j', (t) => expect(prometeuCartao(t)).toBe(true));
    it.each([
        'Antes de montar o cartão: dano ou suporte?',
        'O cartão fica pronto assim que você disser o dano. Qual vai ser?',
        'Quer que eu deixe o cartão pronto?',
        'Preparei uma ideia de golpe solar.',
        'Posso preparar um cartão se quiser.',
        'O cartão está em prontidão.',
        'Recriei a história dos cartões.',
        'Vou enfiz o cartão.',
        '', null, undefined,
        // Sem verbo de quem fez: explicar a regra ou dizer que ainda não fez não é promessa.
        'Os cartões criados por jogadores vão para o Mestre aprovar.',
        'Não criei nenhum cartão ainda.',
        'O cartão ainda não está pronto: preciso do dano.',
    ])('false: %j', (t) => expect(prometeuCartao(t)).toBe(false));
});

describe('ehRecusa', () => {
    it.each([
        'Só o Mestre pode preparar isso.',
        'Jogadores só podem pedir criações para o próprio personagem.',
        'O cartão "X" já foi enviado ao Mestre e espera aprovação.',
        'Nada mudaria em "X".',
        'Você não tem permissão.',
        'Sem permissão.',
        'Os dados da mesa estão desligados nesta conversa.',
    ])('recusa: %s', (t) => expect(ehRecusa(t)).toBe(true));
    it.each(['o nome não pode ficar vazio', 'Proposta incompleta.', 'A edição deixaria o item incompleto.', 'Falha ao preparar a proposta (x).', '', undefined])(
        'não é recusa: %j', (t) => expect(ehRecusa(t)).toBe(false));
});

describe('precisaInsistir', () => {
    it('resposta de produção sem cartão', () => expect(precisaInsistir({ resposta: PRODUCAO })).toBe(true));
    it('não insiste com cartão, sem criação, com recusa ou sem promessa', () => {
        expect(precisaInsistir({ propostas: 1, resposta: PRODUCAO })).toBe(false);
        expect(precisaInsistir({ resposta: PRODUCAO, temCriacao: false })).toBe(false);
        expect(precisaInsistir({ resposta: PRODUCAO, errosCriacao: ['Proposta incompleta.', 'Só o Mestre pode preparar isso.'] })).toBe(false);
        expect(precisaInsistir({ resposta: 'Dano ou suporte?' })).toBe(false);
        expect(precisaInsistir()).toBe(false);
    });
    it('erro corrigível não impede; errosCriacao inválido é ignorado', () => {
        expect(precisaInsistir({ resposta: PRODUCAO, errosCriacao: ['Proposta incompleta.'] })).toBe(true);
        expect(precisaInsistir({ resposta: PRODUCAO, errosCriacao: null })).toBe(true);
    });
});

describe('podeNaInsistencia', () => {
    it('só propor_* e leitura', () => {
        ['propor_habilidade', 'propor_npc', ...LEITURA_NA_INSISTENCIA].forEach(n => expect(podeNaInsistencia(n)).toBe(true));
        ['memorizar_fato', 'abrir_na_tela', 'olhar_a_tela', 'mudar_clima', 'simular_prestigio', '', null, undefined]
            .forEach(n => expect(podeNaInsistencia(n)).toBe(false));
    });
});

describe('mensagemInsistir / textoDoErro / avisoSemCartao', () => {
    it('sem erros: diz que nada foi chamado e traz a saída', () => {
        const m = mensagemInsistir();
        expect(m).toContain('nenhuma ferramenta propor_* foi chamada');
        expect(m).toContain('NÃO chame: diga isso em uma frase');
        expect(mensagemInsistir(null)).toBe(m);
    });
    it('com erros: inclui até 3, sem repetidos nem vazios, e mantém a saída', () => {
        const m = mensagemInsistir(['a1', 'a1', '', 'b2', 'c3', 'd4']);
        expect(m).toContain('(a1 | b2 | c3)');
        expect(m).not.toContain('d4');
        expect(m).toContain('NÃO chame');
    });
    it('textoDoErro tira frases dirigidas ao modelo', () => {
        expect(textoDoErro({ erro: 'Não encontrei o personagem "Zed". Use listar_personagens.' })).toBe('Não encontrei o personagem "Zed".');
        expect(textoDoErro({ erro: 'Falhou. Chame de novo. Pergunte o dano.' })).toBe('Falhou.');
        expect(textoDoErro({ erro: 'x'.repeat(500) })).toHaveLength(200);
        [null, undefined, 'texto', {}, { erro: '' }].forEach(v => expect(textoDoErro(v)).toBe(''));
    });
    it('avisoSemCartao', () => {
        expect(avisoSemCartao()).toContain('Nenhum cartão foi criado');
        expect(avisoSemCartao(null)).toBe(avisoSemCartao([]));
        const a = avisoSemCartao(['e1', 'e1', 'e2', 'e3']);
        expect(a).toContain('(e1 | e2)');
        expect(a).not.toContain('e3');
    });
});
