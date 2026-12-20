import React from 'react';
import { render, screen, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PoderesFormProvider, usePoderesForm } from './PoderesFormContext';
import { PoderesNavegacaoLivro, PoderesLista } from './PoderesSubComponents';
import { FichaAlvoProvider } from '../Ficha Def/FichaAlvoContext';
import useStore, { fichaPadrao } from '../../stores/useStore';
import { chavePastaAberta } from '../../core/pastas';

// QA - destaque da Sexta-Feira: PoderesFormContext troca de categoria/pasta uma vez por destaque e
// PoderesLista marca com `destaque-sexta` só o item certo.

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoSilencioso: vi.fn(),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
    iniciarSincronizacaoFichaAlvo: vi.fn(),
    pararSincronizacaoFichaAlvo: vi.fn(),
    uploadImagem: vi.fn(() => Promise.resolve('https://exemplo.com/img.png')),
    enviarParaFeed: vi.fn(),
}));

let probe;
function Harness() { probe = usePoderesForm(); return null; }
const poder = (id, nome, categoria, pasta = '') => ({ id, nome, categoria, ativa: false, pasta, descricao: 'd', efeitos: [], efeitosPassivos: [] });

function semear(poderes, extra = {}) {
    const ficha = JSON.parse(JSON.stringify(fichaPadrao));
    ficha.poderes = poderes;
    useStore.setState({
        minhaFicha: ficha, meuNome: 'Heroi', isMestre: false, pastasAbertasPoder: {}, rascunhosPoder: {}, poderEditandoId: null,
        destaqueSexta: null, personagens: {}, ...extra,
    });
}
const montar = (alvo) => render(
    <FichaAlvoProvider nome={alvo}><PoderesFormProvider><Harness /><PoderesNavegacaoLivro /><PoderesLista /></PoderesFormProvider></FichaAlvoProvider>
);
const destacar = (id, campo = 'poderes') => act(() => useStore.getState().setDestaqueSexta({ campo, id, em: Date.now() }));
const itensDestacados = () => [...document.querySelectorAll('.destaque-sexta')];

beforeEach(() => { vi.clearAllMocks(); vi.spyOn(window, 'confirm').mockReturnValue(true); vi.spyOn(window, 'alert').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('PoderesFormContext - destaque da Sexta-Feira', () => {
    it('troca para a categoria do poder destacado e abre a pasta dele', () => {
        semear([poder(1, 'Soco', 'habilidade'), poder(2, 'Forma Sombria', 'forma', 'Sombras/Fundo')]);
        montar();
        expect(probe.abaAtual).toBe('habilidade');
        destacar(2);
        expect(probe.abaAtual).toBe('forma');
        const abertas = useStore.getState().pastasAbertasPoder;
        expect(abertas[chavePastaAberta('forma', 'Sombras/Fundo')]).toBe(true);
        expect(abertas[chavePastaAberta('forma', 'Sombras')]).toBe(true);
    });
    it('poder sem pasta abre a pasta "Sem Pasta" da categoria', () => {
        semear([poder(5, 'Solto', 'forma', '')]);
        montar();
        destacar(5);
        expect(probe.abaAtual).toBe('forma');
        expect(Object.keys(useStore.getState().pastasAbertasPoder).length).toBeGreaterThan(0);
    });
    it('so uma vez por destaque: troca manual de aba depois nao e desfeita', () => {
        semear([poder(1, 'Soco', 'habilidade'), poder(2, 'Forma Sombria', 'forma')]);
        montar();
        destacar(2);
        expect(probe.abaAtual).toBe('forma');
        act(() => probe.trocarAba('habilidade'));
        expect(probe.abaAtual).toBe('habilidade');
        // a ficha muda (salvamento, outro poder) e a pagina nao pode brigar com o usuario
        act(() => useStore.setState(s => ({ minhaFicha: { ...s.minhaFicha, poderes: [...s.minhaFicha.poderes, poder(3, 'Novo', 'habilidade')] } })));
        expect(probe.abaAtual).toBe('habilidade');
        // o timer do app limpa o destaque: continua onde o usuario deixou
        act(() => useStore.getState().setDestaqueSexta(null));
        expect(probe.abaAtual).toBe('habilidade');
    });
    it('um destaque NOVO (outro em) volta a navegar', () => {
        semear([poder(1, 'Soco', 'habilidade'), poder(2, 'Forma Sombria', 'forma')]);
        montar();
        destacar(2);
        act(() => probe.trocarAba('habilidade'));
        act(() => useStore.getState().setDestaqueSexta({ campo: 'poderes', id: 2, em: Date.now() + 5 }));
        expect(probe.abaAtual).toBe('forma');
    });
    it('destaque de outro campo ou id inexistente nao mexe na aba', () => {
        semear([poder(1, 'Soco', 'habilidade'), poder(2, 'Forma Sombria', 'forma')]);
        montar();
        destacar(2, 'inventario');
        expect(probe.abaAtual).toBe('habilidade');
        destacar(999);
        expect(probe.abaAtual).toBe('habilidade');
    });
    it('Grimorio de OUTRO personagem (Mestre mirando): nao navega', () => {
        semear([poder(1, 'Soco', 'habilidade')], { isMestre: true, personagens: { Outro: { ...JSON.parse(JSON.stringify(fichaPadrao)), poderes: [poder(2, 'Forma Sombria', 'forma')] } } });
        montar('Outro');
        destacar(2);
        expect(probe.abaAtual).toBe('habilidade');
        expect(useStore.getState().pastasAbertasPoder).toEqual({});
    });
});

describe('PoderesLista - classe destaque-sexta', () => {
    const lista = () => [poder(1, 'Soco', 'habilidade'), poder(2, 'Chute', 'habilidade')];
    const abrirTudo = () => act(() => { const b = screen.queryByText('📂 Expandir tudo'); if (b) b.click(); });
    it('sem destaque: nenhum item marcado', () => {
        semear(lista());
        montar(); abrirTudo();
        expect(screen.getByText('Soco')).toBeDefined();
        expect(itensDestacados()).toHaveLength(0);
    });
    it('marca so o item do id destacado', () => {
        semear(lista(), { pastasAbertasPoder: { [chavePastaAberta('habilidade', 'Sem Pasta')]: true } });
        montar(); abrirTudo();
        destacar(2);
        const marcados = itensDestacados();
        expect(marcados).toHaveLength(1);
        expect(marcados[0].textContent).toContain('Chute');
        expect(marcados[0].textContent).not.toContain('Soco');
    });
    it('destaque de outro campo nao marca poderes', () => {
        semear(lista());
        montar(); abrirTudo();
        destacar(2, 'inventario');
        expect(itensDestacados()).toHaveLength(0);
    });
    it('destaque expirado (em antigo) nao marca', () => {
        semear(lista());
        montar(); abrirTudo();
        act(() => useStore.getState().setDestaqueSexta({ campo: 'poderes', id: 2, em: Date.now() - 20000 }));
        expect(itensDestacados()).toHaveLength(0);
    });
    it('rola ate o item destacado', () => {
        semear(lista());
        const rolar = vi.fn();
        Element.prototype.scrollIntoView = rolar;
        try {
            montar(); abrirTudo();
            destacar(2);
            expect(rolar).toHaveBeenCalled();
        } finally { delete Element.prototype.scrollIntoView; }
    });
});
