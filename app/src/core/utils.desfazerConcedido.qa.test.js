import { describe, it, expect } from 'vitest';
import { mesclarComRemoto } from './utils';

const a = { id: 'a', nome: 'A' };
const dado = { id: 'd1', nome: 'Dado', concedidoEm: 100 };
const m = (base, local, remoto) => mesclarComRemoto({ poderes: base }, { poderes: local }, { poderes: remoto }).poderes;

describe('mesclarComRemoto — desfazer item concedido', () => {
    it('Mestre desfez o dado: local editado perde o dado', () => {
        expect(m([a, dado], [{ ...a, nome: "A'" }, dado], [a])).toEqual([{ ...a, nome: "A'" }]);
    });
    it('dado editado pelo dono também é descartado (intencional)', () => {
        expect(m([a, dado], [a, { ...dado, nome: 'Editado' }], [a])).toEqual([a]);
    });
    it('item concedido sem id é mantido', () => {
        const semId = { nome: 'S', concedidoEm: 5 };
        const r = m([a, semId], [{ ...a, nome: "A'" }, semId], [a]);
        expect(r).toContainEqual(semId);
    });
    it('item não concedido ausente do remoto é mantido', () => {
        const meu = { id: 'm', nome: 'Meu' };
        const r = m([a, meu], [{ ...a, nome: "A'" }, meu], [a]);
        expect(r).toContainEqual(meu);
    });
    it('remoto undefined (lista esvaziada): derruba o concedido, mantém o próprio', () => {
        const meu = { id: 'm', nome: 'Meu' };
        const r = m([meu, dado], [{ ...meu, nome: 'Meu2' }, dado], undefined);
        expect(r).toEqual([{ ...meu, nome: 'Meu2' }]);
    });
    it('remoto objeto: local intacto', () => {
        const local = [{ ...a, nome: "A'" }, dado];
        expect(m([a, dado], local, { 0: a })).toEqual(local);
    });
    it('concedido remoto fora da base é anexado (regressão)', () => {
        const novo = { id: 'n', nome: 'Novo', concedidoEm: 9 };
        expect(m([a], [{ ...a, nome: "A'" }], [a, novo])).toEqual([{ ...a, nome: "A'" }, novo]);
    });
    it('remoto com item sem concedidoEm fora da base não é anexado', () => {
        const x = { id: 'x', nome: 'X' };
        expect(m([a], [{ ...a, nome: "A'" }], [a, x])).toEqual([{ ...a, nome: "A'" }]);
    });
});
