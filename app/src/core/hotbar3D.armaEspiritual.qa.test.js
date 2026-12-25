import { describe, it, expect } from 'vitest';
import { slotsDaAba, acaoDoSlot, contagemPorAba, buscarSlots, slotsDeTodas, slotsFixados } from './hotbar3D';
import { assinaturaDoGolpe } from './golpeRepetido';

const ea = (arma = {}) => ({ acessoArma: true, nome: 'Excalibur', danoBase: '2d8', ...arma });
const espada = (extra = {}) => ({ id: 'e1', tipo: 'arma', nome: 'Espada', equipado: false, dadosQtd: 1, dadosFaces: 6, ...extra });
const fichaCom = (arma, extra = {}) => ({ armaEspiritual: ea(arma), inventario: [espada()], ...extra });
const armas = (f) => slotsDaAba(f, 'armas', {});
const slotEA = (arma, extra) => armas(fichaCom(arma, extra)).find(s => s.espiritual);

describe('slot da EA: fichas vazias, NPC e antigas', () => {
    it.each([
        ['null', null], ['undefined', undefined], ['vazia', {}],
        ['EA null', { armaEspiritual: null }], ['EA texto', { armaEspiritual: 'x' }], ['EA sem conteúdo', { armaEspiritual: {} }],
    ])('ficha %s não gera slot', (_n, ficha) => {
        expect(slotsDaAba(ficha, 'armas', {})).toEqual([]);
    });
    it('EA só com acesso (sem nome nem dado) usa os padrões, sem NaN/undefined', () => {
        const [s] = armas({ armaEspiritual: { acessoArma: true } });
        expect(s).toMatchObject({ nome: 'Arma Espiritual', ativo: true, trancada: false });
        expect(s.item).toEqual({ id: 'arma_espiritual', nome: 'Arma Espiritual' });
        expect(s.detalhes).toEqual(['Sem dado de dano', 'Soma ao dano da arma comum']);
        expect(JSON.stringify(s)).not.toMatch(/NaN|undefined/);
    });
    it('ficha antiga sem a flag de acesso, mas com conteúdo, mostra a EA', () => {
        expect(armas({ armaEspiritual: { nome: 'Velha', danoBase: '1d4' } })[0]).toMatchObject({ espiritual: true, nome: 'Velha', ativo: true });
    });
    it('não muta a ficha ao calcular o dado de uma EA desequipada', () => {
        const ficha = fichaCom({ equipada: false });
        const antes = JSON.stringify(ficha);
        armas(ficha);
        expect(JSON.stringify(ficha)).toBe(antes);
    });
    it('conta na aba Armas, aparece na busca e pode ser fixada', () => {
        const ficha = fichaCom({ equipada: true });
        expect(contagemPorAba(ficha).armas).toBe(2);
        expect(buscarSlots(slotsDeTodas(ficha), 'espiritual excal').map(s => s.chave)).toEqual(['w:arma_espiritual']);
        expect(slotsFixados(slotsDeTodas(ficha), ['w:arma_espiritual'])).toHaveLength(1);
    });
});

describe('slot da EA: estado e forma', () => {
    const estados = { danoBaseVerdadeira: '3d10', danoBaseFantasma: '9d20', estadoAtivo: 'fantasma' };
    it.each([
        [{ acessoFantasma: true }, 'Fantasma Nobre', 'Dano 9d20'],
        [{}, 'Forma Verdadeira', 'Dano 3d10'],
        [{ acessoVerdadeira: false }, 'Base', 'Dano 2d8'],
    ])('Fantasma com %j cai para %s', (flags, rotulo, dano) => {
        const s = slotEA({ ...estados, ...flags });
        expect(s.rotuloTipo).toBe(`Arma Espiritual · ${rotulo}`);
        expect(s.detalhes[0]).toBe(dano);
    });
    it('estado desconhecido vale Base', () => {
        expect(slotEA({ estadoAtivo: 'xyz' }).rotuloTipo).toBe('Arma Espiritual · Base');
    });
    it('forma sem dado: nome com a forma, dado da arma', () => {
        const s = slotEA({ formasArma: [{ id: 'k', nome: 'Io-iôs' }], formaArmaId: 'k' });
        expect(s.nome).toBe('Excalibur (Io-iôs)');
        expect(s.detalhes[0]).toBe('Dano 2d8');
    });
    it('forma sem dado no estado superior: vale o dado do estado', () => {
        const s = slotEA({ ...estados, acessoFantasma: true, formasArma: [{ id: 'k', nome: 'K', dano: 'texto' }], formaArmaId: 'k' });
        expect(s.detalhes[0]).toBe('Dano 9d20');
    });
    it('forma apagada (id órfão) volta à arma como é', () => {
        expect(slotEA({ formaArmaId: 'sumiu' }).nome).toBe('Excalibur');
    });
    it('alcance aparece quando preenchido', () => {
        expect(slotEA({ alcance: '3' }).detalhes).toContain('Alcance 3 casas');
    });
});

describe('trava do Mestre e acaoDoSlot', () => {
    const solta = slotEA({ equipada: false, trancadaParaJogador: true });
    const posta = slotEA({ equipada: true, trancadaParaJogador: true });
    it('jogador: equipar bloqueado com o motivo; Mestre equipa', () => {
        expect(acaoDoSlot(solta, { liberado: true })).toEqual({ tipo: 'equipar', bloqueado: true, dica: 'O Mestre travou a Arma Espiritual' });
        expect(acaoDoSlot(solta, { ehMestre: true })).toMatchObject({ tipo: 'equipar', bloqueado: false });
        expect(acaoDoSlot(solta).bloqueado).toBe(true);
    });
    it('equipada: a dica do jogador não oferece Shift+clique; a do Mestre oferece', () => {
        expect(acaoDoSlot(posta, { liberado: true }).dica).not.toContain('Shift');
        expect(acaoDoSlot(posta, { liberado: false }).dica).not.toContain('Shift');
        expect(acaoDoSlot(posta, { liberado: true, ehMestre: true }).dica).toContain('Shift+clique: desequipar');
    });
    it('trava não afeta arma comum', () => {
        expect(acaoDoSlot({ tipo: 'arma', ativo: false, trancada: true }, { liberado: true }).bloqueado).toBe(false);
    });
});

describe('contrato da EA', () => {
    const comContrato = (arma = {}, extra = {}) => fichaCom({ contrato: true, equipada: true, ...arma }, extra);
    it('impede também o Mestre, com o nome da EA no motivo', () => {
        const comum = armas(comContrato())[1];
        expect(comum.impedida).toContain('Excalibur');
        expect(comum.aviso).toBe('Contrato da Arma Espiritual');
        expect(acaoDoSlot(comum, { liberado: true, ehMestre: true })).toEqual({ tipo: 'equipar', bloqueado: true, dica: comum.impedida });
    });
    it.each([
        ['EA desequipada', { equipada: false }], ['sem acesso', { acessoArma: false }], ['contrato não booleano', { contrato: 'sim' }],
    ])('%s: não impede', (_n, arma) => {
        const comum = armas(comContrato(arma)).find(s => !s.espiritual);
        expect(comum.impedida).toBeUndefined();
        expect(comum.aviso).toBe('Não equipada');
    });
    it('poder ativo com ignora_contrato suspende o contrato', () => {
        const poder = { id: 'p', nome: 'Conversão', ativa: true, efeitos: [{ atributo: 'ignora_contrato', propriedade: 'base', valor: 1 }], efeitosPassivos: [] };
        expect(armas(comContrato({}, { poderes: [poder] }))[1].impedida).toBeUndefined();
    });
    it('arma comum já equipada não é marcada como impedida (continua atacando/desequipando)', () => {
        const comum = armas({ armaEspiritual: ea({ contrato: true, equipada: true }), inventario: [espada({ equipado: true })] })[1];
        expect(comum.impedida).toBeUndefined();
        expect(acaoDoSlot(comum, { liberado: true }).tipo).toBe('atacarArma');
    });
});

describe('assinaturaDoGolpe com a EA', () => {
    const ass = (arma, inv = []) => assinaturaDoGolpe({ armaEspiritual: ea(arma), inventario: inv });
    const nada = assinaturaDoGolpe({ inventario: [] });
    it('só a EA é diferente de desarmado; desequipada é igual a desarmado', () => {
        expect(ass({ equipada: true })).not.toBe(nada);
        expect(ass({ equipada: false })).toBe(nada);
    });
    it('EA sem dado válido não muda o golpe', () => {
        expect(ass({ danoBase: '' })).toBe(nada);
        expect(ass({ danoBase: '0d8' })).toBe(nada);
    });
    it('dado só na forma já conta', () => {
        expect(ass({ danoBase: '', formasArma: [{ id: 'k', dano: '1d4' }], formaArmaId: 'k' })).not.toBe(nada);
    });
    it('EA + arma comum difere de cada uma sozinha', () => {
        const inv = [espada({ equipado: true })];
        const juntas = ass({ equipada: true }, inv);
        expect(juntas).not.toBe(ass({ equipada: true }));
        expect(juntas).not.toBe(ass({ equipada: false }, inv));
    });
    it('ficha nula devolve vazio', () => {
        expect(assinaturaDoGolpe(null)).toBe('');
    });
});
