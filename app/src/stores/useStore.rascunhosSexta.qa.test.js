import { describe, it, expect, beforeEach } from 'vitest';
import useStore from './useStore';

const st = () => useStore.getState();
const r = (id, over = {}) => ({ id, campo: 'ataquesElementais', ...over });
const ids = () => st().rascunhosSexta.map(x => x.id);

beforeEach(() => { useStore.setState({ rascunhoSexta: null, rascunhosSexta: [] }); });

describe('useStore — rascunhosSexta', () => {
    it('acumula na ordem e o mais recente é o último', () => {
        ['a', 'b', 'c'].forEach(id => st().setRascunhoSexta(r(id)));
        expect(ids()).toEqual(['a', 'b', 'c']);
        expect(st().rascunhoSexta.id).toBe('c');
    });
    it('upsert pelo id: não duplica, vai para o fim e vira o mais recente', () => {
        ['a', 'b', 'c'].forEach(id => st().setRascunhoSexta(r(id)));
        st().setRascunhoSexta(r('a', { versao: 2 }));
        expect(ids()).toEqual(['b', 'c', 'a']);
        expect(st().rascunhoSexta).toEqual(r('a', { versao: 2 }));
        expect(st().rascunhosSexta[2].versao).toBe(2);
    });
    it('máximo de 12: descarta os mais antigos', () => {
        for (let i = 0; i < 15; i++) st().setRascunhoSexta(r(`r${i}`));
        expect(st().rascunhosSexta).toHaveLength(12);
        expect(ids()[0]).toBe('r3');
        expect(ids()[11]).toBe('r14');
    });
    it.each([[null], [undefined]])('setRascunhoSexta(%s) limpa tudo', (v) => {
        st().setRascunhoSexta(r('a'));
        st().setRascunhoSexta(r('b'));
        st().setRascunhoSexta(v);
        expect(st().rascunhoSexta).toBeNull();
        expect(st().rascunhosSexta).toEqual([]);
    });
    it('remover um que não é o mais recente mantém o mais recente', () => {
        ['a', 'b', 'c'].forEach(id => st().setRascunhoSexta(r(id)));
        st().removerRascunhoSexta('a');
        expect(ids()).toEqual(['b', 'c']);
        expect(st().rascunhoSexta.id).toBe('c');
    });
    it('remover o mais recente deixa rascunhoSexta null, sem voltar ao anterior', () => {
        ['a', 'b'].forEach(id => st().setRascunhoSexta(r(id)));
        st().removerRascunhoSexta('b');
        expect(st().rascunhoSexta).toBeNull();
        expect(ids()).toEqual(['a']);
    });
    it('remover id inexistente é no-op, mesmo com a lista vazia ou undefined', () => {
        st().setRascunhoSexta(r('a'));
        st().removerRascunhoSexta('x');
        expect(ids()).toEqual(['a']);
        useStore.setState({ rascunhoSexta: null, rascunhosSexta: undefined });
        expect(() => st().removerRascunhoSexta('x')).not.toThrow();
        expect(st().rascunhosSexta).toEqual([]);
    });
    it('resetFicha limpa a lista', () => {
        st().setRascunhoSexta(r('a'));
        st().resetFicha();
        expect(st().rascunhosSexta).toEqual([]);
        expect(st().rascunhoSexta).toBeNull();
    });
});
