import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import useStore from '../../stores/useStore';
import ExpansaoDominioEditor from './ExpansaoDominioEditor';
import { salvarFichaSilencioso } from '../../services/firebase-sync';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFichaAlvoSilencioso: vi.fn(),
    salvarFichaAlvoImediato: vi.fn(),
    salvarFirebaseImediato: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(),
    pararSincronizacaoFichaAlvo: vi.fn(),
    enviarParaFeed: vi.fn(),
}));

const item = (extra = {}) => ({ id: 'e1', nome: 'Dominio', categoria: 'expansao', ...extra });
const Envoltorio = () => { const poder = useStore(s => s.minhaFicha.poderes[0]); return <ExpansaoDominioEditor poder={poder} />; };
const montar = (poder, cenario = { ativa: 'c1', lista: { c1: { nome: 'Arena' } } }) => {
    useStore.setState({ meuNome: 'Heroi', minhaFicha: { bio: {}, poderes: [poder] }, personagens: {}, cenario });
    return render(<Envoltorio />);
};
const salvo = () => useStore.getState().minhaFicha.poderes[0].expansao;

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => cleanup());

describe('ExpansaoDominioEditor', () => {
    it('nao renderiza nada para item que nao e Expansao', () => {
        const { container } = montar(item({ categoria: 'poder' }));
        expect(container.innerHTML).toBe('');
    });
    it('nao renderiza nada para poder nulo', () => {
        const { container } = render(<ExpansaoDominioEditor poder={null} />);
        expect(container.innerHTML).toBe('');
    });
    it('mostra os selos padrao (Fechada, area base 10)', () => {
        montar(item());
        expect(screen.getByText('Fechada')).toBeTruthy();
        expect(screen.getByText('Área base 10')).toBeTruthy();
        expect(screen.queryByText(/Aberta:/)).toBeNull();
    });
    it('Aberta mostra (x2) no selo da area base', () => {
        montar(item({ expansao: { tipo: 'aberta', areaBase: 12 } }));
        expect(screen.getByText('Aberta')).toBeTruthy();
        expect(screen.getByText('Área base 12 (x2)')).toBeTruthy();
    });
    it('selo "Aberta: N casas" quando ligada e com area registrada', () => {
        montar(item({ ativa: true, expansaoAtiva: { cenaId: 'c1', x: 1, y: 1, z: 0, raio: 25, em: 1, atingidos: [] } }));
        expect(screen.getByText('Aberta: 25 casas em Arena')).toBeTruthy();
    });
    it('cai no id da cena quando a cena nao tem nome', () => {
        montar(item({ ativa: true, expansaoAtiva: { cenaId: 'zzz', raio: 7 } }), { ativa: 'c1' });
        expect(screen.getByText('Aberta: 7 casas em zzz')).toBeTruthy();
    });
    it('area registrada mas item desligado nao mostra "Aberta"', () => {
        montar(item({ ativa: false, expansaoAtiva: { cenaId: 'c1', raio: 25 } }));
        expect(screen.queryByText(/Aberta: 25/)).toBeNull();
    });
    it('ligada sem area pede para colocar no Mapa', () => {
        montar(item({ ativa: true }));
        expect(screen.getByText(/coloque o personagem no Mapa/)).toBeTruthy();
    });
    it('selo "Continua com a derrota"', () => {
        montar(item({ expansao: { continuaAposDerrota: true } }));
        expect(screen.getByText('Continua com a derrota')).toBeTruthy();
    });
    it('salvar grava poder.expansao normalizado e chama o salvamento', () => {
        montar(item());
        fireEvent.click(screen.getByText(/Expansão de Domínio/));
        fireEvent.change(screen.getByLabelText(/Tipo/), { target: { value: 'aberta' } });
        fireEvent.change(screen.getByLabelText(/Área base/), { target: { value: '15' } });
        fireEvent.click(screen.getByLabelText(/Continua aberta/));
        fireEvent.click(screen.getByText('Salvar Expansão'));
        expect(salvo()).toMatchObject({ tipo: 'aberta', areaBase: 15, continuaAposDerrota: true });
        expect(salvarFichaSilencioso).toHaveBeenCalled();
        expect(screen.getByText('Área base 15 (x2)')).toBeTruthy();
    });
    it('area base invalida ou gigante e normalizada ao salvar', () => {
        montar(item());
        fireEvent.click(screen.getByText(/Expansão de Domínio/));
        fireEvent.change(screen.getByLabelText(/Área base/), { target: { value: '5000' } });
        fireEvent.click(screen.getByText('Salvar Expansão'));
        expect(salvo().areaBase).toBe(100);
    });
    it('area base vazia volta ao padrao 10', () => {
        montar(item({ expansao: { areaBase: 30 } }));
        fireEvent.click(screen.getByText(/Expansão de Domínio/));
        fireEvent.change(screen.getByLabelText(/Área base/), { target: { value: '' } });
        fireEvent.click(screen.getByText('Salvar Expansão'));
        expect(salvo().areaBase).toBe(10);
    });
    it('grava os efeitos nos inimigos (dano)', () => {
        montar(item());
        fireEvent.click(screen.getByText(/Expansão de Domínio/));
        fireEvent.click(screen.getByText(/Efeitos automáticos/));
        fireEvent.change(screen.getByLabelText('Dano da Habilidade'), { target: { value: '4d10+20' } });
        fireEvent.click(screen.getByText('Salvar Expansão'));
        expect(salvo().efeitosInimigos.dano.valor).toBe('4d10+20');
    });
    it('dano invalido mostra erro e nao grava', () => {
        montar(item());
        fireEvent.click(screen.getByText(/Expansão de Domínio/));
        fireEvent.click(screen.getByText(/Efeitos automáticos/));
        fireEvent.change(screen.getByLabelText('Dano da Habilidade'), { target: { value: 'abc' } });
        fireEvent.click(screen.getByText('Salvar Expansão'));
        expect(screen.getByRole('alert').textContent).toMatch(/Dano inválido/);
        expect(salvo()).toBeUndefined();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('cancelar nao grava nada', () => {
        montar(item());
        fireEvent.click(screen.getByText(/Expansão de Domínio/));
        fireEvent.change(screen.getByLabelText(/Área base/), { target: { value: '40' } });
        fireEvent.click(screen.getByText('Cancelar'));
        expect(salvo()).toBeUndefined();
        expect(screen.getByText('Área base 10')).toBeTruthy();
    });
    it('reabrir o formulario carrega o valor salvo', () => {
        montar(item({ expansao: { tipo: 'especial', areaBase: 33 } }));
        fireEvent.click(screen.getByText(/Expansão de Domínio/));
        expect(screen.getByLabelText(/Área base/).value).toBe('33');
        expect(screen.getByLabelText(/Tipo/).value).toBe('especial');
    });
    it('salvar nao mexe nos outros campos do item', () => {
        montar(item({ nome: 'Dominio', ativa: true, custo: 5 }));
        fireEvent.click(screen.getByText(/Expansão de Domínio/));
        fireEvent.click(screen.getByText('Salvar Expansão'));
        const p = useStore.getState().minhaFicha.poderes[0];
        expect(p).toMatchObject({ nome: 'Dominio', ativa: true, custo: 5, categoria: 'expansao' });
    });
});
