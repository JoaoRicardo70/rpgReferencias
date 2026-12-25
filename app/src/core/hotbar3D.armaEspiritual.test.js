import { describe, it, expect } from 'vitest';
import { slotsDaAba, acaoDoSlot } from './hotbar3D';

const fichaCom = (arma, extra = {}) => ({ armaEspiritual: { acessoArma: true, nome: 'Excalibur', danoBase: '2d8', ...arma }, inventario: [{ id: 'e1', tipo: 'arma', nome: 'Espada', equipado: true, dadosQtd: 1, dadosFaces: 6 }], ...extra });

describe('Arma Espiritual na barra 3D', () => {
    it('entra primeiro na aba Armas, com o dado do estado em vigor', () => {
        const slots = slotsDaAba(fichaCom({ equipada: true, estadoAtivo: 'verdadeira', danoBaseVerdadeira: '3d10' }), 'armas', {});
        expect(slots[0]).toMatchObject({ espiritual: true, tipo: 'arma', nome: 'Excalibur', ativo: true });
        expect(slots[0].rotuloTipo).toContain('Forma Verdadeira');
        expect(slots[0].detalhes).toContain('Dano 3d10');
        expect(slots[1].nome).toBe('Espada');
    });
    it('desequipada mostra o dado que teria e pede para equipar', () => {
        const [s] = slotsDaAba(fichaCom({ equipada: false }), 'armas', {});
        expect(s.ativo).toBe(false);
        expect(s.detalhes).toContain('Dano 2d8');
        expect(acaoDoSlot(s, { liberado: true })).toMatchObject({ tipo: 'equipar', bloqueado: false });
    });
    it('sem acesso não aparece', () => {
        const slots = slotsDaAba(fichaCom({ acessoArma: false }), 'armas', {});
        expect(slots.some(s => s.espiritual)).toBe(false);
    });
    it('travada pelo Mestre: jogador não equipa, Mestre sim', () => {
        const [s] = slotsDaAba(fichaCom({ equipada: false, trancadaParaJogador: true }), 'armas', {});
        expect(acaoDoSlot(s, { liberado: true }).bloqueado).toBe(true);
        expect(acaoDoSlot(s, { liberado: true, ehMestre: true }).bloqueado).toBe(false);
    });
    it('travada e equipada ainda ataca com Acerto', () => {
        const [s] = slotsDaAba(fichaCom({ equipada: true, trancadaParaJogador: true }), 'armas', {});
        expect(acaoDoSlot(s, { liberado: true })).toMatchObject({ tipo: 'atacarArma', bloqueado: false });
        expect(acaoDoSlot(s, { liberado: false }).bloqueado).toBe(true);
    });
});

import { assinaturaDoGolpe } from './golpeRepetido';
describe('Arma Espiritual no golpe repetido', () => {
    it('equipar a Arma Espiritual muda a assinatura do golpe', () => {
        const sem = assinaturaDoGolpe(fichaCom({ equipada: false }));
        const com = assinaturaDoGolpe(fichaCom({ equipada: true }));
        expect(com).not.toBe(sem);
        expect(assinaturaDoGolpe(fichaCom({ acessoArma: false }))).toBe(sem);
    });
});

describe('Arma Espiritual: formas e contrato na barra 3D', () => {
    it('com forma de combate em uso, nome e dado são os da forma', () => {
        const [s] = slotsDaAba(fichaCom({ equipada: true, formasArma: [{ id: 'k', nome: 'Katana', dano: '5d12' }], formaArmaId: 'k' }), 'armas', {});
        expect(s.nome).toBe('Excalibur (Katana)');
        expect(s.detalhes).toContain('Dano 5d12');
    });
    it('contrato em vigor: a arma comum desequipada fica impedida; a equipada segue normal', () => {
        const ficha = fichaCom({ equipada: true, contrato: true }, { inventario: [
            { id: 'e1', tipo: 'arma', nome: 'Espada', equipado: false, dadosQtd: 1, dadosFaces: 6 },
        ] });
        const slots = slotsDaAba(ficha, 'armas', {});
        expect(slots[0].detalhes.join(' ')).toContain('Contrato');
        const comum = slots[1];
        expect(comum.impedida).toMatch(/contrato/i);
        expect(acaoDoSlot(comum, { liberado: true })).toMatchObject({ tipo: 'equipar', bloqueado: true });
    });
    it('sem contrato a arma comum equipa normalmente', () => {
        const ficha = fichaCom({ equipada: true }, { inventario: [{ id: 'e1', tipo: 'arma', nome: 'Espada', equipado: false }] });
        const comum = slotsDaAba(ficha, 'armas', {})[1];
        expect(comum.impedida).toBeUndefined();
        expect(acaoDoSlot(comum, { liberado: true }).bloqueado).toBe(false);
    });
});
